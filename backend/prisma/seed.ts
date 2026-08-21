import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding database...");

  // ── Roles ──
  const roles = ["patient", "receptionist", "doctor", "admin"];
  for (const name of roles) {
    await prisma.role.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }
  console.log("  ✓ Roles created");

  // ── Admin user ──
  const adminRole = await prisma.role.findUnique({ where: { name: "admin" } });
  const admin = await prisma.user.upsert({
    where: { email: "admin@sehaty.care" },
    update: {},
    create: {
      email: "admin@sehaty.care",
      passwordHash: "$2b$10$placeholder_hash_replace_with_real",
      fullName: "System Administrator",
      locale: "en",
    },
  });
  if (adminRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: admin.id, roleId: adminRole.id } },
      update: {},
      create: { userId: admin.id, roleId: adminRole.id },
    });
  }
  console.log("  ✓ Admin user created (admin@sehaty.care)");

  // ── Clinic ──
  const clinic = await prisma.clinic.upsert({
    where: { id: "clinic-main" },
    update: {},
    create: {
      id: "clinic-main",
      name: "Sehaty — Maârif, Casablanca",
    },
  });
  console.log("  ✓ Clinic created");

  // ── Doctors ──
  const doctors = [
    { name: "Dr Leila Benomar", avg: 20 },
    { name: "Dr Youssef Naciri", avg: 18 },
    { name: "Dr Amina Fassi", avg: 22 },
  ];
  for (const doc of doctors) {
    await prisma.resource.upsert({
      where: { id: `doc-${doc.name.toLowerCase().replace(/\s+/g, "-")}` },
      update: {},
      create: {
        id: `doc-${doc.name.toLowerCase().replace(/\s+/g, "-")}`,
        clinicId: clinic.id,
        type: "doctor",
        name: doc.name,
        avgServiceMin: doc.avg,
      },
    });
  }
  console.log("  ✓ 3 doctors created");

  // ── Machines ──
  const machines = [
    { name: "X-Ray", avg: 12 },
    { name: "ECG", avg: 15 },
    { name: "Ultrasound", avg: 20 },
  ];
  for (const m of machines) {
    await prisma.resource.upsert({
      where: { id: `machine-${m.name.toLowerCase()}` },
      update: {},
      create: {
        id: `machine-${m.name.toLowerCase()}`,
        clinicId: clinic.id,
        type: "machine",
        name: m.name,
        avgServiceMin: m.avg,
      },
    });
  }
  console.log("  ✓ 3 machines created");

  // ── Sample slots (next 7 days, 09:00-17:00, 30-min slots) ──
  const resources = await prisma.resource.findMany();
  let slotCount = 0;
  for (const resource of resources) {
    for (let day = 0; day < 7; day++) {
      const date = new Date();
      date.setDate(date.getDate() + day);
      date.setHours(9, 0, 0, 0);

      for (let hour = 9; hour < 17; hour++) {
        for (let half = 0; half < 2; half++) {
          const start = new Date(date);
          start.setHours(hour, half * 30, 0, 0);
          const end = new Date(start);
          end.setMinutes(start.getMinutes() + 30);

          await prisma.slot.create({
            data: {
              resourceId: resource.id,
              startAt: start,
              endAt: end,
              status: "AVAILABLE",
            },
          });
          slotCount++;
        }
      }
    }
  }
  console.log(`  ✓ ${slotCount} slots created (7 days × 6 resources)`);

  console.log("✅ Seed complete!");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
