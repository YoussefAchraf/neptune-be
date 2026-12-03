/**
 * SCRIPT   npm run db:seed-dev   (after npm run db:migrate / db:deploy)
 * ROLE     Inserts the local sign-in accounts (src/modules/devUsers.ts): one verified account per platform role
 *          and one unverified account, all with the documented dev password.
 * PATTERN  Composition root: same production wiring as server.ts (createProductionDependencies).
 * RULES    Idempotent. ALWAYS refuses NODE_ENV=production - there is no override.
 */
import { loadConfig } from '../src/config/env';
import { seedDevUsers } from '../src/modules/devUsers';
import { createProductionDependencies } from '../src/modules/productionDependencies';

async function run(): Promise<void> {
  const config = loadConfig();
  if (config.nodeEnv === 'production') {
    throw new Error('db:seed-dev refuses NODE_ENV=production (accounts with a known password)');
  }
  const { deps, database } = createProductionDependencies(config);
  try {
    const { created, existing } = await seedDevUsers(deps);
    console.log(`dev users: ${created} created, ${existing} already present`);
  } finally {
    await database.disconnect();
  }
}

run().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
