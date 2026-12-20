import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { authenticateRequest, createAuthenticatedClient } from '@/lib/integrations/auth';
import { errorMessage, jsonError, validationDetails } from '@/lib/integrations/http';
import { tradingViewAlertBase, tradingViewAlertSchema } from '@/lib/integrations/payload';
import { storeTradingViewAlert } from '@/lib/integrations/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const testRequestSchema = tradingViewAlertBase.partial().extend({
  connection_id: z.string().uuid().nullish(),
});

/** "Test Webhook": same validation + storage path as a real TradingView alert. */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured) return jsonError(503, 'SERVICE_UNAVAILABLE', 'Supabase is not configured');
  const caller = await authenticateRequest(request);
  if (!caller) return jsonError(401, 'UNAUTHORIZED', 'Invalid or missing bearer token');
  let body: unknown;
  try {
    body = await request.json().catch(() => ({}));
  } catch {
    body = {};
  }
  const parsed = testRequestSchema.safeParse(body);
  if (!parsed.success) return jsonError(422, 'VALIDATION_ERROR', 'Invalid test alert', validationDetails(parsed.error));

  const synthetic = {
    event_id: parsed.data.event_id ?? `TEST_${randomUUID()}`,
    symbol: parsed.data.symbol ?? 'XAUUSD',
    action: parsed.data.action ?? 'BUY',
    price: parsed.data.price ?? 2000,
    timeframe: parsed.data.timeframe ?? 'H1',
    strategy: parsed.data.strategy ?? 'Webhook Test',
    timestamp: parsed.data.timestamp ?? new Date().toISOString(),
    chart_url: parsed.data.chart_url ?? null,
    connection_id: parsed.data.connection_id ?? null,
  };
  // Run the synthetic payload through the exact same Zod schema as a live alert.
  const validated = tradingViewAlertSchema.safeParse(synthetic);
  if (!validated.success) {
    return jsonError(422, 'VALIDATION_ERROR', 'Invalid synthetic alert', validationDetails(validated.error));
  }

  try {
    const db = createAuthenticatedClient(caller.token);
    let connectionId = validated.data.connection_id;
    if (!connectionId) {
      const { data: first, error } = await db
        .from('integration_connections')
        .select('id')
        .eq('user_id', caller.userId)
        .eq('platform', 'TRADINGVIEW')
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      connectionId = first ? String(first.id) : null;
    } else {
      const { data: selected, error } = await db
        .from('integration_connections')
        .select('id')
        .eq('user_id', caller.userId)
        .eq('platform', 'TRADINGVIEW')
        .eq('id', connectionId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!selected) return jsonError(404, 'CONNECTION_NOT_FOUND', 'TradingView connection not found');
    }
    if (!connectionId) {
      return jsonError(400, 'NO_CONNECTION', 'Create a TradingView connection first');
    }

    const result = await storeTradingViewAlert(
      caller.userId,
      validated.data,
      { connectionId, signatureValid: false },
      db,
    );
    return NextResponse.json({
      status: 'accepted',
      event_id: result.eventId,
      deduped: result.deduped,
      alert_id: result.alertId,
      job_id: result.jobId,
    });
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}
