/**
 * TEST E2E  Terminal version (task 028): /v1/terminal/* answers text/plain screens over the real app (every
 * middleware runs), the anonymous report goes through the water-quality signal port without CSRF, and every
 * error is a text screen too.
 */
import request from 'supertest';
import { COMMUNITY_REPORT_RATE_LIMIT } from '../../src/domain/constants/communityReports';
import type { Spot } from '../../src/domain/entities/Spot';
import { buildTestApp } from '../helpers/buildTestApp';

const ESC = '\u001b[';
const spots: Spot[] = [
  ['00000000-0000-4000-8000-000000000001', 'Grande Plage'],
  ['00000000-0000-4000-8000-000000000002', 'Cote des Basques'],
].map(([id, name]) => ({ id: id as string, name: name as string, city: 'Biarritz', countryCode: 'FR', adminAreaCode: '64', lat: 43.48, lng: -1.56,
  timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', status: 'verified', submittedBy: null, verifiedBy: null, createdAt: new Date(0), updatedAt: new Date(0) }));

function arrange(): ReturnType<typeof buildTestApp> {
  const built = buildTestApp();
  jest.spyOn(built.deps.repositories.spotReads, 'listVerified').mockResolvedValue(spots);
  jest.spyOn(built.deps.repositories.spotReads, 'findVerifiedById').mockImplementation(async (id) => spots.find((spot) => spot.id === id) ?? null);
  return built;
}

function expectText(response: request.Response): string {
  expect(response.headers['content-type']).toBe('text/plain; charset=utf-8');
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.text).not.toMatch(/<\/?(html|body|div|p|script)\b/i);
  return response.text;
}

it('home: the name, the pitch and the commands, as text, with the caller host in the commands', async () => {
  const { app } = arrange();
  const text = expectText(await request(app).get('/v1/terminal/').set('X-Forwarded-Host', 'neptune.example').expect(200));
  expect(text).toContain('Le carnet de bord des surfeurs');
  expect(text).toContain('/spots');
  expect(text).toContain('curl -sL -d');
  expect(text).toContain('neptune.example/spots/<spot>/report');
  expect(text).toContain('2 spots suivis');
  expect(text).toContain(ESC);
});

it('switches language and colors with ?lang and ?color, and ignores unknown query keys', async () => {
  const { app } = arrange();
  const text = expectText(await request(app).get('/v1/terminal/').query({ lang: 'en', color: '0', utm: 'x' }).expect(200));
  expect(text).toContain("The surfers' logbook");
  expect(text).not.toContain(ESC);
  expect(expectText(await request(app).get('/v1/terminal/').set('Accept-Language', 'en-GB,en').expect(200))).toContain('COMMANDS');
});

it('lists spots numbered by name with their water status, and opens one by number, slug or web id', async () => {
  const { app, deps } = arrange();
  jest.spyOn(deps.repositories.spotSignals, 'recent').mockResolvedValue([{ spotId: spots[0]!.id, reports: 2, latestAt: new Date('2025-12-31T22:00:00Z') }]);
  const list = expectText(await request(app).get('/v1/terminal/spots').query({ color: '0' }).expect(200));
  expect(list).toMatch(/1 {2}Cote des Basques\s+Biarritz\s+. rien/);
  expect(list).toMatch(/2 {2}Grande Plage\s+Biarritz\s+. 2 signalements/);
  for (const key of ['2', 'grande-plage', spots[0]!.id]) {
    const text = expectText(await request(app).get(`/v1/terminal/spots/${key}`).query({ color: '0' }).expect(200));
    expect(text).toContain('2. GRANDE PLAGE');
    expect(text).toContain('/spots/grande-plage/report');
  }
});

it('alerts list the spots reported in the last 72 hours', async () => {
  const { app, deps } = arrange();
  const text = expectText(await request(app).get('/v1/terminal/signals').query({ color: '0', lang: 'en' }).expect(200));
  expect(text).toContain('No pollution reported in the last 72 hours');
  jest.spyOn(deps.repositories.spotSignals, 'recent').mockResolvedValue([{ spotId: spots[1]!.id, reports: 4, latestAt: new Date('2025-12-31T23:30:00Z') }]);
  const alerts = expectText(await request(app).get('/v1/terminal/signals').query({ color: '0', lang: 'en' }).expect(200));
  expect(alerts).toMatch(/1 {2}Cote des Basques .* 4 {3}30 min ago/);
});

it('records an anonymous report without CSRF, from French words, and shows the updated signal', async () => {
  const { app, deps, clock } = arrange();
  const add = jest.spyOn(deps.repositories.spotSignals, 'addCommunityReport');
  jest.spyOn(deps.repositories.spotSignals, 'forSpot').mockResolvedValue({ recentReports: 1, latestReportAt: clock.now(), sessions: 0, pollutionReports: 1, debris: 1, chemical: 1, bacteriological: 0,
    health: { reports: 0, otitis: 0, gastroenteritis: 0, skinIrritation: 0, none: 0 } });
  const response = await request(app).post('/v1/terminal/spots/cote/report').query({ color: '0' }).type('form').send('type=d%C3%A9chets,mousse').expect(201);
  const text = expectText(response);
  expect(add).toHaveBeenCalledWith({ id: expect.any(String), spotId: spots[1]!.id, types: ['debris', 'chemical'], source: 'terminal', createdAt: clock.now() });
  expect(text).toContain('SIGNALEMENT ENREGISTR');
  expect(text).toContain('1 pollution signal');
});

it('answers unknown types, spots and paths with text screens', async () => {
  const { app, deps } = arrange();
  const add = jest.spyOn(deps.repositories.spotSignals, 'addCommunityReport');
  expect(expectText(await request(app).post('/v1/terminal/spots/1/report').type('form').send('type=lava').expect(422))).toContain('Type de pollution inconnu');
  expect(expectText(await request(app).post('/v1/terminal/spots/nowhere/report').type('form').send('type=debris').expect(404))).toContain('Spot introuvable');
  expect(expectText(await request(app).get('/v1/terminal/spots/99').expect(404))).toContain('Spot introuvable');
  expect(expectText(await request(app).get('/v1/terminal/quiz').query({ lang: 'en' }).expect(404))).toContain('does not exist in the terminal version');
  expect(add).not.toHaveBeenCalled();
});

it(`limits reports to ${COMMUNITY_REPORT_RATE_LIMIT.limit} per window and per client`, async () => {
  const { app } = arrange();
  for (let index = 0; index < COMMUNITY_REPORT_RATE_LIMIT.limit; index += 1) {
    await request(app).post('/v1/terminal/spots/1/report').type('form').send('type=debris').expect(201);
  }
  expect(expectText(await request(app).post('/v1/terminal/spots/1/report').type('form').send('type=debris').expect(429))).toContain('Trop de requ');
});

it('streams the wave animation and ends it, with a still frame when colors are off', async () => {
  const { app } = arrange();
  const still = expectText(await request(app).get('/v1/terminal/wave').query({ color: '0' }).expect(200));
  expect(still).toContain('La houle arrive');
  expect(still).not.toContain(ESC);
}, 15_000);

it('keeps the JSON API untouched: CSRF still guards the other routes', async () => {
  const { app } = arrange();
  await request(app).post('/v1/spots').send({}).expect(403);
});

describe('at the backend site root (task 030)', () => {
  it('serves the screens to curl and the report without CSRF', async () => {
    const { app, deps } = arrange();
    const add = jest.spyOn(deps.repositories.spotSignals, 'addCommunityReport');
    expect(expectText(await request(app).get('/').set('Host', 'neptune-backend.example').expect(200))).toContain('neptune-backend.example/spots/<spot>/report');
    expect(expectText(await request(app).get('/spots/2').query({ color: '0' }).expect(200))).toContain('2. GRANDE PLAGE');
    await request(app).post('/spots/2/report').type('form').send('type=debris').expect(201);
    expect(add).toHaveBeenCalledTimes(1);
    expect(expectText(await request(app).get('/quiz').expect(404))).toContain("n'existe pas");
  });

  it('sends a browser to the matching web page, and keeps the text when APP_BASE_URL is still local', async () => {
    const { app } = arrange();
    const home = await request(app).get('/').set('Accept', 'text/html').set('Host', 'localhost:4000').expect(302);
    expect(home.headers['location']).toBe('http://localhost:3000/');
    const spot = await request(app).get('/spots/grande-plage').set('Accept', 'text/html').set('Host', 'localhost:4000').expect(302);
    expect(spot.headers['location']).toBe(`http://localhost:3000/spots/${spots[0]!.id}`);
    expect((await request(app).get('/signals').set('Accept', 'text/html').set('Host', 'localhost').expect(302)).headers['location']).toBe('http://localhost:3000/map');
    expectText(await request(app).get('/').set('Accept', 'text/html').set('Host', 'neptune-backend.example').expect(200));
  });

  it('leaves the API alone: /v1 keeps its JSON 404 and its CSRF check, /health still answers', async () => {
    const { app } = arrange();
    expect((await request(app).get('/v1/nope').expect(404)).body).toMatchObject({ code: 'NOT_FOUND' });
    await request(app).post('/v1/spots').send({}).expect(403);
    await request(app).get('/health').expect(200);
  });
});
