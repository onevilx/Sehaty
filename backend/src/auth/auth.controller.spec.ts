import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import type { OAuthService } from './oauth/oauth.service';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import type { VerifyTwoFactorCodeDto } from './dto/verify-two-factor-code.dto';

jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

describe('AuthController refresh cookies', () => {
  const expiresAt = new Date('2030-01-01T00:00:00.000Z');

  const authResult = {
    requiresTwoFactor: false as const,
    publicResponse: {
      user: {
        id: 'user-1',
        email: 'patient@sehaty.test',
        full_name: 'Test Patient',
        avatar_url: null,
        locale: 'en',
        twofa_enabled: false,
        roles: ['patient'],
        created_at: new Date('2026-01-01T00:00:00.000Z'),
      },
      access_token: 'access-token',
    },
    refreshToken: 'raw-refresh-token',
    expiresAt,
  };

  let controller: AuthController;
  let authService: {
    register: jest.Mock;
    login: jest.Mock;
    refreshAccessToken: jest.Mock;
    logout: jest.Mock;
    verifyTwoFactorLogin: jest.Mock;
  };
  let response: Response;

  beforeEach(() => {
    authService = {
      register: jest.fn(),
      login: jest.fn(),
      refreshAccessToken: jest.fn(),
      logout: jest.fn(),
      verifyTwoFactorLogin: jest.fn(),
    };

    const configService = {
      get: jest.fn().mockReturnValue('development'),
    };

    controller = new AuthController(
      authService as unknown as AuthService,
      configService as unknown as ConfigService,
      {} as OAuthService,
    );

    response = {
      cookie: jest.fn(),
      clearCookie: jest.fn(),
    } as unknown as Response;
  });

  it.each([
    ['register', {} as RegisterDto],
    ['login', {} as LoginDto],
  ] as const)(
    'sets the refresh cookie after %s without exposing it',
    async (method, dto) => {
      authService[method].mockResolvedValue(authResult);

      const result = await controller[method](dto as never, response);

      expect(response.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'raw-refresh-token',
        {
          httpOnly: true,
          secure: false,
          sameSite: 'lax',
          path: '/auth',
          expires: expiresAt,
        },
      );
      expect(result).toBe(authResult.publicResponse);
      expect(result).not.toHaveProperty('refreshToken');
    },
  );

  it('replaces the refresh cookie after rotation', async () => {
    authService.refreshAccessToken.mockResolvedValue({
      publicResponse: { access_token: 'new-access-token' },
      refreshToken: 'rotated-refresh-token',
      expiresAt,
    });

    const request = {
      cookies: { refresh_token: 'old-refresh-token' },
    } as unknown as Request;

    const result = await controller.refresh(request, response);

    expect(authService.refreshAccessToken).toHaveBeenCalledWith(
      'old-refresh-token',
    );
    expect(response.cookie).toHaveBeenCalledWith(
      'refresh_token',
      'rotated-refresh-token',
      expect.objectContaining({ path: '/auth', httpOnly: true }),
    );
    expect(result).toEqual({ access_token: 'new-access-token' });
  });

  it('withholds the refresh cookie while a two-factor login challenge is pending', async () => {
    const pendingResult = {
      requiresTwoFactor: true as const,
      publicResponse: {
        twofa_required: true,
        challenge_id: 'challenge-1',
        expires_at: expiresAt,
      },
    };

    authService.login.mockResolvedValue(pendingResult);

    const result = await controller.login({} as LoginDto, response);

    expect(result).toBe(pendingResult.publicResponse);
    expect(response.clearCookie).toHaveBeenCalledWith('refresh_token', {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/auth',
    });
    expect(response.cookie).not.toHaveBeenCalled();
  });

  it('sets the refresh cookie only after a two-factor login code succeeds', async () => {
    authService.verifyTwoFactorLogin.mockResolvedValue(authResult);

    const dto = {
      challenge_id: 'challenge-1',
      code: '123456',
    } as VerifyTwoFactorCodeDto;

    const result = await controller.verifyTwoFactorLogin(dto, response);

    expect(authService.verifyTwoFactorLogin).toHaveBeenCalledWith(dto);
    expect(response.cookie).toHaveBeenCalledWith(
      'refresh_token',
      'raw-refresh-token',
      {
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        path: '/auth',
        expires: expiresAt,
      },
    );
    expect(result).toBe(authResult.publicResponse);
  });

  it('revokes the session and clears the cookie during logout', async () => {
    const request = {
      cookies: { refresh_token: 'refresh-token' },
    } as unknown as Request;

    await controller.logout(request, response);

    expect(authService.logout).toHaveBeenCalledWith('refresh-token');
    expect(response.clearCookie).toHaveBeenCalledWith('refresh_token', {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/auth',
    });
  });
});
