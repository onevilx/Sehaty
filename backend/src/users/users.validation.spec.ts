jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import {
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('UsersController profile update validation', () => {
  let app: INestApplication;

  const usersService = {
    findMe: jest.fn(),
    updateMe: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule =
      await Test.createTestingModule({
        controllers: [UsersController],
        providers: [
          {
            provide: UsersService,
            useValue: usersService,
          },
        ],
      })
        .overrideGuard(JwtAuthGuard)
        .useValue({
          canActivate(context: ExecutionContext) {
            const request = context
              .switchToHttp()
              .getRequest();

            request.user = {
              sub: 'user-1',
              email: 'patient@sehaty.test',
              roles: ['patient'],
            };

            return true;
          },
        })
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

  it('trims and forwards a valid full name', async () => {
    const updatedUser = {
      id: 'user-1',
      full_name: 'Sara Updated',
      locale: 'en',
    };

    usersService.updateMe.mockResolvedValue(updatedUser);

    await request(app.getHttpServer())
      .patch('/users/me')
      .send({ full_name: '  Sara Updated  ' })
      .expect(200)
      .expect(updatedUser);

    expect(usersService.updateMe).toHaveBeenCalledWith(
      'user-1',
      {
        full_name: 'Sara Updated',
      },
    );
  });

  it.each(['en', 'ar'])(
    'accepts the supported locale %s',
    async (locale) => {
      usersService.updateMe.mockResolvedValue({
        id: 'user-1',
        locale,
      });

      await request(app.getHttpServer())
        .patch('/users/me')
        .send({ locale })
        .expect(200);

      expect(usersService.updateMe).toHaveBeenCalledWith(
        'user-1',
        { locale },
      );
    },
  );

  it.each([
    ['unsupported locale', { locale: 'es' }],
    ['removed locale', { locale: 'fr' }],
    ['null locale', { locale: null }],
    ['blank full name', { full_name: '   ' }],
    ['one-character full name', { full_name: 'S' }],
    ['null full name', { full_name: null }],
  ])('rejects an invalid body: %s', async (_, body) => {
    await request(app.getHttpServer())
      .patch('/users/me')
      .send(body)
      .expect(400);

    expect(usersService.updateMe).not.toHaveBeenCalled();
  });

  it('rejects fields the user is not allowed to update', async () => {
    await request(app.getHttpServer())
      .patch('/users/me')
      .send({
        email: 'changed@sehaty.test',
        password: 'changed-password',
        roles: ['admin'],
        avatar_url: 'https://example.test/avatar.png',
        twofa_enabled: true,
      })
      .expect(400);

    expect(usersService.updateMe).not.toHaveBeenCalled();
  });
});
