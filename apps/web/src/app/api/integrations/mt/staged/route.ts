import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { authenticateRequest, createAuthenticatedClient } from '@/lib/integrations/auth';
import { errorMessage, jsonError, validationDetails } from '@/lib/integrations/http';
import { listStagedTransactions } from '@/lib/integrations/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const querySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  status: z.enum(['pending', 'imported', 'failed', 'all']).default('pending'),
  platform: z.enum(['MT4', 'MT5']).optional(),
});

/** Preview list of staged external transactions — no trades are created here. */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return jsonError(503, 'SERVICE_UNAVAILABLE', 'Supabase is not configured');
  const caller = await authenticateRequest(request);
  if (!caller) return jsonError(401, 'UNAUTHORIZED', 'Invalid or missing bearer token');
  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = querySchema.safeParse(params);
  if (!parsed.success) return jsonError(422, 'VALIDATION_ERROR', 'Invalid query', validationDetails(parsed.error));
  try {
    const db = createAuthenticatedClient(caller.token);
    const result = await listStagedTransactions(caller.userId, parsed.data, db);
    return NextResponse.json({ rows: result.rows, summary: result.summary });
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}
