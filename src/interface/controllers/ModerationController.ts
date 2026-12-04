/**
 * LAYER    interface/controllers
 * ROLE     Spot submissions, moderation queues and moderator management over HTTP (task 014,
 *          contracts/openapi/moderation.yaml). Queues are keyset pages with an opaque base64url cursor.
 */
import type { Request, Response } from 'express';
import { AppError } from '../../domain/errors/AppError';
import type { IModerationCursor } from '../../domain/interfaces/IModerationRepository';
import type { AssignModeratorUseCase } from '../../use-cases/moderation/commands/AssignModeratorUseCase';
import type { DecideSpotUseCase } from '../../use-cases/moderation/commands/DecideSpotUseCase';
import type { ReviewSessionUseCase } from '../../use-cases/moderation/commands/ReviewSessionUseCase';
import type { SubmitSpotUseCase } from '../../use-cases/moderation/commands/SubmitSpotUseCase';
import type { GetModerationScopeUseCase } from '../../use-cases/moderation/queries/GetModerationScopeUseCase';
import type { ListModeratorsUseCase } from '../../use-cases/moderation/queries/ListModeratorsUseCase';
import type { ListMySpotSubmissionsUseCase } from '../../use-cases/moderation/queries/ListMySpotSubmissionsUseCase';
import type { ListSessionQueueUseCase } from '../../use-cases/moderation/queries/ListSessionQueueUseCase';
import type { ListSpotQueueUseCase } from '../../use-cases/moderation/queries/ListSpotQueueUseCase';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import { presentModerator, presentReviewSession, presentReviewSpot } from '../presenters/ModerationPresenter';
import { moderationCursorSchema } from '../validation/moderationSchemas';
import type {
  CreateModeratorBody,
  ModerationParams,
  ModeratorParams,
  ModeratorRegionsBody,
  SessionQueueQuery,
  SpotQueueQuery,
  SubmitSpotBody,
} from '../validation/moderationSchemas';

export interface IModerationUseCases {
  submitSpot: SubmitSpotUseCase;
  mySubmissions: ListMySpotSubmissionsUseCase;
  scope: GetModerationScopeUseCase;
  spotQueue: ListSpotQueueUseCase;
  sessionQueue: ListSessionQueueUseCase;
  decideSpot: DecideSpotUseCase;
  reviewSession: ReviewSessionUseCase;
  listModerators: ListModeratorsUseCase;
  assignModerator: AssignModeratorUseCase;
}

function decodeCursor(cursor: string): IModerationCursor {
  try {
    return moderationCursorSchema.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
  } catch {
    throw AppError.validation({ cursor: 'validation.cursor' });
  }
}

function encodeCursor(next: IModerationCursor | null): string | null {
  return next ? Buffer.from(JSON.stringify({ id: next.id, createdAt: next.createdAt.toISOString() })).toString('base64url') : null;
}

export class ModerationController {
  constructor(private readonly useCases: IModerationUseCases) {}

  async submitSpot(_req: Request, res: Response): Promise<void> {
    const spot = await this.useCases.submitSpot.execute(authenticatedUser(res), validatedInput<SubmitSpotBody>(res, 'body'));
    res.status(201).json({ spot: presentReviewSpot(spot) });
  }

  async mySubmissions(_req: Request, res: Response): Promise<void> {
    const spots = await this.useCases.mySubmissions.execute(authenticatedUser(res));
    res.set('Cache-Control', 'no-store').json({ items: spots.map(presentReviewSpot) });
  }

  async scope(_req: Request, res: Response): Promise<void> {
    res.set('Cache-Control', 'no-store').json(await this.useCases.scope.execute(authenticatedUser(res)));
  }

  async spotQueue(_req: Request, res: Response): Promise<void> {
    const { status, limit = 20, cursor } = validatedInput<SpotQueueQuery>(res, 'query');
    const { items, next } = await this.useCases.spotQueue.execute(authenticatedUser(res), status, limit, cursor ? decodeCursor(cursor) : undefined);
    res.set('Cache-Control', 'no-store').json({ items: items.map(presentReviewSpot), nextCursor: encodeCursor(next) });
  }

  async sessionQueue(_req: Request, res: Response): Promise<void> {
    const { reviewStatus, limit = 20, cursor } = validatedInput<SessionQueueQuery>(res, 'query');
    const { items, next } = await this.useCases.sessionQueue.execute(authenticatedUser(res), reviewStatus, limit, cursor ? decodeCursor(cursor) : undefined);
    res.set('Cache-Control', 'no-store').json({ items: items.map(presentReviewSession), nextCursor: encodeCursor(next) });
  }

  async approveSpot(_req: Request, res: Response): Promise<void> {
    const { id } = validatedInput<ModerationParams>(res, 'params');
    res.json({ spot: presentReviewSpot(await this.useCases.decideSpot.execute(authenticatedUser(res), id, 'verified')) });
  }

  async rejectSpot(_req: Request, res: Response): Promise<void> {
    const { id } = validatedInput<ModerationParams>(res, 'params');
    res.json({ spot: presentReviewSpot(await this.useCases.decideSpot.execute(authenticatedUser(res), id, 'rejected')) });
  }

  async validateSession(_req: Request, res: Response): Promise<void> {
    const { id } = validatedInput<ModerationParams>(res, 'params');
    res.json({ surfSession: presentReviewSession(await this.useCases.reviewSession.execute(authenticatedUser(res), id, 'validated')) });
  }

  async rejectSession(_req: Request, res: Response): Promise<void> {
    const { id } = validatedInput<ModerationParams>(res, 'params');
    res.json({ surfSession: presentReviewSession(await this.useCases.reviewSession.execute(authenticatedUser(res), id, 'rejected')) });
  }

  async listModerators(_req: Request, res: Response): Promise<void> {
    const moderators = await this.useCases.listModerators.execute(authenticatedUser(res));
    res.set('Cache-Control', 'no-store').json({ items: moderators.map(presentModerator) });
  }

  async createModerator(_req: Request, res: Response): Promise<void> {
    const { email, regions } = validatedInput<CreateModeratorBody>(res, 'body');
    res.json({ moderator: presentModerator(await this.useCases.assignModerator.execute(authenticatedUser(res), { email }, regions)) });
  }

  async setModeratorRegions(_req: Request, res: Response): Promise<void> {
    const { userId } = validatedInput<ModeratorParams>(res, 'params');
    const { regions } = validatedInput<ModeratorRegionsBody>(res, 'body');
    res.json({ moderator: presentModerator(await this.useCases.assignModerator.execute(authenticatedUser(res), { userId }, regions)) });
  }
}
