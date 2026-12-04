/**
 * LAYER    interface/presenters
 * ROLE     WHITELIST of what organization routes return (contracts/openapi/organizations.yaml): never Stripe ids,
 *          never invite token hashes.
 */
import { PLAN_LIMITS } from '../../domain/constants/organizations';
import type { IOrganization, IOrganizationInvite, IOrganizationMember, IOrganizationRegion, IOrganizationSummary } from '../../domain/interfaces/IOrganizationRepository';
import type { IOrganizationDetails } from '../../use-cases/organizations/queries/GetOrganizationUseCase';

const region = (value: IOrganizationRegion): IOrganizationRegion => ({ countryCode: value.countryCode, adminAreaCode: value.adminAreaCode });

export function presentOrganization(value: IOrganization): Record<string, unknown> {
  return { id: value.id, name: value.name, slug: value.slug, plan: value.plan, subscriptionStatus: value.subscriptionStatus, createdAt: value.createdAt.toISOString() };
}

export function presentOrganizationSummary(value: IOrganizationSummary): Record<string, unknown> {
  return {
    ...presentOrganization(value),
    regions: value.regions.map(region),
    seats: { used: value.membersCount + value.pendingInvitesCount, limit: PLAN_LIMITS[value.plan].seats },
  };
}

export function presentOrganizationDetails(value: IOrganizationDetails): Record<string, unknown> {
  return { ...presentOrganization(value), regions: value.regions.map(region), seats: value.seats, myRole: value.myRole, canManage: value.canManage };
}

export function presentMember(value: IOrganizationMember): Record<string, unknown> {
  return { userId: value.userId, displayName: value.displayName, email: value.email, orgRole: value.orgRole, createdAt: value.createdAt.toISOString() };
}

export function presentInvite(value: IOrganizationInvite): Record<string, unknown> {
  return { id: value.id, email: value.email, orgRole: value.orgRole, expiresAt: value.expiresAt.toISOString(), createdAt: value.createdAt.toISOString() };
}

export { region as presentRegion };
