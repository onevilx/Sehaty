import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const developmentUsers = [
  {
    email: 'admin@sehaty.test',
    fullName: 'Development Admin',
    role: 'admin',
  },
  {
    email: 'doctor@sehaty.test',
    fullName: 'Development Doctor',
    role: 'doctor',
  },
  {
    email: 'receptionist@sehaty.test',
    fullName: 'Development Receptionist',
    role: 'receptionist',
  },
] as const;

async function main() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error(
      'Development users can only be seeded when NODE_ENV=development',
    );
  }

  const password = process.env.DEV_SEED_PASSWORD;

  if (!password || password.length < 12) {
    throw new Error('DEV_SEED_PASSWORD must contain at least 12 characters');
  }

  console.log('Seeding development staff users...');

  for (const developmentUser of developmentUsers) {
    const role = await prisma.role.findUnique({
      where: { name: developmentUser.role },
    });

    if (!role) {
      throw new Error(
        `Role "${developmentUser.role}" does not exist. Run seed:rbac first.`,
      );
    }

    const passwordHash = await argon2.hash(password);

    const user = await prisma.user.upsert({
      where: { email: developmentUser.email },
      update: {
        fullName: developmentUser.fullName,
        passwordHash,
      },
      create: {
        email: developmentUser.email,
        fullName: developmentUser.fullName,
        passwordHash,
        locale: 'en',
      },
    });

    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: user.id,
          roleId: role.id,
        },
      },
      update: {},
      create: {
        userId: user.id,
        roleId: role.id,
      },
    });

    console.log(`Created ${developmentUser.role}: ${developmentUser.email}`);
  }

  console.log('Development staff users seeded successfully');
}

main()
  .catch((error) => {
    console.error('Development user seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
