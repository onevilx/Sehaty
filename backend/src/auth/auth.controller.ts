import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
  Param,
  ParseEnumPipe,
  Query,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { JwtPayload } from './interfaces/jwt-payload.interface';
import { Roles } from './decorators/roles.decorator';
import { RolesGuard } from './guards/roles.guard';
import { ConfigService } from '@nestjs/config';
import { VerifyTwoFactorCodeDto } from './dto/verify-two-factor-code.dto';
import { OAuthService } from './oauth/oauth.service';
import { OAuthProvider } from './oauth/oauth-provider.enum';
import { PasswordResetService } from './password-reset.service';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
    private readonly oauthService: OAuthService,
    private readonly passwordResetService: PasswordResetService,
  ) {}
  private setRefreshCookie(
    response: Response,
    refreshToken: string,
    expiresAt: Date,
  ): void {
    response.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: '/auth',
      expires: expiresAt,
    });
  }
  private clearRefreshCookie(response: Response): void {
    response.clearCookie('refresh_token', {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: '/auth',
    });
  }
  private setPendingOAuthCookie(
    response: Response,
    challengeId: string,
    expiresAt: Date,
  ): void {
    response.cookie('oauth_2fa_challenge', challengeId, {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: '/auth',
      expires: expiresAt,
    });
  }

  private clearPendingOAuthCookie(response: Response): void {
    response.clearCookie('oauth_2fa_challenge', {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: '/auth',
    });
  }

  private setOAuthStateCookie(
    response: Response,
    provider: OAuthProvider,
    state: string,
  ): void {
    response.cookie(`oauth_state_${provider}`, state, {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: `/auth/oauth/${provider}/callback`,
      maxAge: 10 * 60 * 1000,
    });
  }
  private clearOAuthStateCookie(
    response: Response,
    provider: OAuthProvider,
  ): void {
    response.clearCookie(`oauth_state_${provider}`, {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: `/auth/oauth/${provider}/callback`,
    });
  }
  private getFrontendUrl(path: string): string {
    const frontendUrl = this.configService.getOrThrow<string>('FRONTEND_URL');

    return new URL(path, frontendUrl).toString();
  }

  private getOAuthSuccessPath(roles: readonly string[]): string {
    if (roles.includes('admin')) return '/admin';
    if (roles.includes('receptionist')) return '/reception';
    if (roles.includes('doctor')) return '/doctor';
    return '/dashboard';
  }

  private redirectOAuthFailure(response: Response, reason: string): void {
    const loginUrl = new URL(this.getFrontendUrl('/login'));

    loginUrl.searchParams.set('oauth_error', reason);

    response.redirect(HttpStatus.FOUND, loginUrl.toString());
  }

  @Get('oauth/:provider')
  startOAuth(
    @Param('provider', new ParseEnumPipe(OAuthProvider))
    provider: OAuthProvider,
    @Res() response: Response,
  ): void {
    const { state, authorizationUrl } =
      this.oauthService.createAuthorizationRequest(provider);
    this.setOAuthStateCookie(response, provider, state);
    response.redirect(HttpStatus.FOUND, authorizationUrl);
  }
  @Get('oauth/:provider/callback')
  async completeOAuth(
    @Param('provider', new ParseEnumPipe(OAuthProvider))
    provider: OAuthProvider,

    @Query('code')
    code: unknown,

    @Query('state')
    returnedState: unknown,

    @Query('error')
    providerError: unknown,

    @Req()
    request: Request,

    @Res()
    response: Response,
  ): Promise<void> {
    const cookieName = `oauth_state_${provider}`;

    const expectedState = request.cookies?.[cookieName] as unknown;

    this.clearOAuthStateCookie(response, provider);

    try {
      this.oauthService.validateState(expectedState, returnedState);

      if (typeof providerError === 'string' && providerError) {
        this.redirectOAuthFailure(response, 'access_denied');
        return;
      }

      if (typeof code !== 'string' || !code.trim()) {
        this.redirectOAuthFailure(response, 'missing_code');
        return;
      }
      const profile = await this.oauthService.getProfileFromAuthorizationCode(
        provider,
        code,
      );
      const result = await this.authService.loginWithOAuth(profile);
      this.clearPendingOAuthCookie(response);

      if (result.requiresTwoFactor) {
        this.clearRefreshCookie(response);
        this.setPendingOAuthCookie(
          response,
          result.publicResponse.challenge_id,
          result.publicResponse.expires_at,
        );
        response.redirect(
          HttpStatus.FOUND,
          this.getFrontendUrl('/login?oauth_2fa=1'),
        );
        return;
      }

      this.setRefreshCookie(response, result.refreshToken, result.expiresAt);
      response.redirect(
        HttpStatus.FOUND,
        this.getFrontendUrl(
          this.getOAuthSuccessPath(result.publicResponse.user.roles),
        ),
      );
    } catch {
      this.redirectOAuthFailure(response, 'oauth_failed');
    }
  }

  @Get('2fa/oauth/pending')
  async getPendingOAuthTwoFactor(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');

    const challengeId: unknown = request.cookies?.oauth_2fa_challenge;
    if (typeof challengeId !== 'string' || !challengeId) {
      throw new UnauthorizedException(
        'Verification has expired. Please sign in again.',
      );
    }

    try {
      return await this.authService.getOAuthTwoFactorChallenge(challengeId);
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        this.clearPendingOAuthCookie(response);
      }
      throw error;
    }
  }

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.register(dto);

    this.setRefreshCookie(response, result.refreshToken, result.expiresAt);
    return result.publicResponse;
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(dto);

    if (result.requiresTwoFactor) {
      this.clearRefreshCookie(response);
      return result.publicResponse;
    }

    this.setRefreshCookie(response, result.refreshToken, result.expiresAt);

    return result.publicResponse;
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  forgotPassword(@Body() dto: ForgotPasswordDto): void {
    this.passwordResetService.request(dto.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    await this.passwordResetService.reset(dto.token, dto.password);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = request.cookies?.refresh_token as string | undefined;

    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }
    const result = await this.authService.refreshAccessToken(refreshToken);
    this.setRefreshCookie(response, result.refreshToken, result.expiresAt);
    return result.publicResponse;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const cookieValue = request.cookies?.refresh_token;

    const refreshToken =
      typeof cookieValue === 'string' ? cookieValue : undefined;

    await this.authService.logout(refreshToken);
    this.clearRefreshCookie(response);
  }

  @Get('permissions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('patient', 'receptionist', 'doctor', 'admin')
  getPermissions(@Req() request: Request & { user: JwtPayload }) {
    return this.authService.getPermissions(request.user.sub);
  }

  @Post('2fa/enable')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(JwtAuthGuard)
  requestTwoFactorEnable(
    @Req()
    request: Request & {
      user: JwtPayload;
    },
  ) {
    return this.authService.requestTwoFactorEnable(request.user.sub);
  }

  @Post('2fa/enable/verify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  verifyTwoFactorEnable(
    @Req()
    request: Request & {
      user: JwtPayload;
    },
    @Body() dto: VerifyTwoFactorCodeDto,
  ) {
    return this.authService.verifyTwoFactorEnable(request.user.sub, dto);
  }
  @Post('2fa/login/verify')
  @HttpCode(HttpStatus.OK)
  async verifyTwoFactorLogin(
    @Body() dto: VerifyTwoFactorCodeDto,
    @Res({ passthrough: true })
    response: Response,
  ) {
    const result = await this.authService.verifyTwoFactorLogin(dto);

    this.clearPendingOAuthCookie(response);
    this.setRefreshCookie(response, result.refreshToken, result.expiresAt);

    return result.publicResponse;
  }
  @Post('2fa/disable')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(JwtAuthGuard)
  requestTwoFactorDisable(
    @Req()
    request: Request & {
      user: JwtPayload;
    },
  ) {
    return this.authService.requestTwoFactorDisable(request.user.sub);
  }

  @Post('2fa/disable/verify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  verifyTwoFactorDisable(
    @Req()
    request: Request & {
      user: JwtPayload;
    },
    @Body() dto: VerifyTwoFactorCodeDto,
  ) {
    return this.authService.verifyTwoFactorDisable(request.user.sub, dto);
  }
}
