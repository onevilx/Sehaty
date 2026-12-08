export interface RefreshTokenPayload {
  sub: string;
  sid: string;
  jti: string;
  authVersion?: number;
  iat?: number;
  exp?: number;
}
