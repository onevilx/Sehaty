import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ExecutionContext,
  HttpCode,
  INestApplication,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitter2 } from '@nestjs/event-emitter';
import request from 'supertest';
import { of, firstValueFrom, throwError } from 'rxjs';
import { MutationNotificationsInterceptor } from './mutation-notifications.interceptor';
import { NotificationsService } from './notifications.service';
import { MutationStateService } from './mutation-state.service';

@Controller('resources')
class ResourceProbe {
  @Post() create(@Body() body: { fail?: boolean }) {
    if (body.fail) throw new ConflictException('Rolled back');
    return { id: 'saved-resource' };
  }
  @Patch(':id') update(@Param('id') id: string) {
    return { id };
  }
  @Delete(':id') @HttpCode(204) remove() {}
}

describe('Committed CRUD notifications', () => {
  const notifications = { create: jest.fn() };
  const events = { emit: jest.fn() };
  const state = { fingerprint: jest.fn() };
  let app: INestApplication;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ResourceProbe],
      providers: [
        { provide: NotificationsService, useValue: notifications },
        { provide: EventEmitter2, useValue: events },
        { provide: MutationStateService, useValue: state },
        {
          provide: APP_INTERCEPTOR,
          useClass: MutationNotificationsInterceptor,
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    // Authentication is tested separately. Here middleware supplies an already verified actor.
    app.use(
      (req: { user: { sub: string } }, _res: unknown, next: () => void) => {
        req.user = { sub: 'verified-actor' };
        next();
      },
    );
    await app.init();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    notifications.create.mockResolvedValue({});
  });
  afterAll(async () => {
    await app.close();
  });
  it.each([
    ['post', '/resources', 'created', 201],
    ['patch', '/resources/resource-1', 'updated', 200],
    ['delete', '/resources/resource-1', 'deleted', 204],
  ] as const)(
    '%s uses the actual registered route, including parameters and empty DELETE responses',
    async (method, path, action, status) => {
      await request(app.getHttpServer())
        [method](path)
        .send({ userId: 'victim', notes: 'private data' })
        .expect(status);
      expect(notifications.create).toHaveBeenCalledWith(
        'verified-actor',
        'action.completed',
        { entity: 'resource', action },
      );
      expect(events.emit).toHaveBeenCalledWith('platform.mutation');
    },
  );
  it('does not announce a failed transaction or alter its error', async () => {
    await request(app.getHttpServer())
      .post('/resources')
      .send({ fail: true })
      .expect(409);
    expect(notifications.create).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });
  it('does not make a committed write appear to fail when notification storage fails', async () => {
    notifications.create.mockRejectedValue(
      new Error('notification unavailable'),
    );
    await request(app.getHttpServer()).post('/resources').send({}).expect(201);
  });
  it('does not recurse on mark-read or generate notifications for reads or failed observables', async () => {
    const interceptor = new MutationNotificationsInterceptor(
      notifications as never,
      events as never,
      state as never,
    );
    const context = (method: string, path: string) =>
      ({
        getType: () => 'http',
        switchToHttp: () => ({
          getRequest: () => ({
            method,
            route: { path },
            user: { sub: 'actor' },
          }),
        }),
      }) as ExecutionContext;
    await firstValueFrom(
      interceptor.intercept(context('POST', '/notifications/:id/read'), {
        handle: () => of({}),
      }),
    );
    await firstValueFrom(
      interceptor.intercept(context('GET', '/resources'), {
        handle: () => of({}),
      }),
    );
    await expect(
      firstValueFrom(
        interceptor.intercept(context('PATCH', '/resources/:id'), {
          handle: () => throwError(() => new Error('failed')),
        }),
      ),
    ).rejects.toThrow('failed');
    expect(notifications.create).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });
  it('does not notify an unchanged replay even if the response is successful', async () => {
    state.fingerprint.mockResolvedValue('unchanged-state');
    await request(app.getHttpServer())
      .patch('/resources/resource-1')
      .send({ name: 'same' })
      .expect(200);
    expect(notifications.create).not.toHaveBeenCalled();
  });
  it('does notify a real update and compares persisted state before and after it', async () => {
    state.fingerprint
      .mockResolvedValueOnce('before')
      .mockResolvedValueOnce('after');
    await request(app.getHttpServer())
      .patch('/resources/resource-1')
      .send({ name: 'new' })
      .expect(200);
    expect(notifications.create).toHaveBeenCalledTimes(1);
    expect(state.fingerprint).toHaveBeenCalledTimes(2);
  });
});
