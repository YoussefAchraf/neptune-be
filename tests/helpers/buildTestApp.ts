/**
 * TEST HELPER  Builds the REAL Express app (src/app.ts) with in-memory dependencies. e2e tests use it with
 * supertest: every middleware, route, controller, use case and presenter runs for real; only the
 * adapters at the edge are swapped. Returns the doubles so tests can arrange data and simulate outages.
 */
import type { Express } from 'express';
import { FakeAccountMailer } from './fakeAccountMailer';
import { InMemoryEmailTokenStore } from './inMemoryEmailTokenStore';
import { InMemoryGreetingStore } from './inMemoryGreetingStore';
import { InMemoryRefreshTokenStore } from './inMemoryRefreshTokenStore';
import { InMemoryUserStore } from './inMemoryUserStore';
import { FixedClock, SequenceIds, SwitchProbe, fakeHasher, silentLogger } from './testDoubles';
import { buildApp } from '../../src/app';
import { CryptoSecureTokenGenerator } from '../../src/infrastructure/security/CryptoSecureTokenGenerator';
import { JwtAccessTokenService } from '../../src/infrastructure/security/JwtAccessTokenService';
import type { ISharedDependencies } from '../../src/modules/types';

export const TEST_JWT_SECRET = 'test-only-access-secret-0123456789abcdef';

export interface ITestApp {
  app: Express;
  deps: ISharedDependencies;
  store: InMemoryUserStore;
  greetings: InMemoryGreetingStore;
  refreshTokens: InMemoryRefreshTokenStore;
  emailTokens: InMemoryEmailTokenStore;
  accountMailer: FakeAccountMailer;
  clock: FixedClock;
  probe: SwitchProbe;
}

export function buildTestApp(options: { demoRoutes?: boolean } = {}): ITestApp {
  const store = new InMemoryUserStore();
  const greetings = new InMemoryGreetingStore();
  const refreshTokens = new InMemoryRefreshTokenStore();
  const emailTokens = new InMemoryEmailTokenStore();
  const accountMailer = new FakeAccountMailer();
  const clock = new FixedClock();
  const probe = new SwitchProbe('postgres');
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
    repositories: { spotReads: { listVerified: async () => [], findVerifiedById: async () => null }, users: store, userReads: store, greetings, greetingReads: greetings, refreshTokens, emailTokens },
    probes: [probe],
  };
  const app = buildApp(deps, {
    corsOrigins: ['http://localhost:3000'],
    requestBodyLimit: '100kb',
    demoRoutes: options.demoRoutes ?? true,
    trustProxy: false,
  });
  return { app, deps, store, greetings, refreshTokens, emailTokens, accountMailer, clock, probe };
}
