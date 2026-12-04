/**
 * SCRIPT   npm run db:seed-load -- --sessions 150000   (dev only, task 011 performance check)
 * ROLE     Inserts synthetic surf sessions (and some health follow-ups) spread over the last 2 years on the
 *          verified spots, so the organization analytics can be measured (EXPLAIN ANALYZE, < 250 ms each).
 * RULES    ALWAYS refuses NODE_ENV=production. Rows are tagged: notes = 'load-seed', so `--clear` deletes them
 *          (and only them). Synthetic users are created as `load-<n>@example.invalid` (cannot sign in: no
 *          verified email, unusable password hash). Deterministic pseudo-random generator (repeatable runs).
 */
import { randomUUID } from 'node:crypto';
import { loadConfig } from '../src/config/env';
import { createDatabase } from '../src/infrastructure/database/prismaClient';

const TAG = 'load-seed';
const PRODUCTS = ['sunscreen', 'perfume_deodorant', 'moisturizer', 'makeup', 'fuel', 'cigarettes', 'fertilizers_pesticides', 'paints', 'other'] as const;
const LEVELS = ['none', 'none', 'none', 'low', 'low', 'moderate', 'high'] as const;
const TYPES = ['debris', 'chemical', 'bacteriological'] as const;
const SYMPTOMS = ['none', 'none', 'none', 'otitis', 'gastroenteritis', 'skin_irritation'] as const;

function arg(name: string, fallback: number): number {
  const index = process.argv.indexOf(`--${name}`);
  const value = index >= 0 ? Number(process.argv[index + 1]) : fallback;
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

let seed = 42;
function random(): number {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;

async function run(): Promise<void> {
  const config = loadConfig();
  if (config.nodeEnv === 'production') throw new Error('db:seed-load refuses NODE_ENV=production');
  const database = createDatabase(config.databaseUrl);
  const prisma = database.prisma;
  try {
    if (process.argv.includes('--clear')) {
      const removed = await prisma.surfSession.deleteMany({ where: { notes: TAG } });
      await prisma.user.deleteMany({ where: { email: { endsWith: '@example.invalid', startsWith: 'load-' } } });
      console.log(`load seed cleared: ${removed.count} sessions`);
      return;
    }
    const total = arg('sessions', 150000);
    const spots = await prisma.spot.findMany({ where: { status: 'verified' }, select: { id: true } });
    if (spots.length === 0) throw new Error('No verified spot: run npm run db:seed-spots first');
    const userIds = Array.from({ length: 500 }, () => randomUUID());
    await prisma.user.createMany({
      data: userIds.map((id, index) => ({ id, email: `load-${index}-${id.slice(0, 8)}@example.invalid`, displayName: `Load ${index}`, passwordHash: '!', healthConsentAt: new Date(), healthConsentVersion: 'load' })),
    });
    const now = Date.now();
    const twoYears = 730 * 86400000;
    for (let done = 0; done < total; done += 2000) {
      const size = Math.min(2000, total - done);
      const sessions = Array.from({ length: size }, () => {
        const startedAt = new Date(now - Math.floor(random() * twoYears));
        const duration = 30 + Math.floor(random() * 150);
        const level = pick(LEVELS);
        return {
          id: randomUUID(), userId: pick(userIds), spotId: pick(spots).id, startedAt, endedAt: new Date(startedAt.getTime() + duration * 60000),
          durationMinutes: duration, swimmersCount: Math.floor(random() * 40), watermenCount: Math.floor(random() * 30),
          fishingBoatsCount: Math.floor(random() * 3), leisureBoatsCount: Math.floor(random() * 5), sailingBoatsCount: Math.floor(random() * 4),
          productsUsed: PRODUCTS.filter(() => random() < 0.2), pollutionLevel: level,
          pollutionTypes: level === 'none' ? [] : TYPES.filter(() => random() < 0.4),
          reviewStatus: level === 'moderate' || level === 'high' ? ('unreviewed' as const) : ('not_flagged' as const), notes: TAG,
        };
      });
      await prisma.surfSession.createMany({ data: sessions });
      const followUps = sessions.filter(() => random() < 0.3).map((session) => ({
        id: randomUUID(), surfSessionId: session.id, userId: session.userId, symptoms: [pick(SYMPTOMS)], reportedAt: session.endedAt,
      }));
      await prisma.healthFollowUp.createMany({ data: followUps });
      process.stdout.write(`\r${done + size} / ${total} sessions`);
    }
    console.log(`\nload seed done: ${total} sessions on ${spots.length} spots`);
  } finally {
    await database.disconnect();
  }
}

run().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
