/**
 * LAYER    modules (composition root)
 * ROLE     The feature registry: the ordered list of modules app.ts mounts under /v1.
 * RULES    One line per feature. Optional/demo features are switched by config here, never inside app.ts.
 */
import { createAccountModule } from './accountModule';
import { createAuthModule } from './authModule';
import { createSpotModule } from './spotModule';
import type { FeatureModuleFactory } from './types';

export function featureModules(): FeatureModuleFactory[] {
  return [
    createAuthModule,
    createAccountModule,
    createSpotModule,
    // createProjectsModule,   <- one line per real feature
  ];
}
