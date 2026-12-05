/**
 * INTEGRATION  Billing state against Postgres (task 012): provider ids lookup, and applyEvent recording the event
 * and the organization patch in one transaction - a replayed event id changes nothing (stripe_events primary key),
 * and an event for no organization is still recorded.
 */
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgBillingRepository } from '../../src/infrastructure/repositories/PgBillingRepository';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const prisma = database.prisma;
const repository = new PgBillingRepository(prisma);
const organizationId = randomUUID();
const customerId = `cus_it_${organizationId.slice(0, 8)}`;
const eventIds = [`evt_it_${randomUUID()}`, `evt_it_${randomUUID()}`, `evt_it_${randomUUID()}`];
const now = new Date('2026-06-01T10:00:00Z');

beforeAll(async () => {
  await prisma.organization.create({ data: { id: organizationId, name: 'Billing IT', slug: `it-bill-${organizationId.slice(0, 8)}`, plan: 'pro' } });
});

afterAll(async () => {
  await prisma.stripeEvent.deleteMany({ where: { eventId: { in: eventIds } } });
  await prisma.organization.deleteMany({ where: { id: organizationId } });
  await database.disconnect();
});

it('applies an event once, with the organization patch, and finds the organization by customer', async () => {
  expect(await repository.getBilling(organizationId)).toEqual({ organizationId, plan: 'pro', customerId: null, subscriptionId: null });
  const patch = { plan: 'enterprise' as const, subscriptionStatus: 'active' as const, customerId, subscriptionId: 'sub_it' };
  expect(await repository.applyEvent({ id: eventIds[0] as string, type: 'checkout.session.completed' }, organizationId, patch, now)).toBe(true);
  expect(await repository.findBillingByCustomer(customerId)).toEqual({ organizationId, plan: 'enterprise', customerId, subscriptionId: 'sub_it' });

  expect(await repository.applyEvent({ id: eventIds[0] as string, type: 'checkout.session.completed' }, organizationId, { subscriptionStatus: 'canceled' }, now)).toBe(false);
  expect(await prisma.organization.findUnique({ where: { id: organizationId }, select: { subscriptionStatus: true } })).toEqual({ subscriptionStatus: 'active' });

  expect(await repository.applyEvent({ id: eventIds[1] as string, type: 'customer.subscription.deleted' }, organizationId, { subscriptionStatus: 'canceled', subscriptionId: null }, now)).toBe(true);
  expect(await repository.getBilling(organizationId)).toEqual({ organizationId, plan: 'enterprise', customerId, subscriptionId: null });
});

it('records an event that matches no organization', async () => {
  expect(await repository.applyEvent({ id: eventIds[2] as string, type: 'invoice.payment_failed' }, null, {}, now)).toBe(true);
  expect(await prisma.stripeEvent.findUnique({ where: { eventId: eventIds[2] as string } })).toMatchObject({ type: 'invoice.payment_failed' });
  expect(await repository.findBillingByCustomer('cus_nobody')).toBeNull();
});
