export interface RefreshTokenPayload {
  sub: string;
  sid: string;
  jti: string;
  iat?: number;
  exp?: number;
}
