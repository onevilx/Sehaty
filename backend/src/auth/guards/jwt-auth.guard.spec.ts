jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));

import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../../prisma/prisma.service';
import type { JwtPayload } from '../interfaces/jwt-payload.interface';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

describe('JwtAuthGuard current-role verification', () => {
  const jwtService = { verifyAsync: jest.fn() };
  const prisma = { user: { findUnique: jest.fn() } };
  let guard: JwtAuthGuard;
  let rolesGuard: RolesGuard;
  let req: { headers: { authorization?: string }; user?: JwtPayload };

  const context = (): ExecutionContext =>
    ({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({ getRequest: () => req }),
    }) as unknown as ExecutionContext;

  const account = (roles: string[]) => ({
    id: 'user-1',
    email: 'current@example.test',
    userRoles: roles.map((name) => ({ role: { name } })),
  });

  beforeEach(() => {
    jest.resetAllMocks();
    req = { headers: { authorization: 'Bearer existing-token' } };
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      email: 'old@example.test',
      roles: ['admin'],
    });
    prisma.user.findUnique.mockResolvedValue(account(['admin']));
    guard = new JwtAuthGuard(
      jwtService as unknown as JwtService,
      prisma as unknown as PrismaService,
    );
    rolesGuard = new RolesGuard({
      getAllAndOverride: jest.fn().mockReturnValue(['admin']),
    } as unknown as Reflector);
  });

  it.each([undefined, 'Basic credentials', 'Bearer'])(
    'rejects missing or unsupported authorization %s before reading the database',
    async (authorization) => {
      req.headers.authorization = authorization;
      await expect(guard.canActivate(context())).rejects.toThrow(
        UnauthorizedException,
      );
      expect(jwtService.verifyAsync).not.toHaveBeenCalled();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    },
  );

  it('rejects failed JWT verification before reading the database', async () => {
    jwtService.verifyAsync.mockRejectedValue(
      new Error('Invalid or expired JWT'),
    );
    await expect(guard.canActivate(context())).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { sub: '', email: 'user@example.test', roles: ['admin'] },
    { sub: 'user-1', email: 'user@example.test', roles: 'admin' },
  ])('rejects malformed verified payload %j', async (payload) => {
    jwtService.verifyAsync.mockResolvedValue(payload);
    await expect(guard.canActivate(context())).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects a valid token when its account no longer exists', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(guard.canActivate(context())).rejects.toThrow(
      UnauthorizedException,
    );
    expect(req.user).toBeUndefined();
  });

  it('denies the admin role when the database says patient despite admin JWT claims', async () => {
    prisma.user.findUnique.mockResolvedValue(account(['patient']));
    const ctx = context();
    await guard.canActivate(ctx);
    expect(req.user?.roles).toEqual(['patient']);
    expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('uses current account details and allows a current admin', async () => {
    const ctx = context();
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(jwtService.verifyAsync).toHaveBeenCalledWith('existing-token');
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'user-1' } }),
    );
    expect(req.user).toMatchObject({
      sub: 'user-1',
      email: 'current@example.test',
      roles: ['admin'],
    });
    expect(rolesGuard.canActivate(ctx)).toBe(true);
  });

  it('reloads database roles on the next request using the same token', async () => {
    await guard.canActivate(context());
    expect(rolesGuard.canActivate(context())).toBe(true);
    prisma.user.findUnique.mockResolvedValue(account(['patient']));
    req = { headers: { authorization: 'Bearer existing-token' } };
    await guard.canActivate(context());
    expect(prisma.user.findUnique).toHaveBeenCalledTimes(2);
    expect(() => rolesGuard.canActivate(context())).toThrow(ForbiddenException);
    expect(jwtService.verifyAsync.mock.calls).toEqual([
      ['existing-token'],
      ['existing-token'],
    ]);
  });

  it('propagates database failures without allowing access or misreporting an invalid token', async () => {
    const failure = new Error('Database unavailable');
    prisma.user.findUnique.mockRejectedValue(failure);
    await expect(guard.canActivate(context())).rejects.toBe(failure);
    expect(req.user).toBeUndefined();
  });
});
