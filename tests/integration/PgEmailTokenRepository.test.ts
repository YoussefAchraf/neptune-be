/**
 * INTEGRATION  PgEmailTokenRepository (+ PgRefreshTokenRepository.revokeAllForUser) against a REAL Postgres
 * (npm run test:integration). Needs DATABASE_URL pointing at a migrated database. Each test starts from empty tables.
 */
import { EmailToken } from '../../src/domain/entities/EmailToken';
import type { EmailTokenPurpose } from '../../src/domain/entities/EmailToken';
import { RefreshToken } from '../../src/domain/entities/RefreshToken';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import type { IDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgEmailTokenRepository } from '../../src/infrastructure/repositories/PgEmailTokenRepository';
import { PgRefreshTokenRepository } from '../../src/infrastructure/repositories/PgRefreshTokenRepository';
import { PgUserRepository } from '../../src/infrastructure/repositories/PgUserRepository';
import { makeUser } from '../fixtures/makeUser';

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) throw new Error('DATABASE_URL is required for integration tests');

let database: IDatabase;
const now = new Date('2026-01-01T00:00:00.000Z');

function emailToken(n: number, userId: string, purpose: EmailTokenPurpose): EmailToken {
  return EmailToken.create({
    id: `00000000-0000-4000-c000-${String(n).padStart(12, '0')}`,
    userId,
    purpose,
    tokenHash: n.toString(16).repeat(64).slice(0, 64),
    now,
  });
}

async function savedUser(): Promise<string> {
  const user = makeUser();
  await new PgUserRepository(database.prisma).save(user);
  return user.id;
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

describe('PgEmailTokenRepository', () => {
  it('saves, finds by hash and persists consumption (single use)', async () => {
    const userId = await savedUser();
    const repo = new PgEmailTokenRepository(database.prisma);
    const token = emailToken(1, userId, 'verify_email');
    await repo.save(token);

    const found = await repo.findByHash(token.tokenHash);
    expect(found?.isUsable('verify_email', now)).toBe(true);
    expect(found?.isUsable('reset_password', now)).toBe(false);
    expect(found?.expiresAt.toISOString()).toBe('2026-01-03T00:00:00.000Z'); // 48 h

    found?.consume(now);
    if (found) await repo.save(found);
    expect((await repo.findByHash(token.tokenHash))?.isUsable('verify_email', now)).toBe(false);
    expect(await repo.findByHash('f'.repeat(64))).toBeNull();
  });

  it('invalidates only the unused tokens of the given user and purpose', async () => {
    const userId = await savedUser();
    const otherUserId = await savedUser();
    const repo = new PgEmailTokenRepository(database.prisma);
    const verify = emailToken(1, userId, 'verify_email');
    const reset = emailToken(2, userId, 'reset_password');
    const otherVerify = emailToken(3, otherUserId, 'verify_email');
    for (const token of [verify, reset, otherVerify]) await repo.save(token);

    await repo.invalidateUnused(userId, 'verify_email', now);

    expect((await repo.findByHash(verify.tokenHash))?.usedAt?.toISOString()).toBe(now.toISOString());
    expect((await repo.findByHash(reset.tokenHash))?.isUsable('reset_password', now)).toBe(true);
    expect((await repo.findByHash(otherVerify.tokenHash))?.isUsable('verify_email', now)).toBe(true);
  });

  it('rejects a duplicate token hash and deletes tokens with their user (ON DELETE CASCADE)', async () => {
    const userId = await savedUser();
    const repo = new PgEmailTokenRepository(database.prisma);
    const token = emailToken(1, userId, 'reset_password');
    await repo.save(token);
    const clash = EmailToken.create({ id: '00000000-0000-4000-c000-000000000099', userId, purpose: 'verify_email', tokenHash: token.tokenHash, now });
    await expect(repo.save(clash)).rejects.toThrow();

    await database.prisma.user.delete({ where: { id: userId } });
    expect(await repo.findByHash(token.tokenHash)).toBeNull();
  });
});

describe('PgRefreshTokenRepository.revokeAllForUser', () => {
  it('revokes every family of the user and leaves other users alone', async () => {
    const userId = await savedUser();
    const otherUserId = await savedUser();
    const repo = new PgRefreshTokenRepository(database.prisma);
    const make = (n: number, owner: string, familyId: string): RefreshToken =>
      RefreshToken.create({ id: `00000000-0000-4000-d000-${String(n).padStart(12, '0')}`, userId: owner, familyId, tokenHash: String(n).repeat(64).slice(0, 64), now, ttlMs: 60_000 });
    const a = make(1, userId, '00000000-0000-4000-a000-000000000001');
    const b = make(2, userId, '00000000-0000-4000-a000-000000000002');
    const other = make(3, otherUserId, '00000000-0000-4000-a000-000000000003');
    for (const token of [a, b, other]) await repo.save(token);

    await repo.revokeAllForUser(userId, now);

    expect((await repo.findByHash(a.tokenHash))?.isUsable(now)).toBe(false);
    expect((await repo.findByHash(b.tokenHash))?.isUsable(now)).toBe(false);
    expect((await repo.findByHash(other.tokenHash))?.isUsable(now)).toBe(true);
  });
});
