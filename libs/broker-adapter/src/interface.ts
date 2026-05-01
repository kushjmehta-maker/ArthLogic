export interface BrokerOrder {
  arthlogicOrderId: string;
  userId: string;
  exchange: string;
  tradingSymbol: string;
  side: 'BUY' | 'SELL';
  product: 'CNC' | 'MIS' | 'NRML';
  orderType: 'MARKET' | 'LIMIT' | 'SL' | 'SL-M';
  quantity: number;
  price?: number;        // rupees
  triggerPrice?: number;
  tag?: string;
}

export interface BrokerOrderResult {
  brokerOrderId: string;
  status: string;
}

export interface BrokerOrderStatus {
  brokerOrderId: string;
  status: string;
  filledQuantity: number;
  averagePrice: number;   // rupees
  message?: string;
}

export interface BrokerMargin {
  available: number;    // rupees
  used: number;
  total: number;
}

export interface BrokerPosition {
  tradingSymbol: string;
  exchange: string;
  product: string;
  quantity: number;
  averagePrice: number;
  lastPrice: number;
  pnl: number;
}

export interface BrokerHolding {
  tradingSymbol: string;
  exchange: string;
  isin: string;
  quantity: number;
  averagePrice: number;
  lastPrice: number;
  pnl: number;
}

export interface BrokerToken {
  accessToken: string;
  expiresAt: Date;
}

/**
 * Contract all broker adapters must implement.
 * All monetary values are in RUPEES (not paise) at the adapter boundary;
 * conversion to paise happens in the calling service.
 */
export interface BrokerAdapter {
  readonly brokerName: string;

  /** Exchange an OAuth code for access token */
  getSessionToken(requestToken: string): Promise<BrokerToken>;

  /** Place an order — returns broker-assigned order ID */
  placeOrder(order: BrokerOrder, accessToken: string): Promise<BrokerOrderResult>;

  /** Cancel an order by broker order ID */
  cancelOrder(brokerOrderId: string, accessToken: string): Promise<void>;

  /** Fetch order status */
  getOrderStatus(brokerOrderId: string, accessToken: string): Promise<BrokerOrderStatus>;

  /** Fetch available margin */
  getMargin(accessToken: string): Promise<BrokerMargin>;

  /** Fetch intraday positions */
  getPositions(accessToken: string): Promise<BrokerPosition[]>;

  /** Fetch holdings */
  getHoldings(accessToken: string): Promise<BrokerHolding[]>;
}
