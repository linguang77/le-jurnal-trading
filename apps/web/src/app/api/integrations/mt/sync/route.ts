import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
  authenticateMachineRequest,
  authenticateRequest,
  createAuthenticatedClient,
  createServiceClient,
  verifyApiKeyHash,
} from '@/lib/integrations/auth';
import { errorMessage, jsonError, validationDetails } from '@/lib/integrations/http';
import { idempotencyKey, mtSyncRequestSchema } from '@/lib/integrations/payload';
import {
  completeJob,
  enqueueJob,
  failJob,
  getConnectionById,
  getConnectionsByPlatform,
  getPrivateConnection,
  processMtSyncPayload,
} from '@/lib/integrations/store';
import type { IntegrationConnectionView } from '@/lib/integrations/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Resolve a connection by explicit id, otherwise brute-force the stored salted hashes. */
async function resolveConnection(
  db: SupabaseClient,
  userId: string,
  platform: 'MT4' | 'MT5',
  apiKey: string,
  connectionId?: string,
): Promise<IntegrationConnectionView | null> {
  if (connectionId) {
    const connection = await getConnectionById(userId, connectionId, db);
    if (!connection || connection.platform !== platform) return null;
    const privateRow = await getPrivateConnection(userId, connectionId, db);
    if (!privateRow) return null;
    const hash = typeof privateRow.api_key_hash === 'string' ? privateRow.api_key_hash : null;
    const config = (privateRow.config ?? {}) as Record<string, unknown>;
    return verifyApiKeyHash(apiKey, hash, config) ? connection : null;
  }
  const candidates = await getConnectionsByPlatform(userId, platform, db);
  for (const candidate of candidates) {
    const privateRow = await getPrivateConnection(userId, candidate.id, db);
    if (!privateRow) continue;
    const hash = typeof privateRow.api_key_hash === 'string' ? privateRow.api_key_hash : null;
    const config = (privateRow.config ?? {}) as Record<string, unknown>;
    if (verifyApiKeyHash(apiKey, hash, config)) return candidate;
  }
  return null;
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured) return jsonError(503, 'SERVICE_UNAVAILABLE', 'Supabase is not configured');

  // The platform comes from the validated body, so parse before authenticating.
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(422, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  const parsed = mtSyncRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(422, 'VALIDATION_ERROR', 'Invalid MT sync payload', validationDetails(parsed.error));
  }
  const payload = parsed.data;

  const apiKey = request.headers.get('x-api-key');
  if (!apiKey) return jsonError(401, 'MISSING_API_KEY', 'X-Api-Key header is required');
  const requestedConnectionId = payload.connectionId ?? request.headers.get('x-connection-id') ?? undefined;

  const jwtCaller = await authenticateRequest(request);
  let userId: string;
  let db: SupabaseClient;
  let connection: IntegrationConnectionView | null;

  try {
    if (jwtCaller) {
      userId = jwtCaller.userId;
      db = createAuthenticatedClient(jwtCaller.token);
      connection = await resolveConnection(db, userId, payload.platform, apiKey, requestedConnectionId);
    } else {
      // MetaTrader EAs send X-Api-Key, never a JWT.
      const machine = await authenticateMachineRequest(request, payload.platform);
      if (!machine) {
        return jsonError(401, 'UNAUTHORIZED', 'Invalid or missing bearer token or API key');
      }
      userId = machine.userId;
      db = createServiceClient();
      connection = await getConnectionById(userId, machine.connectionId, db);
      if (!connection || connection.platform !== payload.platform) {
        return jsonError(403, 'INVALID_API_KEY', 'API key is invalid for this platform');
      }
    }

    if (!connection) return jsonError(403, 'INVALID_API_KEY', 'API key is invalid for this platform');
    if (connection.status === 'inactive') {
      return jsonError(403, 'CONNECTION_INACTIVE', 'This connection is disabled');
    }
    if (connection.platform !== payload.platform) {
      return jsonError(422, 'PLATFORM_MISMATCH', 'Payload platform does not match the connection');
    }

    const preview = payload.preview === true;
    let jobId: string | null = null;
    if (!preview) {
      const batchKey =
        request.headers.get('x-idempotency-key') ??
        idempotencyKey(
          'mt-sync',
          userId,
          connection.id,
          ...payload.trades.map((trade) => trade.ticket),
        );
      const job = await enqueueJob(userId, {
        connectionId: connection.id,
        jobType: 'mt_sync',
        idempotencyKey: batchKey,
        payload: { platform: payload.platform, autoImport: payload.autoImport !== false, tradeCount: payload.trades.length },
      }, db);
      jobId = job.id;
    }

    const summary = await processMtSyncPayload(
      userId,
      connection,
      payload,
      { preview, autoImport: payload.autoImport !== false, jobId },
      db,
    );

    if (jobId) {
      if (summary.failed > 0) await failJob(jobId, summary.errors.join('; ').slice(0, 4000), db);
      else await completeJob(jobId, { summary }, db);
    }

    const response: Record<string, unknown> = {
      received: summary.received,
      imported: summary.imported,
      staged: summary.staged,
      skipped: summary.skipped,
      failed: summary.failed,
      duplicates: summary.duplicates,
      errors: summary.errors,
    };
    if (jobId) response.job_id = jobId;
    if (preview) {
      response.preview = true;
      response.outcomes = summary.outcomes ?? [];
    }
    return NextResponse.json(response);
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}
