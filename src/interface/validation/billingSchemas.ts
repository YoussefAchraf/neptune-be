/**
 * LAYER    interface/validation
 * ROLE     Request schemas of organization billing (task 012, contracts/openapi/billing.yaml).
 */
import { z } from 'zod';
import { PAID_PLANS } from '../../domain/interfaces/IBillingGateway';

export const checkoutBodySchema = z.strictObject({ plan: z.enum(PAID_PLANS) });
export const emptyBillingBodySchema = z.strictObject({}).optional();

export type CheckoutBody = z.infer<typeof checkoutBodySchema>;
