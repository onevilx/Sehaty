import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { TwoFactorPurpose } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomInt } from 'node:crypto';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

const CODE_LIFETIME_MS = 5 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;

@Injectable()
export class TwoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  async issueCode(
    userId: string,
    email: string,
    purpose: TwoFactorPurpose,
  ): Promise<{
    challengeId: string;
    expiresAt: Date;
  }> {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');

    const codeHash = await argon2.hash(code);

    const expiresAt = new Date(Date.now() + CODE_LIFETIME_MS);

    await this.prisma.twoFactorChallenge.deleteMany({
      where: {
        userId,
        purpose,
        usedAt: null,
      },
    });

    const challenge = await this.prisma.twoFactorChallenge.create({
      data: {
        userId,
        purpose,
        codeHash,
        expiresAt,
      },
      select: {
        id: true,
      },
    });

    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { locale: true },
      });
      await this.mailService.sendTwoFactorCode(email, code, user?.locale);
    } catch {
      await this.prisma.twoFactorChallenge.deleteMany({
        where: {
          id: challenge.id,
        },
      });

      throw new ServiceUnavailableException('Unable to send verification code');
    }

    return {
      challengeId: challenge.id,
      expiresAt,
    };
  }
  async verifyCode(
    userId: string,
    challengeId: string,
    purpose: TwoFactorPurpose,
    code: string,
  ): Promise<void> {
    const challenge = await this.prisma.twoFactorChallenge.findUnique({
      where: {
        id: challengeId,
      },
      select: {
        id: true,
        userId: true,
        purpose: true,
        codeHash: true,
        expiresAt: true,
        failedAttempts: true,
        usedAt: true,
      },
    });

    const now = new Date();

    const isUnavailable =
      !challenge ||
      challenge.userId !== userId ||
      challenge.purpose !== purpose ||
      challenge.usedAt !== null ||
      challenge.expiresAt <= now ||
      challenge.failedAttempts >= MAX_FAILED_ATTEMPTS;

    if (isUnavailable) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    const codeMatches = await argon2.verify(challenge.codeHash, code);

    if (!codeMatches) {
      await this.prisma.twoFactorChallenge.updateMany({
        where: {
          id: challenge.id,
          usedAt: null,
          failedAttempts: {
            lt: MAX_FAILED_ATTEMPTS,
          },
        },
        data: {
          failedAttempts: {
            increment: 1,
          },
        },
      });

      throw new UnauthorizedException('Invalid or expired verification code');
    }

    const consumed = await this.prisma.twoFactorChallenge.updateMany({
      where: {
        id: challenge.id,
        userId,
        purpose,
        usedAt: null,
        expiresAt: {
          gt: now,
        },
        failedAttempts: {
          lt: MAX_FAILED_ATTEMPTS,
        },
      },
      data: {
        usedAt: now,
      },
    });

    if (consumed.count !== 1) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }
  }
  async verifyLoginCode(challengeId: string, code: string) {
    const challenge = await this.prisma.twoFactorChallenge.findUnique({
      where: {
        id: challengeId,
      },
      select: {
        userId: true,
        purpose: true,
        user: { select: { authVersion: true } },
      },
    });

    if (!challenge || challenge.purpose !== TwoFactorPurpose.LOGIN) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    await this.verifyCode(
      challenge.userId,
      challengeId,
      TwoFactorPurpose.LOGIN,
      code,
    );

    return { userId: challenge.userId, authVersion: challenge.user.authVersion };
  }
}
