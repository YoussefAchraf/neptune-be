/**
 * LAYER    modules (composition root)
 * ROLE     THE place that chooses production implementations for every port: Postgres repositories,
 *          bcrypt, pino, system clock, UUIDs. Shared by server.ts and scripts/ so they can never wire
 *          the app differently. Tests build their own set (tests/helpers/buildTestApp.ts).
 * RULES    One call per process. The caller owns the returned database and must disconnect it on exit.
 *          A new feature's repositories are constructed here (and declared in types.ts IRepositories).
 */
import type { ISharedDependencies } from './types';
import type { IAppConfig } from '../config/env';
import type { IDatabase } from '../infrastructure/database/prismaClient';
import { createDatabase } from '../infrastructure/database/prismaClient';
import { PgAccountDataRepository } from '../infrastructure/repositories/PgAccountDataRepository';
import { PgAnalyticsRepository } from '../infrastructure/repositories/PgAnalyticsRepository';
import { PgBillingRepository } from '../infrastructure/repositories/PgBillingRepository';
import { PgDailyJobsRepository } from '../infrastructure/repositories/PgDailyJobsRepository';
import { PgEmailTokenRepository } from '../infrastructure/repositories/PgEmailTokenRepository';
import { PgExportRepository } from '../infrastructure/repositories/PgExportRepository';
import { PgHealthFollowUpRepository } from '../infrastructure/repositories/PgHealthFollowUpRepository';
import { PgModerationRepository } from '../infrastructure/repositories/PgModerationRepository';
import { PgOrganizationRepository } from '../infrastructure/repositories/PgOrganizationRepository';
import { PgPhotoRepository } from '../infrastructure/repositories/PgPhotoRepository';
import { PgRefreshTokenRepository } from '../infrastructure/repositories/PgRefreshTokenRepository';
import { PgSpotForecastRepository } from '../infrastructure/repositories/PgSpotForecastRepository';
import { PgSpotReadRepository } from '../infrastructure/repositories/PgSpotReadRepository';
import { PgSpotSignalRepository } from '../infrastructure/repositories/PgSpotSignalRepository';
import { PgSurfSessionRepository } from '../infrastructure/repositories/PgSurfSessionRepository';
import { PgUserReadRepository } from '../infrastructure/repositories/PgUserReadRepository';
import { PgUserRepository } from '../infrastructure/repositories/PgUserRepository';
import { BcryptPasswordHasher } from '../infrastructure/security/BcryptPasswordHasher';
import { CryptoSecureTokenGenerator } from '../infrastructure/security/CryptoSecureTokenGenerator';
import { JwtAccessTokenService } from '../infrastructure/security/JwtAccessTokenService';
import { CryptoIdGenerator } from '../infrastructure/services/CryptoIdGenerator';
import { FakeBillingGateway } from '../infrastructure/services/FakeBillingGateway';
import { GenerativeLanguageAssistantModel } from '../infrastructure/services/GenerativeLanguageAssistantModel';
import { LogOnlyAccountMailer } from '../infrastructure/services/LogOnlyAccountMailer';
import { OpenMeteoForecastProvider } from '../infrastructure/services/OpenMeteoForecastProvider';
import { PinoLogger } from '../infrastructure/services/PinoLogger';
import { SmtpAccountMailer } from '../infrastructure/services/SmtpAccountMailer';
import { StripeBillingGateway } from '../infrastructure/services/StripeBillingGateway';
import { SystemClock } from '../infrastructure/services/SystemClock';




export interface IProductionDependencies {
  deps: ISharedDependencies;
  database: IDatabase;
}

export function createProductionDependencies(config: IAppConfig): IProductionDependencies {
  const database = createDatabase(config.databaseUrl);
  const logger = new PinoLogger({ level: config.logLevel });
  const deps: ISharedDependencies = {
    logger,
    forecastProvider: new OpenMeteoForecastProvider(config.forecast.weatherBaseUrl, config.forecast.marineBaseUrl),
    assistantModel: config.assistant
      ? new GenerativeLanguageAssistantModel(config.assistant.apiKey, config.assistant.model, config.assistant.baseUrl)
      : null,
    accountMailer: config.mail.smtp
      ? new SmtpAccountMailer(config.mail.smtp, config.mail.from, config.mail.appBaseUrl)
      : new LogOnlyAccountMailer(logger),
    features: { health: config.features.health },
    jobsToken: config.jobsToken,
    photoBudgetBytes: config.photoBudgetBytes,
    billingGateway: config.stripe ? new StripeBillingGateway(config.stripe) : new FakeBillingGateway(),
    appBaseUrl: config.mail.appBaseUrl,
    clock: new SystemClock(),
    ids: new CryptoIdGenerator(),
    hasher: new BcryptPasswordHasher(),
    accessTokens: new JwtAccessTokenService(config.auth.accessTokenSecret, config.auth.accessTokenTtlSeconds),
    secureTokens: new CryptoSecureTokenGenerator(),
    authSettings: {
      refreshTokenTtlMs: config.auth.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
      refreshCookiePath: config.auth.refreshCookiePath,
      cookieSecure: config.auth.cookieSecure,
    },
    repositories: {
      accountData: new PgAccountDataRepository(database.prisma),
      analytics: new PgAnalyticsRepository(database.prisma),
      billing: new PgBillingRepository(database.prisma),
      moderation: new PgModerationRepository(database.prisma),
      photos: new PgPhotoRepository(database.prisma),
      organizations: new PgOrganizationRepository(database.prisma),
      healthFollowUps: new PgHealthFollowUpRepository(database.prisma),
      dailyJobs: new PgDailyJobsRepository(database.prisma),
      exports: new PgExportRepository(database.prisma),
      surfSessions: new PgSurfSessionRepository(database.prisma),
      spotForecasts: new PgSpotForecastRepository(database.prisma),
      spotReads: new PgSpotReadRepository(database.prisma),
      spotSignals: new PgSpotSignalRepository(database.prisma),
      users: new PgUserRepository(database.prisma),
      userReads: new PgUserReadRepository(database.prisma),
      emailTokens: new PgEmailTokenRepository(database.prisma),
      refreshTokens: new PgRefreshTokenRepository(database.prisma),
    },
    probes: [database.probe],
  };
  return { deps, database };
}
