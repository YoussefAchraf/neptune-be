/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     Mints a single-use email token (verification or password reset): older unused tokens of the same
 *          purpose are invalidated, only the hash is stored, the raw token is returned once for the email link.
 *          Shared by Register, ResendEmailVerification and RequestPasswordReset.
 * RULES    Single public method execute() (lint). The raw token is never logged.
 */
import { EmailToken } from '../../../domain/entities/EmailToken';
import type { EmailTokenPurpose } from '../../../domain/entities/EmailToken';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IEmailTokenRepository } from '../../../domain/interfaces/IEmailTokenRepository';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { ISecureTokenGenerator } from '../../../domain/interfaces/ISecureTokenGenerator';

export class IssueEmailTokenUseCase {
  constructor(
    private readonly emailTokens: IEmailTokenRepository,
    private readonly secureTokens: ISecureTokenGenerator,
    private readonly clock: IClock,
    private readonly ids: IIdGenerator,
  ) {}

  async execute(command: { userId: string; purpose: EmailTokenPurpose }): Promise<string> {
    const now = this.clock.now();
    await this.emailTokens.invalidateUnused(command.userId, command.purpose, now);
    const raw = this.secureTokens.generate();
    await this.emailTokens.save(
      EmailToken.create({ id: this.ids.next(), userId: command.userId, purpose: command.purpose, tokenHash: this.secureTokens.hash(raw), now }),
    );
    return raw;
  }
}
