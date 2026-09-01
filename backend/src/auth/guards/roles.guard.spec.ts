import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtPayload } from '../interfaces/jwt-payload.interface';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let reflector: {
    getAllAndOverride: jest.Mock;
  };

  let guard: RolesGuard;

  const createContext = (user?: JwtPayload): ExecutionContext =>
    ({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue({ user }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn(),
    };

    guard = new RolesGuard(reflector as unknown as Reflector);
  });

  it('allows an endpoint without role requirements', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);

    expect(guard.canActivate(createContext())).toBe(true);
  });

  it('rejects a request without an authenticated user', () => {
    reflector.getAllAndOverride.mockReturnValue(['admin']);

    expect(() => guard.canActivate(createContext())).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a patient from an admin endpoint', () => {
    reflector.getAllAndOverride.mockReturnValue(['admin']);

    const patient: JwtPayload = {
      sub: 'patient-id',
      email: 'patient@example.com',
      roles: ['patient'],
    };

    expect(() => guard.canActivate(createContext(patient))).toThrow(
      ForbiddenException,
    );
  });

  it('allows an admin into an admin endpoint', () => {
    reflector.getAllAndOverride.mockReturnValue(['admin']);

    const admin: JwtPayload = {
      sub: 'admin-id',
      email: 'admin@example.com',
      roles: ['admin'],
    };

    expect(guard.canActivate(createContext(admin))).toBe(true);
  });
});
