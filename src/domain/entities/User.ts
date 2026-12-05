/**
 * LAYER    domain/entities
 * ROLE     The User aggregate: its data AND its rules (invariants). The write side of CQRS goes
 *          through entities; nothing else may create an invalid User. Shape: contracts/domain-model.md
 *          "User" and ADR 0007 (displayName + platformRole; the org role lives on the membership).
 * PATTERN  Rich entity with a private constructor and two factories:
 *            User.create(...)          -> NEW user: validates + normalizes input (command side)
 *            User.fromPersistence(...) -> rebuild from a trusted DB row (repositories only)
 * USED BY  use-cases (commands), infrastructure/repositories (mapping), tests.
 * RULES    No framework imports, no I/O, no clock/random: id and time are passed in (deterministic
 *          tests). Expose read-only getters; change state only through intention-revealing methods
 *          (disable(), markEmailVerified()), never by setting fields from outside.
 */
import type { PlatformRole, UserStatus } from '../constants/roles';
import { PLATFORM_ROLES } from '../constants/roles';
import type { WaterSport } from '../constants/waterSports';
import { WATER_SPORTS } from '../constants/waterSports';
import { AppError } from '../errors/AppError';

export interface IUserProps {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  platformRole: PlatformRole;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  preferredSport: WaterSport | null;
  homeRegion: string | null;
  healthConsentAt: Date | null;
  healthConsentVersion: string | null;
  deletionRequestedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateUserInput {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  platformRole?: PlatformRole;
  preferredSport?: WaterSport | null;
  homeRegion?: string | null;
  now: Date;
}

export interface IUserProfileChanges {
  displayName?: string;
  preferredSport?: WaterSport | null;
  homeRegion?: string | null;
}

const EMAIL_RE =/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DISPLAY_NAME_MAX = 50;
const HOME_REGION_MAX = 100;

export class User {
  private constructor(private props: IUserProps) {}

  static create(input: ICreateUserInput): User {
    const email = input.email.trim().toLowerCase();
    const displayName = input.displayName.trim();
    const platformRole = input.platformRole ?? 'waterman';
    const preferredSport = input.preferredSport ?? null;
    const homeRegion = input.homeRegion?.trim() || null;

    const fields: Record<string, string> = {};
    if (email.length > 254 || !EMAIL_RE.test(email)) fields['email'] = 'validation.email';
    if (displayName.length < 1 || displayName.length > DISPLAY_NAME_MAX) fields['displayName'] = 'validation.length';
    if (!PLATFORM_ROLES.includes(platformRole)) fields['platformRole'] = 'validation.enum';
    if (preferredSport !== null && !WATER_SPORTS.includes(preferredSport)) fields['preferredSport'] = 'validation.enum';
    if (homeRegion !== null && homeRegion.length > HOME_REGION_MAX) fields['homeRegion'] = 'validation.length';
    if (Object.keys(fields).length > 0) throw AppError.validation(fields);

    return new User({
      id: input.id,
      email,
      passwordHash: input.passwordHash,
      displayName,
      platformRole,
      status: 'active',
      emailVerifiedAt: null,
      preferredSport,
      homeRegion,
      healthConsentAt: null,
      healthConsentVersion: null,
      deletionRequestedAt: null,
      createdAt: input.now,
      updatedAt: input.now,
    });
  }

  static fromPersistence(props: IUserProps): User {
    return new User({ ...props });
  }

  disable(now: Date): void {
    this.props = { ...this.props, status: 'disabled', updatedAt: now };
  }

  /** Idempotent: the first verification time is kept. */
  markEmailVerified(now: Date): void {
    if (this.props.emailVerifiedAt) return;
    this.props = { ...this.props, emailVerifiedAt: now, updatedAt: now };
  }

  /** The hash comes from IPasswordHasher; password rules are checked before hashing (use case + schema). */
  changePassword(passwordHash: string, now: Date): void {
    this.props = { ...this.props, passwordHash, updatedAt: now };
  }

  /** Absent field = unchanged; null clears an optional field (account.yaml updateProfile). Same rules as create(). */
  updateProfile(changes: IUserProfileChanges, now: Date): void {
    const next = { ...this.props };
    const fields: Record<string, string> = {};
    if (changes.displayName !== undefined) {
      next.displayName = changes.displayName.trim();
      if (next.displayName.length < 1 || next.displayName.length > DISPLAY_NAME_MAX) fields['displayName'] = 'validation.length';
    }
    if (changes.preferredSport !== undefined) {
      next.preferredSport = changes.preferredSport;
      if (next.preferredSport !== null && !WATER_SPORTS.includes(next.preferredSport)) fields['preferredSport'] = 'validation.enum';
    }
    if (changes.homeRegion !== undefined) {
      next.homeRegion = changes.homeRegion?.trim() || null;
      if (next.homeRegion !== null && next.homeRegion.length > HOME_REGION_MAX) fields['homeRegion'] = 'validation.length';
    }
    if (Object.keys(fields).length > 0) throw AppError.validation(fields);
    this.props = { ...next, updatedAt: now };
  }

  /** Platform role change (task 014: moderator assignment). Callers check the actor is a super admin. */
  changePlatformRole(platformRole: PlatformRole, now: Date): void {
    if (this.props.platformRole === platformRole) return;
    this.props = { ...this.props, platformRole, updatedAt: now };
  }

  /** GDPR erasure request (task 013): sign-in stops at once, the daily purge deletes the user 30 days later. Idempotent. */
  requestDeletion(now: Date): void {
    if (this.props.deletionRequestedAt) return;
    this.props = { ...this.props, deletionRequestedAt: now, updatedAt: now };
  }

  get isDeletionRequested(): boolean {
    return this.props.deletionRequestedAt !== null;
  }

  /** Health-data consent (GDPR Art. 9, task 009). Idempotent: the first consent time of a version is kept. */
  grantHealthConsent(version: string, now: Date): void {
    if (this.props.healthConsentAt && this.props.healthConsentVersion === version) return;
    this.props = { ...this.props, healthConsentAt: now, healthConsentVersion: version, updatedAt: now };
  }

  /** Idempotent. The caller deletes the user's follow-ups in the same request (Q-008 b). */
  withdrawHealthConsent(now: Date): void {
    if (!this.props.healthConsentAt) return;
    this.props = { ...this.props, healthConsentAt: null, healthConsentVersion: null, updatedAt: now };
  }

  get id(): string {
    return this.props.id;
  }
  get email(): string {
    return this.props.email;
  }
  get passwordHash(): string {
    return this.props.passwordHash;
  }
  get displayName(): string {
    return this.props.displayName;
  }
  get platformRole(): PlatformRole {
    return this.props.platformRole;
  }
  get status(): UserStatus {
    return this.props.status;
  }
  get isEmailVerified(): boolean {
    return this.props.emailVerifiedAt !== null;
  }
  get emailVerifiedAt(): Date | null {
    return this.props.emailVerifiedAt;
  }
  get preferredSport(): WaterSport | null {
    return this.props.preferredSport;
  }
  get homeRegion(): string | null {
    return this.props.homeRegion;
  }
  get healthConsentAt(): Date | null {
    return this.props.healthConsentAt;
  }
  get healthConsentVersion(): string | null {
    return this.props.healthConsentVersion;
  }
  get deletionRequestedAt(): Date | null {
    return this.props.deletionRequestedAt;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  /** Snapshot for repositories (write side). Never send it to a client - use a presenter. */
  toProps(): IUserProps {
    return { ...this.props };
  }
}
