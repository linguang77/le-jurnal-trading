import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { authenticateRequest, createAuthenticatedClient } from '@/lib/integrations/auth';
import { errorMessage, jsonError, validationDetails } from '@/lib/integrations/http';
import {
  getConnections,
  updateConnectionStatus,
  upsertConnection,
} from '@/lib/integrations/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createSchema = z.object({
  platform: z.enum(['MT4', 'MT5', 'TRADINGVIEW']),
  accountId: z.string().uuid(),
  connectionName: z.string().min(1).max(80),
  apiKey: z.string().min(16).max(256),
  config: z.record(z.unknown()).optional(),
});

const updateSchema = z.object({
  connectionId: z.string().uuid(),
  status: z.enum(['active', 'inactive', 'error']).optional(),
  config: z.record(z.unknown()).optional(),
  apiKey: z.string().min(16).max(256).optional(),
  lastSyncAt: z.string().datetime().optional(),
  lastError: z.string().max(2000).nullable().optional(),
});

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return jsonError(503, 'SERVICE_UNAVAILABLE', 'Supabase is not configured');
  const caller = await authenticateRequest(request);
  if (!caller) return jsonError(401, 'UNAUTHORIZED', 'Invalid or missing bearer token');
  try {
    const db = createAuthenticatedClient(caller.token);
    const connections = await getConnections(caller.userId, db);
    return NextResponse.json({ connections });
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
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return jsonError(422, 'VALIDATION_ERROR', 'Invalid connection', validationDetails(parsed.error));

  try {
    const db = createAuthenticatedClient(caller.token);
    const { data: account, error: accountError } = await db
      .from('trading_accounts')
      .select('id')
      .eq('user_id', caller.userId)
      .eq('id', parsed.data.accountId)
      .maybeSingle();
    if (accountError) throw new Error(accountError.message);
    if (!account) return jsonError(404, 'ACCOUNT_NOT_FOUND', 'Trading account not found');

    const connection = await upsertConnection(caller.userId, parsed.data, db);
    return NextResponse.json({ connection }, { status: 201 });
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
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return jsonError(422, 'VALIDATION_ERROR', 'Invalid update', validationDetails(parsed.error));

  try {
    const db = createAuthenticatedClient(caller.token);
    const { connectionId, ...patch } = parsed.data;
    const connection = await updateConnectionStatus(caller.userId, connectionId, patch, db);
    if (!connection) return jsonError(404, 'CONNECTION_NOT_FOUND', 'Connection not found');
    return NextResponse.json({ connection });
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}
