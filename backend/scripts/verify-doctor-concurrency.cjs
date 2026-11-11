/* Real PostgreSQL transactions with disposable fixtures. Never run in production. */
require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { DoctorService } = require('../dist/src/doctor/doctor.service');
const { ResourcesService } = require('../dist/src/resources/resources.service');
if (!['development', 'test'].includes(process.env.NODE_ENV))
  throw new Error('Verification requires NODE_ENV=development or test');
const prisma = new PrismaClient();
const runId = randomUUID();
const userIds = [randomUUID(), randomUUID(), randomUUID()];
const [firstDoctor, nextDoctor, patientId] = userIds;
const resourceId = randomUUID();
const slotId = randomUUID();
const bookingId = randomUUID();
function deferred() {
  let resolve;
  const promise = new Promise((done, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Concurrency barrier timed out')),
      10000,
    );
    timer.unref();
    resolve = () => {
      clearTimeout(timer);
      done();
    };
  });
  return { promise, resolve };
}
const resources = new ResourcesService(prisma);
const denied = (result, code) => {
  assert.equal(result.status, 'rejected');
  assert.equal(result.reason.getStatus?.(), code);
};
async function verify() {
  await prisma.$transaction(async (tx) => {
    await tx.clinic.findUniqueOrThrow({ where: { id: 'clinic-main' } });
    for (const [index, id] of userIds.entries())
      await tx.user.create({
        data: {
          id,
          email: `dev5-concurrency-${runId}-${index}@sehaty.test`,
          fullName: `Concurrency ${index}`,
        },
      });
    for (const userId of [firstDoctor, nextDoctor])
      await tx.clinicMember.create({
        data: { clinicId: 'clinic-main', userId, staffRole: 'DOCTOR' },
      });
    await tx.resource.create({
      data: {
        id: resourceId,
        clinicId: 'clinic-main',
        userId: firstDoctor,
        type: 'DOCTOR',
        avgServiceMin: 20,
        name: `Concurrency ${runId}`,
      },
    });
    await tx.slot.create({
      data: {
        id: slotId,
        resourceId,
        startAt: new Date(),
        endAt: new Date(Date.now() + 1200000),
        status: 'BOOKED',
      },
    });
    await tx.booking.create({
      data: {
        id: bookingId,
        patientId,
        resourceId,
        slotId,
        type: 'consultation',
        status: 'IN_PROGRESS',
      },
    });
    await tx.queueEntry.create({
      data: { bookingId, resourceId, status: 'IN_PROGRESS', position: 1 },
    });
  });

  // Both independent serializable transactions must read before either writes.
  let reads = 0;
  const bothRead = deferred();
  const concurrentPrisma = new Proxy(prisma, {
    get(target, key) {
      if (key !== '$transaction') return Reflect.get(target, key);
      return (operation, options) =>
        target.$transaction(
          async (tx) => {
            const wrapped = new Proxy(tx, {
              get(transaction, field) {
                if (field !== 'booking') return Reflect.get(transaction, field);
                return new Proxy(transaction.booking, {
                  get(model, method) {
                    if (method !== 'findFirst')
                      return Reflect.get(model, method);
                    return async (args) => {
                      const value = await model.findFirst(args);
                      if (++reads === 2) bothRead.resolve();
                      await bothRead.promise;
                      return value;
                    };
                  },
                });
              },
            });
            return operation(wrapped);
          },
          { ...options, timeout: 10000 },
        );
    },
  });
  const service = new DoctorService(concurrentPrisma, resources);
  const outcomes = await Promise.allSettled([
    service.save(firstDoctor, bookingId, {
      note: 'First draft',
      instructions: 'Rest',
    }),
    service.save(firstDoctor, bookingId, {
      note: 'Second draft',
      instructions: 'Rest',
    }),
  ]);
  assert.equal(
    outcomes.filter((result) => result.status === 'fulfilled').length,
    1,
  );
  denied(
    outcomes.find((result) => result.status === 'rejected'),
    409,
  );
  const original = await prisma.consultation.findUniqueOrThrow({
    where: { bookingId },
  });
  assert.equal(original.doctorUserId, firstDoctor);
  assert.equal(await prisma.consultation.count({ where: { bookingId } }), 1);
  console.log(
    'PASS overlapping first saves keep one consultation and return a retryable conflict',
  );

  // Pause AFTER the real scope lookup, then reassign this fixture resource.
  const resolvedScope = deferred();
  const resume = deferred();
  const staleService = new DoctorService(prisma, {
    findDoctorResourceByUserId: async (userId) => {
      const resource = await resources.findDoctorResourceByUserId(userId);
      resolvedScope.resolve();
      await resume.promise;
      return resource;
    },
  });
  const staleWrite = staleService.save(firstDoctor, bookingId, {
    note: 'Stale write',
    instructions: '',
  });
  // Attach rejection handling before resuming the suspended write.
  const staleResult = Promise.allSettled([staleWrite]);
  await resolvedScope.promise;
  try {
    await prisma.resource.update({
      where: { id: resourceId },
      data: { userId: nextDoctor },
    });
    const replacement = new DoctorService(prisma, resources);
    const replacementResult = Promise.allSettled([
      replacement.save(nextDoctor, bookingId, {
        note: 'Takeover',
        instructions: '',
      }),
    ]);
    resume.resolve();
    denied((await staleResult)[0], 404);
    denied((await replacementResult)[0], 404);
    const retained = await prisma.consultation.findUniqueOrThrow({
      where: { bookingId },
    });
    assert.equal(retained.doctorUserId, firstDoctor);
    assert.equal(retained.note, original.note);
    assert.equal(retained.updatedAt.getTime(), original.updatedAt.getTime());
    console.log(
      'PASS concurrent stale and replacement-doctor writes cannot transfer or change the owned note',
    );
  } finally {
    resume.resolve();
    await staleResult;
  }
  await prisma.resource.update({
    where: { id: resourceId },
    data: { userId: firstDoctor },
  });
  const draftRead = deferred(),
    releaseSave = deferred();
  const racingPrisma = new Proxy(prisma, {
    get(target, key) {
      if (key !== '$transaction') return Reflect.get(target, key);
      return (operation, options) =>
        target.$transaction(
          async (tx) =>
            operation(
              new Proxy(tx, {
                get(client, field) {
                  if (field !== 'booking') return Reflect.get(client, field);
                  return new Proxy(client.booking, {
                    get(model, method) {
                      if (method !== 'findFirst')
                        return Reflect.get(model, method);
                      return async (args) => {
                        const result = await model.findFirst(args);
                        draftRead.resolve();
                        await releaseSave.promise;
                        return result;
                      };
                    },
                  });
                },
              }),
            ),
          options,
        );
    },
  });
  const racingService = new DoctorService(racingPrisma, resources);
  const racingSave = Promise.allSettled([
    racingService.save(firstDoctor, bookingId, {
      note: 'Late overwrite',
      instructions: '',
      version: original.version,
    }),
  ]);
  await draftRead.promise;
  try {
    const finalizer = new DoctorService(prisma, resources, {
      completeQueueEntry: async () => {
        throw new Error('Owner temporarily unavailable');
      },
    });
    await assert.rejects(
      () => finalizer.finalize(firstDoctor, bookingId, original.version),
      /Owner temporarily unavailable/,
    );
    releaseSave.resolve();
    denied((await racingSave)[0], 409);
    const frozen = await prisma.consultation.findUniqueOrThrow({
      where: { bookingId },
    });
    assert.equal(frozen.state, 'FINALIZING');
    assert.equal(frozen.note, original.note);
    assert.equal(frozen.version, original.version);
    console.log(
      'PASS a save racing finalization cannot overwrite the frozen report version',
    );
  } finally {
    releaseSave.resolve();
    await racingSave;
  }
}
async function cleanup() {
  await prisma.$transaction(async (tx) => {
    await tx.queueEntry.deleteMany({ where: { bookingId } });
    await tx.booking.deleteMany({ where: { id: bookingId, patientId } });
    await tx.slot.deleteMany({ where: { id: slotId, resourceId } });
    await tx.resource.deleteMany({
      where: { id: resourceId, name: `Concurrency ${runId}` },
    });
    await tx.clinicMember.deleteMany({ where: { userId: { in: userIds } } });
    await tx.user.deleteMany({
      where: {
        id: { in: userIds },
        email: { startsWith: `dev5-concurrency-${runId}-` },
      },
    });
  });
  assert.equal(await prisma.user.count({ where: { id: { in: userIds } } }), 0);
  assert.equal(await prisma.booking.count({ where: { id: bookingId } }), 0);
  assert.equal(await prisma.resource.count({ where: { id: resourceId } }), 0);
  console.log('PASS disposable concurrency fixtures removed');
}
(async () => {
  try {
    await verify();
  } finally {
    await cleanup();
  }
})()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
