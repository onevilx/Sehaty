import { Logger } from '@nestjs/common';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { AUTHORIZATION_CHANGED_EVENT } from '../auth/authorization.events';
import { AppGateway } from '../gateway/app.gateway';
import { DomainNotificationsListener } from '../notifications/domain-notifications.listener';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { AvatarStorageService } from '../storage/avatar-storage.service';
import { UsersService } from './users.service';

describe('Role-change delivery through the registered Nest listener', () => {
  const patient = {
    id: '08ee104e-b76e-4f25-bb26-a1b534df8117',
    name: 'patient',
  };
  const doctor = {
    id: 'aa7cedb4-e47c-42b1-a588-5fc4c4fce620',
    name: 'doctor',
  };
  const target = {
    id: 'user-1',
    email: 'private@example.test',
    fullName: 'Private Name',
    avatarUrl: null,
    locale: 'en',
    twofaEnabled: false,
    createdAt: new Date('2026-11-01T00:00:00Z'),
    accounts: [],
    clinicMemberships: [],
  };
  const rows = new Map<string, Record<string, unknown>>();
  const gateway = { emitToUser: jest.fn() };
  const prisma = {
    user: { findUnique: jest.fn() },
    role: { findMany: jest.fn() },
    userRole: { deleteMany: jest.fn(), createMany: jest.fn() },
    refreshSession: { deleteMany: jest.fn() },
    notification: { create: jest.fn(), findUniqueOrThrow: jest.fn() },
    $transaction: jest.fn(),
  };
  let module: TestingModule;
  let users: UsersService;
  let events: EventEmitter2;
  let committed: boolean;
  let logError: jest.SpyInstance;

  beforeEach(async () => {
    jest.resetAllMocks();
    rows.clear();
    committed = false;
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    prisma.user.findUnique
      .mockResolvedValueOnce({ ...target, userRoles: [{ role: patient }] })
      .mockResolvedValue({ ...target, userRoles: [{ role: doctor }] });
    prisma.role.findMany.mockResolvedValue([doctor]);
    prisma.$transaction.mockImplementation(
      async (operation: (tx: typeof prisma) => Promise<unknown>) => {
        const result = await operation(prisma);
        committed = true;
        return result;
      },
    );
    prisma.notification.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> & { id: string } }) => {
        expect(committed).toBe(true);
        if (rows.has(data.id)) {
          throw new Prisma.PrismaClientKnownRequestError('Duplicate notice', {
            code: 'P2002',
            clientVersion: '5.22.0',
          });
        }
        const row = { ...data, isRead: false };
        rows.set(data.id, row);
        return row;
      },
    );
    prisma.notification.findUniqueOrThrow.mockImplementation(
      async ({ where }: { where: { id: string } }) => rows.get(where.id),
    );
    gateway.emitToUser.mockResolvedValue(undefined);

    module = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        UsersService,
        DomainNotificationsListener,
        NotificationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AvatarStorageService, useValue: {} },
        { provide: AppGateway, useValue: gateway },
      ],
    }).compile();
    await module.init();
    users = module.get(UsersService);
    events = module.get(EventEmitter2);
  });

  afterEach(async () => {
    await module?.close();
    jest.restoreAllMocks();
  });

  function expectSingleRoleWrite() {
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.userRole.deleteMany).toHaveBeenCalledTimes(1);
    expect(prisma.userRole.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.refreshSession.deleteMany).toHaveBeenCalledTimes(1);
  }

  it('propagates a listener storage failure and retries the same event after commit', async () => {
    prisma.notification.create.mockRejectedValueOnce(
      new Error('Storage unavailable'),
    );
    const revoked = jest.fn();
    events.on(AUTHORIZATION_CHANGED_EVENT, revoked);

    const result = await users.updateUserRoles('admin-1', target.id, {
      role_ids: [doctor.id],
    });

    expect(result.roles).toEqual(['doctor']);
    expect(prisma.notification.create).toHaveBeenCalledTimes(2);
    const [first, second] = prisma.notification.create.mock.calls;
    expect(first[0].data.id).toBe(second[0].data.id);
    expect(rows.size).toBe(1);
    expect([...rows.values()][0]).toMatchObject({
      userId: target.id,
      type: 'action.completed',
      payload: { entity: 'userRoles', action: 'updated' },
    });
    expect(gateway.emitToUser).toHaveBeenCalledTimes(1);
    expect(revoked).toHaveBeenCalledTimes(1);
    expect(logError).not.toHaveBeenCalled();
    expectSingleRoleWrite();
  });

  it('keeps one stored notification when delivery fails after persistence', async () => {
    gateway.emitToUser.mockRejectedValueOnce(
      new Error('Socket delivery failed'),
    );

    await users.updateUserRoles('admin-1', target.id, {
      role_ids: [doctor.id],
    });

    expect(prisma.notification.create).toHaveBeenCalledTimes(2);
    expect(prisma.notification.findUniqueOrThrow).toHaveBeenCalledTimes(1);
    expect(rows.size).toBe(1);
    expect(logError).not.toHaveBeenCalled();
    expectSingleRoleWrite();
  });

  it('stops after three failures without reporting the committed role update as failed', async () => {
    prisma.notification.create.mockRejectedValue(
      new Error('Storage unavailable'),
    );

    const result = await users.updateUserRoles('admin-1', target.id, {
      role_ids: [doctor.id],
    });

    expect(result.roles).toEqual(['doctor']);
    expect(prisma.notification.create).toHaveBeenCalledTimes(3);
    const ids = prisma.notification.create.mock.calls.map(
      ([input]) => input.data.id,
    );
    expect(new Set(ids).size).toBe(1);
    expect(rows.size).toBe(0);
    expect(gateway.emitToUser).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('failed after 3 attempts'),
      expect.any(String),
    );
    expectSingleRoleWrite();
  });

  it('attempts the notification even if socket revocation fails', async () => {
    events.on(AUTHORIZATION_CHANGED_EVENT, async () => {
      throw new Error('Socket revocation failed');
    });

    const result = await users.updateUserRoles('admin-1', target.id, {
      role_ids: [doctor.id],
    });

    expect(result.roles).toEqual(['doctor']);
    expect(rows.size).toBe(1);
    expect(gateway.emitToUser).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledTimes(1);
    expectSingleRoleWrite();
  });
});
