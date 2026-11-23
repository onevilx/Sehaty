import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import { MailService } from './mail.service';

describe('MailService verification email localization', () => {
  const sendMail = jest.fn();
  const settings: Record<string, string> = {
    SMTP_PORT: '1025',
    SMTP_HOST: 'mailpit',
    SMTP_FROM: 'sehaty@example.test',
  };
  let service: MailService;

  beforeEach(() => {
    sendMail.mockReset().mockResolvedValue({ messageId: 'test-message' });
    jest.spyOn(nodemailer, 'createTransport').mockReturnValue({
      sendMail,
    } as unknown as Transporter);
    service = new MailService({
      getOrThrow: (key: string) => settings[key],
      get: () => undefined,
    } as unknown as ConfigService);
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['en', 'Your Sehaty verification code', 'This code expires in 5 minutes.'],
    [
      'fr',
      'Votre code de vérification Sehaty',
      'Ce code expire dans 5 minutes.',
    ],
    ['ar', 'رمز التحقق لحسابك في صحتي', 'تنتهي صلاحية هذا الرمز بعد 5 دقائق.'],
  ])(
    'sends translated subject/body for %s with the exact code',
    async (locale, subject, expiry) => {
      await service.sendTwoFactorCode('patient@example.test', '004201', locale);

      const message = sendMail.mock.calls[0][0];
      expect(message.to).toBe('patient@example.test');
      expect(message.subject).toBe(subject);
      expect(message.text).toContain(expiry);
      expect(message.text.match(/\b\d{6}\b/g)).toEqual(['004201']);
      expect(message.html).toContain(
        `lang="${locale}" dir="${locale === 'ar' ? 'rtl' : 'ltr'}"`,
      );
      expect(message.html).toContain(
        '<p dir="ltr" style="unicode-bidi:isolate">004201</p>',
      );
    },
  );

  it.each([undefined, null, '', 'unknown', 'de'])(
    'falls back to English for locale %s',
    async (locale) => {
      await service.sendTwoFactorCode('patient@example.test', '004201', locale);
      expect(sendMail.mock.calls[0][0].subject).toBe(
        'Your Sehaty verification code',
      );
      expect(sendMail.mock.calls[0][0].html).toContain('lang="en" dir="ltr"');
    },
  );

  it.each([
    ['fr-FR', 'fr'],
    ['AR-ma', 'ar'],
    ['en-GB', 'en'],
  ])('normalizes %s to %s', async (locale, language) => {
    await service.sendTwoFactorCode('patient@example.test', '004201', locale);
    expect(sendMail.mock.calls[0][0].html).toContain(`lang="${language}"`);
  });
});
