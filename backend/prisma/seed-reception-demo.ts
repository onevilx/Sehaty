import { PrismaClient } from '@prisma/client';
import { Client } from 'minio';

const prisma = new PrismaClient();

const CLINIC_ID = '70000000-0000-4000-8000-000000000001';
const RESOURCE_ID = '70000000-0000-4000-8000-000000000002';
const RECEPTIONIST_EMAIL = 'receptionist@sehaty.test';

type DemoDocument = {
  id: string;
  docType: string;
  fileName: string;
  status: string;
  correctionReason?: string;
};

type DemoBooking = {
  id: string;
  patientId: string;
  patientEmail: string;
  patientName: string;
  slotId: string;
  status: string;
  reason: string;
  createdMinutesAgo: number;
  slotOffsetDays: number;
  documents: DemoDocument[];
};

const demoBookings: DemoBooking[] = [
  {
    id: '73000000-0000-4000-8000-000000000001',
    patientId: '71000000-0000-4000-8000-000000000001',
    patientEmail: 'amina.patient@sehaty.test',
    patientName: 'Amina El Mansouri',
    slotId: '72000000-0000-4000-8000-000000000001',
    status: 'SUBMITTED',
    reason: 'Recurring headaches and dizziness',
    createdMinutesAgo: 52,
    slotOffsetDays: 1,
    documents: [
      {
        id: '74000000-0000-4000-8000-000000000001',
        docType: 'ID',
        fileName: 'amina-identity.pdf',
        status: 'UPLOADED',
      },
      {
        id: '74000000-0000-4000-8000-000000000002',
        docType: 'REFERRAL',
        fileName: 'amina-referral.pdf',
        status: 'PENDING_REVIEW',
      },
    ],
  },
  {
    id: '73000000-0000-4000-8000-000000000002',
    patientId: '71000000-0000-4000-8000-000000000002',
    patientEmail: 'youssef.patient@sehaty.test',
    patientName: 'Youssef Alaoui',
    slotId: '72000000-0000-4000-8000-000000000002',
    status: 'IN_REVIEW',
    reason: 'Follow-up after recent blood tests',
    createdMinutesAgo: 41,
    slotOffsetDays: 1,
    documents: [
      {
        id: '74000000-0000-4000-8000-000000000003',
        docType: 'ID',
        fileName: 'youssef-identity.pdf',
        status: 'CORRECTION_REQUIRED',
        correctionReason:
          'Please upload a clearer copy with all edges visible.',
      },
      {
        id: '74000000-0000-4000-8000-000000000004',
        docType: 'REFERRAL',
        fileName: 'youssef-referral.pdf',
        status: 'APPROVED',
      },
    ],
  },
  {
    id: '73000000-0000-4000-8000-000000000003',
    patientId: '71000000-0000-4000-8000-000000000003',
    patientEmail: 'salma.patient@sehaty.test',
    patientName: 'Salma Benjelloun',
    slotId: '72000000-0000-4000-8000-000000000003',
    status: 'IN_REVIEW',
    reason: 'Persistent knee pain after exercise',
    createdMinutesAgo: 33,
    slotOffsetDays: 2,
    documents: [
      {
        id: '74000000-0000-4000-8000-000000000005',
        docType: 'ID',
        fileName: 'salma-identity.pdf',
        status: 'APPROVED',
      },
      {
        id: '74000000-0000-4000-8000-000000000006',
        docType: 'REFERRAL',
        fileName: 'salma-referral.pdf',
        status: 'APPROVED',
      },
    ],
  },
  {
    id: '73000000-0000-4000-8000-000000000004',
    patientId: '71000000-0000-4000-8000-000000000004',
    patientEmail: 'omar.patient@sehaty.test',
    patientName: 'Omar Tazi',
    slotId: '72000000-0000-4000-8000-000000000004',
    status: 'IN_REVIEW',
    reason: 'General consultation and medication review',
    createdMinutesAgo: 24,
    slotOffsetDays: 2,
    documents: [
      {
        id: '74000000-0000-4000-8000-000000000007',
        docType: 'ID',
        fileName: 'omar-identity.pdf',
        status: 'APPROVED',
      },
      {
        id: '74000000-0000-4000-8000-000000000008',
        docType: 'REFERRAL',
        fileName: 'omar-referral.pdf',
        status: 'PENDING_REVIEW',
      },
    ],
  },
  {
    id: '73000000-0000-4000-8000-000000000005',
    patientId: '71000000-0000-4000-8000-000000000005',
    patientEmail: 'nadia.patient@sehaty.test',
    patientName: 'Nadia Chraibi',
    slotId: '72000000-0000-4000-8000-000000000005',
    status: 'APPROVED',
    reason: 'Annual health assessment',
    createdMinutesAgo: 18,
    slotOffsetDays: 3,
    documents: [
      {
        id: '74000000-0000-4000-8000-000000000009',
        docType: 'ID',
        fileName: 'nadia-identity.pdf',
        status: 'APPROVED',
      },
    ],
  },
  {
    id: '73000000-0000-4000-8000-000000000006',
    patientId: '71000000-0000-4000-8000-000000000006',
    patientEmail: 'karim.patient@sehaty.test',
    patientName: 'Karim Berrada',
    slotId: '72000000-0000-4000-8000-000000000006',
    status: 'REJECTED',
    reason: 'Specialist consultation request',
    createdMinutesAgo: 11,
    slotOffsetDays: 3,
    documents: [
      {
        id: '74000000-0000-4000-8000-000000000010',
        docType: 'ID',
        fileName: 'karim-identity.pdf',
        status: 'APPROVED',
      },
    ],
  },
];

function createDemoPdf(title: string, subtitle: string) {
  const escapePdfText = (value: string) =>
    value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const content = [
    'BT',
    '/F1 22 Tf',
    '72 740 Td',
    `(${escapePdfText(title)}) Tj`,
    '0 -38 Td',
    '/F1 13 Tf',
    `(${escapePdfText(subtitle)}) Tj`,
    '0 -28 Td',
    '(Sehaty reception demonstration document) Tj',
    'ET',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  pdf += offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'ascii');
}

function createStorageClient() {
  const endpoint = new URL(
    process.env.MINIO_ENDPOINT ?? 'http://localhost:9000',
  );
  return new Client({
    endPoint: endpoint.hostname,
    port: Number(endpoint.port || (endpoint.protocol === 'https:' ? 443 : 80)),
    useSSL: endpoint.protocol === 'https:',
    accessKey: process.env.MINIO_ROOT_USER ?? 'minioadmin',
    secretKey: process.env.MINIO_ROOT_PASSWORD ?? 'REDACTED_HISTORICAL_CREDENTIAL',
    region: process.env.MINIO_REGION ?? 'us-east-1',
  });
}

async function uploadDemoDocuments() {
  const storage = createStorageClient();
  const bucket = process.env.MINIO_BUCKET ?? 'sihaty-documents';

  if (!(await storage.bucketExists(bucket))) {
    await storage.makeBucket(bucket, process.env.MINIO_REGION ?? 'us-east-1');
  }

  for (const booking of demoBookings) {
    for (const document of booking.documents) {
      const key = `demo/reception/${booking.id}/${document.id}.pdf`;
      const pdf = createDemoPdf(booking.patientName, document.docType);
      await storage.putObject(bucket, key, pdf, pdf.length, {
        'Content-Type': 'application/pdf',
      });
    }
  }
}

async function main() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('Reception demo data can only be seeded in development');
  }

  const receptionist = await prisma.user.findUnique({
    where: { email: RECEPTIONIST_EMAIL },
    select: { id: true },
  });
  if (!receptionist) {
    throw new Error('Run seed:dev-users before seed:reception-demo');
  }

  const patientRole = await prisma.role.findUnique({
    where: { name: 'patient' },
    select: { id: true },
  });
  if (!patientRole) {
    throw new Error('Run seed:rbac before seed:reception-demo');
  }

  await uploadDemoDocuments();

  await prisma.clinic.upsert({
    where: { id: CLINIC_ID },
    update: { name: 'Sehaty Reception Demo Clinic' },
    create: {
      id: CLINIC_ID,
      name: 'Sehaty Reception Demo Clinic',
      address: 'Casablanca',
      timezone: 'Africa/Casablanca',
    },
  });

  await prisma.clinicMember.upsert({
    where: {
      clinicId_userId: {
        clinicId: CLINIC_ID,
        userId: receptionist.id,
      },
    },
    update: { staffRole: 'RECEPTIONIST' },
    create: {
      clinicId: CLINIC_ID,
      userId: receptionist.id,
      staffRole: 'RECEPTIONIST',
    },
  });

  await prisma.resource.upsert({
    where: { id: RESOURCE_ID },
    update: {
      clinicId: CLINIC_ID,
      name: 'Dr. Leila Benomar',
      status: 'ONLINE',
      avgServiceMin: 20,
    },
    create: {
      id: RESOURCE_ID,
      clinicId: CLINIC_ID,
      type: 'DOCTOR',
      name: 'Dr. Leila Benomar',
      status: 'ONLINE',
      avgServiceMin: 20,
    },
  });

  await prisma.queueEntry.deleteMany({
    where: { bookingId: { in: demoBookings.map((booking) => booking.id) } },
  });

  const now = new Date();
  for (const [index, booking] of demoBookings.entries()) {
    await prisma.user.upsert({
      where: { id: booking.patientId },
      update: {
        email: booking.patientEmail,
        fullName: booking.patientName,
      },
      create: {
        id: booking.patientId,
        email: booking.patientEmail,
        fullName: booking.patientName,
        locale: 'en',
      },
    });
    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: booking.patientId,
          roleId: patientRole.id,
        },
      },
      update: {},
      create: { userId: booking.patientId, roleId: patientRole.id },
    });

    const slotStart = new Date(now);
    slotStart.setDate(slotStart.getDate() + booking.slotOffsetDays);
    slotStart.setHours(9 + index, 0, 0, 0);
    const slotEnd = new Date(slotStart.getTime() + 30 * 60_000);

    await prisma.slot.upsert({
      where: { id: booking.slotId },
      update: {
        resourceId: RESOURCE_ID,
        startAt: slotStart,
        endAt: slotEnd,
        status: 'BOOKED',
      },
      create: {
        id: booking.slotId,
        resourceId: RESOURCE_ID,
        startAt: slotStart,
        endAt: slotEnd,
        status: 'BOOKED',
      },
    });

    const createdAt = new Date(
      now.getTime() - booking.createdMinutesAgo * 60_000,
    );
    await prisma.booking.upsert({
      where: { id: booking.id },
      update: {
        patientId: booking.patientId,
        resourceId: RESOURCE_ID,
        slotId: booking.slotId,
        type: 'consultation',
        reason: booking.reason,
        status: booking.status,
        createdAt,
      },
      create: {
        id: booking.id,
        patientId: booking.patientId,
        resourceId: RESOURCE_ID,
        slotId: booking.slotId,
        type: 'consultation',
        reason: booking.reason,
        status: booking.status,
        createdAt,
      },
    });

    for (const document of booking.documents) {
      const fileUrl = `demo/reception/${booking.id}/${document.id}.pdf`;
      const reviewed = document.status === 'APPROVED';
      await prisma.document.upsert({
        where: { id: document.id },
        update: {
          bookingId: booking.id,
          docType: document.docType,
          fileUrl,
          fileName: document.fileName,
          mimeType: 'application/pdf',
          deleting: false,
          status: document.status,
          correctionReason: document.correctionReason ?? null,
          reviewVersion: reviewed ? 1 : 0,
          reviewedBy: reviewed ? receptionist.id : null,
          reviewedAt: reviewed ? now : null,
        },
        create: {
          id: document.id,
          bookingId: booking.id,
          docType: document.docType,
          fileUrl,
          fileName: document.fileName,
          mimeType: 'application/pdf',
          status: document.status,
          correctionReason: document.correctionReason ?? null,
          reviewVersion: reviewed ? 1 : 0,
          reviewedBy: reviewed ? receptionist.id : null,
          reviewedAt: reviewed ? now : null,
        },
      });
    }
  }

  console.log('Reception demo data seeded successfully');
  console.log(
    `Created ${demoBookings.length} bookings for ${RECEPTIONIST_EMAIL}`,
  );
}

main()
  .catch((error) => {
    console.error('Reception demo seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
