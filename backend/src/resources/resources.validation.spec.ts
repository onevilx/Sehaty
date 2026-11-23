jest.mock('@nestjs/mapped-types', () => ({
  PartialType: () => class {},
}));

jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ResourcesController } from './resources.controller';
import { ResourcesService } from './resources.service';

describe('ResourcesController query validation', () => {
  let app: INestApplication;

  const resourcesServiceMock = {
    findAll: jest.fn(),
    getSlots: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ResourcesController],
      providers: [
        {
          provide: ResourcesService,
          useValue: resourcesServiceMock,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(PermissionsGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('applies the default page and page size', async () => {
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

    expect(resourcesServiceMock.findAll).toHaveBeenCalledWith({
      page: 1,
      pageSize: 10,
    });
  });

  it('converts and forwards valid query parameters', async () => {
    const result = {
      items: [],
      total: 0,
      page: 2,
      pageSize: 25,
    };

    resourcesServiceMock.findAll.mockResolvedValue(result);

    await request(app.getHttpServer())
      .get('/resources')
      .query({
        type: 'DOCTOR',
        status: 'ONLINE',
        q: 'ahmed',
        sort: 'name',
        page: '2',
        pageSize: '25',
      })
      .expect(200)
      .expect(result);

    expect(resourcesServiceMock.findAll).toHaveBeenCalledWith({
      type: 'DOCTOR',
      status: 'ONLINE',
      q: 'ahmed',
      sort: 'name',
      page: 2,
      pageSize: 25,
    });
  });

  it.each([
    ['type', 'INVALID'],
    ['status', 'ACTIVE'],
    ['sort', 'createdAt'],
    ['page', 'zero'],
    ['page', '0'],
    ['pageSize', '0'],
    ['pageSize', '101'],
    ['pageSize', '2.5'],
    ['clinicId', 'clinic-2'],
  ])('rejects invalid %s=%s', async (field, value) => {
    await request(app.getHttpServer())
      .get('/resources')
      .query({ [field]: value })
      .expect(400);

    expect(resourcesServiceMock.findAll).not.toHaveBeenCalled();
  });
  it('passes a valid Slots date to the service', async () => {
    resourcesServiceMock.getSlots.mockResolvedValue([]);

    await request(app.getHttpServer())
      .get('/resources/resource-1/slots')
      .query({ date: '2024-02-29' })
      .expect(200)
      .expect([]);

    expect(resourcesServiceMock.getSlots).toHaveBeenCalledWith(
      'resource-1',
      '2024-02-29',
    );
  });

  it.each(['2026-02-30', 'tomorrow', '2026-09-24T00:00:00Z'])(
    'rejects invalid Slots date %s',
    async (date) => {
      await request(app.getHttpServer())
        .get('/resources/resource-1/slots')
        .query({ date })
        .expect(400);

      expect(resourcesServiceMock.getSlots).not.toHaveBeenCalled();
    },
  );

  it('requires a Slots date', async () => {
    await request(app.getHttpServer())
      .get('/resources/resource-1/slots')
      .expect(400);

    expect(resourcesServiceMock.getSlots).not.toHaveBeenCalled();
  });
});
