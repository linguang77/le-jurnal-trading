import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { authenticateRequest, createAuthenticatedClient } from '@/lib/integrations/auth';
import { upsertConnection } from '@/lib/integrations/store';
import { prefillEaSource } from '@/lib/integrations/ea';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const setupSchema = z.object({
  platform: z.enum(['TRADINGVIEW', 'MT4', 'MT5']),
});

/**
 * One-click setup: creates (or repairs) the trading account and the connection,
 * generates the secret, and returns the exact values the user must paste.
 * Plaintext secrets are returned once and never stored — only salted hashes.
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured) {
    return NextResponse.json({ error: 'Supabase belum terkonfigurasi.' }, { status: 503 });
  }
  const caller = await authenticateRequest(request);
  if (!caller) return NextResponse.json({ error: 'Silakan masuk dengan akun Supabase.' }, { status: 401 });

  let body: z.infer<typeof setupSchema>;
  try {
    const parsed = setupSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Platform tidak dikenali.' }, { status: 400 });
    body = parsed.data;
  } catch {
    return NextResponse.json({ error: 'Body tidak valid.' }, { status: 400 });
  }

  const db = createAuthenticatedClient(caller.token);
  try {
    const { data: existingAccount } = await db
      .from('trading_accounts')
      .select('id')
      .eq('user_id', caller.userId)
      .limit(1)
      .maybeSingle();

    let accountId = existingAccount ? String(existingAccount.id) : '';
    if (!accountId) {
      const { data: created, error: createError } = await db
        .from('trading_accounts')
        .insert({
          user_id: caller.userId,
          name: 'Main Account',
          broker: '',
          currency: 'USD',
          initial_balance: 0,
          balance: 0,
          is_demo: false,
        })
        .select('id')
        .single();
      if (createError || !created) {
        return NextResponse.json({ error: `Gagal membuat akun trading: ${createError?.message ?? 'unknown'}` }, { status: 500 });
      }
      accountId = String(created.id);
    }

    const isTradingView = body.platform === 'TRADINGVIEW';
    const secret = isTradingView
      ? process.env.TRADINGVIEW_WEBHOOK_SECRET?.trim() ?? ''
      : randomBytes(24).toString('hex');
    if (!secret) {
      return NextResponse.json(
        { error: 'TRADINGVIEW_WEBHOOK_SECRET belum diisi di server.' },
        { status: 503 },
      );
    }

    const connectionName = isTradingView ? 'TradingView Alerts' : `${body.platform} Main Account`;
    const connection = await upsertConnection(caller.userId, {
      platform: body.platform,
      accountId,
      connectionName,
      apiKey: secret,
    }, db);

    // Use the public host the caller actually used, not the bind address (0.0.0.0).
    const rawHost = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? request.nextUrl.host;
    // Strict allowlist prevents header values from being injected into generated MQL source.
    const host = rawHost.replace(/[^a-zA-Z0-9.\-:]/g, '');
    const proto = request.headers.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
    const origin = `${proto}://${host}`;
    if (isTradingView) {
      return NextResponse.json({
        platform: body.platform,
        connectionId: connection.id,
        webhookUrl: `${origin}/api/integrations/tradingview/webhook?connection_id=${connection.id}`,
        secret,
        message: '{"event_id":"TV-001","symbol":"XAUUSD","action":"BUY","price":2650.5,"timeframe":"M15","strategy":"Breakout","timestamp":"2026-12-11T10:00:00Z"}',
      });
    }

    // Pre-fill the EA source so the user only has to download, compile and attach it.
    const extension = body.platform === 'MT4' ? 'mq4' : 'mq5';
    const eaFileName = `LE_JURNAL_${body.platform}_SYNC.${extension}`;
    const eaPath = path.resolve(process.cwd(), '../../integrations/metatrader', eaFileName);
    let eaSourceBase64: string | null = null;
    try {
      const source = await readFile(eaPath, 'utf8');
      const prefilled = prefillEaSource(source, origin, secret, connectionName);
      eaSourceBase64 = Buffer.from(prefilled, 'utf8').toString('base64');
    } catch {
      // The plain EA remains downloadable from public/downloads as a fallback.
    }

    return NextResponse.json({
      platform: body.platform,
      connectionId: connection.id,
      eaInputs: [
        `InpApiBaseUrl=${origin}`,
        `InpApiKey=${secret}`,
        `InpAccountLabel=${connectionName}`,
        'InpDryRun=true',
      ].join('\n'),
      eaFileName,
      eaSourceBase64,
      eaFile: `/downloads/${eaFileName}`,
      origin,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal membuat koneksi.' },
      { status: 500 },
    );
  }
}
