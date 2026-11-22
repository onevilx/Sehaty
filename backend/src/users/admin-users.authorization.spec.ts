jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PermissionsService } from '../auth/permissions.service';
import type { RequiredPermission } from '../auth/decorators/permissions.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { AdminUsersController } from './admin-users.controller';
import { UsersService } from './users.service';

describe('AdminUsersController authorization', () => {
  let app: INestApplication;

  const usersService = {
    listUsers: jest.fn(),
    findUserById: jest.fn(),
    updateUserRoles: jest.fn(),
  };

  const jwtService = {
    verifyAsync: jest.fn(),
  };

  const prisma = { user: { findUnique: jest.fn() } };
  const adminGrants: RequiredPermission[] = [
    { action: 'read', resource: 'user' },
    { action: 'update', resource: 'user' },
    { action: 'update', resource: 'role' },
  ];
  const account = (
    id: string,
    roles: string[],
    grants: RequiredPermission[] = [],
  ) => ({
    id,
    email: `${id}@example.test`,
    userRoles: roles.map((name) => ({
      role: {
        name,
        rolePermissions: grants.map((permission) => ({ permission })),
      },
    })),
  });
  const accounts = new Map<string, ReturnType<typeof account>>();

  const userId = '57dcee08-55fb-44b4-8690-c1b79090de6c';

  beforeEach(async () => {
    jest.resetAllMocks();
    accounts.clear();
    accounts.set('admin-1', account('admin-1', ['admin'], adminGrants));
    accounts.set('patient-1', account('patient-1', ['patient']));
    prisma.user.findUnique.mockImplementation(
      async ({ where }: { where: { id: string } }) =>
        accounts.get(where.id) ?? null,
    );

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminUsersController],
      providers: [
        JwtAuthGuard,
        RolesGuard,
        PermissionsGuard,
        PermissionsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: UsersService,
          useValue: usersService,
        },
        {
          provide: JwtService,
          useValue: jwtService,
        },
      ],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
  });

  it('returns 401 when the access token is missing', async () => {
    await request(app.getHttpServer()).get('/admin/users').expect(401);

    expect(usersService.listUsers).not.toHaveBeenCalled();
  });

  it('returns 403 when a patient tries to list users', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'patient-1',
      email: 'patient@example.com',
      roles: ['patient'],
    });

    await request(app.getHttpServer())
      .get('/admin/users')
      .set('Authorization', 'Bearer patient-token')
      .expect(403);

    expect(usersService.listUsers).not.toHaveBeenCalled();
  });

  it('allows an admin to search and paginate users', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'admin-1',
      email: 'admin@example.com',
      roles: ['admin'],
    });
    usersService.listUsers.mockResolvedValue({
      items: [],
      total: 0,
      page: 2,
      pageSize: 5,
    });

    await request(app.getHttpServer())
      .get('/admin/users?q=sara&page=2&pageSize=5')
      .set('Authorization', 'Bearer admin-token')
      .expect(200)
      .expect({
        items: [],
        total: 0,
        page: 2,
        pageSize: 5,
      });

    expect(usersService.listUsers).toHaveBeenCalledWith({
      q: 'sara',
      page: 2,
      pageSize: 5,
    });
  });

  it('allows an admin to view one user', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'admin-1',
      email: 'admin@example.com',
      roles: ['admin'],
    });
    usersService.findUserById.mockResolvedValue({
      id: userId,
      email: 'sara@example.com',
    });

    await request(app.getHttpServer())
      .get(`/admin/users/${userId}`)
      .set('Authorization', 'Bearer admin-token')
      .expect(200)
      .expect({
        id: userId,
        email: 'sara@example.com',
      });

    expect(usersService.findUserById).toHaveBeenCalledWith(userId);
  });

  it('allows an admin to replace a user role set', async () => {
    const roleId = '9707b2e4-5c61-46c0-9b14-03c9a6ad507e';

    jwtService.verifyAsync.mockResolvedValue({
      sub: 'admin-1',
      email: 'admin@example.com',
      roles: ['admin'],
    });
    usersService.updateUserRoles.mockResolvedValue({
      id: userId,
      roles: ['admin'],
    });

    await request(app.getHttpServer())
      .patch(`/admin/users/${userId}/roles`)
      .set('Authorization', 'Bearer admin-token')
      .send({ role_ids: [roleId] })
      .expect(200)
      .expect({ id: userId, roles: ['admin'] });

    expect(usersService.updateUserRoles).toHaveBeenCalledWith(
      'admin-1',
      userId,
      {
        role_ids: [roleId],
      },
    );
  });

  it('forbids a patient from replacing user roles', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'patient-1',
      email: 'patient@example.com',
      roles: ['patient'],
    });

    await request(app.getHttpServer())
      .patch(`/admin/users/${userId}/roles`)
      .set('Authorization', 'Bearer patient-token')
      .send({
        role_ids: ['9707b2e4-5c61-46c0-9b14-03c9a6ad507e'],
      })
      .expect(403);

    expect(usersService.updateUserRoles).not.toHaveBeenCalled();
  });

  it('rejects an invalid user id before calling the service', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'admin-1',
      email: 'admin@example.com',
      roles: ['admin'],
    });

    await request(app.getHttpServer())
      .get('/admin/users/not-a-uuid')
      .set('Authorization', 'Bearer admin-token')
      .expect(400);

    expect(usersService.findUserById).not.toHaveBeenCalled();
  });

  it('rejects an invalid token without querying the account database', async () => {
    jwtService.verifyAsync.mockRejectedValue(new Error('Invalid JWT'));
    await request(app.getHttpServer())
      .get('/admin/users')
      .set('Authorization', 'Bearer invalid-token')
      .expect(401);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(usersService.listUsers).not.toHaveBeenCalled();
  });

  it('rejects a deleted account despite valid admin JWT claims', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'admin-1',
      email: 'admin@example.test',
      roles: ['admin'],
    });
    accounts.delete('admin-1');
    await request(app.getHttpServer())
      .get('/admin/users')
      .set('Authorization', 'Bearer existing-admin-token')
      .expect(401);
    expect(usersService.listUsers).not.toHaveBeenCalled();
  });

  it.each(['/admin/users', `/admin/users/${userId}`])(
    'denies %s when an admin lacks read user',
    async (path) => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'admin-1',
        email: 'admin@example.test',
        roles: ['admin'],
      });
      accounts.set(
        'admin-1',
        account(
          'admin-1',
          ['admin'],
          adminGrants.filter((grant) => grant.action !== 'read'),
        ),
      );
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', 'Bearer admin-token')
        .expect(403);
      expect(usersService.listUsers).not.toHaveBeenCalled();
      expect(usersService.findUserById).not.toHaveBeenCalled();
    },
  );

  it.each(['user', 'role'])(
    'blocks role assignment when update %s is missing',
    async (resource) => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'admin-1',
        email: 'admin@example.test',
        roles: ['admin'],
      });
      accounts.set(
        'admin-1',
        account(
          'admin-1',
          ['admin'],
          adminGrants.filter(
            (grant) =>
              !(grant.action === 'update' && grant.resource === resource),
          ),
        ),
      );
      await request(app.getHttpServer())
        .patch(`/admin/users/${userId}/roles`)
        .set('Authorization', 'Bearer admin-token')
        .send({ role_ids: ['9707b2e4-5c61-46c0-9b14-03c9a6ad507e'] })
        .expect(403);
      expect(usersService.updateUserRoles).not.toHaveBeenCalled();
    },
  );

  it('blocks listing and self-restoration with a demoted admin token that worked before demotion', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: userId,
      email: 'admin@example.test',
      roles: ['admin'],
    });
    accounts.set(userId, account(userId, ['admin'], adminGrants));
    usersService.listUsers.mockResolvedValue({ items: [], total: 0 });
    await request(app.getHttpServer())
      .get('/admin/users')
      .set('Authorization', 'Bearer same-admin-token')
      .expect(200);
    usersService.listUsers.mockClear();

    accounts.set(userId, account(userId, ['patient']));
    await request(app.getHttpServer())
      .get('/admin/users')
      .set('Authorization', 'Bearer same-admin-token')
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/admin/users/${userId}/roles`)
      .set('Authorization', 'Bearer same-admin-token')
      .send({ role_ids: ['9707b2e4-5c61-46c0-9b14-03c9a6ad507e'] })
      .expect(403);

    expect(usersService.listUsers).not.toHaveBeenCalled();
    expect(usersService.updateUserRoles).not.toHaveBeenCalled();
    expect(jwtService.verifyAsync.mock.calls).toEqual([
      ['same-admin-token'],
      ['same-admin-token'],
      ['same-admin-token'],
    ]);
  });

  it('enforces grant removal on the next request with the same access token', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'admin-1',
      email: 'admin@example.test',
      roles: ['admin'],
    });
    usersService.listUsers.mockResolvedValue({ items: [], total: 0 });
    await request(app.getHttpServer())
      .get('/admin/users')
      .set('Authorization', 'Bearer same-admin-token')
      .expect(200);
    usersService.listUsers.mockClear();
    accounts.set('admin-1', account('admin-1', ['admin'], []));
    await request(app.getHttpServer())
      .get('/admin/users')
      .set('Authorization', 'Bearer same-admin-token')
      .expect(403);
    expect(usersService.listUsers).not.toHaveBeenCalled();
  });
});
