/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND = changes state)
 * ROLE     POST /v1/auth/refresh: rotate the refresh token and issue a new access token (ADR 0002).
 * PATTERN  Command use case: find by hash -> reuse detection -> account check -> rotate -> IssueSessionUseCase
 *          in the SAME family.
 * RULES    Every failure is the same 401 UNAUTHENTICATED (the client just signs in again). Presenting a token
 *          that was already rotated or revoked means it leaked: the whole family is revoked and a warning is
 *          logged (user id only). A disabled or deleted user loses the family too.
 */
import type { ISessionTokens, IssueSessionUseCase } from './IssueSessionUseCase';
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IRefreshTokenRepository } from '../../../domain/interfaces/IRefreshTokenRepository';
import type { ISecureTokenGenerator } from '../../../domain/interfaces/ISecureTokenGenerator';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';

export interface IRefreshSessionCommand {
  /** Raw value of the refreshToken cookie; undefined when the cookie is missing. */
  refreshToken: string | undefined;
}

export class RefreshSessionUseCase {
  constructor(
    private readonly refreshTokens: IRefreshTokenRepository,
    private readonly users: IUserRepository,
    private readonly secureTokens: ISecureTokenGenerator,
    private readonly issueSession: IssueSessionUseCase,
    private readonly clock: IClock,
    private readonly logger: ILogger,
  ) {}

  async execute(command: IRefreshSessionCommand): Promise<ISessionTokens> {
    if (!command.refreshToken) throw AppError.unauthenticated('Missing refresh token');
    const now = this.clock.now();
    const stored = await this.refreshTokens.findByHash(this.secureTokens.hash(command.refreshToken));
    if (!stored) throw AppError.unauthenticated('Invalid refresh token');

    if (stored.wasConsumed) {
      await this.refreshTokens.revokeFamily(stored.familyId, now);
      this.logger.warn('auth.refresh_reuse_detected', { userId: stored.userId });
      throw AppError.unauthenticated('Invalid refresh token');
    }
    if (!stored.isUsable(now)) throw AppError.unauthenticated('Expired refresh token');

    const user = await this.users.findById(stored.userId);
    if (!user || user.status === 'disabled' || user.isDeletionRequested) {
      await this.refreshTokens.revokeFamily(stored.familyId, now);
      throw AppError.unauthenticated('Account unavailable');
    }

    stored.rotate(now);
    await this.refreshTokens.save(stored);
    return this.issueSession.execute({ userId: user.id, platformRole: user.platformRole, familyId: stored.familyId });
  }
}
