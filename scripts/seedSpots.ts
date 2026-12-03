/**
 * SCRIPT   Loads the curated spot catalog without overwriting moderation decisions.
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
    await database.prisma.$transaction(spots.map(({ verified, ...spot }) => database.prisma.spot.upsert({
      where: { countryCode_city_name: { countryCode: spot.countryCode, city: spot.city, name: spot.name } },
      update: {},
      create: { ...spot, id: randomUUID(), status: verified ? 'verified' : 'pending' },
    })));
    process.stdout.write(`Spot seed completed.${  String.fromCharCode(10)}`);
  } finally {
    await database.disconnect();
  }
}

void main().catch(() => {
  process.stderr.write(`Spot seed failed.${  String.fromCharCode(10)}`);
  process.exitCode = 1;
});
