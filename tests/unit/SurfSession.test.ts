import type { SessionContent } from '../../src/domain/entities/SurfSession';
import { SurfSession } from '../../src/domain/entities/SurfSession';
import { spotLocalTime } from '../../src/domain/services/spotLocalTime';

const now = new Date('2026-03-29T12:00:00Z');
const content: SessionContent = { spotId: 'spot', startedAt: new Date('2026-03-29T00:30:00Z'), endedAt: new Date('2026-03-29T01:30:00Z'),
  swimmersCount: null, watermenCount: 0, fishingBoatsCount: null, leisureBoatsCount: null, sailingBoatsCount: null,
  productsUsed: [], productsOther: null, pollutionLevel: 'none', pollutionTypes: [], notes: null };

it('converts a DST transition and rejects nonexistent and ambiguous times', () => {
  expect(spotLocalTime('2026-03-29', '01:30', 'Europe/Paris', 'startTime')).toEqual(content.startedAt);
  expect(spotLocalTime('2026-03-29', '03:30', 'Europe/Paris', 'endTime')).toEqual(content.endedAt);
  expect(() => spotLocalTime('2026-03-29', '02:30', 'Europe/Paris', 'startTime')).toThrow();
  expect(() => spotLocalTime('2026-10-25', '02:30', 'Europe/Paris', 'startTime')).toThrow();
});

it('derives duration and recomputes moderation after edits', () => {
  const session = SurfSession.create('session', 'user', content, null, now);
  expect(session.record).toMatchObject({ durationMinutes: 60, reviewStatus: 'not_flagged' });
  expect(session.update({ ...content, pollutionLevel: 'low', pollutionTypes: ['chemical'] }, now).record.reviewStatus).toBe('unreviewed');
  expect(session.update({ ...content, pollutionLevel: 'moderate', pollutionTypes: ['debris'] }, now).record.reviewStatus).toBe('unreviewed');
});

it.each<Partial<SessionContent>>([
  { watermenCount: 10001 }, { productsUsed: ['other'] }, { productsUsed: ['fuel', 'fuel'] }, { productsOther: 'text' },
  { pollutionTypes: ['debris'] }, { pollutionLevel: 'high' }, { pollutionLevel: 'low', pollutionTypes: ['debris', 'debris'] },
  { endedAt: content.startedAt }, { endedAt: new Date('2026-03-29T14:00:00Z') },
  { startedAt: new Date('2026-02-01T00:00:00Z') }, { notes: 'x'.repeat(501) },
])('rejects invalid session content %j', (changes) => {
  expect(() => SurfSession.create('session', 'user', { ...content, ...changes }, null, now)).toThrow('Validation failed');
});
