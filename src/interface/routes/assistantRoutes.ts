/**
 * LAYER    interface/routes
 * ROLE     In-app assistant: GET / (is it switched on) and POST /chat (one answer).
 * RULES    Chat is open to anonymous callers, with tight per-IP limits (each call spends provider quota).
 */
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';
import type { AssistantController } from '../controllers/AssistantController';
import { validate } from '../middlewares/validateRequestMiddleware';
import { assistantChatSchema, emptyAssistantQuerySchema } from '../validation/assistantSchemas';

const limit = (windowMs: number, max: number): RequestHandler => rateLimit({
  windowMs,
  limit: max,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(AppError.rateLimited()),
});

export function assistantRoutes(controller: AssistantController, identify: RequestHandler): Router {
  const router = Router();
  const perMinute = limit(60_000, 8);
  const perHour = limit(60 * 60_000, 60);
  router.get('/', limit(60_000, 60), validate({ query: emptyAssistantQuerySchema }), (req, res) => controller.status(req, res));
  router.post('/chat', perMinute, perHour, identify, validate({ query: emptyAssistantQuerySchema, body: assistantChatSchema }),
    (req, res) => controller.chat(req, res));
  return router;
}
