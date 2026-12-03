/**
 * LAYER    domain/entities
 * ROLE     A single-use token sent by email (contracts/domain-model.md "EmailToken"): verify the email address
 *          (48 h) or reset the password (1 h). Only the SHA-256 hash is held - the raw token lives in the link.
 * PATTERN  Rich entity: create() / fromPersistence(); consume(now) is the only state change.
 * RULES    No I/O, no clock. A consumed or expired token is never usable again. A new token of the same purpose
 *          invalidates older unused ones (IEmailTokenRepository.invalidateUnused, called by the use cases).
 */
import { AppError } from '../errors/AppError';

export const EMAIL_TOKEN_PURPOSES = ['verify_email', 'reset_password'] as const;
export type EmailTokenPurpose = (typeof EMAIL_TOKEN_PURPOSES)[number];

/** Lifetimes from contracts/openapi/account.yaml (verification link 48 h, reset link 1 h). */
export const EMAIL_TOKEN_TTL_MS: Readonly<Record<EmailTokenPurpose, number>> = {
  verify_email: 48 * 60 * 60 * 1000,
  reset_password: 60 * 60 * 1000,
};

export interface IEmailTokenProps {
  id: string;
  userId: string;
  purpose: EmailTokenPurpose;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

export class EmailToken {
  private constructor(private props: IEmailTokenProps) {}

  static create(input: { id: string; userId: string; purpose: EmailTokenPurpose; tokenHash: string; now: Date }): EmailToken {
    if (!SHA256_HEX.test(input.tokenHash)) throw AppError.validation({ tokenHash: 'validation.format' });
    return new EmailToken({
      id: input.id,
      userId: input.userId,
      purpose: input.purpose,
      tokenHash: input.tokenHash,
      expiresAt: new Date(input.now.getTime() + EMAIL_TOKEN_TTL_MS[input.purpose]),
      usedAt: null,
      createdAt: input.now,
    });
  }

  static fromPersistence(props: IEmailTokenProps): EmailToken {
    return new EmailToken({ ...props });
  }

  isUsable(purpose: EmailTokenPurpose, now: Date): boolean {
    return this.props.purpose === purpose && this.props.usedAt === null && this.props.expiresAt > now;
  }

  consume(now: Date): void {
    this.props = { ...this.props, usedAt: now };
  }

  get id(): string {
    return this.props.id;
  }

  get userId(): string {
    return this.props.userId;
  }

  get purpose(): EmailTokenPurpose {
    return this.props.purpose;
  }

  get tokenHash(): string {
    return this.props.tokenHash;
  }

  get expiresAt(): Date {
    return this.props.expiresAt;
  }

  get usedAt(): Date | null {
    return this.props.usedAt;
  }

  toProps(): IEmailTokenProps {
    return { ...this.props };
  }
}
