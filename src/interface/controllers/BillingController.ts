/**
 * LAYER    interface/controllers
 * ROLE     Organization billing HTTP adapter (task 012): billing view, checkout and portal sessions (JSON `{url}`
 *          the browser redirects to) and the Stripe webhook (raw body, signature verified by the gateway).
 */
import type { Request, Response } from 'express';
import type { IBillingGateway } from '../../domain/interfaces/IBillingGateway';
import type { ApplyBillingEventUseCase } from '../../use-cases/billing/commands/ApplyBillingEventUseCase';
import type { StartCheckoutUseCase } from '../../use-cases/billing/commands/StartCheckoutUseCase';
import type { StartPortalUseCase } from '../../use-cases/billing/commands/StartPortalUseCase';
import type { GetBillingUseCase } from '../../use-cases/billing/queries/GetBillingUseCase';
import { organizationAccess } from '../middlewares/organizationAccessMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import type { CheckoutBody } from '../validation/billingSchemas';

export interface IBillingUseCases {
  get: GetBillingUseCase;
  checkout: StartCheckoutUseCase;
  portal: StartPortalUseCase;
  applyEvent: ApplyBillingEventUseCase;
}

export class BillingController {
  constructor(private readonly useCases: IBillingUseCases, private readonly gateway: IBillingGateway) {}

  async get(_req: Request, res: Response): Promise<void> {
    res.set('Cache-Control', 'no-store').json({ billing: await this.useCases.get.execute(organizationAccess(res)) });
  }

  async checkout(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<CheckoutBody>(res, 'body');
    res.json(await this.useCases.checkout.execute(organizationAccess(res), body.plan));
  }

  async portal(_req: Request, res: Response): Promise<void> {
    res.json(await this.useCases.portal.execute(organizationAccess(res)));
  }

  async webhook(req: Request, res: Response): Promise<void> {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const event = this.gateway.verifyWebhook(raw, req.get('Stripe-Signature'));
    const outcome = await this.useCases.applyEvent.execute(event);
    res.json({ received: true, outcome });
  }
}
