jest.mock('@nestjs/mapped-types', () => ({
  PartialType: () => class {},
}));

jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { ForbiddenException, INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PermissionsService } from '../auth/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { ResourcesController } from './resources.controller';
import { ResourcesService } from './resources.service';

describe('ResourcesController authorization', () => {
  let app: INestApplication;

  const resourcesServiceMock = {
    create: jest.fn(),
    findAll: jest.fn(),
    getSlots: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  const jwtServiceMock = {
    verifyAsync: jest.fn(),
  };
  const prismaMock = { user: { findUnique: jest.fn() } };
  const permissionsMock = { assertAll: jest.fn() };

  const createDto = {
    clinicId: 'clinic-1',
    type: 'DOCTOR',
    name: 'Dr. Test',
    avgServiceMin: 30,
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    permissionsMock.assertAll.mockResolvedValue(undefined);
    prismaMock.user.findUnique.mockImplementation(
      async ({ where }: { where: { id: string } }) => {
        const rolesByAccount: Record<string, string[]> = {
          'patient-1': ['patient'],
          'admin-1': ['admin'],
        };
        const roles = rolesByAccount[where.id];
        return roles
          ? {
              id: where.id,
              email: `${where.id}@example.test`,
              userRoles: roles.map((name) => ({ role: { name } })),
            }
          : null;
      },
    );

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ResourcesController],
      providers: [
        JwtAuthGuard,
        RolesGuard,
        { provide: PermissionsService, useValue: permissionsMock },
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: ResourcesService,
          useValue: resourcesServiceMock,
        },
        {
          provide: JwtService,
          useValue: jwtServiceMock,
        },
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('requests without a JWT', () => {
    it('returns 401 for POST and does not call the service', async () => {
      await request(app.getHttpServer())
        .post('/resources')
        .send(createDto)
        .expect(401);

      expect(resourcesServiceMock.create).not.toHaveBeenCalled();
    });

    it('returns 401 for PATCH and does not call the service', async () => {
      await request(app.getHttpServer())
        .patch('/resources/resource-1')
        .send({ name: 'Updated resource' })
        .expect(401);

      expect(resourcesServiceMock.update).not.toHaveBeenCalled();
    });

    it('returns 401 for DELETE and does not call the service', async () => {
      await request(app.getHttpServer())
        .delete('/resources/resource-1')
        .expect(401);

      expect(resourcesServiceMock.remove).not.toHaveBeenCalled();
    });
  });

  describe('requests with a patient JWT', () => {
    beforeEach(() => {
      jwtServiceMock.verifyAsync.mockResolvedValue({
        sub: 'patient-1',
        email: 'patient@example.com',
        roles: ['patient'],
      });
    });

    it('returns 403 for POST and does not call the service', async () => {
      await request(app.getHttpServer())
        .post('/resources')
        .set('Authorization', 'Bearer patient-token')
        .send(createDto)
        .expect(403);

      expect(resourcesServiceMock.create).not.toHaveBeenCalled();
    });

    it('returns 403 for PATCH and does not call the service', async () => {
      await request(app.getHttpServer())
        .patch('/resources/resource-1')
        .set('Authorization', 'Bearer patient-token')
        .send({ name: 'Updated resource' })
        .expect(403);

      expect(resourcesServiceMock.update).not.toHaveBeenCalled();
    });

    it('returns 403 for DELETE and does not call the service', async () => {
      await request(app.getHttpServer())
        .delete('/resources/resource-1')
        .set('Authorization', 'Bearer patient-token')
        .expect(403);

      expect(resourcesServiceMock.remove).not.toHaveBeenCalled();
    });
  });

  describe('requests with an admin JWT', () => {
    beforeEach(() => {
      jwtServiceMock.verifyAsync.mockResolvedValue({
        sub: 'admin-1',
        email: 'admin@example.com',
        roles: ['admin'],
      });
    });

    it('rejects an Admin PATCH when its configured permission is denied', async () => {
      permissionsMock.assertAll.mockRejectedValueOnce(
        new ForbiddenException('Permission removed'),
      );
      await request(app.getHttpServer())
        .patch('/resources/resource-1')
        .set('Authorization', 'Bearer admin-token')
        .send({ name: 'Forbidden change' })
        .expect(403);
      expect(resourcesServiceMock.update).not.toHaveBeenCalled();
      expect(permissionsMock.assertAll).toHaveBeenCalledWith('admin-1', [
        { action: 'update', resource: 'resource' },
      ]);
    });

    it('allows POST and calls create', async () => {
      const createdResource = {
        id: 'resource-1',
        ...createDto,
        status: 'ONLINE',
      };

      resourcesServiceMock.create.mockResolvedValue(createdResource);

      await request(app.getHttpServer())
        .post('/resources')
        .set('Authorization', 'Bearer admin-token')
        .send(createDto)
        .expect(201)
        .expect(createdResource);

      expect(resourcesServiceMock.create).toHaveBeenCalledWith(createDto);
    });

    it('allows PATCH and calls update', async () => {
      const updateDto = {
        name: 'Updated resource',
      };

      const updatedResource = {
        id: 'resource-1',
        ...createDto,
        ...updateDto,
        status: 'ONLINE',
      };

      resourcesServiceMock.update.mockResolvedValue(updatedResource);

      await request(app.getHttpServer())
        .patch('/resources/resource-1')
        .set('Authorization', 'Bearer admin-token')
        .send(updateDto)
        .expect(200)
        .expect(updatedResource);

      expect(resourcesServiceMock.update).toHaveBeenCalledWith(
        'resource-1',
        updateDto,
      );
    });

    it('allows DELETE and calls remove', async () => {
      const retiredResource = {
        id: 'resource-1',
        ...createDto,
        status: 'RETIRED',
      };

      resourcesServiceMock.remove.mockResolvedValue(retiredResource);

      await request(app.getHttpServer())
        .delete('/resources/resource-1')
        .set('Authorization', 'Bearer admin-token')
        .expect(200)
        .expect(retiredResource);

      expect(resourcesServiceMock.remove).toHaveBeenCalledWith('resource-1');
    });
  });

  describe('public GET routes', () => {
    it('keeps the Resource list public', async () => {
      const result = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
      };

      resourcesServiceMock.findAll.mockResolvedValue(result);

      await request(app.getHttpServer())
        .get('/resources')
        .expect(200)
        .expect(result);

      expect(resourcesServiceMock.findAll).toHaveBeenCalledWith({});
      expect(jwtServiceMock.verifyAsync).not.toHaveBeenCalled();
    });

    it('keeps Resource details public', async () => {
      const resource = {
        id: 'resource-1',
        name: 'Public resource',
      };

      resourcesServiceMock.findOne.mockResolvedValue(resource);

      await request(app.getHttpServer())
        .get('/resources/resource-1')
        .expect(200)
        .expect(resource);

      expect(resourcesServiceMock.findOne).toHaveBeenCalledWith('resource-1');
      expect(jwtServiceMock.verifyAsync).not.toHaveBeenCalled();
    });

    it('keeps Resource Slots public', async () => {
      resourcesServiceMock.getSlots.mockResolvedValue([]);

      await request(app.getHttpServer())
        .get('/resources/resource-1/slots')
        .query({ date: '2026-09-22' })
        .expect(200)
        .expect([]);

      expect(resourcesServiceMock.getSlots).toHaveBeenCalledWith(
        'resource-1',
        '2026-09-22',
      );
      expect(jwtServiceMock.verifyAsync).not.toHaveBeenCalled();
    });
  });
});
