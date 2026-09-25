# Dev 2 — Backend Files and Code Snippets

## Backend file list

### Database

- `backend/prisma/schema.prisma`
  - Defines the Dev 2 database models: `Clinic`, `ClinicMember`, `Resource`, and `Slot`.
  - Defines the resource type, resource status, slot status, and staff-role enums.

- `backend/prisma/migrations/20260908065732_init/migration.sql`
  - Creates the Dev 2 tables, enums, foreign keys, and cascade-delete relationships in PostgreSQL.

### Resources

- `backend/src/resources/resources.controller.ts`
  - Defines endpoints for creating, listing, viewing, updating, and deleting resources.
  - Exposes `GET /resources/:id/slots` for retrieving a resource's slots.

- `backend/src/resources/resources.service.ts`
  - Implements resource search with type and status filters.
  - Implements name search, sorting, and pagination.
  - Retrieves one resource and gets its slots for a specific date.
  - Create, update, and delete are currently placeholders.

- `backend/src/resources/dto/create-resource.dto.ts`
  - Validates resource creation fields such as clinic ID, type, name, average service duration, and optional status.

- `backend/src/resources/dto/update-resource.dto.ts`
  - Makes all resource creation fields optional for resource updates.

- `backend/src/resources/resources.module.ts`
  - Registers the resource controller and service with NestJS.

- `backend/src/resources/entities/resource.entity.ts`
  - Empty generated resource entity placeholder.

- `backend/src/resources/resources.controller.spec.ts`
  - Basic generated test checking that the resource controller can be created.

- `backend/src/resources/resources.service.spec.ts`
  - Basic generated test checking that the resource service can be created.

### Slots

- `backend/src/slots/slots.controller.ts`
  - Defines `POST /slots/:id/hold`, `POST /slots/:id/release`, and `POST /slots/:id/book`.

- `backend/src/slots/slots.service.ts`
  - Implements the slot changes `AVAILABLE -> HELD`, `HELD -> AVAILABLE`, and `HELD -> BOOKED`.
  - Rejects invalid slot-status transitions.
  - Hold tokens and hold expiration are not implemented yet.

- `backend/src/slots/slots.module.ts`
  - Registers the slot controller and service with NestJS.

- `backend/src/slots/dto/create-slot.dto.ts`
  - Empty generated slot creation DTO placeholder.

- `backend/src/slots/dto/update-slot.dto.ts`
  - Creates a partial update DTO based on `CreateSlotDto`.

- `backend/src/slots/entities/slot.entity.ts`
  - Empty generated slot entity placeholder.

- `backend/src/slots/slots.controller.spec.ts`
  - Basic generated test checking that the slot controller can be created.

- `backend/src/slots/slots.service.spec.ts`
  - Basic generated test checking that the slot service can be created.

### Application wiring

- `backend/src/app.module.ts`
  - Imports and activates `ResourcesModule` and `SlotsModule` in the main NestJS application.

---

## 1. Dev 2 Prisma schema

From `backend/prisma/schema.prisma`:

```prisma
enum ResourceType {
  DOCTOR
  MACHINE
}

enum ResourceStatus {
  ONLINE
  OFFLINE
  PAUSED
  BROKEN
  MAINTENANCE
}

enum SlotStatus {
  AVAILABLE
  HELD
  BOOKED
  BLOCKED
}

enum StaffRole {
  DOCTOR
  RECEPTIONIST
  ADMIN
}
```

### Clinic

```prisma
model Clinic {
  id   String @id @default(uuid())
  name String

  members   ClinicMember[]
  resources Resource[]

  @@map("clinics")
}
```

### Clinic member

```prisma
model ClinicMember {
  id        String    @id @default(uuid())
  clinicId  String    @map("clinic_id")
  userId    String    @map("user_id")
  staffRole StaffRole @map("staff_role")

  clinic Clinic @relation(
    fields: [clinicId],
    references: [id],
    onDelete: Cascade
  )

  @@map("clinic_members")
}
```

### Resource

```prisma
model Resource {
  id            String         @id @default(uuid())
  clinicId      String         @map("clinic_id")
  type          ResourceType
  name          String
  status        ResourceStatus @default(ONLINE)
  avgServiceMin Int            @map("avg_service_min")

  clinic       Clinic       @relation(
    fields: [clinicId],
    references: [id],
    onDelete: Cascade
  )

  slots        Slot[]
  queueEntries QueueEntry[]

  @@map("resources")
}
```

### Slot

```prisma
model Slot {
  id         String     @id @default(uuid())
  resourceId String     @map("resource_id")
  startAt    DateTime   @map("start_at")
  endAt      DateTime   @map("end_at")
  status     SlotStatus @default(AVAILABLE)

  resource Resource @relation(
    fields: [resourceId],
    references: [id],
    onDelete: Cascade
  )

  bookings Booking[]

  @@map("slots")
}
```

## 2. Resource creation DTO

From `backend/src/resources/dto/create-resource.dto.ts`:

```typescript
export class CreateResourceDto {
  @IsUUID()
  clinicId!: string;

  @IsEnum(ResourceType)
  type!: ResourceType;

  @IsString()
  name!: string;

  @IsInt()
  @Min(1)
  avgServiceMin!: number;

  @IsOptional()
  @IsEnum(ResourceStatus)
  status?: ResourceStatus;
}
```

This validates the data sent when creating a doctor or machine.

## 3. Resource search endpoint

From `backend/src/resources/resources.controller.ts`:

```typescript
@Get()
findAll(
  @Query('type') type?: string,
  @Query('status') status?: string,
  @Query('q') q?: string,
  @Query('sort') sort?: string,
  @Query('page') page = '1',
  @Query('pageSize') pageSize = '10',
) {
  return this.resourcesService.findAll({
    type,
    status,
    q,
    sort,
    page: parseInt(page, 10),
    pageSize: parseInt(pageSize, 10),
  });
}
```

Example request:

```http
GET /resources?type=DOCTOR&status=ONLINE&q=ahmed&sort=name&page=1&pageSize=10
```

## 4. Resource filtering, sorting, and pagination

From `backend/src/resources/resources.service.ts`:

```typescript
async findAll(filters: {
  type?: string;
  status?: string;
  q?: string;
  sort?: string;
  page: number;
  pageSize: number;
}) {
  const where: any = {};

  if (filters.type) {
    where.type = filters.type;
  }

  if (filters.status) {
    where.status = filters.status;
  }

  if (filters.q) {
    where.name = {
      contains: filters.q,
      mode: 'insensitive',
    };
  }

  const [items, total] = await Promise.all([
    this.prisma.resource.findMany({
      where,
      orderBy: filters.sort
        ? { [filters.sort]: 'asc' }
        : undefined,
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    this.prisma.resource.count({ where }),
  ]);

  return {
    items,
    total,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}
```

## 5. Getting a resource's slots

Controller:

```typescript
@Get(':id/slots')
getSlots(
  @Param('id') id: string,
  @Query('date') date: string,
) {
  return this.resourcesService.getSlots(id, date);
}
```

Service:

```typescript
async getSlots(resourceId: string, date: string) {
  const [y, m, d] = date.split('-').map(Number);

  const dayStart = new Date(
    Date.UTC(y, m - 1, d, 0, 0, 0, 0),
  );

  const dayEnd = new Date(
    Date.UTC(y, m - 1, d, 23, 59, 59, 999),
  );

  return this.prisma.slot.findMany({
    where: {
      resourceId,
      startAt: {
        gte: dayStart,
        lte: dayEnd,
      },
    },
    orderBy: {
      startAt: 'asc',
    },
  });
}
```

Example request:

```http
GET /resources/resource-uuid/slots?date=2026-09-10
```

## 6. Slot endpoints

From `backend/src/slots/slots.controller.ts`:

```typescript
@Post(':id/hold')
hold(@Param('id') id: string) {
  return this.slotsService.hold(id);
}

@Post(':id/release')
release(@Param('id') id: string) {
  return this.slotsService.release(id);
}

@Post(':id/book')
book(@Param('id') id: string) {
  return this.slotsService.book(id);
}
```

## 7. Holding a slot

From `backend/src/slots/slots.service.ts`:

```typescript
async hold(id: string) {
  const result = await this.prisma.slot.updateMany({
    where: {
      id,
      status: 'AVAILABLE',
    },
    data: {
      status: 'HELD',
    },
  });

  if (result.count === 0) {
    throw new ConflictException(
      'Slot is no longer available',
    );
  }

  return {
    id,
    status: 'HELD',
  };
}
```

This only holds the slot if it is currently available.

## 8. Releasing a slot

```typescript
async release(id: string) {
  const result = await this.prisma.slot.updateMany({
    where: {
      id,
      status: 'HELD',
    },
    data: {
      status: 'AVAILABLE',
    },
  });

  if (result.count === 0) {
    throw new NotFoundException('Slot was not held');
  }

  return {
    id,
    status: 'AVAILABLE',
  };
}
```

## 9. Booking a slot

```typescript
async book(id: string) {
  const result = await this.prisma.slot.updateMany({
    where: {
      id,
      status: 'HELD',
    },
    data: {
      status: 'BOOKED',
    },
  });

  if (result.count === 0) {
    throw new ConflictException(
      'Slot must be held before booking',
    );
  }

  return {
    id,
    status: 'BOOKED',
  };
}
```

The current slot lifecycle is:

```text
AVAILABLE -> HELD -> BOOKED
                |
                v
            AVAILABLE
             (release)
```
