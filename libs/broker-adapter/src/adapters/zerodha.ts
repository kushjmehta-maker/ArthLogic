import { createHash } from 'crypto';
import { fetch } from 'undici';
import { createLogger } from '@arthlogic/logger';
import type {
  BrokerAdapter, BrokerOrder, BrokerOrderResult, BrokerOrderStatus,
  BrokerMargin, BrokerPosition, BrokerHolding, BrokerToken,
} from '../interface.js';

const log = createLogger('zerodha-adapter');

const BASE_URL = 'https://api.kite.trade';

export interface ZerodhaConfig {
  apiKey: string;
  apiSecret: string;
}

export class ZerodhaAdapter implements BrokerAdapter {
  readonly brokerName = 'ZERODHA';

  constructor(private readonly cfg: ZerodhaConfig) {}

  async getSessionToken(requestToken: string): Promise<BrokerToken> {
    const checksum = createHash('sha256')
      .update(`${this.cfg.apiKey}${requestToken}${this.cfg.apiSecret}`)
      .digest('hex');

    const res = await this.post<{ access_token: string }>('/session/token', {
      api_key: this.cfg.apiKey,
      request_token: requestToken,
      checksum,
    });

    return {
      accessToken: res.access_token,
      // Kite tokens expire at 6 AM IST next day
      expiresAt: nextKiteExpiry(),
    };
  }

  async placeOrder(order: BrokerOrder, accessToken: string): Promise<BrokerOrderResult> {
    const variety = order.product === 'MIS' ? 'regular' : 'regular';
    const res = await this.postAuth<{ order_id: string }>(
      `/orders/${variety}`,
      {
        exchange: order.exchange,
        tradingsymbol: order.tradingSymbol,
        transaction_type: order.side,
        product: order.product,
        order_type: mapOrderType(order.orderType),
        quantity: order.quantity,
        price: order.price ?? 0,
        trigger_price: order.triggerPrice ?? 0,
        tag: order.tag ?? `arth_${order.arthlogicOrderId.slice(0, 8)}`,
        disclosed_quantity: 0,
        validity: 'DAY',
      },
      accessToken,
    );

    log.info({ arthlogicOrderId: order.arthlogicOrderId, brokerOrderId: res.order_id }, 'Order placed at Zerodha');
    return { brokerOrderId: res.order_id, status: 'OPEN' };
  }

  async cancelOrder(brokerOrderId: string, accessToken: string): Promise<void> {
    await this.deleteAuth(`/orders/regular/${brokerOrderId}`, accessToken);
    log.info({ brokerOrderId }, 'Order cancelled at Zerodha');
  }

  async getOrderStatus(brokerOrderId: string, accessToken: string): Promise<BrokerOrderStatus> {
    const res = await this.getAuth<{ data: KiteOrder[] }>(`/orders/${brokerOrderId}`, accessToken);
    const order = res.data?.[0];
    if (!order) throw new Error(`Order ${brokerOrderId} not found`);
    return {
      brokerOrderId: order.order_id,
      status: mapKiteStatus(order.status),
      filledQuantity: order.filled_quantity,
      averagePrice: order.average_price,
      message: order.status_message,
    };
  }

  async getMargin(accessToken: string): Promise<BrokerMargin> {
    const res = await this.getAuth<{ data: { equity: KiteMargin } }>('/user/margins', accessToken);
    const equity = res.data?.equity;
    return {
      available: equity?.available?.live_balance ?? 0,
      used: equity?.utilised?.debits ?? 0,
      total: (equity?.available?.live_balance ?? 0) + (equity?.utilised?.debits ?? 0),
    };
  }

  async getPositions(accessToken: string): Promise<BrokerPosition[]> {
    const res = await this.getAuth<{ data: { day: KitePosition[] } }>('/portfolio/positions', accessToken);
    return (res.data?.day ?? []).map((p) => ({
      tradingSymbol: p.tradingsymbol,
      exchange: p.exchange,
      product: p.product,
      quantity: p.quantity,
      averagePrice: p.average_price,
      lastPrice: p.last_price,
      pnl: p.pnl,
    }));
  }

  async getHoldings(accessToken: string): Promise<BrokerHolding[]> {
    const res = await this.getAuth<{ data: KiteHolding[] }>('/portfolio/holdings', accessToken);
    return (res.data ?? []).map((h) => ({
      tradingSymbol: h.tradingsymbol,
      exchange: h.exchange,
      isin: h.isin,
      quantity: h.quantity,
      averagePrice: h.average_price,
      lastPrice: h.last_price,
      pnl: h.pnl,
    }));
  }

  // ── HTTP helpers ─────────────────────────────────────────────────────────

  private async post<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const params = new URLSearchParams(
      Object.fromEntries(Object.entries(body).map(([k, v]) => [k, String(v)])),
    );
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Kite-Version': '3',
        'Authorization': `token ${this.cfg.apiKey}:`, // no token for login
      },
      body: params.toString(),
    });
    return this.parseResponse<T>(res);
  }

  private async postAuth<T>(path: string, body: Record<string, unknown>, token: string): Promise<T> {
    const params = new URLSearchParams(
      Object.fromEntries(Object.entries(body).map(([k, v]) => [k, String(v)])),
    );
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Kite-Version': '3',
        'Authorization': `token ${this.cfg.apiKey}:${token}`,
      },
      body: params.toString(),
    });
    return this.parseResponse<T>(res);
  }

  private async getAuth<T>(path: string, token: string): Promise<T> {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: {
        'X-Kite-Version': '3',
        'Authorization': `token ${this.cfg.apiKey}:${token}`,
      },
    });
    return this.parseResponse<T>(res);
  }

  private async deleteAuth(path: string, token: string): Promise<void> {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'DELETE',
      headers: {
        'X-Kite-Version': '3',
        'Authorization': `token ${this.cfg.apiKey}:${token}`,
      },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Zerodha DELETE ${path} failed: ${res.status} ${text}`);
    }
  }

  private async parseResponse<T>(res: Response): Promise<T> {
    const json = await res.json() as { status: string; data?: T; error_type?: string; message?: string };
    if (json.status !== 'success') {
      throw new Error(`Zerodha API error [${json.error_type}]: ${json.message}`);
    }
    return json.data as T;
  }
}

// ── Kite API types (minimal) ──────────────────────────────────────────────────

interface KiteOrder {
  order_id: string;
  status: string;
  status_message: string;
  filled_quantity: number;
  average_price: number;
}

interface KiteMargin {
  available: { live_balance: number };
  utilised: { debits: number };
}

interface KitePosition {
  tradingsymbol: string;
  exchange: string;
  product: string;
  quantity: number;
  average_price: number;
  last_price: number;
  pnl: number;
}

interface KiteHolding {
  tradingsymbol: string;
  exchange: string;
  isin: string;
  quantity: number;
  average_price: number;
  last_price: number;
  pnl: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function mapOrderType(t: string): string {
  return t === 'SL-M' ? 'SL-M' : t;
}

function mapKiteStatus(s: string): string {
  const m: Record<string, string> = {
    'PUT ORDER REQ RECEIVED': 'PENDING',
    'VALIDATION PENDING': 'PENDING',
    'OPEN': 'OPEN',
    'COMPLETE': 'FILLED',
    'CANCELLED': 'CANCELLED',
    'REJECTED': 'REJECTED',
    'TRIGGER PENDING': 'TRIGGER_PENDING',
  };
  return m[s] ?? s;
}

function nextKiteExpiry(): Date {
  const now = new Date();
  // 6 AM IST = 00:30 UTC
  const expiry = new Date(now);
  expiry.setUTCHours(0, 30, 0, 0);
  if (expiry <= now) expiry.setUTCDate(expiry.getUTCDate() + 1);
  return expiry;
}
