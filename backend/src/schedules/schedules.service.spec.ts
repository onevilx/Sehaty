import { Test, TestingModule } from '@nestjs/testing';
import { SchedulesService } from './schedules.service';
import { PrismaService } from '../prisma/prisma.service';

describe('SchedulesService', () => {
  let service: SchedulesService;
  const prismaMock = {
    resource: {
      findUnique: jest.fn(),
    },
    schedule: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };
  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SchedulesService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<SchedulesService>(SchedulesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
  it('filters schedules by resource and weekday', async () => {
    const query = {
      resourceId: 'doc-dr-leila-benomar',
      dayOfWeek: 1,
    };

    const schedules = [{ id: 'schedule-111' }];

    prismaMock.resource.findUnique.mockResolvedValue({
      id: 'doc-dr-leila-benomar',
    });

    prismaMock.schedule.findMany.mockResolvedValue(schedules);

    const result = await service.findAll(query);

    expect(prismaMock.schedule.findMany).toHaveBeenCalledWith({
      where: {
        resourceId: 'doc-dr-leila-benomar',
        dayOfWeek: 1,
      },
      orderBy: [
        { resourceId: 'asc' },
        { dayOfWeek: 'asc' },
        { startTime: 'asc' },
      ],
    });

    expect(result).toEqual(schedules);
  });
});
