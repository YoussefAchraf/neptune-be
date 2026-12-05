/**
 * LAYER    domain/constants
 * ROLE     Anonymous quick pollution reports sent from the terminal (task 028).
 * RULES    A report holds a spot, pollution types and a time - never a user, an IP address or free text.
 *          Kept COMMUNITY_REPORT_RETENTION_DAYS (the 30-day spot signal window plus a margin), then purged by
 *          the daily jobs (free-tier rule: no unbounded history table).
 */
export const COMMUNITY_REPORT_SOURCES = ['terminal'] as const;
export type CommunityReportSource = (typeof COMMUNITY_REPORT_SOURCES)[number];

export const COMMUNITY_REPORT_RETENTION_DAYS = 90;
/** Reports one client may send per window (interface rate limit; the client is the request IP, never stored). */
export const COMMUNITY_REPORT_RATE_LIMIT = { windowMs: 10 * 60 * 1000, limit: 5 } as const;
