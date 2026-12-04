/**
 * LAYER    use-cases/account/queries
 * ROLE     GET /v1/account/export (task 013, GDPR Art. 15 / 20): one JSON document with everything Neptune holds
 *          about the caller - profile and consents, surf sessions (with the conditions copy), health check-ins,
 *          organization membership and submitted spots.
 * RULES    Never the password hash or any token. The account.yaml AccountExport keys come first.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IAccountData, IAccountDataRepository } from '../../../domain/interfaces/IAccountDataRepository';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IMembershipLookup } from '../../../domain/interfaces/IOrganizationRepository';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';
import { toCurrentUserView } from '../../auth/queries/GetCurrentUserUseCase';
import type { ICurrentUserView } from '../../auth/queries/GetCurrentUserUseCase';

export interface IAccountExport {
  exportedAt: Date;
  user: ICurrentUserView;
  surfSessions: IAccountData['surfSessions'];
  healthFollowUps: IAccountData['healthFollowUps'];
  consents: { healthConsentAt: Date | null; healthConsentVersion: string | null };
  emailVerifiedAt: Date | null;
  organizationMembership: IAccountData['membership'];
  spotSubmissions: IAccountData['spotSubmissions'];
}

export class ExportAccountDataUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly accountData: IAccountDataRepository,
    private readonly memberships: IMembershipLookup,
    private readonly clock: IClock,
  ) {}

  async execute(userId: string): Promise<IAccountExport> {
    const user = await this.users.findById(userId);
    if (!user || user.isDeletionRequested) throw AppError.unauthenticated('Session no longer valid');
    const [data, membership] = await Promise.all([this.accountData.exportFor(userId), this.memberships.findMembershipOf(userId)]);
    return {
      exportedAt: this.clock.now(),
      user: toCurrentUserView(user, membership),
      surfSessions: data.surfSessions,
      healthFollowUps: data.healthFollowUps,
      consents: { healthConsentAt: user.healthConsentAt, healthConsentVersion: user.healthConsentVersion },
      emailVerifiedAt: user.emailVerifiedAt,
      organizationMembership: data.membership,
      spotSubmissions: data.spotSubmissions,
    };
  }
}
