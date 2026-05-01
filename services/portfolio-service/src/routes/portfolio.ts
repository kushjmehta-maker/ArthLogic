import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createLogger } from '@arthlogic/logger';
import { pool } from '../db/pool.js';

const log = createLogger('portfolio-service');

export async function portfolioRoutes(app: FastifyInstance) {

  // GET /portfolio/positions
  app.get('/portfolio/positions', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const rows = await pool.query(
      `SELECT trading_symbol, exchange, product, quantity, avg_cost_paise,
              last_price_paise, unrealised_pnl_paise, realised_pnl_paise,
              updated_at
       FROM positions WHERE user_id = $1 AND quantity != 0`,
      [userId],
    );
    return reply.code(200).send({ positions: rows.rows });
  });

  // GET /portfolio/holdings
  app.get('/portfolio/holdings', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const rows = await pool.query(
      `SELECT trading_symbol, isin, exchange, quantity, avg_cost_paise,
              last_price_paise, unrealised_pnl_paise, updated_at
       FROM holdings WHERE user_id = $1 AND quantity > 0`,
      [userId],
    );
    return reply.code(200).send({ holdings: rows.rows });
  });

  // GET /portfolio/pnl
  app.get('/portfolio/pnl', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const { period = 'today' } = req.query as { period?: string };

    let dateFilter = "DATE(trade_date) = CURRENT_DATE";
    if (period === 'week') dateFilter = "trade_date >= CURRENT_DATE - INTERVAL '7 days'";
    else if (period === 'month') dateFilter = "trade_date >= CURRENT_DATE - INTERVAL '30 days'";
    else if (period === 'all') dateFilter = "true";

    const rows = await pool.query(
      `SELECT trade_date, SUM(realised_pnl_paise) as realised_pnl_paise,
              SUM(unrealised_pnl_paise) as unrealised_pnl_paise
       FROM pnl_summary WHERE user_id = $1 AND ${dateFilter}
       GROUP BY trade_date ORDER BY trade_date DESC`,
      [userId],
    );

    const totalRealised = rows.rows.reduce((sum, r) => sum + BigInt(r.realised_pnl_paise ?? '0'), 0n);
    const totalUnrealised = rows.rows.reduce((sum, r) => sum + BigInt(r.unrealised_pnl_paise ?? '0'), 0n);

    return reply.code(200).send({
      period,
      totalRealisedPnlPaise: totalRealised.toString(),
      totalUnrealisedPnlPaise: totalUnrealised.toString(),
      daily: rows.rows,
    });
  });

  // POST /portfolio/trade — internal endpoint, called by trade_events consumer
  app.post('/portfolio/trade', async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId, tradingSymbol, exchange, product, side, quantity, pricePaise, tradeDate } =
      req.body as {
        userId: string; tradingSymbol: string; exchange: string; product: string;
        side: string; quantity: number; pricePaise: number; tradeDate: string;
      };

    // FIFO cost basis update
    await updateFifoPosition(userId, tradingSymbol, exchange, product, side, quantity, pricePaise, tradeDate);
    return reply.code(200).send({ ok: true });
  });
}

async function updateFifoPosition(
  userId: string, symbol: string, exchange: string, product: string,
  side: string, qty: number, pricePaise: number, tradeDate: string,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (side === 'BUY') {
      // FIFO buy: insert cost lot
      await client.query(
        `INSERT INTO fifo_cost_lots (user_id, trading_symbol, exchange, product, quantity, cost_paise, trade_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [userId, symbol, exchange, product, qty, pricePaise, tradeDate],
      );

      // Update/upsert position
      await client.query(
        `INSERT INTO positions (user_id, trading_symbol, exchange, product, quantity, avg_cost_paise)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (user_id, trading_symbol, exchange, product) DO UPDATE
           SET quantity = positions.quantity + $5,
               avg_cost_paise = (positions.avg_cost_paise * positions.quantity + $6 * $5) / (positions.quantity + $5),
               updated_at = NOW()`,
        [userId, symbol, exchange, product, qty, pricePaise],
      );
    } else if (side === 'SELL') {
      // FIFO sell: consume oldest lots first
      let remaining = qty;
      const lots = await client.query<{ id: string; quantity: number; cost_paise: number }>(
        `SELECT id, quantity, cost_paise FROM fifo_cost_lots
         WHERE user_id = $1 AND trading_symbol = $2 AND exchange = $3 AND product = $4 AND quantity > 0
         ORDER BY trade_date ASC`,
        [userId, symbol, exchange, product],
      );

      let realisedPnl = 0;
      for (const lot of lots.rows) {
        if (remaining <= 0) break;
        const consumed = Math.min(remaining, lot.quantity);
        realisedPnl += consumed * (pricePaise - lot.cost_paise);
        remaining -= consumed;

        if (consumed === lot.quantity) {
          await client.query(`UPDATE fifo_cost_lots SET quantity = 0 WHERE id = $1`, [lot.id]);
        } else {
          await client.query(`UPDATE fifo_cost_lots SET quantity = quantity - $1 WHERE id = $2`, [consumed, lot.id]);
        }
      }

      await client.query(
        `UPDATE positions SET quantity = quantity - $1, realised_pnl_paise = realised_pnl_paise + $2, updated_at = NOW()
         WHERE user_id = $3 AND trading_symbol = $4 AND exchange = $5 AND product = $6`,
        [qty, realisedPnl, userId, symbol, exchange, product],
      );

      // Update P&L summary
      await client.query(
        `INSERT INTO pnl_summary (user_id, trade_date, realised_pnl_paise, unrealised_pnl_paise)
         VALUES ($1, $2, $3, 0)
         ON CONFLICT (user_id, trade_date) DO UPDATE
           SET realised_pnl_paise = pnl_summary.realised_pnl_paise + $3`,
        [userId, tradeDate, realisedPnl],
      );
    }

    await client.query('COMMIT');
    log.info({ userId, symbol, side, qty }, 'Position updated via FIFO');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
