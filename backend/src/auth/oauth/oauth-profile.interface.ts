import { OAuthProvider } from './oauth-provider.enum';

export interface OAuthProfile {
  provider: OAuthProvider;
  providerAccountId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
}
