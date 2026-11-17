jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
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

  const userId = '57dcee08-55fb-44b4-8690-c1b79090de6c';

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminUsersController],
      providers: [
        JwtAuthGuard,
        RolesGuard,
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
    await app.close();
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

    expect(usersService.updateUserRoles).toHaveBeenCalledWith(userId, {
      role_ids: [roleId],
    });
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
});
