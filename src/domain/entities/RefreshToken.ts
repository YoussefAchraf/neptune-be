/**
 * LAYER    domain/entities
 * ROLE     One refresh token of a sign-in "family" (ADR 0002 rotation + reuse detection; stored in
 *          Postgres per ADR 0008). Only the SHA-256 hash of the token is ever held - the raw value lives
 *          in the client's httpOnly cookie.
 * PATTERN  Rich entity: create() for a new token, fromPersistence() for rows; state changes through
 *          rotate() / revoke(); isUsable(now) answers the only question the use cases ask.
 * RULES    No I/O, no clock: time is passed in. A rotated or revoked token is never usable again; presenting
 *          it is a reuse signal (RefreshSessionUseCase revokes the whole family).
 */
import { AppError } from '../errors/AppError';

export interface IRefreshTokenProps {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  rotatedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface ICreateRefreshTokenInput {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  now: Date;
  ttlMs: number;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

export class RefreshToken {
  private constructor(private props: IRefreshTokenProps) {}

  static create(input: ICreateRefreshTokenInput): RefreshToken {
    if (!SHA256_HEX.test(input.tokenHash) || input.ttlMs <= 0) {
      throw AppError.validation({ tokenHash: 'validation.format' });
    }
    return new RefreshToken({
      id: input.id,
      userId: input.userId,
      familyId: input.familyId,
      tokenHash: input.tokenHash,
      expiresAt: new Date(input.now.getTime() + input.ttlMs),
      rotatedAt: null,
      revokedAt: null,
      createdAt: input.now,
    });
  }

  static fromPersistence(props: IRefreshTokenProps): RefreshToken {
    return new RefreshToken({ ...props });
  }

  isUsable(now: Date): boolean {
    return this.props.rotatedAt === null && this.props.revokedAt === null && this.props.expiresAt > now;
  }

  /** True when the token was already rotated or revoked: presenting it again means it leaked. */
  get wasConsumed(): boolean {
    return this.props.rotatedAt !== null || this.props.revokedAt !== null;
  }

  rotate(now: Date): void {
    this.props = { ...this.props, rotatedAt: now };
  }

  revoke(now: Date): void {
    if (this.props.revokedAt) return;
    this.props = { ...this.props, revokedAt: now };
  }

  get id(): string {
    return this.props.id;
  }
  get userId(): string {
    return this.props.userId;
  }
  get familyId(): string {
    return this.props.familyId;
  }
  get tokenHash(): string {
    return this.props.tokenHash;
  }
  get expiresAt(): Date {
    return this.props.expiresAt;
  }

  toProps(): IRefreshTokenProps {
    return { ...this.props };
  }
}
