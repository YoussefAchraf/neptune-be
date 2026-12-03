/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     POST /v1/account/register (account.yaml 1.0.0): a new address gets an unverified account and a
 *          verification link (48 h); an address that already has an account gets an "already registered" email.
 * RULES    No user enumeration: both paths return the same (nothing), both pay one password hash, and the email
 *          is sent WITHOUT awaiting it (failures logged), so neither the answer nor its timing reveals accounts.
 *          A concurrent duplicate (unique violation -> CONFLICT) is treated like "already registered".
 *          Password rule beyond length: must not equal the email (validation.passwordWeak). Never log the email.
 */
import type { IssueEmailTokenUseCase } from './IssueEmailTokenUseCase';
import { User } from '../../../domain/entities/User';
import { AppError } from '../../../domain/errors/AppError';
import { ERROR_CODES } from '../../../domain/errors/errorCodes';
import type { IAccountMailer, MailLocale } from '../../../domain/interfaces/IAccountMailer';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IPasswordHasher } from '../../../domain/interfaces/IPasswordHasher';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';

export interface IRegisterCommand {
  email: string;
  password: string;
  displayName: string;
  locale: MailLocale;
}

export class RegisterUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly hasher: IPasswordHasher,
    private readonly issueEmailToken: IssueEmailTokenUseCase,
    private readonly mailer: IAccountMailer,
    private readonly clock: IClock,
    private readonly ids: IIdGenerator,
    private readonly logger: ILogger,
  ) {}

  async execute(command: IRegisterCommand): Promise<void> {
    const email = command.email.trim().toLowerCase();
    if (command.password.toLowerCase() === email) throw AppError.validation({ password: 'validation.passwordWeak' });

    const passwordHash = await this.hasher.hash(command.password);
    if (await this.users.findByEmail(email)) {
      this.alreadyRegistered(email, command.locale);
      return;
    }

    const user = User.create({ id: this.ids.next(), email, passwordHash, displayName: command.displayName, now: this.clock.now() });
    try {
      await this.users.save(user);
    } catch (error) {
      if (error instanceof AppError && error.code === ERROR_CODES.CONFLICT) {
        this.alreadyRegistered(email, command.locale);
        return;
      }
      throw error;
    }
    const token = await this.issueEmailToken.execute({ userId: user.id, purpose: 'verify_email' });
    this.logger.info('account.registered', { userId: user.id });
    this.mailer
      .sendVerification({ to: email, locale: command.locale, displayName: user.displayName, token })
      .catch((error: unknown) => this.logger.error('email.send_failed', { kind: 'verification', userId: user.id, error: String(error) }));
  }

  private alreadyRegistered(email: string, locale: MailLocale): void {
    this.logger.info('account.register_existing_email');
    this.mailer
      .sendAlreadyRegistered({ to: email, locale })
      .catch((error: unknown) => this.logger.error('email.send_failed', { kind: 'alreadyRegistered', error: String(error) }));
  }
}
