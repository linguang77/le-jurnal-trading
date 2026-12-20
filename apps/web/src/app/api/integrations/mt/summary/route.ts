import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { authenticateRequest, createAuthenticatedClient } from '@/lib/integrations/auth';
import { errorMessage, jsonError } from '@/lib/integrations/http';
import { getMtSummary } from '@/lib/integrations/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Real counters only. Empty accounts receive zeros, never fabricated status. */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return jsonError(503, 'SERVICE_UNAVAILABLE', 'Supabase is not configured');
  const caller = await authenticateRequest(request);
  if (!caller) return jsonError(401, 'UNAUTHORIZED', 'Invalid or missing bearer token');
  try {
    const db = createAuthenticatedClient(caller.token);
    const summary = await getMtSummary(caller.userId, db);
    return NextResponse.json({
      connections: {
        total: summary.connections.total,
        by_platform: summary.connections.byPlatform,
        by_status: summary.connections.byStatus,
      },
      last_sync_at: summary.lastSyncAt,
      imported_trades: summary.importedTrades,
      staged_pending: summary.stagedPending,
      failed_jobs: summary.failedJobs,
      recent_logs: summary.recentLogs,
      // Alias kept for UI clients that read `summary.logs`.
      logs: summary.recentLogs,
    });
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}
