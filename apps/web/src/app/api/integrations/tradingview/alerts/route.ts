import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { tradeFromRow } from '@/lib/data/mappers';
import { authenticateRequest, createAuthenticatedClient } from '@/lib/integrations/auth';
import { errorMessage, jsonError, validationDetails } from '@/lib/integrations/http';
import { confirmMatch } from '@/lib/integrations/matching';
import {
  getAlertHistory,
  getAlerts,
  saveMatchResult,
  updateAlertStatus,
} from '@/lib/integrations/store';
import type { MatchableAlert, MatchableTrade } from '@/lib/integrations/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  alert_id: z.string().uuid(),
  action: z.enum(['link', 'ignore']),
  trade_id: z.string().uuid().optional(),
});

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return jsonError(503, 'SERVICE_UNAVAILABLE', 'Supabase is not configured');
  const caller = await authenticateRequest(request);
  if (!caller) return jsonError(401, 'UNAUTHORIZED', 'Invalid or missing bearer token');
  const params = request.nextUrl.searchParams;
  const alertId = params.get('alert_id') ?? undefined;
  const status = params.get('status') ?? undefined;
  const limit = Math.min(Math.max(Number(params.get('limit') ?? 200) || 200, 1), 500);
  try {
    const db = createAuthenticatedClient(caller.token);
    const alerts = await getAlerts(caller.userId, {
      alertId,
      status: status === 'pending' || status === 'processed' || status === 'failed' || status === 'ignored'
        ? status
        : undefined,
      limit,
    }, db);
    let history: Record<string, unknown>[] = [];
    if (alertId) history = await getAlertHistory(caller.userId, alertId, db);
    return NextResponse.json({ alerts, history });
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSupabaseConfigured) return jsonError(503, 'SERVICE_UNAVAILABLE', 'Supabase is not configured');
  const caller = await authenticateRequest(request);
  if (!caller) return jsonError(401, 'UNAUTHORIZED', 'Invalid or missing bearer token');
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(422, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return jsonError(422, 'VALIDATION_ERROR', 'Invalid alert action', validationDetails(parsed.error));
  const { alert_id, action, trade_id } = parsed.data;
  if (action === 'link' && !trade_id) {
    return jsonError(422, 'VALIDATION_ERROR', 'trade_id is required when linking an alert');
  }

  try {
    const db = createAuthenticatedClient(caller.token);
    if (action === 'ignore') {
      const alert = await updateAlertStatus(caller.userId, alert_id, {
        status: 'ignored',
        processedAt: new Date().toISOString(),
      }, db);
      if (!alert) return jsonError(404, 'ALERT_NOT_FOUND', 'Alert not found');
      return NextResponse.json({ alert });
    }

    const [alertResult, tradeResult] = await Promise.all([
      db.from('trading_alerts').select('*').eq('user_id', caller.userId).eq('id', alert_id).maybeSingle(),
      db.from('trades').select('*').eq('user_id', caller.userId).eq('id', trade_id).maybeSingle(),
    ]);
    if (alertResult.error) throw new Error(alertResult.error.message);
    if (tradeResult.error) throw new Error(tradeResult.error.message);
    if (!alertResult.data) return jsonError(404, 'ALERT_NOT_FOUND', 'Alert not found');
    if (!tradeResult.data) return jsonError(404, 'TRADE_NOT_FOUND', 'Trade not found');

    const a = alertResult.data as Record<string, unknown>;
    const trade = tradeFromRow(tradeResult.data as Record<string, unknown>);
    const matchableAlert: MatchableAlert = {
      id: String(a.id),
      symbol: String(a.symbol),
      action: String(a.action),
      price: Number(a.price),
      timeframe: a.timeframe == null ? null : String(a.timeframe),
      strategy: a.strategy == null ? null : String(a.strategy),
      accountId: null,
      receivedAt: a.received_at == null ? null : String(a.received_at),
    };
    const matchableTrade: MatchableTrade = {
      id: trade.id,
      instrument: trade.instrument,
      side: trade.side,
      entryAt: trade.entryAt,
      entryPrice: trade.entryPrice,
      accountId: trade.accountId,
      timeframe: trade.timeframe ?? null,
      strategy: trade.strategy ?? null,
    };
    const match = confirmMatch(matchableAlert, matchableTrade, 'manual');
    await saveMatchResult(caller.userId, match, db);
    const alert = await getAlerts(caller.userId, { alertId: alert_id }, db);
    return NextResponse.json({ match, alert: alert[0] ?? null });
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}
