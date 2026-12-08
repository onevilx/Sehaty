import { Prisma, PrismaClient } from '@prisma/client';

const roles = ['patient', 'receptionist', 'doctor', 'admin'] as const;

type RoleName = (typeof roles)[number];

type PermissionSeed = {
  action: 'create' | 'read' | 'update' | 'delete';
  resource: string;
};

const patientPermissions: PermissionSeed[] = [
  { action: 'read', resource: 'profile' },
  { action: 'update', resource: 'profile' },

  { action: 'read', resource: 'resource' },
  { action: 'read', resource: 'slot' },
  { action: 'update', resource: 'slot' },

  { action: 'create', resource: 'booking' },
  { action: 'read', resource: 'booking' },
  { action: 'update', resource: 'booking' },

  { action: 'create', resource: 'document' },
  { action: 'read', resource: 'document' },
  { action: 'delete', resource: 'document' },

  { action: 'create', resource: 'chat' },
  { action: 'read', resource: 'chat' },

  { action: 'read', resource: 'queue' },

  { action: 'read', resource: 'notification' },
  { action: 'update', resource: 'notification' },
];

const receptionistPermissions: PermissionSeed[] = [
  { action: 'read', resource: 'profile' },
  { action: 'read', resource: 'resource' },
  { action: 'read', resource: 'schedule' },

  { action: 'read', resource: 'booking' },
  { action: 'update', resource: 'booking' },
  { action: 'read', resource: 'document' },

  { action: 'read', resource: 'review' },
  { action: 'update', resource: 'review' },

  { action: 'create', resource: 'chat' },
  { action: 'read', resource: 'chat' },
  { action: 'update', resource: 'chat' },

  { action: 'create', resource: 'queue' },
  { action: 'read', resource: 'queue' },
  { action: 'update', resource: 'queue' },
  { action: 'delete', resource: 'queue' },

  { action: 'read', resource: 'notification' },
  { action: 'update', resource: 'notification' },
];

const doctorPermissions: PermissionSeed[] = [
  { action: 'read', resource: 'profile' },
  { action: 'read', resource: 'resource' },
  { action: 'read', resource: 'schedule' },

  { action: 'read', resource: 'booking' },
  { action: 'update', resource: 'booking' },
  { action: 'read', resource: 'document' },

  { action: 'create', resource: 'chat' },
  { action: 'read', resource: 'chat' },
  { action: 'update', resource: 'chat' },

  { action: 'read', resource: 'queue' },
  { action: 'update', resource: 'queue' },

  { action: 'read', resource: 'notification' },
  { action: 'update', resource: 'notification' },
];

const adminPermissions: PermissionSeed[] = [
  ...patientPermissions,
  ...receptionistPermissions,
  ...doctorPermissions,

  { action: 'create', resource: 'resource' },
  { action: 'update', resource: 'resource' },
  { action: 'delete', resource: 'resource' },

  { action: 'create', resource: 'schedule' },
  { action: 'update', resource: 'schedule' },
  { action: 'delete', resource: 'schedule' },

  { action: 'create', resource: 'clinic_member' },
  { action: 'read', resource: 'clinic_member' },
  { action: 'update', resource: 'clinic_member' },
  { action: 'delete', resource: 'clinic_member' },

  { action: 'read', resource: 'analytics' },
  { action: 'read', resource: 'permission' },
  { action: 'read', resource: 'role' },
  { action: 'update', resource: 'role' },

  { action: 'read', resource: 'user' },
  { action: 'update', resource: 'user' },
  { action: 'delete', resource: 'user' },
];

const grants: Record<RoleName, PermissionSeed[]> = {
  patient: patientPermissions,
  receptionist: receptionistPermissions,
  doctor: doctorPermissions,
  admin: adminPermissions,
};

export async function seedRbac(prisma: Prisma.TransactionClient) {
  for (const roleName of roles) {
    const uniquePermissions = new Map<string, PermissionSeed>();
    const permissionIds: string[] = [];

    for (const permission of grants[roleName]) {
      const key = `${permission.resource}:${permission.action}`;
      uniquePermissions.set(key, permission);
    }

    for (const permissionData of uniquePermissions.values()) {
      const permission = await prisma.permission.upsert({
        where: {
          action_resource: permissionData,
        },
        update: {},
        create: permissionData,
      });

      permissionIds.push(permission.id);
    }

    await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: {
        name: roleName,
        rolePermissions: {
          create: permissionIds.map((permissionId) => ({
            permission: { connect: { id: permissionId } },
          })),
        },
      },
    });
  }
}

if (require.main === module) {
  const prisma = new PrismaClient();
  console.log('Seeding RBAC roles and permissions...');
  seedRbac(prisma)
    .then(() => console.log('RBAC seed completed successfully'))
    .catch((error) => {
      console.error('RBAC seed failed:', error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
