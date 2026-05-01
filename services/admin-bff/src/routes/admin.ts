import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createLogger } from '@arthlogic/logger';
import { pool } from '../db/pool.js';
import { config } from '../config.js';

const log = createLogger('admin-bff');

// Require ADMIN role — called as preHandler
async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (!req.auth || req.auth.role !== 'ADMIN') {
    return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Admin access required' } });
  }
}

export async function adminRoutes(app: FastifyInstance) {

  // GET /admin/stats — platform overview
  app.get('/admin/stats', { preHandler: [app.requireAuth, requireAdmin] },
    async (_req, reply) => {
      const [users, orders, revenue] = await Promise.all([
        pool.query(`SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE status='ACTIVE') as active,
                          COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days') as new_7d
                   FROM users`),
        pool.query(`SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE status='FILLED') as filled,
                          COUNT(*) FILTER (WHERE created_at::date = CURRENT_DATE) as today
                   FROM orders`),
        pool.query(`SELECT COALESCE(SUM(total_amount_paise),0) as total_paise,
                          COALESCE(SUM(total_amount_paise) FILTER (WHERE created_at > NOW() - INTERVAL '30 days'),0) as last_30d_paise
                   FROM invoices WHERE status='PAID'`),
      ]);
      return reply.send({
        users: users.rows[0],
        orders: orders.rows[0],
        revenue: revenue.rows[0],
      });
    },
  );

  // GET /admin/users — paginated user list
  app.get('/admin/users', { preHandler: [app.requireAuth, requireAdmin] },
    async (req, reply) => {
      const { page = '1', limit = '50', search = '', status = '' } =
        req.query as Record<string, string>;
      const offset = (parseInt(page) - 1) * parseInt(limit);

      const conditions: string[] = [];
      const params: unknown[] = [];
      if (search) {
        params.push(`%${search}%`);
        conditions.push(`(u.email ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`);
      }
      if (status) {
        params.push(status);
        conditions.push(`u.status = $${params.length}`);
      }
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

      params.push(parseInt(limit), offset);
      const rows = await pool.query(
        `SELECT u.id, u.email, u.full_name, u.phone, u.status, u.role, u.kyc_status,
                u.created_at,
                s.status as subscription_status,
                s.plan_id
         FROM users u
         LEFT JOIN subscriptions s ON s.user_id = u.id AND s.status = 'ACTIVE'
         ${where}
         ORDER BY u.created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );

      const countResult = await pool.query(`SELECT COUNT(*) FROM users u ${where}`, params.slice(0, -2));
      return reply.send({ users: rows.rows, total: parseInt(countResult.rows[0].count) });
    },
  );

  // GET /admin/users/:id — user detail
  app.get('/admin/users/:id', { preHandler: [app.requireAuth, requireAdmin] },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const user = await pool.query(
        `SELECT u.*, rp.risk_band, rp.score as risk_score
         FROM users u LEFT JOIN risk_profiles rp ON rp.user_id = u.id
         WHERE u.id = $1`,
        [id],
      );
      if (!user.rows.length) return reply.code(404).send({ error: { message: 'User not found' } });

      const [orders, subscriptions] = await Promise.all([
        pool.query(`SELECT id, trading_symbol, transaction_type, status, created_at FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10`, [id]),
        pool.query(`SELECT s.*, p.name as plan_name FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id WHERE s.user_id = $1`, [id]),
      ]);

      return reply.send({ user: user.rows[0], recentOrders: orders.rows, subscriptions: subscriptions.rows });
    },
  );

  // PATCH /admin/users/:id/status — suspend/activate user
  app.patch('/admin/users/:id/status', { preHandler: [app.requireAuth, requireAdmin] },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const { status, reason } = req.body as { status: string; reason: string };

      const valid = ['ACTIVE', 'SUSPENDED', 'CLOSED'];
      if (!valid.includes(status)) return reply.code(400).send({ error: { message: 'Invalid status' } });

      await pool.query(`UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2`, [status, id]);
      await pool.query(
        `INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, details)
         VALUES ($1, 'USER_STATUS_CHANGE', 'USER', $2, $3)`,
        [req.auth.userId, id, JSON.stringify({ newStatus: status, reason })],
      );

      log.info({ adminId: req.auth.userId, userId: id, status }, 'User status changed by admin');
      return reply.send({ ok: true });
    },
  );

  // GET /admin/kill-switches
  app.get('/admin/kill-switches', { preHandler: [app.requireAuth, requireAdmin] },
    async (_req, reply) => {
      const rows = await pool.query(
        `SELECT * FROM kill_switch_audit ORDER BY created_at DESC LIMIT 50`,
      );
      return reply.send({ killSwitches: rows.rows });
    },
  );

  // POST /admin/kill-switches/global — toggle global kill switch
  app.post('/admin/kill-switches/global', { preHandler: [app.requireAuth, requireAdmin] },
    async (req, reply) => {
      const { enabled, reason, confirmedBy } = req.body as { enabled: boolean; reason: string; confirmedBy: string };
      if (confirmedBy === req.auth.userId) {
        return reply.code(400).send({ error: { message: '4-eyes required: confirmedBy must be a different admin' } });
      }
      // Forward to risk-service
      const res = await fetch(`${config.RISK_SERVICE_URL}/internal/kill-switch/global`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, reason, requestedBy: req.auth.userId, confirmedBy }),
      });
      if (!res.ok) {
        const body = await res.json() as { error?: { message?: string } };
        return reply.code(res.status).send(body);
      }
      return reply.send({ ok: true });
    },
  );

  // GET /admin/orders — all orders with filters
  app.get('/admin/orders', { preHandler: [app.requireAuth, requireAdmin] },
    async (req, reply) => {
      const { page = '1', limit = '100', userId = '', status = '', date = '' } =
        req.query as Record<string, string>;
      const offset = (parseInt(page) - 1) * parseInt(limit);

      const conditions: string[] = [];
      const params: unknown[] = [];
      if (userId) { params.push(userId); conditions.push(`o.user_id = $${params.length}`); }
      if (status) { params.push(status); conditions.push(`o.status = $${params.length}`); }
      if (date) { params.push(date); conditions.push(`o.created_at::date = $${params.length}`); }
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

      params.push(parseInt(limit), offset);
      const rows = await pool.query(
        `SELECT o.*, u.email as user_email
         FROM orders o JOIN users u ON u.id = o.user_id
         ${where}
         ORDER BY o.created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );
      return reply.send({ orders: rows.rows });
    },
  );

  // GET /admin/audit-log
  app.get('/admin/audit-log', { preHandler: [app.requireAuth, requireAdmin] },
    async (req, reply) => {
      const { page = '1', limit = '50' } = req.query as Record<string, string>;
      const offset = (parseInt(page) - 1) * parseInt(limit);
      const rows = await pool.query(
        `SELECT a.*, u.email as admin_email
         FROM admin_audit_log a LEFT JOIN users u ON u.id = a.admin_id
         ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`,
        [parseInt(limit), offset],
      );
      return reply.send({ logs: rows.rows });
    },
  );
}
