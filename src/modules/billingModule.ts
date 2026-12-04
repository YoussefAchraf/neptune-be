/**
 * LAYER    modules (composition root)
 * ROLE     Organization billing (task 012): the billing routes under /orgs and the Stripe webhook under
 *          /webhooks. The gateway (Stripe or fake) is chosen once in productionDependencies.ts.
 */
import type { FeatureModuleFactory, ISharedDependencies } from './types';
import { BillingController } from '../interface/controllers/BillingController';
import { authenticate } from '../interface/middlewares/authenticateMiddleware';
import { resolveOrganization } from '../interface/middlewares/organizationAccessMiddleware';
import { billingRoutes, stripeWebhookRoutes } from '../interface/routes/billingRoutes';
import { ApplyBillingEventUseCase } from '../use-cases/billing/commands/ApplyBillingEventUseCase';
import { StartCheckoutUseCase } from '../use-cases/billing/commands/StartCheckoutUseCase';
import { StartPortalUseCase } from '../use-cases/billing/commands/StartPortalUseCase';
import { GetBillingUseCase } from '../use-cases/billing/queries/GetBillingUseCase';
import { ResolveOrganizationAccessUseCase } from '../use-cases/organizations/organizationAccess';

function controllerFor(deps: ISharedDependencies): BillingController {
  const { billing, organizations, userReads } = deps.repositories;
  const applyEvent = new ApplyBillingEventUseCase(billing, deps.clock, deps.logger);
  return new BillingController(
    {
      get: new GetBillingUseCase(organizations, billing, deps.billingGateway, deps.clock),
      checkout: new StartCheckoutUseCase(deps.billingGateway, billing, userReads, applyEvent, deps.appBaseUrl, deps.logger),
      portal: new StartPortalUseCase(deps.billingGateway, billing, deps.appBaseUrl),
      applyEvent,
    },
    deps.billingGateway,
  );
}

export const createOrgBillingModule: FeatureModuleFactory = (deps) => ({
  name: 'org-billing',
  basePath: '/orgs',
  router: billingRoutes(
    controllerFor(deps),
    authenticate({ accessTokens: deps.accessTokens }),
    resolveOrganization(new ResolveOrganizationAccessUseCase(deps.repositories.organizations, deps.logger)),
  ),
});

export const createStripeWebhookModule: FeatureModuleFactory = (deps) => ({
  name: 'stripe-webhook',
  basePath: '/webhooks',
  router: stripeWebhookRoutes(controllerFor(deps)),
});
