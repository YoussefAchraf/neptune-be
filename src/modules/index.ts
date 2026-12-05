/**
 * LAYER    modules (composition root)
 * ROLE     The feature registry: the ordered list of modules app.ts mounts under /v1.
 * RULES    One line per feature. Optional/demo features are switched by config here, never inside app.ts.
 */
import { createAccountModule } from './accountModule';
import { createAssistantModule } from './assistantModule';
import { createAuthModule } from './authModule';
import { createOrgBillingModule, createStripeWebhookModule } from './billingModule';
import { createExportModule } from './exportModule';
import { createFeaturesModule, createHealthConsentModule, createHealthFollowUpModule, createJobsModule } from './healthCheckInModule';
import { createAdminModeratorsModule, createModerationModule, createSpotSubmissionModule } from './moderationModule';
import { createAdminOrganizationsModule, createOrgAnalyticsModule, createOrgInvitesModule, createOrgsModule } from './organizationModule';
import { createPhotoModule, createSessionPhotoModule } from './photoModule';
import { createSpotModule } from './spotModule';
import { createSurfSessionModule } from './surfSessionModule';
import { createTerminalModule } from './terminalModule';
import type { FeatureModuleFactory } from './types';

export function featureModules(): FeatureModuleFactory[] {
  return [
    createAuthModule,
    createHealthConsentModule,
    createAccountModule,
    createSpotSubmissionModule,
    createSpotModule,
    createExportModule,
    createSessionPhotoModule,
    createSurfSessionModule,
    createPhotoModule,
    createAssistantModule,
    createFeaturesModule,
    createHealthFollowUpModule,
    createJobsModule,
    createAdminOrganizationsModule,
    createOrgsModule,
    createOrgAnalyticsModule,
    createOrgInvitesModule,
    createOrgBillingModule,
    createStripeWebhookModule,
    createModerationModule,
    createAdminModeratorsModule,
    createTerminalModule,
    // createProjectsModule,   <- one line per real feature
  ];
}
