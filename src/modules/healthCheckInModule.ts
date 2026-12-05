/**
 * LAYER    modules (composition root)
 * ROLE     Health check-ins and daily jobs (task 009). Four routers (one resource each), one controller.
 *          Not to be confused with healthModule.ts (the /health and /ready probes).
 */
import type { FeatureModuleFactory, ISharedDependencies } from './types';
import { HealthCheckInController } from '../interface/controllers/HealthCheckInController';
import { authenticate } from '../interface/middlewares/authenticateMiddleware';
import { featureRoutes, healthConsentRoutes, healthFollowUpRoutes, jobsRoutes } from '../interface/routes/healthCheckInRoutes';
import { GrantHealthConsentUseCase } from '../use-cases/account/commands/GrantHealthConsentUseCase';
import { PurgeDeletedAccountsUseCase } from '../use-cases/account/commands/PurgeDeletedAccountsUseCase';
import { WithdrawHealthConsentUseCase } from '../use-cases/account/commands/WithdrawHealthConsentUseCase';
import { SubmitFollowUpUseCase } from '../use-cases/health/commands/SubmitFollowUpUseCase';
import { ListPendingFollowUpsUseCase } from '../use-cases/health/queries/ListPendingFollowUpsUseCase';
import type { IDailyJobStep } from '../use-cases/jobs/commands/RunDailyJobsUseCase';
import { RunDailyJobsUseCase } from '../use-cases/jobs/commands/RunDailyJobsUseCase';
import { PurgeCommunityReportsUseCase } from '../use-cases/spots/commands/PurgeCommunityReportsUseCase';

/** Extra daily job steps contributed by later tasks: the GDPR account purge (task 013), the community report purge (task 028). */
export function dailyJobSteps(deps: ISharedDependencies): IDailyJobStep[] {
  const purge = new PurgeDeletedAccountsUseCase(deps.repositories.accountData, deps.logger);
  const communityPurge = new PurgeCommunityReportsUseCase(deps.repositories.spotSignals);
  return [
    { name: 'accountPurge', run: async (now) => ({ ...(await purge.execute(now)) }) },
    { name: 'communityReports', run: async (now) => ({ ...(await communityPurge.execute(now)) }) },
  ];
}

function controllerFor(deps: ISharedDependencies): HealthCheckInController {
  const { users, healthFollowUps, dailyJobs } = deps.repositories;
  return new HealthCheckInController({
    grantConsent: new GrantHealthConsentUseCase(users, deps.clock, deps.repositories.organizations),
    withdrawConsent: new WithdrawHealthConsentUseCase(users, healthFollowUps, deps.clock, deps.logger),
    listPending: new ListPendingFollowUpsUseCase(users, healthFollowUps, deps.clock),
    submitFollowUp: new SubmitFollowUpUseCase(users, healthFollowUps, deps.ids, deps.clock),
    runDailyJobs: new RunDailyJobsUseCase(dailyJobs, deps.accountMailer, deps.clock, deps.logger,
      { healthEnabled: deps.features.health, extraSteps: dailyJobSteps(deps) }),
  }, deps.features);
}

export const createFeaturesModule: FeatureModuleFactory = (deps) => ({
  name: 'features', basePath: '/features', router: featureRoutes(controllerFor(deps)),
});

export const createHealthConsentModule: FeatureModuleFactory = (deps) => ({
  name: 'health-consent', basePath: '/account/health-consent',
  router: healthConsentRoutes(controllerFor(deps), authenticate({ accessTokens: deps.accessTokens }), deps.features.health),
});

export const createHealthFollowUpModule: FeatureModuleFactory = (deps) => ({
  name: 'health-follow-ups', basePath: '/health-follow-ups',
  router: healthFollowUpRoutes(controllerFor(deps), authenticate({ accessTokens: deps.accessTokens }), deps.features.health),
});

export const createJobsModule: FeatureModuleFactory = (deps) => ({
  name: 'jobs', basePath: '/internal/jobs', router: jobsRoutes(controllerFor(deps), deps.jobsToken),
});
