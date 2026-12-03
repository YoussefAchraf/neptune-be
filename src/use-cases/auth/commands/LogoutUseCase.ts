/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND = changes state)
 * ROLE     POST /v1/auth/logout: revoke the session family of the presented refresh token.
 * RULES    Idempotent (auth.yaml): a missing, unknown or already revoked token is a success. The controller
 *          clears the cookies whatever happens here.
 */
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IRefreshTokenRepository } from '../../../domain/interfaces/IRefreshTokenRepository';
import type { ISecureTokenGenerator } from '../../../domain/interfaces/ISecureTokenGenerator';

export interface ILogoutCommand {
  refreshToken: string | undefined;
}

export class LogoutUseCase {
  constructor(
    private readonly refreshTokens: IRefreshTokenRepository,
    private readonly secureTokens: ISecureTokenGenerator,
    private readonly clock: IClock,
    private readonly logger: ILogger,
  ) {}

  async execute(command: ILogoutCommand): Promise<void> {
    if (!command.refreshToken) return;
    const stored = await this.refreshTokens.findByHash(this.secureTokens.hash(command.refreshToken));
    if (!stored) return;
    await this.refreshTokens.revokeFamily(stored.familyId, this.clock.now());
    this.logger.info('auth.logout', { userId: stored.userId });
  }
}
