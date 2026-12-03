/**
 * LAYER    domain/interfaces (PORT - read side of CQRS)
 * ROLE     What QUERY use cases need: ready-to-show read models, shaped for the screen, fetched in one
 *          optimized query. No entity, no invariants - reads never change state.
 * PATTERN  Pragmatic CQRS (single database): commands -> IUserRepository + entities;
 *          queries -> this port + read DTOs. Implemented by infrastructure/repositories/PgUserReadRepository.ts.
 * RULES    Read models are plain readonly data (I<Thing>ListItem, I<Thing>Details). Select only the
 *          columns the read model needs - never passwordHash. Always bound list sizes (limit).
 */
import type { PlatformRole, UserStatus } from '../constants/roles';
import type { WaterSport } from '../constants/waterSports';

export interface IUserListItem {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly platformRole: PlatformRole;
  readonly status: UserStatus;
  readonly createdAt: Date;
}

/** The signed-in user as whoami shows it (auth.yaml 2.0.0 User, minus the organization, added in task 010). */
export interface ICurrentUserDetails {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly platformRole: PlatformRole;
  readonly status: UserStatus;
  readonly emailVerifiedAt: Date | null;
  readonly healthConsentAt: Date | null;
  readonly preferredSport: WaterSport | null;
  readonly homeRegion: string | null;
  readonly createdAt: Date;
}

export interface IUserReadRepository {
  /** Newest first, at most `limit` rows. */
  listRecent(limit: number): Promise<IUserListItem[]>;
  /** One indexed read by primary key; null when the user no longer exists. */
  findCurrentUser(id: string): Promise<ICurrentUserDetails | null>;
}
