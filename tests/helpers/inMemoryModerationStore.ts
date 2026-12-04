/**
 * TEST HELPER  In-memory moderation storage (task 014): implements IModerationRepository over spot and report
 * lists the test arranges, with the same rules as PgModerationRepository - region scope (null = all, `*` = whole
 * country), (country, city, name) uniqueness, oldest-first keyset pages and conditional status changes.
 */
import type { InMemoryUserStore } from './inMemoryUserStore';
import type { Spot } from '../../src/domain/entities/Spot';
import type { ReviewStatus } from '../../src/domain/entities/SurfSession';
import type {
  IModerationCursor,
  IModerationRepository,
  IModerator,
  IModeratorRegion,
  IReviewedSession,
  ModerationScope,
  SessionDecision,
  SpotDecision,
} from '../../src/domain/interfaces/IModerationRepository';

function inScope(spot: { countryCode: string; adminAreaCode: string }, scope: ModerationScope): boolean {
  if (scope === null) return true;
  return scope.some((region) => region.countryCode === spot.countryCode && (region.adminAreaCode === '*' || region.adminAreaCode === spot.adminAreaCode));
}

function keyset<T extends { createdAt: Date; id: string }>(rows: T[], limit: number, cursor?: IModerationCursor): T[] {
  return rows
    .filter((row) => !cursor || row.createdAt > cursor.createdAt || (row.createdAt.getTime() === cursor.createdAt.getTime() && row.id > cursor.id))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
    .slice(0, limit);
}

export class InMemoryModerationStore implements IModerationRepository {
  readonly spots: Spot[] = [];
  readonly sessions: IReviewedSession[] = [];
  readonly regions = new Map<string, IModeratorRegion[]>();

  constructor(private readonly users: InMemoryUserStore) {}

  async regionsOf(userId: string): Promise<IModeratorRegion[]> {
    return [...(this.regions.get(userId) ?? [])];
  }

  async replaceRegions(userId: string, regions: readonly IModeratorRegion[]): Promise<void> {
    this.regions.set(userId, [...regions]);
  }

  async listModerators(): Promise<IModerator[]> {
    return this.users.all()
      .filter((user) => user.platformRole === 'moderator')
      .map((user) => ({ userId: user.id, email: user.email, displayName: user.displayName, regions: this.regions.get(user.id) ?? [] }));
  }

  async createSpot(spot: Spot): Promise<'created' | 'duplicate'> {
    if (this.spots.some((s) => s.countryCode === spot.countryCode && s.city === spot.city && s.name === spot.name)) return 'duplicate';
    this.spots.push({ ...spot });
    return 'created';
  }

  async listSubmittedBy(userId: string, limit: number): Promise<Spot[]> {
    return this.spots.filter((s) => s.submittedBy === userId).reverse().slice(0, limit);
  }

  async listSpots(status: Spot['status'], scope: ModerationScope, limit: number, cursor?: IModerationCursor): Promise<Spot[]> {
    return keyset(this.spots.filter((s) => s.status === status && inScope(s, scope)), limit, cursor);
  }

  async findSpot(id: string, scope: ModerationScope): Promise<Spot | null> {
    return this.spots.find((s) => s.id === id && inScope(s, scope)) ?? null;
  }

  async decideSpot(id: string, decision: SpotDecision, moderatorId: string, now: Date): Promise<boolean> {
    const spot = this.spots.find((s) => s.id === id && s.status === 'pending');
    if (!spot) return false;
    Object.assign(spot, { status: decision, verifiedBy: moderatorId, updatedAt: now });
    return true;
  }

  async listSessions(status: ReviewStatus, scope: ModerationScope, limit: number, cursor?: IModerationCursor): Promise<IReviewedSession[]> {
    return keyset(this.sessions.filter((s) => s.reviewStatus === status && inScope(s.spot, scope)), limit, cursor);
  }

  async findSession(id: string, scope: ModerationScope): Promise<IReviewedSession | null> {
    return this.sessions.find((s) => s.id === id && inScope(s.spot, scope)) ?? null;
  }

  async reviewSession(id: string, decision: SessionDecision): Promise<boolean> {
    const session = this.sessions.find((s) => s.id === id && s.reviewStatus === 'unreviewed');
    if (!session) return false;
    session.reviewStatus = decision;
    return true;
  }
}
