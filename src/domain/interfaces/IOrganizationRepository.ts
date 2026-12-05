/**
 * LAYER    domain/interfaces (PORT)
 * ROLE     Organizations, regions, memberships and invites (task 010). Implemented by
 *          infrastructure/repositories/PgOrganizationRepository.ts (tenant methods run under row level security
 *          scoped to `organizationId`; "system" methods use the documented RLS bypass) and by
 *          tests/helpers/inMemoryOrganizationStore.ts.
 * RULES    Every tenant method takes the organization id explicitly; callers resolved it from the slug and the
 *          caller's membership first (ResolveOrganizationAccessUseCase).
 */
import type { OrganizationPlan, SubscriptionStatus } from '../constants/organizations';
import type { OrgRole } from '../constants/roles';

export interface IOrganization {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly plan: OrganizationPlan;
  readonly subscriptionStatus: SubscriptionStatus;
  readonly createdAt: Date;
}

export interface IOrganizationRegion {
  readonly countryCode: string;
  readonly adminAreaCode: string;
}

export interface IOrganizationSummary extends IOrganization {
  readonly regions: IOrganizationRegion[];
  readonly membersCount: number;
  readonly pendingInvitesCount: number;
}

export interface IOrganizationMember {
  readonly userId: string;
  readonly displayName: string;
  readonly email: string;
  readonly orgRole: OrgRole;
  readonly createdAt: Date;
}

export interface IOrganizationInvite {
  readonly id: string;
  readonly organizationId: string;
  readonly email: string;
  readonly orgRole: OrgRole;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly acceptedAt: Date | null;
  readonly invitedBy: string | null;
  readonly createdAt: Date;
}

/** The caller's organization as whoami shows it. */
export interface IMembershipView {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly orgRole: OrgRole;
}

export interface IMembershipLookup {
  /** System path: the organization the user belongs to (one per user in v1), or null. */
  findMembershipOf(userId: string): Promise<IMembershipView | null>;
}

export interface IOrganizationRepository extends IMembershipLookup {
  // --- system paths (RLS bypass) ---
  create(organization: IOrganization, regions: IOrganizationRegion[]): Promise<void>;
  findBySlug(slug: string): Promise<IOrganization | null>;
  /** Newest first, bounded. */
  listSummaries(limit: number): Promise<IOrganizationSummary[]>;
  findInviteByTokenHash(tokenHash: string): Promise<IOrganizationInvite | null>;
  /** Marks the invite accepted and inserts the membership in one transaction; false when the user already has one. */
  acceptInvite(inviteId: string, member: { organizationId: string; userId: string; orgRole: OrgRole }, now: Date): Promise<boolean>;

  // --- tenant paths (scoped to organizationId) ---
  getRegions(organizationId: string): Promise<IOrganizationRegion[]>;
  replaceRegions(organizationId: string, regions: IOrganizationRegion[]): Promise<void>;
  listMembers(organizationId: string): Promise<IOrganizationMember[]>;
  findMember(organizationId: string, userId: string): Promise<IOrganizationMember | null>;
  countSeats(organizationId: string, now: Date): Promise<{ members: number; pendingInvites: number; admins: number }>;
  updateMemberRole(organizationId: string, userId: string, orgRole: OrgRole): Promise<void>;
  removeMember(organizationId: string, userId: string): Promise<void>;
  /** Pending (not accepted, not expired) invites, newest first. */
  listPendingInvites(organizationId: string, now: Date): Promise<IOrganizationInvite[]>;
  /** Inserts the invite, replacing a pending one for the same email (a resend gets a new token). */
  saveInvite(invite: IOrganizationInvite): Promise<void>;
  /** False when no pending invite with this id exists in the organization. */
  deleteInvite(organizationId: string, inviteId: string): Promise<boolean>;
}
