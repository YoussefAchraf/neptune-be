/**
 * LAYER    interface/middlewares
 * ROLE     Resolves `:orgSlug` + the session user into an IOrganizationAccess (task 010) before any /orgs route:
 *          unknown slug or non-member -> 404 (same answer), super admin -> allowed and logged.
 * RULES    Runs after authenticate(). Handlers read the result with organizationAccess(res).
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { authenticatedUser } from './authenticateMiddleware';
import { AppError } from '../../domain/errors/AppError';
import type { IOrganizationAccess, ResolveOrganizationAccessUseCase } from '../../use-cases/organizations/organizationAccess';

export function resolveOrganization(resolver: ResolveOrganizationAccessUseCase): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const slug = req.params['orgSlug'];
    if (typeof slug !== 'string') {
      next(AppError.notFound('Organization'));
      return;
    }
    resolver
      .execute(authenticatedUser(res), slug)
      .then((access) => {
        res.locals['orgAccess'] = access;
        next();
      })
      .catch(next);
  };
}

export function organizationAccess(res: Response): IOrganizationAccess {
  const access = res.locals['orgAccess'] as IOrganizationAccess | undefined;
  if (!access) throw AppError.notFound('Organization');
  return access;
}
