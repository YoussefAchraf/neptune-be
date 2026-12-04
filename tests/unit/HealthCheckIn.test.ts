/**
 * TEST UNIT  HealthFollowUp symptom rules, User consent transitions, and the daily job retrying a reminder whose
 * email failed (not marked sent) while never sending a delivered one twice.
 */
import { HealthFollowUp } from '../../src/domain/entities/HealthFollowUp';
import { User } from '../../src/domain/entities/User';
import type { IAccountMailer } from '../../src/domain/interfaces/IAccountMailer';
import { RunDailyJobsUseCase } from '../../src/use-cases/jobs/commands/RunDailyJobsUseCase';
import { InMemoryHealthStore } from '../helpers/inMemoryHealthStore';
import { InMemoryUserStore } from '../helpers/inMemoryUserStore';
import { FixedClock, silentLogger } from '../helpers/testDoubles';

const base = { id: 'f1', surfSessionId: 's1', userId: 'u1', reportedAt: new Date('2026-01-01T00:00:00Z') };

describe('HealthFollowUp', () => {
  it('accepts known distinct symptoms and a lone none', () => {
    expect(HealthFollowUp.create({ ...base, symptoms: ['otitis', 'skin_irritation'] }).props.symptoms).toEqual(['otitis', 'skin_irritation']);
    expect(HealthFollowUp.create({ ...base, symptoms: ['none'] }).props.symptoms).toEqual(['none']);
  });

  it.each([[[]], [['none', 'otitis']], [['otitis', 'otitis']], [['flu']]])('refuses %j', (symptoms) => {
    expect(() => HealthFollowUp.create({ ...base, symptoms: symptoms as never })).toThrow(expect.objectContaining({ code: 'VALIDATION_FAILED' }));
  });
});

describe('User health consent', () => {
  it('grants once per version and withdraws idempotently', () => {
    const t0 = new Date('2026-01-01T00:00:00Z');
    const t1 = new Date('2026-02-01T00:00:00Z');
    const user = User.create({ id: 'u1', email: 'a@b.co', passwordHash: 'x', displayName: 'A', now: t0 });
    user.grantHealthConsent('v1', t0);
    user.grantHealthConsent('v1', t1);
    expect(user.healthConsentAt).toEqual(t0);
    user.grantHealthConsent('v2', t1);
    expect(user.healthConsentVersion).toBe('v2');
    user.withdrawHealthConsent(t1);
    user.withdrawHealthConsent(t1);
    expect(user.healthConsentAt).toBeNull();
    expect(user.healthConsentVersion).toBeNull();
  });
});

describe('RunDailyJobsUseCase', () => {
  it('retries a failed reminder on the next run and never resends a delivered one', async () => {
    const clock = new FixedClock(new Date('2026-03-10T12:00:00Z'));
    const users = new InMemoryUserStore();
    for (const id of ['u1', 'u2']) {
      const user = User.create({ id, email: `${id}@example.com`, passwordHash: 'x', displayName: id, now: clock.now() });
      user.grantHealthConsent('v1', clock.now());
      await users.save(user);
    }
    const store = new InMemoryHealthStore(users);
    const endedAt = new Date(clock.now().getTime() - 30 * 60 * 60 * 1000);
    store.addSession({ id: 's1', userId: 'u1', startedAt: endedAt, endedAt });
    store.addSession({ id: 's2', userId: 'u2', startedAt: endedAt, endedAt });
    let down = true;
    const sent: string[] = [];
    const mailer = {
      sendHealthReminder: async ({ to }: { to: string }) => {
        if (down && to.startsWith('u2')) throw new Error('smtp down');
        sent.push(to);
      },
    } as unknown as IAccountMailer;
    const job = new RunDailyJobsUseCase(store, mailer, clock, silentLogger, { healthEnabled: true });

    expect(await job.execute()).toMatchObject({ healthReminders: 1, healthRemindersFailed: 1 });
    down = false;
    expect(await job.execute()).toMatchObject({ healthReminders: 1, healthRemindersFailed: 0 });
    expect(await job.execute()).toMatchObject({ healthReminders: 0 });
    expect(sent).toEqual(['u1@example.com', 'u2@example.com']);
  });

  it('sends no reminder when the health feature is off', async () => {
    const users = new InMemoryUserStore();
    const store = new InMemoryHealthStore(users);
    const mailer = { sendHealthReminder: jest.fn() } as unknown as IAccountMailer;
    const report = await new RunDailyJobsUseCase(store, mailer, new FixedClock(), silentLogger, { healthEnabled: false }).execute();
    expect(report.healthReminders).toBe(0);
    expect(mailer.sendHealthReminder).not.toHaveBeenCalled();
  });
});
