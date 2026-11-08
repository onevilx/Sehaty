import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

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

  async sendTwoFactorCode(email: string, code: string): Promise<void> {
    await this.transporter.sendMail({
      from: this.from,
      to: email,
      subject: 'Your Sehaty verification code',
      text: [
        `Your Sehaty verification code is: ${code}`,
        '',
        'This code expires in 5 minutes.',
        'If you did not request this code, you can ignore this email.',
      ].join('\n'),
    });
  }
}
