import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { OAuthProvider } from './oauth-provider.enum';
import { OAuthProfile } from './oauth-profile.interface';

interface OAuthProviderConfig {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  authorizationUrl: string;
  tokenUrl: string;
  profileUrl: string;
  scopes: string[];
}

@Injectable()
export class OAuthService {
  constructor(private readonly configService: ConfigService) {}

  createAuthorizationRequest(provider: OAuthProvider): {
    state: string;
    authorizationUrl: string;
  } {
    const state = randomBytes(32).toString('base64url');
    const config = this.getProviderConfig(provider);
    const url = new URL(config.authorizationUrl);

    url.searchParams.set('client_id', config.clientId);
    url.searchParams.set('redirect_uri', config.callbackUrl);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('state', state);
    url.searchParams.set('scope', config.scopes.join(' '));

    if (provider === OAuthProvider.GOOGLE) {
      url.searchParams.set('prompt', 'select_account');
    }
    return {
      state,
      authorizationUrl: url.toString(),
    };
  }

  private getProviderConfig(provider: OAuthProvider): OAuthProviderConfig {
    switch (provider) {
      case OAuthProvider.GOOGLE:
        return {
          clientId: this.configService.getOrThrow<string>(
            'GOOGLE_OAUTH_CLIENT_ID',
          ),
          clientSecret: this.configService.getOrThrow<string>(
            'GOOGLE_OAUTH_CLIENT_SECRET',
          ),
          callbackUrl: this.configService.getOrThrow<string>(
            'GOOGLE_OAUTH_CALLBACK_URL',
          ),
          profileUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
          authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
          tokenUrl: 'https://oauth2.googleapis.com/token',
          scopes: ['openid', 'email', 'profile'],
        };
      case OAuthProvider.FORTY_TWO:
        return {
          clientId: this.configService.getOrThrow<string>(
            'FORTYTWO_OAUTH_CLIENT_ID',
          ),
          clientSecret: this.configService.getOrThrow<string>(
            'FORTYTWO_OAUTH_CLIENT_SECRET',
          ),
          callbackUrl: this.configService.getOrThrow<string>(
            'FORTYTWO_OAUTH_CALLBACK_URL',
          ),
          profileUrl: 'https://api.intra.42.fr/v2/me',
          authorizationUrl: 'https://api.intra.42.fr/oauth/authorize',
          tokenUrl: 'https://api.intra.42.fr/oauth/token',
          scopes: ['public'],
        };
      default:
        throw new BadRequestException('Unsupported OAuth provider');
    }
  }
  validateState(expectedState: unknown, receivedState: unknown): void {
    if (
      typeof expectedState !== 'string' ||
      typeof receivedState !== 'string'
    ) {
      throw new UnauthorizedException('Invalid OAuth state');
    }

    const expectedBuffer = Buffer.from(expectedState);

    const receivedBuffer = Buffer.from(receivedState);

    if (
      expectedBuffer.length !== receivedBuffer.length ||
      !timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      throw new UnauthorizedException('Invalid OAuth state');
    }
  }
  private async exchangeCodeForAccessToken(
    provider: OAuthProvider,
    code: string,
  ): Promise<string> {
    if (!code.trim()) {
      throw new BadRequestException('OAuth authorization code is required');
    }

    const config = this.getProviderConfig(provider);

    const body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.callbackUrl,
      grant_type: 'authorization_code',
    });

    let response: globalThis.Response;

    try {
      response = await fetch(config.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });
    } catch {
      throw new BadGatewayException('OAuth provider is unavailable');
    }

    if (!response.ok) {
      throw new UnauthorizedException(
        'OAuth authorization code exchange failed',
      );
    }

    const payload = (await response.json()) as {
      access_token?: unknown;
    };

    if (typeof payload.access_token !== 'string' || !payload.access_token) {
      throw new UnauthorizedException(
        'OAuth provider returned an invalid access token',
      );
    }
    return payload.access_token;
  }
  private readString(value: unknown): string | null {
    if (typeof value !== 'string' || !value.trim()) {
      return null;
    }

    return value.trim();
  }
  private mapGoogleProfile(payload: unknown): OAuthProfile {
    if (!payload || typeof payload !== 'object') {
      throw new UnauthorizedException('Google returned an invalid profile');
    }

    const data = payload as Record<string, unknown>;

    const providerAccountId = this.readString(data.sub);

    const email = this.readString(data.email)?.toLowerCase();

    if (!providerAccountId || !email || data.email_verified !== true) {
      throw new UnauthorizedException(
        'Google account information is incomplete',
      );
    }

    return {
      provider: OAuthProvider.GOOGLE,
      providerAccountId,
      email,
      fullName: this.readString(data.name) ?? email.split('@')[0],
      avatarUrl: this.readString(data.picture),
    };
  }

  private mapFortyTwoProfile(payload: unknown): OAuthProfile {
    if (!payload || typeof payload !== 'object') {
      throw new UnauthorizedException('42 returned an invalid profile');
    }

    const data = payload as Record<string, unknown>;

    const rawId = data.id;

    const providerAccountId =
      typeof rawId === 'number' || typeof rawId === 'string'
        ? String(rawId)
        : null;

    const email = this.readString(data.email)?.toLowerCase();

    const image =
      data.image && typeof data.image === 'object'
        ? (data.image as Record<string, unknown>)
        : null;

    if (!providerAccountId || !email) {
      throw new UnauthorizedException('42 account information is incomplete');
    }

    return {
      provider: OAuthProvider.FORTY_TWO,
      providerAccountId,
      email,
      fullName:
        this.readString(data.displayname) ??
        this.readString(data.login) ??
        email.split('@')[0],
      avatarUrl:
        this.readString(image?.link) ?? this.readString(data.image_url),
    };
  }
  async getProfileFromAuthorizationCode(
    provider: OAuthProvider,
    code: string,
  ): Promise<OAuthProfile> {
    const accessToken = await this.exchangeCodeForAccessToken(provider, code);

    const config = this.getProviderConfig(provider);

    let response: globalThis.Response;

    try {
      response = await fetch(config.profileUrl, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
    } catch {
      throw new BadGatewayException('OAuth provider is unavailable');
    }

    if (!response.ok) {
      throw new UnauthorizedException('Unable to retrieve OAuth profile');
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch {
      throw new BadGatewayException(
        'OAuth provider returned an invalid response',
      );
    }

    switch (provider) {
      case OAuthProvider.GOOGLE:
        return this.mapGoogleProfile(payload);

      case OAuthProvider.FORTY_TWO:
        return this.mapFortyTwoProfile(payload);

      default:
        throw new BadRequestException('Unsupported OAuth provider');
    }
  }
}
