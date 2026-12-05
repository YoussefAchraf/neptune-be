/**
 * INTEGRATION  The two Prisma adapters against a REAL Postgres (npm run test:integration).
 * Needs DATABASE_URL pointing at a migrated database: CI provides it (service container + migrate deploy);
 * locally: docker compose up -d postgres && npm run db:deploy. Each test starts from an empty users table.
 */
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import type { IDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgUserReadRepository } from '../../src/infrastructure/repositories/PgUserReadRepository';
import { PgUserRepository } from '../../src/infrastructure/repositories/PgUserRepository';
import { makeUser } from '../fixtures/makeUser';

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) throw new Error('DATABASE_URL is required for integration tests');

let database: IDatabase;

beforeAll(() => {
  database = createDatabase(databaseUrl);
});

beforeEach(async () => {
  await database.prisma.$executeRaw`TRUNCATE TABLE session_photos, moderator_regions, organization_invites, organization_members, organization_regions, organizations, health_follow_ups, export_audits, surf_sessions, community_reports, spot_forecasts, spots, email_tokens, refresh_tokens, users`;
});

afterAll(async () => {
  await database.disconnect();
});

describe('PgUserRepository (write side)', () => {
  it('round-trips an entity and finds it by lowercase email', async () => {
    const repo = new PgUserRepository(database.prisma);
    const user = makeUser({ email: 'Mixed@Example.com' });
    await repo.save(user);
    const found = await repo.findByEmail('MIXED@example.com');
    expect(found?.toProps()).toEqual(user.toProps());
  });

  it('maps the unique-email violation to AppError CONFLICT', async () => {
    const repo = new PgUserRepository(database.prisma);
    await repo.save(makeUser({ email: 'dup@example.com' }));
    await expect(repo.save(makeUser({ email: 'dup@example.com' }))).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});

describe('PgUserReadRepository (read side)', () => {
  it('lists newest first, bounded, without the password hash', async () => {
    const writes = new PgUserRepository(database.prisma);
    await writes.save(makeUser({ email: 'old@example.com', now: new Date('2026-01-01T00:00:00Z') }));
    await writes.save(makeUser({ email: 'new@example.com', now: new Date('2026-01-02T00:00:00Z') }));

    const items = await new PgUserReadRepository(database.prisma).listRecent(1);

    expect(items.map((i) => i.email)).toEqual(['new@example.com']);
    expect(items[0]).not.toHaveProperty('passwordHash');
  });

  it('the database enforces the role enum', async () => {
    await expect(
      database.prisma.$executeRaw`INSERT INTO users (id, email, password_hash, display_name, platform_role, updated_at)
        VALUES (gen_random_uuid(), 'x@example.com', 'h', 'a', 'superuser', now())`,
    ).rejects.toThrow();
  });

  it('reads the current user (whoami) without the password hash, and round-trips verification', async () => {
    const user = makeUser({ email: 'me@example.com', displayName: 'Me', preferredSport: 'surf' });
    user.markEmailVerified(new Date('2026-01-02T00:00:00Z'));
    await new PgUserRepository(database.prisma).save(user);
    const me = await new PgUserReadRepository(database.prisma).findCurrentUser(user.id);
    expect(me).toMatchObject({ email: 'me@example.com', displayName: 'Me', platformRole: 'waterman', preferredSport: 'surf' });
    expect(me?.emailVerifiedAt).toEqual(new Date('2026-01-02T00:00:00Z'));
    expect(me).not.toHaveProperty('passwordHash');
    const reloaded = await new PgUserRepository(database.prisma).findById(user.id);
    expect(reloaded?.isEmailVerified).toBe(true);
    expect(await new PgUserReadRepository(database.prisma).findCurrentUser('00000000-0000-4000-8000-0000000000ff')).toBeNull();
  });
});
