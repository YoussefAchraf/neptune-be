import request from 'supertest';
import type { ExportRow } from '../../src/domain/interfaces/IExportRepository';
import { buildTestApp } from '../helpers/buildTestApp';

const path = '/v1/admin/exports/surf-sessions.csv';
const range = { from: '2026-01-01', to: '2026-02-01' };

it('streams safe CSV without identifiers and records the completed count', async () => {
  const { app, deps } = buildTestApp();
  const userId = 'private-user';
  const row: ExportRow = { id: 'private-session', userId, startedAt: new Date('2026-01-01T12:38Z'), endedAt: new Date('2026-01-01T13:38Z'),
    durationMinutes: 60, swimmersCount: 2, watermenCount: null, fishingBoatsCount: null, leisureBoatsCount: null, sailingBoatsCount: null,
    productsUsed: ['fuel'], pollutionLevel: 'low', pollutionTypes: ['debris'], reviewStatus: 'not_flagged',
    spot: { name: '=TEST', city: 'Town, Bay', countryCode: 'FR', adminAreaCode: '64', lat: 43, lng: -1 } };
  const batch = jest.spyOn(deps.repositories.exports, 'batch').mockResolvedValueOnce([row]).mockResolvedValueOnce([{ ...row, id: 'second-session' }]);
  const audit = jest.spyOn(deps.repositories.exports, 'audit');
  const token = deps.accessTokens.sign({ userId, platformRole: 'super_admin' });
  const response = await request(app).get(path).query(range).set('Cookie', `accessToken=${  token}`).expect(200);
  const lines = response.text.trimEnd().split(String.fromCharCode(13, 10));
  expect(lines[0]).toBe('pseudonym,spotName,city,countryCode,adminAreaCode,lat,lng,startedAt,endedAt,durationMinutes,swimmersCount,watermenCount,fishingBoatsCount,leisureBoatsCount,sailingBoatsCount,productsUsed,pollutionLevel,pollutionTypes,reviewStatus');
  expect(lines[1]).toContain(`${String.fromCharCode(34, 39)  }=TEST`);
  expect(lines[1]).toContain('2026-01-01T12:00:00.000Z');
  expect(lines[1]?.split(',')[0]).toEqual(lines[2]?.split(',')[0]);
  expect(response.text).not.toMatch(/private-user|private-session|second-session/);
  expect(batch).toHaveBeenCalledTimes(3);
  expect(audit).toHaveBeenCalledWith({ userId, organizationId: null, format: 'csv', rowCount: 2,
    filter: { from: new Date(range.from), to: new Date(range.to), spotId: null, regions: null } });
});

it('rejects missing authentication, watermen, invalid dates and excess requests', async () => {
  const { app, deps } = buildTestApp();
  const http = request(app);
  const waterman = deps.accessTokens.sign({ userId: 'waterman', platformRole: 'waterman' });
  const admin = deps.accessTokens.sign({ userId: 'admin', platformRole: 'super_admin' });
  await http.get(path).query(range).expect(401);
  await http.get(path).query(range).set('Cookie', `accessToken=${  waterman}`).expect(403);
  await http.get(path).query({ ...range, to: '2028-01-01' }).set('Cookie', `accessToken=${  admin}`).expect(422);
  for (let i = 0; i < 7; i += 1) await http.get(path).query(range).set('Cookie', `accessToken=${  admin}`).expect(200);
  await http.get(path).query(range).set('Cookie', `accessToken=${  admin}`).expect(429);
});
