import { describe, expect, it } from 'vitest';
import {
  buildExternalId,
  idempotencyKey,
  marketCategoryFromSymbol,
  mtSyncPayloadSchema,
  mtSyncRequestSchema,
  mtTradeRecordSchema,
  mtTradeToNormalized,
  normalizeSymbol,
  parseTimestamp,
  sideFromMtType,
  sideFromTypeText,
  tradingViewAlertSchema,
} from './payload';

describe('normalizeSymbol', () => {
  it('normalizes broker-specific suffixes and separators conservatively', () => {
    expect(normalizeSymbol('xauusd')).toBe('XAUUSD');
    expect(normalizeSymbol('XAUUSDm')).toBe('XAUUSD');
    expect(normalizeSymbol('XAUUSD.pro')).toBe('XAUUSD');
    expect(normalizeSymbol('EURUSD=')).toBe('EURUSD');
    expect(normalizeSymbol('XAU/USD')).toBe('XAUUSD');
    expect(normalizeSymbol('  eurusd.m  ')).toBe('EURUSD');
    expect(normalizeSymbol('')).toBe('');
  });
});

describe('marketCategoryFromSymbol', () => {
  it('maps metals, crypto and forex', () => {
    expect(marketCategoryFromSymbol('XAUUSD')).toBe('xauusd');
    expect(marketCategoryFromSymbol('XAGUSD.pro')).toBe('xauusd');
    expect(marketCategoryFromSymbol('BTCUSD')).toBe('crypto');
    expect(marketCategoryFromSymbol('EURUSD')).toBe('forex');
  });
});

describe('sideFromMtType / sideFromTypeText', () => {
  it('maps MT4 order types and MT5 deal types', () => {
    expect(sideFromMtType(0)).toBe('buy');
    expect(sideFromMtType(1)).toBe('sell');
    expect(sideFromMtType(2)).toBe('buy');
    expect(sideFromMtType(3)).toBe('sell');
    expect(sideFromMtType(4)).toBe('buy');
    expect(sideFromMtType(5)).toBe('sell');
    expect(sideFromMtType(1, 'MT5')).toBe('sell');
    expect(sideFromMtType(2.8)).toBe('buy');
    expect(sideFromMtType(9)).toBe('sell');
  });

  it('maps the textual types emitted by the EAs', () => {
    expect(sideFromTypeText('buy')).toBe('buy');
    expect(sideFromTypeText('sell_limit')).toBe('sell');
    expect(sideFromTypeText('buy_stop')).toBe('buy');
    expect(sideFromTypeText('unknown')).toBeNull();
  });
});

describe('parseTimestamp', () => {
  it('accepts ISO, MT terminal format and unix seconds/ms', () => {
    expect(parseTimestamp('2026-01-15T10:00:00.000Z')).toBe('2026-01-15T10:00:00.000Z');
    expect(parseTimestamp('2026.01.15 10:00:00')).toBe('2026-01-15T10:00:00.000Z');
    expect(parseTimestamp('1768471200')).toBe('2026-01-15T10:00:00.000Z');
    expect(parseTimestamp(1768471200)).toBe('2026-01-15T10:00:00.000Z');
    expect(parseTimestamp(1768471200000)).toBe('2026-01-15T10:00:00.000Z');
    expect(parseTimestamp(0)).toBeNull();
    expect(parseTimestamp('')).toBeNull();
    expect(parseTimestamp(null)).toBeNull();
    expect(parseTimestamp('not a date')).toBeNull();
  });
});

describe('ids', () => {
  it('builds a stable external id and a deterministic idempotency key', () => {
    expect(buildExternalId('mt5', 12345, 99887)).toBe('MT5:12345:99887');
    expect(idempotencyKey('sync', 'MT4', 123, 456)).toBe(idempotencyKey('sync', 'MT4', 123, 456));
    expect(idempotencyKey('sync', 'MT4', 123, 456)).not.toBe(idempotencyKey('sync', 'MT4', 123, 457));
  });
});

describe('mtTradeRecordSchema (brief / ISO shape)', () => {
  const raw = {
    ticket: 99887,
    symbol: 'xauusdm',
    type: 0,
    price_open: 2000,
    price_close: 2010,
    sl: 1990,
    tp: 2030,
    volume: 0.1,
    commission: -1.5,
    swap: -0.4,
    profit: 100,
    time_open: '2026.01.15 10:00:00',
    time_close: '2026.01.15 11:00:00',
  };

  it('accepts MT aliases and produces canonical normalized fields', () => {
    const parsed = mtTradeRecordSchema.parse(raw);
    expect(parsed.ticket).toBe('99887');
    expect(parsed.symbol).toBe('XAUUSD');
    expect(parsed.side).toBe('buy');
    expect(parsed.recordType).toBe('trade');
    expect(parsed.commission).toBe(1.5);
    expect(parsed.swap).toBe(-0.4);
    expect(parsed.status).toBe('closed');
    expect(parsed.entryAt).toBe('2026-01-15T10:00:00.000Z');
    expect(parsed.countAsTrade).toBe(true);
  });

  it('rejects a record with no ticket or no entry price', () => {
    const { ticket: _ticket, ...noTicket } = raw;
    expect(mtTradeRecordSchema.safeParse(noTicket).success).toBe(false);
    const { price_open: _price, ...noPrice } = raw;
    expect(mtTradeRecordSchema.safeParse(noPrice).success).toBe(false);
  });

  it('rejects non-positive entry price and volume', () => {
    expect(mtTradeRecordSchema.safeParse({ ...raw, price_open: 0 }).success).toBe(false);
    expect(mtTradeRecordSchema.safeParse({ ...raw, volume: -1 }).success).toBe(false);
  });

  it('derives side from an explicit string and status from exit fields', () => {
    const parsed = mtTradeRecordSchema.parse({
      ...raw,
      ticket: 1,
      side: 'SELL',
      record_type: 'deal',
      time_close: undefined,
      price_close: undefined,
    });
    expect(parsed.side).toBe('sell');
    expect(parsed.recordType).toBe('deal');
    expect(parsed.status).toBe('open');
  });

  it('rejects a record with neither numeric type nor explicit side', () => {
    const { type: _type, ...noType } = raw;
    expect(mtTradeRecordSchema.safeParse(noType).success).toBe(false);
  });

  it('rejects an invalid timestamp', () => {
    expect(mtTradeRecordSchema.safeParse({ ...raw, time_open: 'bogus' }).success).toBe(false);
  });
});

describe('mtTradeRecordSchema (actual MQL EA shape)', () => {
  it('parses an MT4 closed order with Unix-second times and textual type', () => {
    const parsed = mtTradeRecordSchema.parse({
      external_id: 'MT4_123456_789',
      record_type: 'trade',
      status: 'closed',
      ticket: 789,
      symbol: 'XAUUSDm',
      type: 'buy',
      lots: 0.1,
      open_time: 1768471200,
      close_time: 1768474800,
      open_price: 2000,
      close_price: 2010,
      stop_loss: 1990,
      take_profit: 2030,
      swap: -0.4,
      commission: -1.5,
      profit: 100,
      magic: 0,
      comment: 'EA',
    });
    expect(parsed.ticket).toBe('MT4_123456_789');
    expect(parsed.symbol).toBe('XAUUSD');
    expect(parsed.side).toBe('buy');
    expect(parsed.recordType).toBe('trade');
    expect(parsed.countAsTrade).toBe(true);
    expect(parsed.entryAt).toBe('2026-01-15T10:00:00.000Z');
    expect(parsed.exitAt).toBe('2026-01-15T11:00:00.000Z');
    expect(parsed.exitPrice).toBe(2010);
    expect(parsed.commission).toBe(1.5);
  });

  it('does not treat an MT4 open order close_price as an exit price', () => {
    const parsed = mtTradeRecordSchema.parse({
      external_id: 'MT4_123456_790',
      record_type: 'trade',
      status: 'open',
      symbol: 'EURUSD',
      type: 'sell',
      lots: 0.01,
      open_time: 1768471200,
      close_time: 0,
      open_price: 1.1,
      close_price: 1.0999,
      current_price: 1.0999,
      profit: -3,
      swap: 0,
      commission: 0,
    });
    expect(parsed.status).toBe('open');
    expect(parsed.exitAt).toBeNull();
    expect(parsed.exitPrice).toBeNull();
  });

  it('parses an MT5 realized deal with entry_time/exit_time', () => {
    const parsed = mtTradeRecordSchema.parse({
      external_id: 'MT5_123456_55555',
      record_type: 'trade',
      count_as_trade: true,
      status: 'closed',
      deal_ticket: '55555',
      position_id: '44444',
      symbol: 'XAUUSD.pro',
      type: 'sell',
      volume: 0.5,
      entry_price: 2050,
      entry_time: 1768471200,
      exit_price: 2040,
      exit_time: 1768474800,
      commission: -2.5,
      swap: 0.3,
      profit: 5,
    });
    expect(parsed.ticket).toBe('MT5_123456_55555');
    expect(parsed.side).toBe('sell');
    expect(parsed.entryAt).toBe('2026-01-15T10:00:00.000Z');
    expect(parsed.exitAt).toBe('2026-01-15T11:00:00.000Z');
    expect(parsed.countAsTrade).toBe(true);
  });

  it('marks MT5 position and order snapshots as count_as_trade=false', () => {
    const position = mtTradeRecordSchema.parse({
      external_id: 'MT5_123456_POS_44444',
      record_type: 'position',
      count_as_trade: false,
      status: 'open',
      position_id: '44444',
      symbol: 'XAUUSD',
      type: 'buy',
      volume: 0.1,
      open_price: 2000,
      open_time: 1768471200,
      profit: 12,
      swap: 0,
    });
    const order = mtTradeRecordSchema.parse({
      external_id: 'MT5_123456_ORD_66666',
      record_type: 'order',
      count_as_trade: false,
      status: 'pending',
      order_ticket: '66666',
      symbol: 'EURUSD',
      type: 'buy_limit',
      volume: 0.1,
      price: 1.05,
      setup_time: 1768471200,
      stop_loss: 1.04,
      take_profit: 1.07,
    });
    expect(position.countAsTrade).toBe(false);
    expect(position.recordType).toBe('position');
    expect(position.status).toBe('open');
    expect(order.countAsTrade).toBe(false);
    expect(order.recordType).toBe('order');
    expect(order.entryPrice).toBe(1.05);
    expect(order.entryAt).toBe('2026-01-15T10:00:00.000Z');
  });

  it('accepts a heartbeat record and filters it out of the full payload', () => {
    const parsed = mtSyncPayloadSchema.parse({
      platform: 'MT4',
      account: { platform: 'MT4', label: 'Main', number: 123456, balance: 10000, currency: 'USD' },
      trades: [
        {
          external_id: 'MT4_123456_HB_2026',
          record_type: 'heartbeat',
          count_as_trade: false,
          time: 1768471200,
        },
      ],
      heartbeat: null,
    });
    expect(parsed.trades).toHaveLength(0);
    expect(parsed.account.accountNumber).toBe('123456');
  });
});

describe('mtSyncPayloadSchema', () => {
  it('validates a full payload and defaults the account snapshot', () => {
    const parsed = mtSyncPayloadSchema.parse({
      platform: 'MT5',
      trades: [
        {
          ticket: 1,
          symbol: 'EURUSD',
          type: 1,
          entry_price: 1.1,
          entry_at: '2026-01-15T10:00:00Z',
          lots: 0.01,
        },
      ],
    });
    expect(parsed.platform).toBe('MT5');
    expect(parsed.trades).toHaveLength(1);
    expect(parsed.account).toBeDefined();
  });

  it('defaults autoImport to true and honors auto_import=false', () => {
    const body = {
      platform: 'MT4',
      account: {},
      trades: [
        {
          external_id: 'MT4_1_2',
          record_type: 'trade',
          symbol: 'EURUSD',
          type: 'buy',
          open_price: 1.1,
          open_time: 1768471200,
          lots: 0.01,
          status: 'closed',
          close_time: 1768474800,
          close_price: 1.11,
          profit: 10,
        },
      ],
    };
    expect(mtSyncRequestSchema.parse(body).autoImport).toBe(true);
    expect(mtSyncRequestSchema.parse({ ...body, auto_import: false }).autoImport).toBe(false);
    expect(mtSyncRequestSchema.parse({ ...body, preview: true }).preview).toBe(true);
  });
});

describe('mtTradeToNormalized', () => {
  it('computes netPnl = profit - commission - swap - fundingFee with Decimal math', () => {
    const parsed = mtTradeRecordSchema.parse({
      ticket: 99887,
      symbol: 'XAUUSD',
      type: 0,
      price_open: 2000,
      price_close: 2010,
      volume: 0.1,
      commission: 1.5,
      swap: -0.4,
      profit: 100,
      time_open: '2026-01-15T10:00:00Z',
      time_close: '2026-01-15T11:00:00Z',
    });
    const normalized = mtTradeToNormalized(parsed);
    expect(normalized.grossPnl).toBe(100);
    // 100 - 1.5 - (-0.4) - 0 = 98.9
    expect(normalized.netPnl).toBeCloseTo(98.9, 2);
    expect(normalized.instrument).toBe('XAUUSD');
    expect(normalized.lotSize).toBe(0.1);
    expect(normalized.contractSize).toBe(100);
    expect(normalized.externalId).toBe('99887');
    expect(normalized.countAsTrade).toBe(true);
  });

  it('derives gross P&L from prices when profit is zero on a closed trade', () => {
    const parsed = mtTradeRecordSchema.parse({
      ticket: 2,
      symbol: 'EURUSD',
      type: 0,
      price_open: 1.1,
      price_close: 1.11,
      volume: 1,
      profit: 0,
      time_open: '2026-01-15T10:00:00Z',
      time_close: '2026-01-15T11:00:00Z',
    });
    const normalized = mtTradeToNormalized(parsed);
    expect(normalized.grossPnl).toBe(1000);
    expect(normalized.netPnl).toBe(1000);
  });

  it('leaves P&L null for an open record', () => {
    const parsed = mtTradeRecordSchema.parse({
      ticket: 3,
      symbol: 'BTCUSD',
      type: 1,
      entry_price: 50000,
      lots: 0.01,
      entry_at: '2026-01-15T10:00:00Z',
    });
    const normalized = mtTradeToNormalized(parsed);
    expect(normalized.grossPnl).toBeNull();
    expect(normalized.netPnl).toBeNull();
    expect(normalized.marketCategory).toBe('crypto');
  });

  it('never assigns P&L to a count_as_trade=false snapshot', () => {
    const parsed = mtTradeRecordSchema.parse({
      external_id: 'MT5_1_POS_2',
      record_type: 'position',
      count_as_trade: false,
      status: 'closed',
      symbol: 'XAUUSD',
      type: 'buy',
      volume: 0.1,
      open_price: 2000,
      open_time: 1768471200,
      close_price: 2010,
      close_time: 1768474800,
      profit: 100,
    });
    const normalized = mtTradeToNormalized(parsed);
    expect(normalized.grossPnl).toBeNull();
    expect(normalized.netPnl).toBeNull();
    expect(normalized.countAsTrade).toBe(false);
  });
});

describe('tradingViewAlertSchema', () => {
  it('accepts the documented payload plus extra fields', () => {
    const parsed = tradingViewAlertSchema.parse({
      event_id: 'tv-123',
      symbol: 'XAUUSD',
      action: 'BUY',
      price: 2010.5,
      timeframe: 'H1',
      strategy: 'Breakout',
      timestamp: '2026-01-15T10:00:00Z',
      chart_url: 'https://tradingview.com/chart/abc',
      extra_key: 'kept',
    });
    expect(parsed.event_id).toBe('tv-123');
    expect(parsed.extra_key).toBe('kept');
  });

  it('rejects missing required fields and non-positive prices', () => {
    expect(tradingViewAlertSchema.safeParse({ event_id: 'x' }).success).toBe(false);
    expect(
      tradingViewAlertSchema.safeParse({
        event_id: 'x',
        symbol: 'XAUUSD',
        action: 'BUY',
        price: -1,
      }).success,
    ).toBe(false);
  });
});
