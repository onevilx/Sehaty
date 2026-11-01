// Explicit local test runner: migrate only sihaty_test; never reset a database.
const { spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');
process.loadEnvFile('.env');

(async () => {
  const source = new URL(process.env.DATABASE_URL);
  if (!['localhost', '127.0.0.1'].includes(source.hostname)) {
    throw new Error('Run from backend/ with a local PostgreSQL DATABASE_URL');
  }
  const testUrl = new URL(source);
  testUrl.pathname = '/sihaty_test';
  const admin = new PrismaClient();
  try {
    const exists =
      await admin.$queryRaw`SELECT 1 FROM pg_database WHERE datname = 'sihaty_test'`;
    if (!exists.length)
      await admin.$executeRawUnsafe('CREATE DATABASE sihaty_test');
  } finally {
    await admin.$disconnect();
  }
  const env = {
    ...process.env,
    DATABASE_URL: testUrl.toString(),
    NODE_ENV: 'test',
  };
  for (const args of [
    ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
    [
      'node_modules/jest/bin/jest.js',
      '--config',
      'test/jest-booking-holds.json',
      '--runInBand',
      '--no-cache',
      '--runTestsByPath',
      'test/booking-holds.e2e-spec.ts',
    ],
  ]) {
    const result = spawnSync(process.execPath, args, { env, stdio: 'inherit' });
    if (result.status !== 0) {
      process.exitCode = result.status || 1;
      return;
    }
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
