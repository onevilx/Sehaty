import { Prisma, PrismaClient, StaffRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { isEmail } from 'class-validator';
import { seedRbac } from './seed-rbac';

class BootstrapSeedError extends Error {}

export async function seedBootstrapAdmin(
  prisma: PrismaClient,
  environment: NodeJS.ProcessEnv = process.env,
) {
  const email = environment.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = environment.BOOTSTRAP_ADMIN_PASSWORD;
  const fullName =
    environment.BOOTSTRAP_ADMIN_NAME?.trim() || 'System Administrator';

  if (!email || !isEmail(email)) {
    throw new BootstrapSeedError(
      'BOOTSTRAP_ADMIN_EMAIL must contain a valid email address.',
    );
  }
  if (!password || password.length < 12) {
    throw new BootstrapSeedError(
      'BOOTSTRAP_ADMIN_PASSWORD must contain at least 12 characters.',
    );
  }

  await prisma.$transaction(
    async (tx) => {
      await seedRbac(tx);

      const existingAdmin = await tx.user.findUnique({
        where: { email },
        select: {
          id: true,
          passwordHash: true,
          userRoles: { select: { role: { select: { name: true } } } },
        },
      });
      if (existingAdmin) {
        if (
          !existingAdmin.userRoles.some(({ role }) => role.name === 'admin')
        ) {
          throw new BootstrapSeedError(
            'BOOTSTRAP_ADMIN_EMAIL belongs to an existing non-admin user. ' +
              'Choose a different bootstrap email; existing users are not promoted by the seed.',
          );
        }
        try {
          if (
            !existingAdmin.passwordHash ||
            !/^\$argon2(?:id|i|d)\$/.test(existingAdmin.passwordHash)
          ) {
            throw new Error('Missing Argon2 password');
          }

          await argon2.verify(existingAdmin.passwordHash, '');
        } catch {
          throw new BootstrapSeedError(
            'The existing bootstrap Admin has no valid Argon2 password. ' +
              'Use the account password-management process; the seed never resets passwords.',
          );
        }
      }

      const clinic = await tx.clinic.upsert({
        where: { id: 'clinic-main' },
        update: {},
        create: { id: 'clinic-main', name: 'Sehaty — Maârif, Casablanca' },
      });
      const admin =
        existingAdmin ??
        (await tx.user.create({
          data: {
            email,
            fullName,
            passwordHash: await argon2.hash(password),
            locale: 'en',
          },
        }));
      const adminRole = await tx.role.findUniqueOrThrow({
        where: { name: 'admin' },
      });
      await tx.userRole.upsert({
        where: {
          userId_roleId: { userId: admin.id, roleId: adminRole.id },
        },
        update: {},
        create: { userId: admin.id, roleId: adminRole.id },
      });
      await tx.clinicMember.upsert({
        where: {
          clinicId_userId: { clinicId: clinic.id, userId: admin.id },
        },
        update: { staffRole: StaffRole.ADMIN },
        create: {
          clinicId: clinic.id,
          userId: admin.id,
          staffRole: StaffRole.ADMIN,
        },
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      timeout: 30_000,
    },
  );
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedBootstrapAdmin(prisma)
    .then(() =>
      console.log('Bootstrap seed complete: RBAC, clinic, and Admin.'),
    )
    .catch((error: unknown) => {
      if (error instanceof BootstrapSeedError) {
        console.error(`Seed failed: ${error.message}`);
      } else {
        const code =
          error instanceof Prisma.PrismaClientKnownRequestError
            ? error.code
            : error instanceof Prisma.PrismaClientInitializationError
              ? error.errorCode
              : undefined;
        console.error(
          `Seed failed${code ? ` (${code})` : ''}. ` +
            'Check database access and applied migrations, then retry. No bootstrap changes were committed.',
        );
      }
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
