// Run from backend/ after npm run build. Requires PostgreSQL and MinIO.
// Uses its own database/bucket; never sends tests to the normal application.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { Client } = require('minio');
const { JwtService } = require('@nestjs/jwt');

test(
  'documents: real HTTP, PostgreSQL, and private MinIO lifecycle',
  { timeout: 120000 },
  async (t) => {
    assert.ok(
      process.env.DATABASE_URL,
      'Set DATABASE_URL for the local PostgreSQL server',
    );
    assert.equal(
      process.env.NODE_ENV,
      'development',
      'Run only in a development environment',
    );
    const databaseName = 'sihaty_test';
    const databaseUrl = new URL(process.env.DATABASE_URL);
    databaseUrl.pathname = `/${databaseName}`;
    const testUrl = databaseUrl.toString();
    const bucket = 'sihaty-documents-test';
    const storageEndpoint =
      process.env.MINIO_ENDPOINT || 'http://localhost:9000';
    const endpoint = new URL(storageEndpoint);
    const storage = new Client({
      endPoint: endpoint.hostname,
      port: Number(
        endpoint.port || (endpoint.protocol === 'https:' ? 443 : 80),
      ),
      useSSL: endpoint.protocol === 'https:',
      accessKey: process.env.MINIO_ROOT_USER,
      secretKey: process.env.MINIO_ROOT_PASSWORD,
      region: 'us-east-1',
    });
    const admin = new PrismaClient();
    try {
      const exists =
        await admin.$queryRaw`SELECT 1 FROM pg_database WHERE datname = ${databaseName}`;
      if (!exists.length)
        await admin.$executeRawUnsafe('CREATE DATABASE sihaty_test');
    } finally {
      await admin.$disconnect();
    }
    const port = process.env.DOCUMENT_TEST_PORT || '3101';
    const env = {
      ...process.env,
      DATABASE_URL: testUrl,
      BACKEND_PORT: port,
      JWT_SECRET: 'documents-integration-test-secret',
      MINIO_BUCKET: bucket,
      MINIO_REGION: 'us-east-1',
      MINIO_PUBLIC_URL: storageEndpoint,
    };
    const migration = spawnSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
      { env, encoding: 'utf8' },
    );
    assert.equal(
      migration.status,
      0,
      `Test database migration failed: ${migration.stderr}`,
    );
    const db = new PrismaClient({ datasources: { db: { url: testUrl } } });
    const server = spawn(process.execPath, ['dist/src/main.js'], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let logs = '';
    server.stdout.on('data', (data) => {
      logs = (logs + data).slice(-4000);
    });
    server.stderr.on('data', (data) => {
      logs = (logs + data).slice(-4000);
    });
    const base = `http://127.0.0.1:${port}`;
    const users = [];
    const bookings = [];
    const keys = [];
    let clinicId;
    t.after(async () => {
      server.kill('SIGTERM');
      await new Promise((resolve) => {
        if (server.exitCode !== null || server.signalCode !== null)
          return resolve();
        server.once('exit', resolve);
        setTimeout(() => {
          server.kill('SIGKILL');
          resolve();
        }, 2000).unref();
      });
      try {
        for (const key of keys) await storage.removeObject(bucket, key);
        await db.booking.deleteMany({ where: { id: { in: bookings } } });
        if (clinicId) await db.clinic.delete({ where: { id: clinicId } });
        await db.user.deleteMany({ where: { id: { in: users } } });
      } finally {
        await db.$disconnect();
      }
    });
    let ready = false;
    for (let i = 0; i < 100; i++) {
      assert.equal(server.exitCode, null, `Test server exited: ${logs}`);
      try {
        if ((await fetch(base)).status === 200) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ready, `Test server did not start: ${logs}`);

    async function api(path, token, options = {}) {
      const response = await fetch(`${base}${path}`, {
        ...options,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...options.headers,
        },
      });
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : null };
    }
    async function register() {
      const result = await api('/auth/register', null, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: `${randomUUID()}@documents.test`,
          password: randomUUID(),
          full_name: 'Document Test Patient',
        }),
      });
      assert.equal(result.status, 201, 'Test patient registration');
      users.push(result.body.user.id);
      return result.body;
    }
    const alice = await register();
    const bob = await register();
    const clinic = await db.clinic.create({
      data: { name: 'Document Integration Test Clinic' },
    });
    clinicId = clinic.id;
    const resource = await db.resource.create({
      data: {
        clinicId,
        type: 'DOCTOR',
        name: 'Document Test Doctor',
        avgServiceMin: 30,
      },
    });
    const draft = await api('/booking', alice.access_token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resourceId: resource.id, type: 'consultation' }),
    });
    assert.equal(draft.status, 201);
    const bookingId = draft.body.id;
    bookings.push(bookingId);
    const path = `/booking/${bookingId}/documents`;
    const pdf = Buffer.from(
      '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
    );
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=',
      'base64',
    );
    const jpeg = Buffer.from(
      '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
      'base64',
    );
    const docx = Buffer.from(
      'UEsDBBQAAAAIAJVcVl2sbhJangAAANwAAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbF2PsQ7CMBBDf6XKitqrGBhQ24UdGPiBU3JtI5pLlBwF/p4EpA6Mlu1nubu9A6Xq5RZOvZpFwhEg6ZkcpsYH4uyMPjqULOMEAfUdJ4J92x5AexZiqaUw1NBdVorRGqquGOWMjnoFTx8NGK8fLiebTFPV6Vcry73CEBarUaxnWNn8bdZ+HK2mrV9oIXpNKVme3NJsjkPLu4KHoYPvqeEDUEsDBBQAAAAIAJVcVl1M12HDXAAAAGkAAAARAAAAd29yZC9kb2N1bWVudC54bWxFzEEKgCAQQNGrRAdookULMe9iaiU4M+IY1u1z1/Lz4OumPLsbA9XhwUSi2jZetWYFIO4KaGXiHKjbwQVt7VlOaFx8LuyCSKQTEyzzvALaSKPRTe3sXzAa/rn5AFBLAQIUAxQAAAAIAJVcVl2sbhJangAAANwAAAATAAAAAAAAAAAAAACAAQAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQDFAAAAAgAlVxWXUzXYcNcAAAAaQAAABEAAAAAAAAAAAAAAIABzwAAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAACAAIAgAAAAFoBAAAAAA==',
      'base64',
    );
    const zip = Buffer.from(
      'UEsDBBQAAAAIAJVcVl1VouY8GAAAABYAAAAJAAAAcGxhaW4udHh088svUUjMU/BPS8tMTlVIyU8uzU3NKwEAUEsBAhQDFAAAAAgAlVxWXVWi5jwYAAAAFgAAAAkAAAAAAAAAAAAAAIABAAAAAHBsYWluLnR4dFBLBQYAAAAAAQABADcAAAA/AAAAAAA=',
      'base64',
    );
    async function upload(
      buffer,
      mime = 'application/pdf',
      name = 'id.pdf',
      token = alice.access_token,
      docType = 'ID',
    ) {
      const form = new FormData();
      form.set('docType', docType);
      if (buffer !== undefined)
        form.set('file', new Blob([buffer], { type: mime }), name);
      const result = await api(path, token, { method: 'POST', body: form });
      if (result.status === 201) keys.push(result.body.fileUrl);
      return result;
    }

    await t.test(
      'checklist route wins over /booking/:id and rejects invalid input',
      async () => {
        const consultation = await api(
          '/booking/requirements?type=consultation',
          alice.access_token,
        );
        assert.equal(consultation.status, 200);
        assert.deepEqual(consultation.body.required, ['ID']);
        assert.deepEqual(
          (await api('/booking/requirements?type=machine', alice.access_token))
            .body.required,
          ['ID', 'REFERRAL'],
        );
        assert.equal(
          (await api('/booking/requirements?type=unknown', alice.access_token))
            .status,
          400,
        );
        assert.equal(
          (await api('/booking/requirements', alice.access_token)).status,
          400,
        );
      },
    );
    await t.test('authentication and role guards', async () => {
      assert.equal((await api(path)).status, 401);
      assert.equal((await api(path, 'invalid-token')).status, 401);
      const staffToken = await new JwtService({
        secret: env.JWT_SECRET,
      }).signAsync({
        sub: bob.user.id,
        email: bob.user.email,
        roles: ['doctor'],
      });
      assert.equal((await api(path, staffToken)).status, 403);
    });
    await t.test(
      'missing file, empty file, invalid document type, fake PDF, wrong MIME, and ordinary ZIP are rejected',
      async () => {
        assert.equal((await upload(undefined)).status, 400);
        assert.equal((await upload(Buffer.alloc(0))).status, 400);
        assert.equal(
          (
            await upload(
              pdf,
              'application/pdf',
              'id.pdf',
              alice.access_token,
              'OTHER',
            )
          ).status,
          400,
        );
        assert.equal((await upload(Buffer.from('pretend PDF'))).status, 415);
        assert.equal((await upload(pdf, 'image/png', 'id.png')).status, 415);
        assert.equal(
          (
            await upload(
              zip,
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'fake.docx',
            )
          ).status,
          415,
        );
        assert.equal(await db.document.count({ where: { bookingId } }), 0);
      },
    );
    await t.test(
      'owner-only upload, list, and preview with private byte-for-byte storage',
      async () => {
        assert.equal(
          (await upload(pdf, 'application/pdf', 'id.pdf', bob.access_token))
            .status,
          404,
        );
        const saved = await upload(png, 'image/png', 'id.png');
        assert.equal(saved.status, 201);
        assert.equal(saved.body.status, 'UPLOADED');
        const documentId = saved.body.id;
        assert.equal(saved.body.expiresInSeconds, 300);
        const url = new URL(saved.body.url);
        assert.equal(url.searchParams.get('X-Amz-Expires'), '300');
        const download = await fetch(url);
        assert.equal(download.status, 200);
        assert.deepEqual(Buffer.from(await download.arrayBuffer()), png);
        url.search = '';
        assert.equal(
          (await fetch(url)).status,
          403,
          'Objects must not be anonymously public',
        );
        const expiredUrl = await storage.presignedGetObject(
          bucket,
          saved.body.fileUrl,
          1,
          {},
          new Date(Date.now() - 600000),
        );
        assert.equal(
          (await fetch(expiredUrl)).status,
          403,
          'Expired signatures are rejected',
        );
        assert.equal((await api(path, alice.access_token)).body.length, 1);
        assert.equal((await api(path, bob.access_token)).status, 404);
        assert.equal(
          (await api(`${path}/${documentId}`, bob.access_token)).status,
          404,
        );
        assert.equal(
          (
            await api(`${path}/${documentId}`, bob.access_token, {
              method: 'DELETE',
            })
          ).status,
          404,
        );
        assert.equal(
          (await api(`${path}/${randomUUID()}`, alice.access_token)).status,
          404,
        );
        assert.equal(
          (await api('/booking/not-a-uuid/documents', alice.access_token))
            .status,
          400,
        );
        await db.booking.update({
          where: { id: bookingId },
          data: { status: 'SUBMITTED' },
        });
        assert.equal((await upload(pdf)).status, 403);
        assert.equal(
          (
            await api(`${path}/${documentId}`, alice.access_token, {
              method: 'DELETE',
            })
          ).status,
          403,
        );
        assert.equal(
          (await api(`${path}/${documentId}`, alice.access_token)).status,
          200,
        );
        await db.booking.update({
          where: { id: bookingId },
          data: { status: 'DRAFT' },
        });
        assert.equal(
          (
            await api(`${path}/${documentId}`, alice.access_token, {
              method: 'DELETE',
            })
          ).status,
          200,
        );
        assert.equal(await db.document.count({ where: { id: documentId } }), 0);
        assert.equal(
          (await fetch(saved.body.url)).status,
          404,
          'Object bytes must also be removed',
        );
      },
    );
    await t.test(
      'PDF, JPEG, and DOCX formats are accepted (PNG round-trip checked above)',
      async () => {
        assert.equal((await upload(jpeg, 'image/jpeg', 'id.jpg')).status, 201);
        assert.equal((await upload(pdf)).status, 201);
        assert.equal(
          (
            await upload(
              docx,
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'referral.docx',
            )
          ).status,
          201,
        );
      },
    );
    await t.test(
      '10 MiB boundary is accepted; a larger file is rejected without metadata',
      async () => {
        const large = Buffer.alloc(10 * 1024 * 1024);
        pdf.copy(large);
        assert.equal((await upload(large)).status, 201);
        const count = await db.document.count({ where: { bookingId } });
        assert.equal(
          (await upload(Buffer.alloc(large.length + 1))).status,
          413,
        );
        assert.equal(await db.document.count({ where: { bookingId } }), count);
      },
    );
  },
);
