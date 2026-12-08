import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { AUTHORIZATION_CHANGED_EVENT } from './authorization.events';

const RESET_LIFETIME_MINUTES = 30;
const REQUEST_COOLDOWN_MS = 60_000;
const INVALID_LINK = 'Invalid or expired password reset link';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly events: EventEmitter2,
  ) {}

  request(email: string): void {
    // Keep account lookup, throttling and SMTP out of the public response.
    void this.issueResetLink(email).catch(() => {
      this.logger.warn('Password reset email could not be issued');
    });
  }

  private async issueResetLink(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, email: true, locale: true, passwordHash: true },
    });

    // Existing OAuth-only accounts continue using their identity provider.
    if (!user?.passwordHash) return;

    const now = Date.now();
    const token = randomBytes(32).toString('base64url');
    const link = new URL(
      '/reset-password',
      this.config.getOrThrow('FRONTEND_URL'),
    );
    link.hash = new URLSearchParams({ token }).toString();
    const data = {
      tokenHash: hashToken(token),
      expiresAt: new Date(now + RESET_LIFETIME_MINUTES * 60_000),
      createdAt: new Date(now),
    };

    const stored = await this.prisma.$transaction(async (tx) => {
      const replaced = await tx.passwordResetToken.updateMany({
        where: {
          userId: user.id,
          createdAt: { lte: new Date(now - REQUEST_COOLDOWN_MS) },
        },
        data,
      });
      if (replaced.count === 1) return true;

      const created = await tx.passwordResetToken.createMany({
        data: [{ ...data, userId: user.id }],
        skipDuplicates: true,
      });
      return created.count === 1;
    });

    if (stored)
      await this.mail.sendPasswordResetLink(
        user.email,
        link.toString(),
        RESET_LIFETIME_MINUTES,
        user.locale,
      );
  }

  async reset(token: string, password: string): Promise<void> {
    const tokenHash = hashToken(token);
    const candidate = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { userId: true, expiresAt: true },
    });
    if (!candidate || candidate.expiresAt <= new Date()) {
      throw new BadRequestException(INVALID_LINK);
    }

    const passwordHash = await argon2.hash(password);
    const { userId } = candidate;
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.deleteMany({
        where: { userId, tokenHash, expiresAt: { gt: new Date() } },
      });
      if (consumed.count !== 1) throw new BadRequestException(INVALID_LINK);

      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, authVersion: { increment: 1 } },
      });
      await tx.refreshSession.deleteMany({ where: { userId } });
      await tx.twoFactorChallenge.deleteMany({
        where: { userId, usedAt: null },
      });
    });

    try {
      await this.events.emitAsync(AUTHORIZATION_CHANGED_EVENT, {
        userIds: [userId],
      });
    } catch {
      this.logger.warn(
        'Could not disconnect live sessions after a password reset',
      );
    }
  }
}
