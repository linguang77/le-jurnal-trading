import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { authenticateRequest, createAuthenticatedClient } from '@/lib/integrations/auth';
import { errorMessage, jsonError, validationDetails } from '@/lib/integrations/http';
import { confirmMatch, suggestMatches } from '@/lib/integrations/matching';
import { loadMatchInputs, saveMatchResult } from '@/lib/integrations/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const confirmSchema = z.object({
  alert_id: z.string().uuid(),
  trade_id: z.string().uuid(),
});

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return jsonError(503, 'SERVICE_UNAVAILABLE', 'Supabase is not configured');
  const caller = await authenticateRequest(request);
  if (!caller) return jsonError(401, 'UNAUTHORIZED', 'Invalid or missing bearer token');
  const params = request.nextUrl.searchParams;
  const numeric = (name: string) => {
    const value = params.get(name);
    return value === null ? undefined : Number(value);
  };
  try {
    const db = createAuthenticatedClient(caller.token);
    const { alerts, trades } = await loadMatchInputs(caller.userId, db);
    const suggestions = suggestMatches(alerts, trades, {
      autoMatchThreshold: numeric('auto_match_threshold'),
      ambiguityMargin: numeric('ambiguity_margin'),
      maxCandidates: numeric('max_candidates'),
    });
    return NextResponse.json({ suggestions });
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured) return jsonError(503, 'SERVICE_UNAVAILABLE', 'Supabase is not configured');
  const caller = await authenticateRequest(request);
  if (!caller) return jsonError(401, 'UNAUTHORIZED', 'Invalid or missing bearer token');
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(422, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) return jsonError(422, 'VALIDATION_ERROR', 'Invalid match confirmation', validationDetails(parsed.error));
  try {
    const db = createAuthenticatedClient(caller.token);
    const { alerts, trades } = await loadMatchInputs(caller.userId, db);
    const alert = alerts.find((item) => item.id === parsed.data.alert_id);
    const trade = trades.find((item) => item.id === parsed.data.trade_id);
    if (!alert) return jsonError(404, 'ALERT_NOT_FOUND', 'Alert not found');
    if (!trade) return jsonError(404, 'TRADE_NOT_FOUND', 'Trade not found');
    const match = confirmMatch(alert, trade, 'manual');
    await saveMatchResult(caller.userId, match, db);
    return NextResponse.json({ match });
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}
