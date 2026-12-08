import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import type { JwtDuration } from './types/jwt-duration.type';
import { MailModule } from '../mail/mail.module';
import { TwoFactorService } from './two-factor.service';
import { OAuthService } from './oauth/oauth.service';
import { PermissionsGuard } from './guards/permissions.guard';
import { PermissionsService } from './permissions.service';
import { PasswordResetService } from './password-reset.service';

@Module({
  imports: [
    ConfigModule,
    MailModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const expiresIn =
          configService.get<JwtDuration>('JWT_EXPIRES_IN') ?? '15m';

        return {
          secret: configService.getOrThrow<string>('JWT_SECRET'),
          signOptions: {
            expiresIn,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtAuthGuard,
    RolesGuard,
    PermissionsService,
    PermissionsGuard,
    TwoFactorService,
    PasswordResetService,
    OAuthService,
  ],
  exports: [
    JwtModule,
    JwtAuthGuard,
    RolesGuard,
    PermissionsService,
    PermissionsGuard,
  ],
})
export class AuthModule {}
