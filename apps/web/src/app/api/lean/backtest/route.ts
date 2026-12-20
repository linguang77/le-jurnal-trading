import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { listBacktests, runConfiguredBacktest } from '@/lib/lean/backtest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function liveModeEnabled(): boolean {
  return (
    process.env.NEXT_PUBLIC_DATA_MODE === 'supabase' &&
    (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').startsWith('https://') &&
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').length > 20
  );
}

async function isAuthorized(request: NextRequest): Promise<boolean> {
  if (!liveModeEnabled()) return true;
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return false;
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } },
  );
  const { data, error } = await supabase.auth.getUser(token);
  return !error && Boolean(data.user);
}

export async function GET() {
  try {
    return NextResponse.json(await listBacktests());
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not read LEAN artifacts' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const result = await runConfiguredBacktest();
    return NextResponse.json({ run: result, ...(await listBacktests()) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'LEAN run failed' },
      { status: 502 },
    );
  }
}
