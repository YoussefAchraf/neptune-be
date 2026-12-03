/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND = changes state)
 * ROLE     Opens (or continues) a signed-in session: a new refresh token in the family, a fresh access token
 *          and a fresh CSRF token. Shared by LoginUseCase, RefreshSessionUseCase (and the email-confirm flow
 *          in task 003) so session issuance exists in exactly one place.
 * PATTERN  Command use case called by other use cases (use-cases may depend on use-cases).
 * RULES    Single public method execute() (lint). Stores only the HASH of the refresh token; the raw values
 *          are returned once for the controller to put in cookies and are never logged.
 */
import type { PlatformRole } from '../../../domain/constants/roles';
import { RefreshToken } from '../../../domain/entities/RefreshToken';
import type { IAccessTokenService } from '../../../domain/interfaces/IAccessTokenService';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { IRefreshTokenRepository } from '../../../domain/interfaces/IRefreshTokenRepository';
import type { ISecureTokenGenerator } from '../../../domain/interfaces/ISecureTokenGenerator';

export interface IIssueSessionCommand {
  userId: string;
  platformRole: PlatformRole;
  /** Present when rotating inside an existing family (refresh); absent for a new sign-in. */
  familyId?: string;
}

export interface ISessionTokens {
  accessToken: string;
  accessTokenTtlSeconds: number;
  refreshToken: string;
  refreshExpiresAt: Date;
  csrfToken: string;
}

export class IssueSessionUseCase {
  constructor(
    private readonly refreshTokens: IRefreshTokenRepository,
    private readonly accessTokens: IAccessTokenService,
    private readonly secureTokens: ISecureTokenGenerator,
    private readonly clock: IClock,
    private readonly ids: IIdGenerator,
    private readonly refreshTtlMs: number,
  ) {}

  async execute(command: IIssueSessionCommand): Promise<ISessionTokens> {
    const now = this.clock.now();
    const refreshToken = this.secureTokens.generate();
    const stored = RefreshToken.create({
      id: this.ids.next(),
      userId: command.userId,
      familyId: command.familyId ?? this.ids.next(),
      tokenHash: this.secureTokens.hash(refreshToken),
      now,
      ttlMs: this.refreshTtlMs,
    });
    await this.refreshTokens.save(stored);
    return {
      accessToken: this.accessTokens.sign({ userId: command.userId, platformRole: command.platformRole }),
      accessTokenTtlSeconds: this.accessTokens.ttlSeconds,
      refreshToken,
      refreshExpiresAt: stored.expiresAt,
      csrfToken: this.secureTokens.generate(),
    };
  }
}
