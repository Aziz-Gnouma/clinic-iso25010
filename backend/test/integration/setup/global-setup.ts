import { PrismaClient } from '@prisma/client';
import { execSync } from 'node:child_process';

/** Creates the test database if needed and applies all migrations (same SQL as production). */
export default async function globalSetup(): Promise<void> {
  const base = process.env.TEST_DATABASE_BASE ?? 'postgresql://mediclinic:mediclinic_dev_pwd@localhost:5433';
  const admin = new PrismaClient({ datasourceUrl: `${base}/mediclinic?schema=public` });
  try {
    await admin.$executeRawUnsafe('CREATE DATABASE mediclinic_test');
  } catch {
    /* already exists */
  } finally {
    await admin.$disconnect();
  }
  execSync('npx prisma migrate deploy', {
    stdio: 'ignore',
    env: { ...process.env, DATABASE_URL: `${base}/mediclinic_test?schema=public` },
  });
}
