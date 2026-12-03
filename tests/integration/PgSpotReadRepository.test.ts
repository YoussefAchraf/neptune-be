/**
 * INTEGRATION  Verified catalog reads against migrated PostgreSQL.
 */
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import type { IDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgSpotReadRepository } from '../../src/infrastructure/repositories/PgSpotReadRepository';

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) throw new Error('DATABASE_URL is required for integration tests');

let database: IDatabase;
let repository: PgSpotReadRepository;
const verified = '00000000-0000-4000-8000-000000000001';
const pending = '00000000-0000-4000-8000-000000000002';
const outside = '00000000-0000-4000-8000-000000000003';

beforeAll(() => {
  database = createDatabase(databaseUrl);
  repository = new PgSpotReadRepository(database.prisma);
});

afterAll(async () => {
  await database.disconnect();
});

beforeEach(async () => {
  await database.prisma.spot.deleteMany();
  const base = { city: 'Biarritz', countryCode: 'FR', adminAreaCode: '64', timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', lat: 43.5, lng: -1.5 } as const;
  await database.prisma.spot.createMany({ data: [
    { ...base, id: verified, name: 'Grande Plage\u00e9', status: 'verified' },
    { ...base, id: pending, name: 'Pending Beach', status: 'pending' },
    { ...base, id: outside, name: 'West Beach', lat: 48, status: 'verified' },
  ] });
});

it('filters to verified spots inside inclusive bounds', async () => {
  const bounds = { minLat: 43, maxLat: 43.5, minLng: -2, maxLng: -1.5 };
  const items = await repository.listVerified({ bounds }, 10);
  expect(items.map(({ id }) => id)).toEqual([verified]);
});

it('matches name and city case-insensitively, treats wildcards literally and bounds results', async () => {
  expect((await repository.listVerified({ query: 'BIARRITZ' }, 1)).map(({ id }) => id)).toEqual([verified]);
  expect((await repository.listVerified({ query: 'wEsT' }, 10)).map(({ id }) => id)).toEqual([outside]);
  expect((await repository.listVerified({ query: 'gr\u00e1nde plagee' }, 10)).map(({ id }) => id)).toEqual([verified]);
  expect(await repository.listVerified({ query: 'Plage' }, 10)).toEqual([]);
  expect(await repository.listVerified({ query: '%' }, 10)).toEqual([]);
});

it('returns detail only for verified spots', async () => {
  expect(await repository.findVerifiedById(verified)).toMatchObject({ id: verified, timezone: 'Europe/Paris' });
  expect(await repository.findVerifiedById(pending)).toBeNull();
});
