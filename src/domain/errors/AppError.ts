/**
 * LAYER    domain/errors
 * ROLE     The ONLY error type thrown on purpose anywhere in src/. The global error handler
 *          (interface/middlewares/errorHandlerMiddleware.ts) turns it into { error, code, details? }.
 * PATTERN  Single error model: code (from ERROR_CODES) + human message + HTTP status + optional details.
 * USED BY  entities (invariant violations), use cases (not found, conflict...), middlewares.
 * RULES    Never throw strings or plain Error for expected failures. Unexpected errors (bugs, DB down)
 *          are NOT wrapped: the handler answers them with a generic 500 INTERNAL_ERROR.
 */
import type { ErrorCode } from './errorCodes';
import { ERROR_CODES } from './errorCodes';

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly status: number,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static validation(fields: Record<string, string>): AppError {
    return new AppError(ERROR_CODES.VALIDATION_FAILED, 'Validation failed', 422, { fields });
  }

  static notFound(what: string): AppError {
    return new AppError(ERROR_CODES.NOT_FOUND, `${what} not found`, 404);
  }

  static conflict(message: string): AppError {
    return new AppError(ERROR_CODES.CONFLICT, message, 409);
  }

  static unauthenticated(message = 'Authentication required'): AppError {
    return new AppError(ERROR_CODES.UNAUTHENTICATED, message, 401);
  }

  static forbidden(message = 'Not allowed'): AppError {
    return new AppError(ERROR_CODES.FORBIDDEN, message, 403);
  }

  static csrfInvalid(): AppError {
    return new AppError(ERROR_CODES.CSRF_INVALID, 'Missing or invalid CSRF token', 403);
  }

  static tokenInvalid(): AppError {
    return new AppError(ERROR_CODES.TOKEN_INVALID, 'Invalid or expired link', 400);
  }

  static consentRequired(): AppError {
    return new AppError(ERROR_CODES.CONSENT_REQUIRED, 'Health consent required', 403);
  }

  static seatLimitReached(): AppError {
    return new AppError(ERROR_CODES.SEAT_LIMIT_REACHED, 'The organization has no seat left for its plan', 409);
  }

  static subscriptionInactive(): AppError {
    return new AppError(ERROR_CODES.SUBSCRIPTION_INACTIVE, 'The organization subscription is canceled', 402);
  }

  static accountDeleted(): AppError {
    return new AppError(ERROR_CODES.ACCOUNT_DELETED, 'This account is being deleted', 403);
  }

  static payloadTooLarge(): AppError {
    return new AppError(ERROR_CODES.PAYLOAD_TOO_LARGE, 'The request body is too large', 413);
  }

  static photoStorageFull(): AppError {
    return new AppError(ERROR_CODES.PHOTO_STORAGE_FULL, 'Photo storage is full for now', 409);
  }

  static rateLimited(): AppError {
    return new AppError(ERROR_CODES.RATE_LIMITED, 'Too many requests', 429);
  }
}
