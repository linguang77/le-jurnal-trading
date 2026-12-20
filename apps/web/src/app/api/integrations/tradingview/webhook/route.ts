import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  createServiceClient,
  verifyApiKeyHash,
  verifyWebhookSecret,
} from '@/lib/integrations/auth';
import { errorMessage, jsonError, validationDetails } from '@/lib/integrations/http';
import { tradingViewAlertBase, tradingViewAlertSchema } from '@/lib/integrations/payload';
import { storeTradingViewAlert } from '@/lib/integrations/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const webhookBodySchema = tradingViewAlertBase.extend({
  connection_id: z.string().uuid().nullish(),
});

/**
 * TradingView alerts are SIGNALS, never broker trades. This handler only
 * stores the alert, records the webhook event and enqueues an analysis job.
 * Analysis never runs inside this request: we await only the DB writes, then
 * immediately return 200 so TradingView does not time out. The `trades` table
 * is never touched here — a journal trade is created only by an explicit user
 * action (matches confirm / manual journal).
 */
export async function POST(request: NextRequest) {
  const secret = request.headers.get('x-webhook-secret');
  if (!verifyWebhookSecret(secret, process.env.TRADINGVIEW_WEBHOOK_SECRET)) {
    return jsonError(401, 'INVALID_WEBHOOK_SECRET', 'Invalid webhook secret');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(422, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  const parsed = webhookBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(422, 'VALIDATION_ERROR', 'Invalid TradingView alert', validationDetails(parsed.error));
  }
  // Apply the canonical transform (e.g. numeric timestamps -> ISO string).
  const payload = tradingViewAlertSchema.parse(parsed.data);
  const connectionId =
    request.headers.get('x-connection-id') ??
    payload.connection_id ??
    request.nextUrl.searchParams.get('connection_id');
  if (!connectionId) {
    return jsonError(400, 'CONNECTION_REQUIRED', 'A TradingView connection id is required');
  }

  try {
    const db = createServiceClient();
    // The service role writes webhook_events before a user JWT is available;
    // RLS is bypassed only for this server-side insert.
    const { data: connection, error: connectionError } = await db
      .from('integration_connections')
      .select('*')
      .eq('id', connectionId)
      .eq('platform', 'TRADINGVIEW')
      .maybeSingle();
    if (connectionError) throw new Error(connectionError.message);
    if (!connection) return jsonError(403, 'CONNECTION_NOT_FOUND', 'TradingView connection not found');

    const config = (connection.config ?? {}) as Record<string, unknown>;
    if (typeof config.webhookSecretHash === 'string' && config.webhookSecretHash.length > 0) {
      const valid = verifyApiKeyHash(secret ?? '', config.webhookSecretHash, config);
      if (!valid) return jsonError(401, 'INVALID_WEBHOOK_SECRET', 'Invalid per-connection webhook secret');
    }

    const result = await storeTradingViewAlert(
      String(connection.user_id),
      payload,
      { connectionId: String(connection.id), signatureValid: true },
      db,
    );
    return NextResponse.json({
      status: 'accepted',
      event_id: result.eventId,
      deduped: result.deduped,
    });
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}
