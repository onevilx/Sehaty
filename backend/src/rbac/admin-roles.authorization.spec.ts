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
import { AdminRolesController } from './admin-roles.controller';
import { RolesService } from './roles.service';

describe('AdminRolesController authorization', () => {
  let app: INestApplication;

  const rolesService = {
    listRoles: jest.fn(),
    updateRolePermissions: jest.fn(),
  };

  const jwtService = {
    verifyAsync: jest.fn(),
  };
  const prisma = { user: { findUnique: jest.fn() } };
  const adminGrants: RequiredPermission[] = [
    { action: 'read', resource: 'role' },
    { action: 'read', resource: 'permission' },
    { action: 'update', resource: 'role' },
  ];
  const account = (roles: string[], grants: RequiredPermission[]) => ({
    id: 'user-1',
    email: 'user@example.test',
    userRoles: roles.map((name) => ({
      role: {
        name,
        rolePermissions: grants.map((permission) => ({ permission })),
      },
    })),
  });
  let currentAccount: ReturnType<typeof account> | null;

  const roleId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const permissionId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  beforeEach(async () => {
    jest.resetAllMocks();
    currentAccount = null;
    prisma.user.findUnique.mockImplementation(
      async ({ where }: { where: { id: string } }) =>
        where.id === currentAccount?.id ? currentAccount : null,
    );

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminRolesController],
      providers: [
        JwtAuthGuard,
        RolesGuard,
        PermissionsGuard,
        PermissionsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: RolesService,
          useValue: rolesService,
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
    await request(app.getHttpServer()).get('/admin/roles').expect(401);

    expect(rolesService.listRoles).not.toHaveBeenCalled();
  });

  it('returns 403 when a patient tries to list roles', async () => {
    authenticateAs(['patient']);

    await request(app.getHttpServer())
      .get('/admin/roles')
      .set('Authorization', 'Bearer patient-token')
      .expect(403);

    expect(rolesService.listRoles).not.toHaveBeenCalled();
  });

  it('allows an admin to list roles and permissions', async () => {
    authenticateAs(['admin']);
    rolesService.listRoles.mockResolvedValue({
      roles: [],
      permissions: [],
    });

    await request(app.getHttpServer())
      .get('/admin/roles')
      .set('Authorization', 'Bearer admin-token')
      .expect(200)
      .expect({
        roles: [],
        permissions: [],
      });

    expect(rolesService.listRoles).toHaveBeenCalledTimes(1);
  });

  it('returns 403 when a patient tries to update permissions', async () => {
    authenticateAs(['patient']);

    await request(app.getHttpServer())
      .patch(`/admin/roles/${roleId}/permissions`)
      .set('Authorization', 'Bearer patient-token')
      .send({ permission_ids: [permissionId] })
      .expect(403);

    expect(rolesService.updateRolePermissions).not.toHaveBeenCalled();
  });

  it('allows an admin to update role permissions', async () => {
    authenticateAs(['admin']);
    rolesService.updateRolePermissions.mockResolvedValue({
      id: roleId,
      name: 'patient',
      permissions: [],
      permission_ids: [],
    });

    await request(app.getHttpServer())
      .patch(`/admin/roles/${roleId}/permissions`)
      .set('Authorization', 'Bearer admin-token')
      .send({ permission_ids: [permissionId] })
      .expect(200);

    expect(rolesService.updateRolePermissions).toHaveBeenCalledWith(roleId, {
      permission_ids: [permissionId],
    });
  });

  it('rejects malformed permission IDs before calling the service', async () => {
    authenticateAs(['admin']);

    await request(app.getHttpServer())
      .patch(`/admin/roles/${roleId}/permissions`)
      .set('Authorization', 'Bearer admin-token')
      .send({ permission_ids: ['not-a-uuid'] })
      .expect(400);

    expect(rolesService.updateRolePermissions).not.toHaveBeenCalled();
  });

  it.each(['role', 'permission'])(
    'requires read %s to list the role/permission catalog',
    async (resource) => {
      authenticateAs(['admin']);
      currentAccount = account(
        ['admin'],
        adminGrants.filter(
          (grant) => !(grant.action === 'read' && grant.resource === resource),
        ),
      );
      await request(app.getHttpServer())
        .get('/admin/roles')
        .set('Authorization', 'Bearer admin-token')
        .expect(403);
      expect(rolesService.listRoles).not.toHaveBeenCalled();
    },
  );

  it('requires update role even when the caller is currently an admin', async () => {
    authenticateAs(['admin']);
    currentAccount = account(
      ['admin'],
      adminGrants.filter((grant) => grant.action !== 'update'),
    );
    await request(app.getHttpServer())
      .patch(`/admin/roles/${roleId}/permissions`)
      .set('Authorization', 'Bearer admin-token')
      .send({ permission_ids: [permissionId] })
      .expect(403);
    expect(rolesService.updateRolePermissions).not.toHaveBeenCalled();
  });

  it('blocks permission edits after database demotion despite unchanged admin JWT claims', async () => {
    authenticateAs(['admin']);
    currentAccount = account(['patient'], adminGrants);
    await request(app.getHttpServer())
      .patch(`/admin/roles/${roleId}/permissions`)
      .set('Authorization', 'Bearer existing-admin-token')
      .send({ permission_ids: [permissionId] })
      .expect(403);
    expect(rolesService.updateRolePermissions).not.toHaveBeenCalled();
  });

  it('rejects a deleted account before returning the catalog', async () => {
    authenticateAs(['admin']);
    currentAccount = null;
    await request(app.getHttpServer())
      .get('/admin/roles')
      .set('Authorization', 'Bearer existing-admin-token')
      .expect(401);
    expect(rolesService.listRoles).not.toHaveBeenCalled();
  });

  it('applies a permission change to the next HTTP request using the same token', async () => {
    authenticateAs(['admin']);
    rolesService.updateRolePermissions.mockImplementation(async () => {
      currentAccount = account(
        ['admin'],
        adminGrants.filter((grant) => grant.action !== 'update'),
      );
      return { id: roleId, name: 'admin', permission_ids: [] };
    });
    await request(app.getHttpServer())
      .patch(`/admin/roles/${roleId}/permissions`)
      .set('Authorization', 'Bearer same-admin-token')
      .send({ permission_ids: [] })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/admin/roles/${roleId}/permissions`)
      .set('Authorization', 'Bearer same-admin-token')
      .send({ permission_ids: [permissionId] })
      .expect(403);
    expect(rolesService.updateRolePermissions).toHaveBeenCalledTimes(1);
    expect(jwtService.verifyAsync.mock.calls).toEqual([
      ['same-admin-token'],
      ['same-admin-token'],
    ]);
  });

  function authenticateAs(roles: string[]) {
    currentAccount = account(roles, roles.includes('admin') ? adminGrants : []);
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      email: 'user@example.com',
      roles,
    });
  }
});
