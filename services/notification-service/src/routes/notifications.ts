import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import nodemailer from 'nodemailer';
import { createLogger } from '@arthlogic/logger';
import { pool } from '../db/pool.js';
import { config } from '../config.js';

const log = createLogger('notification-service');

let transporter: nodemailer.Transporter;

function getTransporter(): nodemailer.Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
      secure: config.SMTP_PORT === 465,
    });
  }
  return transporter;
}

const SendNotificationBody = z.object({
  userId: z.string().uuid(),
  channel: z.enum(['EMAIL', 'SMS', 'IN_APP', 'PUSH']),
  templateId: z.string(),
  data: z.record(z.unknown()).default({}),
  email: z.string().email().optional(),
  phone: z.string().optional(),
});

// Email templates
const TEMPLATES: Record<string, (data: Record<string, unknown>) => { subject: string; html: string }> = {
  SIGNUP_WELCOME: (d) => ({
    subject: 'Welcome to Arthlogic',
    html: `<h1>Welcome, ${d['name'] ?? 'User'}!</h1><p>Your account has been created. Explore algorithmic trading on Arthlogic.</p>`,
  }),
  ORDER_PLACED: (d) => ({
    subject: `Order Placed: ${d['symbol']}`,
    html: `<p>Your order for <b>${d['quantity']} units of ${d['symbol']}</b> has been placed (ID: ${d['orderId']}).</p>`,
  }),
  ORDER_FILLED: (d) => ({
    subject: `Order Filled: ${d['symbol']}`,
    html: `<p>Your order for <b>${d['quantity']} units of ${d['symbol']}</b> was filled at ₹${d['price']}.</p>`,
  }),
  RISK_ALERT: (d) => ({
    subject: `Risk Alert: ${d['rule']}`,
    html: `<p><b>Risk alert</b>: ${d['message']}. Your order was blocked.</p>`,
  }),
  PASSWORD_RESET: (d) => ({
    subject: 'Password Reset Request',
    html: `<p>Click <a href="${d['resetLink']}">here</a> to reset your password. This link expires in 30 minutes.</p>`,
  }),
};

export async function notificationRoutes(app: FastifyInstance) {

  // POST /notifications/send — internal API
  app.post('/notifications/send', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = SendNotificationBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { userId, channel, templateId, data, email, phone } = body.data;

    const notifId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO notifications (id, user_id, channel, template_id, data, status)
       VALUES ($1, $2, $3, $4, $5, 'PENDING')`,
      [notifId, userId, channel, templateId, JSON.stringify(data)],
    );

    // Send async
    void (async () => {
      try {
        if (channel === 'EMAIL' && email) {
          const tmpl = TEMPLATES[templateId];
          if (tmpl) {
            const { subject, html } = tmpl(data as Record<string, unknown>);
            await getTransporter().sendMail({ from: config.SMTP_FROM, to: email, subject, html });
          }
        }
        // SMS and PUSH channels: stub — would call Twilio / FCM in production
        await pool.query(`UPDATE notifications SET status = 'SENT', sent_at = NOW() WHERE id = $1`, [notifId]);
        log.info({ notifId, userId, channel, templateId }, 'Notification sent');
      } catch (err) {
        await pool.query(`UPDATE notifications SET status = 'FAILED', error = $1 WHERE id = $2`, [String(err), notifId]);
        log.error({ err, notifId }, 'Notification failed');
      }
    })();

    return reply.code(202).send({ notificationId: notifId });
  });

  // GET /notifications — user's notifications
  app.get('/notifications', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const { unreadOnly, limit = '50' } = req.query as { unreadOnly?: string; limit?: string };
    let where = 'WHERE user_id = $1 AND channel = \'IN_APP\'';
    if (unreadOnly === 'true') where += ' AND read_at IS NULL';
    const rows = await pool.query(
      `SELECT id, template_id, data, status, read_at, sent_at FROM notifications ${where} ORDER BY created_at DESC LIMIT $2`,
      [userId, parseInt(limit, 10)],
    );
    return reply.code(200).send({ notifications: rows.rows });
  });

  // PATCH /notifications/:id/read
  app.patch('/notifications/:id/read', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const { id } = req.params as { id: string };
    await pool.query(`UPDATE notifications SET read_at = NOW() WHERE id = $1 AND user_id = $2`, [id, userId]);
    return reply.code(200).send({ ok: true });
  });
}
