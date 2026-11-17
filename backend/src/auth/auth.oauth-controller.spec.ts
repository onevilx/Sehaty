import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OAuthProvider } from './oauth/oauth-provider.enum';
import { OAuthService } from './oauth/oauth.service';

jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

describe('AuthController OAuth flow', () => {
  const authService = {
    loginWithOAuth: jest.fn(),
  };

  const oauthService = {
    createAuthorizationRequest: jest.fn(),
    validateState: jest.fn(),
    getProfileFromAuthorizationCode: jest.fn(),
  };

  const configService = {
    get: jest.fn((key: string) =>
      key === 'NODE_ENV' ? 'production' : undefined,
    ),
    getOrThrow: jest.fn((key: string) => {
      if (key === 'FRONTEND_URL') {
        return 'https://localhost';
      }

      throw new Error(`Unexpected configuration key: ${key}`);
    }),
  };

  const response = {
    cookie: jest.fn(),
    clearCookie: jest.fn(),
    redirect: jest.fn(),
  };

  let controller: AuthController;

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new AuthController(
      authService as unknown as AuthService,
      configService as unknown as ConfigService,
      oauthService as unknown as OAuthService,
    );
  });

  it('stores state in an HttpOnly cookie and redirects to Google', () => {
    oauthService.createAuthorizationRequest.mockReturnValue({
      state: 'secure-state',
      authorizationUrl: 'https://accounts.google.com/oauth',
    });

    controller.startOAuth(
      OAuthProvider.GOOGLE,
      response as unknown as Response,
    );

    expect(response.cookie).toHaveBeenCalledWith(
      'oauth_state_google',
      'secure-state',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/auth/oauth/google/callback',
      }),
    );
    expect(response.redirect).toHaveBeenCalledWith(
      302,
      'https://accounts.google.com/oauth',
    );
  });

  it('completes OAuth, sets the refresh cookie, and redirects', async () => {
    const profile = {
      provider: OAuthProvider.GOOGLE,
      providerAccountId: 'google-user-1',
      email: 'patient@example.com',
      fullName: 'OAuth Patient',
      avatarUrl: null,
    };

    oauthService.getProfileFromAuthorizationCode.mockResolvedValue(profile);
    authService.loginWithOAuth.mockResolvedValue({
      refreshToken: 'refresh-token',
      expiresAt: new Date('2026-01-08T00:00:00.000Z'),
      publicResponse: {
        user: { roles: ['patient'] },
      },
    });

    await controller.completeOAuth(
      OAuthProvider.GOOGLE,
      'authorization-code',
      'secure-state',
      undefined,
      {
        cookies: {
          oauth_state_google: 'secure-state',
        },
      } as unknown as Request,
      response as unknown as Response,
    );

    expect(response.clearCookie).toHaveBeenCalledWith(
      'oauth_state_google',
      expect.objectContaining({
        path: '/auth/oauth/google/callback',
      }),
    );
    expect(oauthService.validateState).toHaveBeenCalledWith(
      'secure-state',
      'secure-state',
    );
    expect(authService.loginWithOAuth).toHaveBeenCalledWith(profile);
    expect(response.cookie).toHaveBeenCalledWith(
      'refresh_token',
      'refresh-token',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        path: '/auth',
      }),
    );
    expect(response.redirect).toHaveBeenCalledWith(
      302,
      'https://localhost/dashboard',
    );
  });

  it.each([
    [['admin'], '/admin'],
    [['receptionist'], '/reception'],
    [['doctor'], '/doctor'],
  ])('redirects the %s OAuth role to %s', async (roles, path) => {
    const profile = {
      provider: OAuthProvider.FORTY_TWO,
      providerAccountId: 'forty-two-user-1',
      email: 'staff@example.com',
      fullName: 'OAuth Staff',
      avatarUrl: null,
    };

    oauthService.getProfileFromAuthorizationCode.mockResolvedValue(profile);
    authService.loginWithOAuth.mockResolvedValue({
      refreshToken: 'refresh-token',
      expiresAt: new Date('2026-01-08T00:00:00.000Z'),
      publicResponse: {
        user: { roles },
      },
    });

    await controller.completeOAuth(
      OAuthProvider.FORTY_TWO,
      'authorization-code',
      'secure-state',
      undefined,
      {
        cookies: {
          oauth_state_42: 'secure-state',
        },
      } as unknown as Request,
      response as unknown as Response,
    );

    expect(response.redirect).toHaveBeenCalledWith(
      302,
      `https://localhost${path}`,
    );
  });

  it('rejects an invalid callback without exchanging its code', async () => {
    oauthService.validateState.mockImplementation(() => {
      throw new Error('Invalid OAuth state');
    });

    await controller.completeOAuth(
      OAuthProvider.FORTY_TWO,
      'authorization-code',
      'forged-state',
      undefined,
      {
        cookies: {
          oauth_state_42: 'expected-state',
        },
      } as unknown as Request,
      response as unknown as Response,
    );

    expect(
      oauthService.getProfileFromAuthorizationCode,
    ).not.toHaveBeenCalled();
    expect(authService.loginWithOAuth).not.toHaveBeenCalled();
    expect(response.redirect).toHaveBeenCalledWith(
      302,
      'https://localhost/login?oauth_error=oauth_failed',
    );
  });
});
