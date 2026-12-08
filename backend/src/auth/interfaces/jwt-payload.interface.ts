export interface JwtPayload {
  sub: string;
  email: string;
  roles: string[];
  authVersion?: number;
  iat?: number;
  exp?: number;
}
