/**
 * LAYER    modules (composition root)
 * ROLE     The feature registry: the ordered list of modules app.ts mounts under /v1.
 * RULES    One line per feature. Optional/demo features are switched by config here, never inside app.ts.
 */
import { createAccountModule } from './accountModule';
import { createAssistantModule } from './assistantModule';
import { createAuthModule } from './authModule';
import { createExportModule } from './exportModule';
import { createSpotModule } from './spotModule';
import { createSurfSessionModule } from './surfSessionModule';
import type { FeatureModuleFactory } from './types';

export function featureModules(): FeatureModuleFactory[] {
  return [
    createAuthModule,
    createAccountModule,
    createSpotModule,
    createExportModule,
    createSurfSessionModule,
    createAssistantModule,
    // createProjectsModule,   <- one line per real feature
  ];
}
