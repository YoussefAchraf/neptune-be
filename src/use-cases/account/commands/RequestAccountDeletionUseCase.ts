/**
 * LAYER    use-cases/account/commands
 * ROLE     POST /v1/account/deletion (task 013, GDPR Art. 17): after the password check, marks the account for
 *          deletion, revokes every refresh token (all devices signed out) and emails a confirmation with the
 *          purge day. From then on sign-in answers 403 ACCOUNT_DELETED; the daily job erases the user after
 *          ACCOUNT_PURGE_DELAY_DAYS.
 * RULES    Wrong password -> 422 { password: validation.currentPassword }. The only admin of an organization that
 *          still has other members -> 409 until another admin exists (account.yaml); a sole member may leave
 *          (the organization stays for the super admin). Idempotent. A failing email is logged, not fatal.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IAccountMailer, MailLocale } from '../../../domain/interfaces/IAccountMailer';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import type { IPasswordHasher } from '../../../domain/interfaces/IPasswordHasher';
import type { IRefreshTokenRepository } from '../../../domain/interfaces/IRefreshTokenRepository';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';

export const ACCOUNT_PURGE_DELAY_DAYS = 30;

export class RequestAccountDeletionUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly refreshTokens: IRefreshTokenRepository,
    private readonly organizations: IOrganizationRepository,
    private readonly hasher: IPasswordHasher,
    private readonly mailer: IAccountMailer,
    private readonly clock: IClock,
    private readonly logger: ILogger,
  ) {}

  async execute(command: { userId: string; password: string; locale: MailLocale }): Promise<void> {
    const user = await this.users.findById(command.userId);
    if (!user || user.status === 'disabled') throw AppError.unauthenticated('Session no longer valid');
    if (!(await this.hasher.verify(command.password, user.passwordHash))) throw AppError.validation({ password: 'validation.currentPassword' });

    const membership = await this.organizations.findMembershipOf(user.id);
    if (membership?.orgRole === 'admin') {
      const seats = await this.organizations.countSeats(membership.id, this.clock.now());
      if (seats.admins <= 1 && seats.members > 1) throw AppError.conflict('Name another organization admin before deleting your account');
    }

    const now = this.clock.now();
    const alreadyRequested = user.isDeletionRequested;
    user.requestDeletion(now);
    await this.users.save(user);
    await this.refreshTokens.revokeAllForUser(user.id, now);
    if (alreadyRequested) return;
    this.logger.info('account.deletion_requested', { userId: user.id });
    const purgeOn = new Date(now.getTime() + ACCOUNT_PURGE_DELAY_DAYS * 86_400_000).toISOString().slice(0, 10);
    await this.mailer
      .sendAccountDeletionScheduled({ to: user.email, locale: command.locale, displayName: user.displayName, purgeOn })
      .catch(() => this.logger.warn('account.deletion_email_failed', { userId: user.id }));
  }
}
