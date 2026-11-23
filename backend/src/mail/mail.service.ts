import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

const verificationCopy = {
  en: {
    subject: 'Your Sehaty verification code',
    introduction: 'Your Sehaty verification code is:',
    expiry: 'This code expires in 5 minutes.',
    unsolicited: 'If you did not request this code, you can ignore this email.',
  },
  fr: {
    subject: 'Votre code de vérification Sehaty',
    introduction: 'Votre code de vérification Sehaty est :',
    expiry: 'Ce code expire dans 5 minutes.',
    unsolicited: "Si vous n'avez pas demandé ce code, ignorez ce message.",
  },
  ar: {
    subject: 'رمز التحقق لحسابك في صحتي',
    introduction: 'رمز التحقق الخاص بك هو:',
    expiry: 'تنتهي صلاحية هذا الرمز بعد 5 دقائق.',
    unsolicited: 'إذا لم تطلب هذا الرمز، يمكنك تجاهل هذه الرسالة.',
  },
} as const;

@Injectable()
export class MailService {
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(private readonly configService: ConfigService) {
    const port = Number(this.configService.getOrThrow<string>('SMTP_PORT'));

    if (!Number.isInteger(port)) {
      throw new Error('SMTP_PORT must be a valid number');
    }

    const user = this.configService.get<string>('SMTP_USER');

    const password = this.configService.get<string>('SMTP_PASSWORD');

    this.transporter = nodemailer.createTransport({
      host: this.configService.getOrThrow<string>('SMTP_HOST'),
      port,
      secure: this.configService.get<string>('SMTP_SECURE') === 'true',
      ...(user && password
        ? {
            auth: {
              user,
              pass: password,
            },
          }
        : {}),
    });

    this.from = this.configService.getOrThrow<string>('SMTP_FROM');
  }

  async sendTwoFactorCode(
    email: string,
    code: string,
    locale?: string | null,
  ): Promise<void> {
    const language = locale?.trim().toLowerCase().split('-')[0];
    const supportedLanguage =
      language === 'fr' || language === 'ar' ? language : 'en';
    const copy = verificationCopy[supportedLanguage];
    const direction = supportedLanguage === 'ar' ? 'rtl' : 'ltr';

    await this.transporter.sendMail({
      from: this.from,
      to: email,
      subject: copy.subject,
      text: [copy.introduction, code, '', copy.expiry, copy.unsolicited].join(
        '\n',
      ),
      html: `<div lang="${supportedLanguage}" dir="${direction}" style="font-family:Arial,sans-serif;text-align:${direction === 'rtl' ? 'right' : 'left'}">
        <p>${copy.introduction}</p>
        <p dir="ltr" style="unicode-bidi:isolate">${code}</p>
        <p>${copy.expiry}</p>
        <p>${copy.unsolicited}</p>
      </div>`,
    });
  }
}
