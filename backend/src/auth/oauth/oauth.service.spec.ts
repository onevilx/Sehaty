import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuthProvider } from './oauth-provider.enum';
import { OAuthService } from './oauth.service';

describe('OAuthService', () => {
  let service: OAuthService;
  let fetchMock: jest.Mock;
  const originalFetch = global.fetch;

  const configuration: Record<string, string> = {
    GOOGLE_OAUTH_CLIENT_ID: 'google-client-id',
    GOOGLE_OAUTH_CLIENT_SECRET: 'google-client-secret',
    GOOGLE_OAUTH_CALLBACK_URL:
      'https://localhost/api/auth/oauth/google/callback',
    FORTYTWO_OAUTH_CLIENT_ID: '42-client-id',
    FORTYTWO_OAUTH_CLIENT_SECRET: '42-client-secret',
    FORTYTWO_OAUTH_CALLBACK_URL:
      'https://localhost/api/auth/oauth/42/callback',
  };

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;

    const configService = {
      getOrThrow: jest.fn((key: string) => {
        const value = configuration[key];

        if (!value) {
          throw new Error(`Missing configuration: ${key}`);
        }

        return value;
      }),
    };

    service = new OAuthService(
      configService as unknown as ConfigService,
    );
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  function response(payload: unknown, ok = true): Response {
    return {
      ok,
      json: jest.fn().mockResolvedValue(payload),
    } as unknown as Response;
  }

  it('creates a secure Google authorization request', () => {
    const result = service.createAuthorizationRequest(OAuthProvider.GOOGLE);
    const authorizationUrl = new URL(result.authorizationUrl);

    expect(authorizationUrl.origin).toBe('https://accounts.google.com');
    expect(authorizationUrl.searchParams.get('client_id')).toBe(
      'google-client-id',
    );
    expect(authorizationUrl.searchParams.get('redirect_uri')).toBe(
      configuration.GOOGLE_OAUTH_CALLBACK_URL,
    );
    expect(authorizationUrl.searchParams.get('state')).toBe(result.state);
    expect(authorizationUrl.searchParams.get('scope')).toBe(
      'openid email profile',
    );
    expect(result.state).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('creates a 42 authorization request', () => {
    const result = service.createAuthorizationRequest(
      OAuthProvider.FORTY_TWO,
    );
    const authorizationUrl = new URL(result.authorizationUrl);

    expect(authorizationUrl.origin).toBe('https://api.intra.42.fr');
    expect(authorizationUrl.pathname).toBe('/oauth/authorize');
    expect(authorizationUrl.searchParams.get('scope')).toBe('public');
  });

  it('accepts only the original OAuth state', () => {
    expect(() =>
      service.validateState('secure-state', 'secure-state'),
    ).not.toThrow();

    expect(() =>
      service.validateState('expected-state', 'forged-state'),
    ).toThrow(UnauthorizedException);
  });

  it('exchanges a Google code and normalizes its profile', async () => {
    fetchMock
      .mockResolvedValueOnce(response({ access_token: 'google-token' }))
      .mockResolvedValueOnce(
        response({
          sub: 'google-user-1',
          email: 'PATIENT@EXAMPLE.COM',
          email_verified: true,
          name: 'Google Patient',
          picture: 'https://example.com/google.jpg',
        }),
      );

    await expect(
      service.getProfileFromAuthorizationCode(
        OAuthProvider.GOOGLE,
        'google-code',
      ),
    ).resolves.toEqual({
      provider: OAuthProvider.GOOGLE,
      providerAccountId: 'google-user-1',
      email: 'patient@example.com',
      fullName: 'Google Patient',
      avatarUrl: 'https://example.com/google.jpg',
    });

    const tokenRequest = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(tokenRequest[0]).toBe('https://oauth2.googleapis.com/token');
    expect(tokenRequest[1].method).toBe('POST');
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://openidconnect.googleapis.com/v1/userinfo',
    );
  });

  it('exchanges a 42 code and normalizes its profile', async () => {
    fetchMock
      .mockResolvedValueOnce(response({ access_token: '42-token' }))
      .mockResolvedValueOnce(
        response({
          id: 42,
          email: 'STUDENT@STUDENT.42.FR',
          displayname: '42 Student',
          login: 'student',
          image: {
            link: 'https://example.com/42.jpg',
          },
        }),
      );

    await expect(
      service.getProfileFromAuthorizationCode(
        OAuthProvider.FORTY_TWO,
        '42-code',
      ),
    ).resolves.toEqual({
      provider: OAuthProvider.FORTY_TWO,
      providerAccountId: '42',
      email: 'student@student.42.fr',
      fullName: '42 Student',
      avatarUrl: 'https://example.com/42.jpg',
    });
  });

  it('rejects a Google profile with an unverified email', async () => {
    fetchMock
      .mockResolvedValueOnce(response({ access_token: 'google-token' }))
      .mockResolvedValueOnce(
        response({
          sub: 'google-user-1',
          email: 'patient@example.com',
          email_verified: false,
          name: 'Google Patient',
        }),
      );

    await expect(
      service.getProfileFromAuthorizationCode(
        OAuthProvider.GOOGLE,
        'google-code',
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
