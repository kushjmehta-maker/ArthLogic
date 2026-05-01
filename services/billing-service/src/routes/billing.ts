import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { createHmac } from 'crypto';
import { createLogger } from '@arthlogic/logger';
import { pool } from '../db/pool.js';
import { config } from '../config.js';

const log = createLogger('billing-service');

const CreateSubscriptionBody = z.object({
  planId: z.string(),
  totalCount: z.number().int().positive().optional(),
});

export async function billingRoutes(app: FastifyInstance) {

  // GET /billing/plans
  app.get('/billing/plans', async (_req, reply) => {
    const rows = await pool.query(
      `SELECT id, name, description, amount_paise, interval_type, features
       FROM subscription_plans WHERE is_active = true ORDER BY amount_paise ASC`,
    );
    return reply.code(200).send({ plans: rows.rows });
  });

  // POST /billing/subscriptions
  app.post('/billing/subscriptions', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = CreateSubscriptionBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { userId } = req.auth;
    const { planId, totalCount = 12 } = body.data;

    const plan = await pool.query<{ razorpay_plan_id: string; amount_paise: number; interval_type: string }>(
      `SELECT razorpay_plan_id, amount_paise, interval_type FROM subscription_plans WHERE id = $1 AND is_active = true`,
      [planId],
    );
    if (!plan.rowCount) {
      return reply.code(404).send({ error: { code: 'PLAN_NOT_FOUND', message: 'Subscription plan not found' } });
    }

    // Call Razorpay API to create subscription
    const rpResponse = await createRazorpaySubscription(
      plan.rows[0].razorpay_plan_id, totalCount,
    );

    await pool.query(
      `INSERT INTO subscriptions (user_id, plan_id, razorpay_subscription_id, status)
       VALUES ($1, $2, $3, 'CREATED')`,
      [userId, planId, rpResponse.id],
    );

    log.info({ userId, planId }, 'Subscription created');
    return reply.code(201).send({
      subscriptionId: rpResponse.id,
      shortUrl: rpResponse.short_url,
      status: 'CREATED',
    });
  });

  // GET /billing/subscriptions
  app.get('/billing/subscriptions', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const rows = await pool.query(
      `SELECT s.id, s.razorpay_subscription_id, s.status, p.name as plan_name, p.amount_paise, p.interval_type, s.current_period_end
       FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id
       WHERE s.user_id = $1 ORDER BY s.created_at DESC`,
      [userId],
    );
    return reply.code(200).send({ subscriptions: rows.rows });
  });

  // GET /billing/invoices
  app.get('/billing/invoices', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const rows = await pool.query(
      `SELECT id, invoice_number, amount_paise, gst_amount_paise, status, issued_at, due_at, paid_at
       FROM invoices WHERE user_id = $1 ORDER BY issued_at DESC LIMIT 24`,
      [userId],
    );
    return reply.code(200).send({ invoices: rows.rows });
  });

  // POST /billing/webhook — Razorpay webhook
  app.post('/billing/webhook', async (req: FastifyRequest, reply: FastifyReply) => {
    const signature = req.headers['x-razorpay-signature'] as string;
    const body = JSON.stringify(req.body);
    const expectedSig = createHmac('sha256', config.RAZORPAY_WEBHOOK_SECRET)
      .update(body).digest('hex');

    if (signature !== expectedSig) {
      log.warn('Invalid Razorpay webhook signature');
      return reply.code(401).send({ error: { code: 'INVALID_SIGNATURE' } });
    }

    const event = req.body as { event: string; payload: { subscription?: { entity?: { id: string; status: string } }; payment?: { entity?: { id: string; amount: number } } } };
    log.info({ event: event.event }, 'Razorpay webhook received');

    if (event.event === 'subscription.charged') {
      const sub = event.payload.subscription?.entity;
      const payment = event.payload.payment?.entity;
      if (sub && payment) {
        await pool.query(
          `UPDATE subscriptions SET status = 'ACTIVE', current_period_end = NOW() + INTERVAL '30 days' WHERE razorpay_subscription_id = $1`,
          [sub.id],
        );
        // Generate GST invoice
        await generateInvoice(sub.id, payment.amount);
      }
    } else if (event.event === 'subscription.cancelled') {
      const sub = event.payload.subscription?.entity;
      if (sub) {
        await pool.query(
          `UPDATE subscriptions SET status = 'CANCELLED' WHERE razorpay_subscription_id = $1`,
          [sub.id],
        );
      }
    }

    return reply.code(200).send({ ok: true });
  });
}

async function createRazorpaySubscription(planId: string, totalCount: number): Promise<{ id: string; short_url: string }> {
  const credentials = Buffer.from(`${config.RAZORPAY_KEY_ID}:${config.RAZORPAY_KEY_SECRET}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/subscriptions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Basic ${credentials}` },
    body: JSON.stringify({ plan_id: planId, total_count: totalCount, quantity: 1 }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Razorpay subscription creation failed: ${err}`);
  }
  return res.json() as Promise<{ id: string; short_url: string }>;
}

async function generateInvoice(razorpaySubId: string, amountPaise: number): Promise<void> {
  const sub = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM subscriptions WHERE razorpay_subscription_id = $1`, [razorpaySubId],
  );
  if (!sub.rowCount) return;

  const gstAmount = Math.round(amountPaise * 0.18);
  const invoiceNumber = `INV-${Date.now()}`;
  await pool.query(
    `INSERT INTO invoices (user_id, invoice_number, amount_paise, gst_amount_paise, status, issued_at, due_at, paid_at)
     VALUES ($1, $2, $3, $4, 'PAID', NOW(), NOW(), NOW())`,
    [sub.rows[0].user_id, invoiceNumber, amountPaise, gstAmount],
  );
}
