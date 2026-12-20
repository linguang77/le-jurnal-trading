import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { authenticateRequest, createAuthenticatedClient } from '@/lib/integrations/auth';
import { errorMessage, jsonError, validationDetails } from '@/lib/integrations/http';
import { importStagedTransactions } from '@/lib/integrations/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const importSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(200),
});

/** Sync selected: import only the staged rows the user explicitly chose. */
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
  const parsed = importSchema.safeParse(body);
  if (!parsed.success) return jsonError(422, 'VALIDATION_ERROR', 'Invalid selection', validationDetails(parsed.error));
  try {
    const db = createAuthenticatedClient(caller.token);
    const result = await importStagedTransactions(caller.userId, parsed.data.ids, db);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(500, 'INTERNAL_ERROR', errorMessage(error));
  }
}
