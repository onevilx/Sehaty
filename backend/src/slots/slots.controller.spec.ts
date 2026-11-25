jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { Test, TestingModule } from '@nestjs/testing';
import {
  type ExecutionContext,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import request from 'supertest';
import { SlotsController } from './slots.controller';
import { SlotsService } from './slots.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';

describe('SlotsController', () => {
  let controller: SlotsController;
  let app: INestApplication;

  const slotsServiceMock = {
    hold: jest.fn(),
    release: jest.fn(),
  };
  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SlotsController],
      providers: [
        {
          provide: SlotsService,
          useValue: slotsServiceMock,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().user = { sub: 'verified-user' };
          return true;
        },
      })
      .overrideGuard(PermissionsGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<SlotsController>(SlotsController);
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });
  afterEach(async () => app.close());

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
  it('does not expose slot-only confirmation', async () => {
    await request(app.getHttpServer())
      .post('/slots/slot-1/book')
      .send({ holdToken: 'a'.repeat(64) })
      .expect(404);
    expect(slotsServiceMock.hold).not.toHaveBeenCalled();
    expect(slotsServiceMock.release).not.toHaveBeenCalled();
  });
  it('preserves holds with the verified identity', async () => {
    slotsServiceMock.hold.mockResolvedValue({ id: 'slot-1', status: 'HELD' });
    await request(app.getHttpServer())
      .post('/slots/slot-1/hold')
      .set('x-user-id', 'different-user')
      .expect(201);
    expect(slotsServiceMock.hold).toHaveBeenCalledWith(
      'slot-1',
      'verified-user',
    );
  });
  it('preserves release with the verified identity and hold token', async () => {
    const holdToken = 'a'.repeat(64);
    slotsServiceMock.release.mockResolvedValue({
      id: 'slot-1',
      status: 'AVAILABLE',
    });
    await request(app.getHttpServer())
      .post('/slots/slot-1/release')
      .send({ holdToken })
      .expect(201);
    expect(slotsServiceMock.release).toHaveBeenCalledWith(
      'slot-1',
      'verified-user',
      holdToken,
    );
  });
});
