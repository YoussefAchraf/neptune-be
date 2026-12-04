/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     PUT /v1/account/health-consent: the signed-in user opts in to health check-ins (GDPR Art. 9 explicit
 *          consent, task 009). Stores the time and the consent text version the user saw.
 * RULES    The version must equal HEALTH_CONSENT_VERSION (else 422: the user saw an outdated text). Idempotent.
 *          A deleted or disabled user -> 401. Returns the whoami view (healthConsent true).
 */
import { HEALTH_CONSENT_VERSION } from '../../../domain/constants/health';
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IMembershipLookup } from '../../../domain/interfaces/IOrganizationRepository';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';
import { toCurrentUserView } from '../../auth/queries/GetCurrentUserUseCase';
import type { ICurrentUserView } from '../../auth/queries/GetCurrentUserUseCase';

export class GrantHealthConsentUseCase {
  constructor(private readonly users: IUserRepository, private readonly clock: IClock, private readonly memberships: IMembershipLookup) {}

  async execute(command: { userId: string; consentVersion: string }): Promise<ICurrentUserView> {
    if (command.consentVersion !== HEALTH_CONSENT_VERSION) throw AppError.validation({ consentVersion: 'validation.consentVersion' });
    const user = await this.users.findById(command.userId);
    if (!user || user.status === 'disabled') throw AppError.unauthenticated('Session no longer valid');
    user.grantHealthConsent(command.consentVersion, this.clock.now());
    await this.users.save(user);
    return toCurrentUserView(user, await this.memberships.findMembershipOf(user.id));
  }
}
