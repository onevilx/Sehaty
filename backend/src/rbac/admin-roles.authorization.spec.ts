jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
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

  const roleId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const permissionId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminRolesController],
      providers: [
        JwtAuthGuard,
        RolesGuard,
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
    await app.close();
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

  function authenticateAs(roles: string[]) {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      email: 'user@example.com',
      roles,
    });
  }
});
