import { Test, TestingModule } from '@nestjs/testing';
import { ResourcesService } from './resources.service';
import { PrismaService } from '../prisma/prisma.service';
import { ResourceType, ResourceStatus } from '@prisma/client';
import { NotFoundException, BadRequestException } from '@nestjs/common';

describe('ResourcesService', () => {
  let service: ResourcesService;
  const prismaMock = {
    $transaction: jest.fn(),
    slot: {
      findMany: jest.fn(),
    },
    clinic: {
      findUnique: jest.fn(),
    },
    resource: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    prismaMock.$transaction.mockImplementation(
      (callback: (tx: typeof prismaMock) => Promise<unknown>) =>
        callback(prismaMock),
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ResourcesService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<ResourcesService>(ResourcesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
  it('creates a resource when the clinic exists', async () => {
    const createDto = {
      clinicId: 'clinic-1',
      type: ResourceType.MACHINE,
      name: 'MRI machine',
      avgServiceMin: 30,
    };

    const createdResource = {
      id: 'resource-1',
      ...createDto,
      status: ResourceStatus.ONLINE,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    prismaMock.clinic.findUnique.mockResolvedValueOnce({
      id: 'clinic-1',
    });

    prismaMock.resource.create.mockResolvedValueOnce(createdResource);

    const result = await service.create(createDto);

    expect(prismaMock.clinic.findUnique).toHaveBeenCalledWith({
      where: {
        id: 'clinic-1',
      },
      select: {
        id: true,
      },
    });

    expect(prismaMock.resource.create).toHaveBeenCalledWith({
      data: createDto,
    });

    expect(result).toEqual(createdResource);
  });
  it('reports an expired held slot as available', async () => {
    const startAt = new Date('2026-09-14T10:00:00.000Z');
    const endAt = new Date('2026-09-14T10:30:00.000Z');
    const expiredAt = new Date(Date.now() - 60_000);

    prismaMock.slot.findMany.mockResolvedValueOnce([
      {
        id: 'slot-1',
        resourceId: 'resource-1',
        startAt,
        endAt,
        status: 'HELD',
        holdExpiresAt: expiredAt,
      },
    ]);
    prismaMock.resource.findUnique.mockResolvedValueOnce({
      id: 'resource-1',
      clinic: { timezone: 'UTC' },
    });
    const result = await service.getSlots('resource-1', '2026-09-14');

    expect(result).toEqual([
      {
        id: 'slot-1',
        resourceId: 'resource-1',
        startAt,
        endAt,
        status: 'AVAILABLE',
      },
    ]);

    expect(result[0]).not.toHaveProperty('holdExpiresAt');
  });
  it('keeps an active held slot unavailable', async () => {
    const startAt = new Date('2026-09-14T10:00:00.000Z');
    const endAt = new Date('2026-09-14T10:30:00.000Z');
    const expiresAt = new Date(Date.now() + 60_000);

    prismaMock.slot.findMany.mockResolvedValueOnce([
      {
        id: 'slot-1',
        resourceId: 'resource-1',
        startAt,
        endAt,
        status: 'HELD',
        holdExpiresAt: expiresAt,
      },
    ]);
    prismaMock.resource.findUnique.mockResolvedValueOnce({
      id: 'resource-1',
      clinic: { timezone: 'UTC' },
    });
    const result = await service.getSlots('resource-1', '2026-09-14');

    expect(result).toEqual([
      {
        id: 'slot-1',
        resourceId: 'resource-1',
        startAt,
        endAt,
        status: 'HELD',
      },
    ]);

    expect(result[0]).not.toHaveProperty('holdExpiresAt');
  });
  it('rejects creation when the clinic does not exist', async () => {
    const createDto = {
      clinicId: 'missing-clinic',
      type: ResourceType.MACHINE,
      name: 'MRI machine',
      avgServiceMin: 30,
    };

    prismaMock.clinic.findUnique.mockResolvedValueOnce(null);

    await expect(service.create(createDto)).rejects.toThrow(NotFoundException);

    expect(prismaMock.resource.create).not.toHaveBeenCalled();
  });
  it('updates only the provided resource fields', async () => {
    const existingResource = {
      id: 'resource-1',
      clinicId: 'clinic-1',
      type: ResourceType.MACHINE,
      name: 'Old MRI name',
      avgServiceMin: 30,
      status: ResourceStatus.ONLINE,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const updateDto = {
      name: 'New MRI name',
    };

    const updatedResource = {
      ...existingResource,
      ...updateDto,
    };

    prismaMock.resource.findUnique.mockResolvedValueOnce(existingResource);
    prismaMock.resource.update.mockResolvedValueOnce(updatedResource);

    const result = await service.update('resource-1', updateDto);

    expect(prismaMock.resource.update).toHaveBeenCalledWith({
      where: {
        id: 'resource-1',
      },
      data: updateDto,
    });

    expect(result).toEqual(updatedResource);
  });
  it('rejects updating a resource that does not exist', async () => {
    prismaMock.resource.findUnique.mockResolvedValueOnce(null);

    await expect(
      service.update('missing-resource', {
        name: 'New name',
      }),
    ).rejects.toThrow(NotFoundException);

    expect(prismaMock.resource.update).not.toHaveBeenCalled();
  });
  it('retires a resource without deleting it', async () => {
    const existingResource = {
      id: 'resource-1',
      clinicId: 'clinic-1',
      type: ResourceType.MACHINE,
      name: 'MRI machine',
      avgServiceMin: 30,
      status: ResourceStatus.ONLINE,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const retiredResource = {
      ...existingResource,
      status: ResourceStatus.RETIRED,
    };

    prismaMock.resource.findUnique.mockResolvedValueOnce(existingResource);
    prismaMock.resource.update.mockResolvedValueOnce(retiredResource);

    const result = await service.remove('resource-1');

    expect(prismaMock.resource.update).toHaveBeenCalledWith({
      where: {
        id: 'resource-1',
      },
      data: {
        status: 'RETIRED',
      },
    });

    expect(prismaMock.resource.delete).not.toHaveBeenCalled();
    expect(result).toEqual(retiredResource);
  });
  it('rejects Slots for an unknown Resource', async () => {
    prismaMock.resource.findUnique.mockResolvedValueOnce(null);

    await expect(
      service.getSlots('missing-resource', '2026-09-24'),
    ).rejects.toThrow(NotFoundException);

    expect(prismaMock.slot.findMany).not.toHaveBeenCalled();
  });
  it('rejects moving a Resource to another Clinic', async () => {
    prismaMock.resource.findUnique.mockResolvedValueOnce({
      id: 'resource-1',
    });

    await expect(
      service.update('resource-1', { clinicId: 'clinic-2' }),
    ).rejects.toThrow(BadRequestException);

    expect(prismaMock.resource.update).not.toHaveBeenCalled();
  });
});
