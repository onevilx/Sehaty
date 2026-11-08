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

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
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
