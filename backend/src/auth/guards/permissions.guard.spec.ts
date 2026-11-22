import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequirePermissions } from '../decorators/permissions.decorator';
import type { JwtPayload } from '../interfaces/jwt-payload.interface';
import type { PermissionsService } from '../permissions.service';
import { PermissionsGuard } from './permissions.guard';

@RequirePermissions({ action: 'read', resource: 'profile' })
class ProtectedController {
  inherit() {}

  @RequirePermissions(
    { action: 'update', resource: 'user' },
    { action: 'update', resource: 'role' },
  )
  changeRoles() {}
}

class UnrestrictedController {
  list() {}
}

describe('PermissionsGuard metadata enforcement', () => {
  const permissions = { assertAll: jest.fn() };
  let guard: PermissionsGuard;
  const user: JwtPayload = {
    sub: 'verified-user',
    email: 'user@example.test',
    roles: ['admin'],
  };

  function context(
    handler: Function,
    controller: Function,
    actor: JwtPayload | undefined = user,
  ): ExecutionContext {
    return {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({
        getRequest: () => ({ user: actor, body: { userId: 'spoofed-user' } }),
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    jest.resetAllMocks();
    permissions.assertAll.mockResolvedValue(undefined);
    guard = new PermissionsGuard(
      new Reflector(),
      permissions as unknown as PermissionsService,
    );
  });

  it('leaves endpoints without permission metadata unchanged', async () => {
    await expect(
      guard.canActivate(
        context(UnrestrictedController.prototype.list, UnrestrictedController),
      ),
    ).resolves.toBe(true);
    expect(permissions.assertAll).not.toHaveBeenCalled();
  });

  it('uses class-level requirements and the authenticated identity', async () => {
    await expect(
      guard.canActivate(
        context(ProtectedController.prototype.inherit, ProtectedController),
      ),
    ).resolves.toBe(true);
    expect(permissions.assertAll).toHaveBeenCalledWith('verified-user', [
      { action: 'read', resource: 'profile' },
    ]);
  });

  it('uses all method-level requirements in place of class-level defaults', async () => {
    await guard.canActivate(
      context(ProtectedController.prototype.changeRoles, ProtectedController),
    );
    expect(permissions.assertAll).toHaveBeenCalledWith('verified-user', [
      { action: 'update', resource: 'user' },
      { action: 'update', resource: 'role' },
    ]);
  });

  it('rejects unauthenticated callers before checking grants', async () => {
    const ctx = {
      getHandler: () => ProtectedController.prototype.changeRoles,
      getClass: () => ProtectedController,
      switchToHttp: () => ({ getRequest: () => ({}) }),
    } as unknown as ExecutionContext;
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    expect(permissions.assertAll).not.toHaveBeenCalled();
  });

  it('propagates a denied permission instead of allowing the request', async () => {
    permissions.assertAll.mockRejectedValue(
      new ForbiddenException('Missing grant'),
    );
    await expect(
      guard.canActivate(
        context(ProtectedController.prototype.changeRoles, ProtectedController),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('does not allow access when permission lookup fails', async () => {
    const failure = new Error('Database unavailable');
    permissions.assertAll.mockRejectedValue(failure);
    await expect(
      guard.canActivate(
        context(ProtectedController.prototype.inherit, ProtectedController),
      ),
    ).rejects.toBe(failure);
  });
});
