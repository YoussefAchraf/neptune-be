/**
 * SCRIPT   Loads the curated spot catalog without overwriting moderation decisions (missing spots only).
 */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { loadConfig } from '../src/config/env';
import { createDatabase } from '../src/infrastructure/database/prismaClient';

const row = z.strictObject({
  name: z.string().min(1).max(100), city: z.string().min(1).max(100),
  countryCode: z.enum(['FR', 'ES', 'PT', 'GB']), adminAreaCode: z.string().min(1).max(10),
  lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
  timezone: z.enum(['Europe/Paris', 'Europe/Madrid', 'Europe/Lisbon', 'Europe/London']),
  seabed: z.enum(['sand', 'rock', 'reef', 'mixed', 'unknown']),
  breakType: z.enum(['beach', 'reef', 'point', 'rivermouth', 'other']),
  verified: z.boolean(),
});

async function main(): Promise<void> {
  const source = await readFile(resolve(__dirname, '../prisma/seed-data/spots.json'), 'utf8');
  const spots = z.array(row).parse(JSON.parse(source));
  const database = createDatabase(loadConfig().databaseUrl);
  try {
    // One INSERT ... ON CONFLICT DO NOTHING on (countryCode, city, name): atomic, idempotent, and never
    // overwrites moderation decisions. One statement instead of one upsert per spot inside a transaction,
    // which exceeded Prisma's 5 s transaction timeout against a remote database (P2028 on Neon).
    const { count } = await database.prisma.spot.createMany({
      data: spots.map(({ verified, ...spot }) => ({ ...spot, id: randomUUID(), status: verified ? 'verified' : 'pending' })),
      skipDuplicates: true,
    });
    process.stdout.write(`Inserted ${String(count)} new spot(s).${String.fromCharCode(10)}`);
    process.stdout.write(`Spot seed completed.${  String.fromCharCode(10)}`);
  } finally {
    await database.disconnect();
  }
}

void main().catch(() => {
  process.stderr.write(`Spot seed failed.${  String.fromCharCode(10)}`);
  process.exitCode = 1;
});
