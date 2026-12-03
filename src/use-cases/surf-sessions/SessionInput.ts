/**
 * LAYER    use-cases/surf-sessions
 * ROLE     Owner-scoped surf session application logic.
 */
import type { SessionContent } from '../../domain/entities/SurfSession';
export type SessionInput = Omit<SessionContent, 'startedAt' | 'endedAt'> & { date: string; startTime: string; endTime: string };
