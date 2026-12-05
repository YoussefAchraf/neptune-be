/**
 * INTEGRATION  PgRefreshTokenRepository against a REAL Postgres (npm run test:integration).
 * Needs DATABASE_URL pointing at a migrated database. Each test starts from empty users + refresh_tokens.
 */
import { RefreshToken } from '../../src/domain/entities/RefreshToken';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import type { IDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgRefreshTokenRepository } from '../../src/infrastructure/repositories/PgRefreshTokenRepository';
import { PgUserRepository } from '../../src/infrastructure/repositories/PgUserRepository';
import { makeUser } from '../fixtures/makeUser';

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) throw new Error('DATABASE_URL is required for integration tests');

let database: IDatabase;
const now = new Date('2026-01-01T00:00:00.000Z');
const FAMILY = '00000000-0000-4000-a000-000000000001';

function token(n: number, userId: string, familyId = FAMILY): RefreshToken {
  return RefreshToken.create({
    id: `00000000-0000-4000-b000-${String(n).padStart(12, '0')}`,
    userId,
    familyId,
    tokenHash: String(n).repeat(64).slice(0, 64),
    now,
    ttlMs: 60_000,
  });
}

beforeAll(() => {
  database = createDatabase(databaseUrl);
});

afterAll(async () => {
  await database.disconnect();
});

beforeEach(async () => {
  await database.prisma.$executeRaw`TRUNCATE TABLE session_photos, moderator_regions, organization_invites, organization_members, organization_regions, organizations, health_follow_ups, export_audits, surf_sessions, community_reports, spot_forecasts, spots, email_tokens, refresh_tokens, users`;
});

describe('PgRefreshTokenRepository', () => {
  it('saves, finds by hash and persists a rotation', async () => {
    const user = makeUser();
    await new PgUserRepository(database.prisma).save(user);
    const repo = new PgRefreshTokenRepository(database.prisma);
    const first = token(1, user.id);
    await repo.save(first);

    const found = await repo.findByHash(first.tokenHash);
    expect(found?.isUsable(now)).toBe(true);
    found?.rotate(now);
    if (found) await repo.save(found);
    expect((await repo.findByHash(first.tokenHash))?.wasConsumed).toBe(true);
    expect(await repo.findByHash('f'.repeat(64))).toBeNull();
  });

  it('revokes only the given family', async () => {
    const user = makeUser();
    await new PgUserRepository(database.prisma).save(user);
    const repo = new PgRefreshTokenRepository(database.prisma);
    const otherFamily = '00000000-0000-4000-a000-000000000002';
    await repo.save(token(1, user.id));
    await repo.save(token(2, user.id));
    await repo.save(token(3, user.id, otherFamily));

    await repo.revokeFamily(FAMILY, now);

    expect((await repo.findByHash(token(1, user.id).tokenHash))?.isUsable(now)).toBe(false);
    expect((await repo.findByHash(token(2, user.id).tokenHash))?.isUsable(now)).toBe(false);
    expect((await repo.findByHash(token(3, user.id, otherFamily).tokenHash))?.isUsable(now)).toBe(true);
  });

  it('deletes the tokens with their user (ON DELETE CASCADE)', async () => {
    const user = makeUser();
    await new PgUserRepository(database.prisma).save(user);
    const repo = new PgRefreshTokenRepository(database.prisma);
    await repo.save(token(1, user.id));
    await database.prisma.user.delete({ where: { id: user.id } });
    expect(await repo.findByHash(token(1, user.id).tokenHash)).toBeNull();
  });
});
