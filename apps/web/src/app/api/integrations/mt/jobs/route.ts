import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { authenticateRequest, createAuthenticatedClient } from '@/lib/integrations/auth';
import { errorMessage, jsonError, validationDetails } from '@/lib/integrations/http';
import { getJobs, getLogs, retryJob } from '@/lib/integrations/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const retrySchema = z.object({
  action: z.literal('retry'),
  jobId: z.string().uuid(),
});

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) return jsonError(503, 'SERVICE_UNAVAILABLE', 'Supabase is not configured');
  const caller = await authenticateRequest(request);
  if (!caller) return jsonError(401, 'UNAUTHORIZED', 'Invalid or missing bearer token');
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100) || 100, 1), 500);
  const connectionId = request.nextUrl.searchParams.get('connection_id') ?? undefined;
  try {
    const db = createAuthenticatedClient(caller.token);
    const [jobs, logs] = await Promise.all([
      getJobs(caller.userId, { connectionId, limit }, db),
      getLogs(caller.userId, { connectionId, limit }, db),
    ]);
    return NextResponse.json({ jobs, logs });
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
  const parsed = retrySchema.safeParse(body);
  if (!parsed.success) return jsonError(422, 'VALIDATION_ERROR', 'Invalid job action', validationDetails(parsed.error));
  try {
    const db = createAuthenticatedClient(caller.token);
    const job = await retryJob(caller.userId, parsed.data.jobId, db);
    if (!job) return jsonError(404, 'JOB_NOT_FOUND', 'Job not found');
    return NextResponse.json({ job });
  } catch (error) {
    if (errorMessage(error).startsWith('RETRY_EXHAUSTED')) {
      return jsonError(409, 'RETRY_EXHAUSTED', 'Maximum number of attempts reached');
    }
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}
