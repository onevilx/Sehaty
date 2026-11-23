import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { TwoFactorPurpose } from '@prisma/client';
import * as argon2 from 'argon2';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { TwoFactorService } from './two-factor.service';

describe('TwoFactorService', () => {
  let service: TwoFactorService;

  const prisma = {
    user: {
      findUnique: jest.fn(),
    },
    twoFactorChallenge: {
      create: jest.fn(),
      deleteMany: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  const mailService = {
    sendTwoFactorCode: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue({ locale: 'en' });

    service = new TwoFactorService(
      prisma as unknown as PrismaService,
      mailService as unknown as MailService,
    );
  });

  it('generates, hashes, stores, and emails a six-digit code', async () => {
    prisma.twoFactorChallenge.create.mockResolvedValue({
      id: 'challenge-1',
    });

    const result = await service.issueCode(
      'user-1',
      'patient@sehaty.test',
      TwoFactorPurpose.ENABLE,
    );

    const emailedCode = mailService.sendTwoFactorCode.mock.calls[0][1];

    const createData = prisma.twoFactorChallenge.create.mock.calls[0][0].data;

    expect(emailedCode).toMatch(/^\d{6}$/);
    expect(createData.codeHash).not.toBe(emailedCode);
    expect(await argon2.verify(createData.codeHash, emailedCode)).toBe(true);

    expect(prisma.twoFactorChallenge.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        purpose: TwoFactorPurpose.ENABLE,
        usedAt: null,
      },
    });

    expect(result.challengeId).toBe('challenge-1');
    expect(result.expiresAt).toBeInstanceOf(Date);
  });

  it.each(['en', 'fr', 'ar'])(
    'uses the persisted recipient locale %s',
    async (locale) => {
      prisma.user.findUnique.mockResolvedValue({ locale });
      prisma.twoFactorChallenge.create.mockResolvedValue({ id: 'challenge-1' });

      await service.issueCode(
        'user-1',
        'patient@sehaty.test',
        TwoFactorPurpose.LOGIN,
      );

      expect(mailService.sendTwoFactorCode).toHaveBeenCalledWith(
        'patient@sehaty.test',
        expect.stringMatching(/^\d{6}$/),
        locale,
      );
    },
  );

  it('removes the challenge when email delivery fails', async () => {
    prisma.twoFactorChallenge.create.mockResolvedValue({
      id: 'challenge-1',
    });

    mailService.sendTwoFactorCode.mockRejectedValue(
      new Error('SMTP unavailable'),
    );

    await expect(
      service.issueCode(
        'user-1',
        'patient@sehaty.test',
        TwoFactorPurpose.LOGIN,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(prisma.twoFactorChallenge.deleteMany).toHaveBeenLastCalledWith({
      where: {
        id: 'challenge-1',
      },
    });
  });
  async function createStoredChallenge(
    overrides: Record<string, unknown> = {},
  ) {
    const code = '123456';

    const challenge = {
      id: 'challenge-1',
      userId: 'user-1',
      purpose: TwoFactorPurpose.ENABLE,
      codeHash: await argon2.hash(code),
      expiresAt: new Date(Date.now() + 60_000),
      failedAttempts: 0,
      usedAt: null,
      ...overrides,
    };

    prisma.twoFactorChallenge.findUnique.mockResolvedValue(challenge);

    return {
      code,
      challenge,
    };
  }

  it('consumes a valid code exactly once', async () => {
    const { code } = await createStoredChallenge();

    prisma.twoFactorChallenge.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      service.verifyCode(
        'user-1',
        'challenge-1',
        TwoFactorPurpose.ENABLE,
        code,
      ),
    ).resolves.toBeUndefined();

    expect(prisma.twoFactorChallenge.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: 'challenge-1',
        userId: 'user-1',
        purpose: TwoFactorPurpose.ENABLE,
        usedAt: null,
      }),
      data: {
        usedAt: expect.any(Date),
      },
    });
  });

  it('increments failed attempts for an incorrect code', async () => {
    await createStoredChallenge();

    await expect(
      service.verifyCode(
        'user-1',
        'challenge-1',
        TwoFactorPurpose.ENABLE,
        '654321',
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.twoFactorChallenge.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'challenge-1',
        usedAt: null,
        failedAttempts: {
          lt: 5,
        },
      },
      data: {
        failedAttempts: {
          increment: 1,
        },
      },
    });
  });

  it('rejects an expired code without consuming it', async () => {
    const { code } = await createStoredChallenge({
      expiresAt: new Date(Date.now() - 1_000),
    });

    await expect(
      service.verifyCode(
        'user-1',
        'challenge-1',
        TwoFactorPurpose.ENABLE,
        code,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.twoFactorChallenge.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a code that has already been used', async () => {
    const { code } = await createStoredChallenge({
      usedAt: new Date(),
    });

    await expect(
      service.verifyCode(
        'user-1',
        'challenge-1',
        TwoFactorPurpose.ENABLE,
        code,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.twoFactorChallenge.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a challenge after five failed attempts', async () => {
    const { code } = await createStoredChallenge({
      failedAttempts: 5,
    });

    await expect(
      service.verifyCode(
        'user-1',
        'challenge-1',
        TwoFactorPurpose.ENABLE,
        code,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.twoFactorChallenge.updateMany).not.toHaveBeenCalled();
  });

  it('rejects when another request consumes the code first', async () => {
    const { code } = await createStoredChallenge();

    prisma.twoFactorChallenge.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.verifyCode(
        'user-1',
        'challenge-1',
        TwoFactorPurpose.ENABLE,
        code,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('verifies a login challenge and returns its user id', async () => {
    const { code, challenge } = await createStoredChallenge({
      purpose: TwoFactorPurpose.LOGIN,
    });

    prisma.twoFactorChallenge.findUnique
      .mockResolvedValueOnce({
        userId: challenge.userId,
        purpose: TwoFactorPurpose.LOGIN,
      })
      .mockResolvedValueOnce(challenge);
    prisma.twoFactorChallenge.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.verifyLoginCode('challenge-1', code)).resolves.toBe(
      'user-1',
    );
  });

  it('does not accept an enable challenge for login', async () => {
    prisma.twoFactorChallenge.findUnique.mockResolvedValue({
      userId: 'user-1',
      purpose: TwoFactorPurpose.ENABLE,
    });

    await expect(
      service.verifyLoginCode('challenge-1', '123456'),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.twoFactorChallenge.updateMany).not.toHaveBeenCalled();
  });
});
