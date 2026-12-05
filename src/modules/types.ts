/**
 * LAYER    modules (composition root)
 * ROLE     The wiring contract between the app and its features.
 *          ISharedDependencies = every adapter built ONCE per process (by server.ts, or by
 *          tests/helpers/buildTestApp.ts with in-memory doubles). Typed as PORTS, so features never
 *          learn which implementation they got (Liskov + Dependency Inversion).
 * PATTERN  Feature module: a factory (deps) -> { name, basePath, router }. app.ts mounts each under /v1.
 * RULES    Add a repository here when a feature needs one (both its write and read port). Never put
 *          request-scoped state here.
 */
import type { Router } from 'express';
import type { IAccessTokenService } from '../domain/interfaces/IAccessTokenService';
import type { IAccountDataRepository } from '../domain/interfaces/IAccountDataRepository';
import type { IAccountMailer } from '../domain/interfaces/IAccountMailer';
import type { IAnalyticsRepository } from '../domain/interfaces/IAnalyticsRepository';
import type { IAssistantModel } from '../domain/interfaces/IAssistantModel';
import type { IBillingGateway } from '../domain/interfaces/IBillingGateway';
import type { IBillingRepository } from '../domain/interfaces/IBillingRepository';
import type { IClock } from '../domain/interfaces/IClock';
import type { IDailyJobsRepository } from '../domain/interfaces/IDailyJobsRepository';
import type { IEmailTokenRepository } from '../domain/interfaces/IEmailTokenRepository';
import type { IExportRepository } from '../domain/interfaces/IExportRepository';
import type { IForecastProvider } from '../domain/interfaces/IForecastProvider';
import type { IHealthFollowUpRepository } from '../domain/interfaces/IHealthFollowUpRepository';
import type { IIdGenerator } from '../domain/interfaces/IIdGenerator';
import type { ILogger } from '../domain/interfaces/ILogger';
import type { IModerationRepository } from '../domain/interfaces/IModerationRepository';
import type { IOrganizationRepository } from '../domain/interfaces/IOrganizationRepository';
import type { IPasswordHasher } from '../domain/interfaces/IPasswordHasher';
import type { IPhotoStore } from '../domain/interfaces/IPhotoStore';
import type { IReadinessProbe } from '../domain/interfaces/IReadinessProbe';
import type { IRefreshTokenRepository } from '../domain/interfaces/IRefreshTokenRepository';
import type { ISecureTokenGenerator } from '../domain/interfaces/ISecureTokenGenerator';
import type { ISpotForecastRepository } from '../domain/interfaces/ISpotForecastRepository';
import type { ISpotReadRepository } from '../domain/interfaces/ISpotReadRepository';
import type { ISpotSignalRepository } from '../domain/interfaces/ISpotSignalRepository';
import type { ISurfSessionRepository } from '../domain/interfaces/ISurfSessionRepository';
import type { IUserReadRepository } from '../domain/interfaces/IUserReadRepository';
import type { IUserRepository } from '../domain/interfaces/IUserRepository';





export interface IRepositories {
  accountData: IAccountDataRepository;
  analytics: IAnalyticsRepository;
  billing: IBillingRepository;
  moderation: IModerationRepository;
  photos: IPhotoStore;
  organizations: IOrganizationRepository;
  healthFollowUps: IHealthFollowUpRepository;
  dailyJobs: IDailyJobsRepository;
  exports: IExportRepository;
  surfSessions: ISurfSessionRepository;
  spotForecasts: ISpotForecastRepository;
  spotReads: ISpotReadRepository;
  spotSignals: ISpotSignalRepository;
  users: IUserRepository;
  userReads: IUserReadRepository;
  refreshTokens: IRefreshTokenRepository;
  emailTokens: IEmailTokenRepository;
}

/** Auth settings from config (plain values, no I/O): session lifetime and cookie scope. */
export interface IAuthSettings {
  refreshTokenTtlMs: number;
  refreshCookiePath: string;
  cookieSecure: boolean;
}

export interface ISharedDependencies {
  logger: ILogger;
  clock: IClock;
  ids: IIdGenerator;
  hasher: IPasswordHasher;
  accessTokens: IAccessTokenService;
  secureTokens: ISecureTokenGenerator;
  authSettings: IAuthSettings;
  forecastProvider: IForecastProvider;
  /** null = no assistant configured (no API key). */
  assistantModel: IAssistantModel | null;
  accountMailer: IAccountMailer;
  /** Feature flags from config (task 009: health check-ins). */
  features: { health: boolean };
  /** Payment provider (task 012): Stripe, or the fake gateway when no key is configured. */
  billingGateway: IBillingGateway;
  /** Frontend origin, for links the browser follows (billing return URLs). */
  appBaseUrl: string;
  /** Photo storage budget in bytes (task 015, ADR 0010). */
  photoBudgetBytes: number;
  /** Bearer token of the daily jobs route; null = every call is refused. */
  jobsToken: string | null;
  repositories: IRepositories;
  probes: IReadinessProbe[];
}

export interface IFeatureModule {
  /** Feature name, used in logs. */
  name: string;
  /** Mounted under /v1 + basePath (plural kebab-case resource, e.g. "/projects"). */
  basePath: string;
  router: Router;
  /**
   * Optional router mounted at the site root AFTER every /v1 module (task 030: the terminal version answers
   * curl on the backend URL itself). It must call next() for paths it does not own (/v1, /health, /ready).
   */
  rootRouter?: Router;
}

export type FeatureModuleFactory = (deps: ISharedDependencies) => IFeatureModule;
