/**
 * LAYER    modules (composition root)
 * ROLE     Local sign-in accounts with a KNOWN password, for development and the local stack check: one verified
 *          account per platform role plus one unverified account (exercises EMAIL_NOT_VERIFIED). Inserted
 *          through the CreateUserUseCase COMMAND, so every invariant applies. Used by scripts/seedDevUsers.ts.
 * RULES    Never in production: the caller refuses NODE_ENV=production with no override (a known password on a
 *          public deployment is an open door). Idempotent: an existing email is skipped. The password is
 *          documented in docs/features/auth.md; it is not a secret because these accounts only exist locally.
 */
import type { ISharedDependencies } from './types';
import type { PlatformRole } from '../domain/constants/roles';
import { AppError } from '../domain/errors/AppError';
import { ERROR_CODES } from '../domain/errors/errorCodes';
import { CreateUserUseCase } from '../use-cases/users/commands/CreateUserUseCase';

export const DEV_USER_PASSWORD = 'neptune-dev-password';

export const DEV_USERS: ReadonlyArray<{ email: string; displayName: string; platformRole: PlatformRole; emailVerified: boolean }> = [
  { email: 'admin@neptune.local', displayName: 'Dev Super Admin', platformRole: 'super_admin', emailVerified: true },
  { email: 'moderator@neptune.local', displayName: 'Dev Moderator', platformRole: 'moderator', emailVerified: true },
  { email: 'waterman@neptune.local', displayName: 'Dev Waterman', platformRole: 'waterman', emailVerified: true },
  { email: 'unverified@neptune.local', displayName: 'Dev Unverified', platformRole: 'waterman', emailVerified: false },
];

export interface IDevSeedResult {
  created: number;
  existing: number;
}

export async function seedDevUsers(deps: ISharedDependencies): Promise<IDevSeedResult> {
  const createUser = new CreateUserUseCase(deps.repositories.users, deps.hasher, deps.clock, deps.ids, deps.logger);
  const result: IDevSeedResult = { created: 0, existing: 0 };
  for (const user of DEV_USERS) {
    try {
      await createUser.execute({ ...user, password: DEV_USER_PASSWORD });
      result.created += 1;
    } catch (error) {
      if (error instanceof AppError && error.code === ERROR_CODES.CONFLICT) result.existing += 1;
      else throw error;
    }
  }
  deps.logger.info('dev_users.seeded', { ...result });
  return result;
}
