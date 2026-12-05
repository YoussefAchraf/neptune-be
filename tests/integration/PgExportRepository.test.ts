import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgExportRepository } from '../../src/infrastructure/repositories/PgExportRepository';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const repository = new PgExportRepository(database.prisma);
const from = new Date('2000-01-01');
const to = new Date('2000-02-01');
const actor = '00000000-0000-4000-8000-000000008001';

afterAll(async () => {
  await database.prisma.exportAudit.deleteMany({ where: { userId: actor } });
  await database.prisma.user.deleteMany({ where: { id: actor } });
  await database.disconnect();
});

it('writes an export audit with UTC filters and completed row count', async () => {
  await database.prisma.user.create({ data: { id: actor, email: 'export-audit@example.test', displayName: 'Export Audit', passwordHash: 'test' } });
  const filter = { from, to, spotId: null, regions: null };
  expect(await repository.batch(filter)).toEqual([]);
  await repository.audit({ userId: actor, organizationId: null, format: 'csv', filter, rowCount: 3 });
  expect(await database.prisma.exportAudit.findFirst({ where: { userId: actor } })).toMatchObject({ format: 'csv', rowCount: 3,
    filters: { from: from.toISOString(), to: to.toISOString() } });
});
