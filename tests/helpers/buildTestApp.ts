/**
 * TEST HELPER  Builds the REAL Express app (src/app.ts) with in-memory dependencies. e2e tests use it with
 * supertest: every middleware, route, controller, use case and presenter runs for real; only the
 * adapters at the edge are swapped. Returns the doubles so tests can arrange data and simulate outages.
 */
import type { Express } from 'express';
import { FakeAccountMailer } from './fakeAccountMailer';
import { InMemoryAccountDataStore } from './inMemoryAccountDataStore';
import { InMemoryBillingStore } from './inMemoryBillingStore';
import { InMemoryEmailTokenStore } from './inMemoryEmailTokenStore';
import { InMemoryHealthStore } from './inMemoryHealthStore';
import { InMemoryModerationStore } from './inMemoryModerationStore';
import { InMemoryOrganizationStore } from './inMemoryOrganizationStore';
import { InMemoryPhotoStore } from './inMemoryPhotoStore';
import { InMemoryRefreshTokenStore } from './inMemoryRefreshTokenStore';
import { InMemoryUserStore } from './inMemoryUserStore';
import { emptyAnalytics } from './testDoubles';
import { FixedClock, SequenceIds, SwitchProbe, fakeHasher, silentLogger } from './testDoubles';
import { buildApp } from '../../src/app';
import type { IAssistantModel } from '../../src/domain/interfaces/IAssistantModel';
import type { IBillingGateway } from '../../src/domain/interfaces/IBillingGateway';
import { CryptoSecureTokenGenerator } from '../../src/infrastructure/security/CryptoSecureTokenGenerator';
import { JwtAccessTokenService } from '../../src/infrastructure/security/JwtAccessTokenService';
import { FakeBillingGateway } from '../../src/infrastructure/services/FakeBillingGateway';
import type { ISharedDependencies } from '../../src/modules/types';

export const TEST_JWT_SECRET = 'test-only-access-secret-0123456789abcdef';

export interface ITestApp {
  app: Express;
  deps: ISharedDependencies;
  store: InMemoryUserStore;
  refreshTokens: InMemoryRefreshTokenStore;
  emailTokens: InMemoryEmailTokenStore;
  accountMailer: FakeAccountMailer;
  clock: FixedClock;
  probe: SwitchProbe;
  health: InMemoryHealthStore;
  organizations: InMemoryOrganizationStore;
  billing: InMemoryBillingStore;
  moderation: InMemoryModerationStore;
  photos: InMemoryPhotoStore;
}

export interface ITestAppOptions {
  assistantModel?: IAssistantModel;
  /** HEALTH_FEATURES_ENABLED (default true in tests, so the health routes are reachable). */
  healthEnabled?: boolean;
  /** Payment provider (default: the fake gateway, like a dev setup without Stripe keys). */
  billingGateway?: IBillingGateway;
  /** Photo budget in bytes (default 150 MB, like the env default). */
  photoBudgetBytes?: number;
  /** JOBS_TOKEN (default null: the jobs route refuses every call). */
  jobsToken?: string | null;
}

export function buildTestApp(options: ITestAppOptions = {}): ITestApp {
  const store = new InMemoryUserStore();
  const refreshTokens = new InMemoryRefreshTokenStore();
  const emailTokens = new InMemoryEmailTokenStore();
  const accountMailer = new FakeAccountMailer();
  const clock = new FixedClock();
  const probe = new SwitchProbe('postgres');
  const health = new InMemoryHealthStore(store);
  const organizations = new InMemoryOrganizationStore(store);
  const billing = new InMemoryBillingStore(organizations);
  const accountData = new InMemoryAccountDataStore(store, health, organizations);
  const moderation = new InMemoryModerationStore(store);
  const photos = new InMemoryPhotoStore();
  const deps: ISharedDependencies = {
    logger: silentLogger,
    clock,
    ids: new SequenceIds(),
    hasher: fakeHasher,
    // Real adapters: the JWT service and the token generator are pure (no I/O), so e2e tests sign and verify real tokens.
    accessTokens: new JwtAccessTokenService(TEST_JWT_SECRET, 900),
    secureTokens: new CryptoSecureTokenGenerator(),
    authSettings: { refreshTokenTtlMs: 30 * 24 * 60 * 60 * 1000, refreshCookiePath: '/v1/auth', cookieSecure: false },
    accountMailer,
    forecastProvider: { fetch: async () => [] },
    assistantModel: options.assistantModel ?? null,
    features: { health: options.healthEnabled ?? true },
    jobsToken: options.jobsToken ?? null,
    photoBudgetBytes: options.photoBudgetBytes ?? 150 * 1024 * 1024,
    billingGateway: options.billingGateway ?? new FakeBillingGateway(),
    appBaseUrl: 'http://localhost:3000',
    repositories: { accountData, analytics: emptyAnalytics, billing, moderation, photos, organizations, healthFollowUps: health, dailyJobs: health, exports: { batch: async () => [], audit: async () => {} }, surfSessions: { create: async () => {}, updateOwned: async () => false, findOwned: async () => null, listOwned: async () => [], summaryFor: async () => ({ sessions: 0, minutes: 0, spots: 0, pollutionReports: 0, offSeasonSessions: 0, offSeasonMinutes: 0, firstSessionAt: null, byMonth: [], favoriteSpot: null }) }, spotForecasts: { findBySpotId: async () => null, save: async () => {} }, spotReads: { listVerified: async () => [], findVerifiedById: async () => null }, spotSignals: { recent: async () => [], forSpot: async () => ({ recentReports: 0, latestReportAt: null, sessions: 0, pollutionReports: 0, debris: 0, chemical: 0, bacteriological: 0, health: { reports: 0, otitis: 0, gastroenteritis: 0, skinIrritation: 0, none: 0 } }), addCommunityReport: async () => {}, purgeCommunityReports: async () => 0 }, users: store, userReads: store, refreshTokens, emailTokens },
    probes: [probe],
  };
  const app = buildApp(deps, {
    corsOrigins: ['http://localhost:3000'],
    requestBodyLimit: '100kb',
    trustProxy: false,
  });
  return { app, deps, store, refreshTokens, emailTokens, accountMailer, clock, probe, health, organizations, billing, moderation, photos };
}
