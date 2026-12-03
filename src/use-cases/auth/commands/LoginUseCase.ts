/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND = changes state)
 * ROLE     POST /v1/auth/login: check email + password and open a session (auth.yaml 2.0.0 login).
 * PATTERN  Command use case: write port lookup -> password check -> account state checks -> IssueSessionUseCase.
 * RULES    No user enumeration: unknown email and wrong password give the SAME error, and an unknown email
 *          still pays one password verification (against a dummy hash) so timing does not reveal accounts.
 *          403 only AFTER a correct password: FORBIDDEN (disabled) or EMAIL_NOT_VERIFIED. Never log the email.
 */
import type { ISessionTokens, IssueSessionUseCase } from './IssueSessionUseCase';
import { AppError } from '../../../domain/errors/AppError';
import { ERROR_CODES } from '../../../domain/errors/errorCodes';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IPasswordHasher } from '../../../domain/interfaces/IPasswordHasher';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';
import type { ICurrentUserView } from '../queries/GetCurrentUserUseCase';

export interface ILoginCommand {
  email: string;
  password: string;
}

export interface ILoginResult {
  /** Same view as GET /whoami so the client gets one user shape (organization joins in task 010). */
  user: ICurrentUserView;
  tokens: ISessionTokens;
}

const DUMMY_PASSWORD = 'neptune-timing-equalizer';

export class LoginUseCase {
  private dummyHash: Promise<string> | null = null;

  constructor(
    private readonly users: IUserRepository,
    private readonly hasher: IPasswordHasher,
    private readonly issueSession: IssueSessionUseCase,
    private readonly logger: ILogger,
  ) {}

  async execute(command: ILoginCommand): Promise<ILoginResult> {
    const user = await this.users.findByEmail(command.email.trim().toLowerCase());
    if (!user) {
      this.dummyHash ??= this.hasher.hash(DUMMY_PASSWORD);
      await this.hasher.verify(command.password, await this.dummyHash);
      throw invalidCredentials();
    }
    if (!(await this.hasher.verify(command.password, user.passwordHash))) throw invalidCredentials();
    if (user.status === 'disabled') throw AppError.forbidden('Account disabled');
    if (!user.isEmailVerified) throw new AppError(ERROR_CODES.EMAIL_NOT_VERIFIED, 'Email address not verified', 403);

    const tokens = await this.issueSession.execute({ userId: user.id, platformRole: user.platformRole });
    this.logger.info('auth.login', { userId: user.id });
    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        platformRole: user.platformRole,
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt,
        healthConsentAt: user.healthConsentAt,
        preferredSport: user.preferredSport,
        homeRegion: user.homeRegion,
        createdAt: user.createdAt,
        organization: null,
      },
      tokens,
    };
  }
}

function invalidCredentials(): AppError {
  return new AppError(ERROR_CODES.INVALID_CREDENTIALS, 'Invalid email or password', 401);
}
