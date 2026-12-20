/**
 * SERVER ONLY. Independent JWT verification and secret handling for the
 * integration API. Never import from a client component.
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/lib/supabase/client';

export interface AuthenticatedCaller {
  userId: string;
  token: string;
}

/**
 * Verify the Supabase JWT from Authorization: Bearer <token>. The user id is
 * always taken from the verified token, never from the request body.
 */
export async function authenticateRequest(request: NextRequest): Promise<AuthenticatedCaller | null> {
  const header = request.headers.get('authorization') ?? '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { userId: data.user.id, token };
}

/** Client whose PostgREST calls carry the caller's JWT, so RLS applies. */
export function createAuthenticatedClient(token: string): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Service-role client for the webhook path only: TradingView cannot send a
 * JWT, so the webhook event is written before a user is resolvable.
 */
export function createServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!url || !serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Per-record salt; the plaintext key is never persisted anywhere. */
export function generateApiKeySalt(): string {
  return randomBytes(16).toString('hex');
}

export function hashApiKey(apiKey: string, salt: string): string {
  return createHash('sha256').update(`${salt}:${apiKey}`).digest('hex');
}

/** Constant-time comparison of two sha256 hex digests. */
export function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

export function verifyApiKeyHash(
  apiKey: string,
  storedHash: string | null,
  config: Record<string, unknown>,
): boolean {
  if (!storedHash) return false;
  const salt = typeof config.apiKeySalt === 'string' ? config.apiKeySalt : '';
  return safeEqualHex(hashApiKey(apiKey, salt), storedHash);
}

export interface MachineCaller {
  userId: string;
  connectionId: string;
  platform: 'MT4' | 'MT5';
  token: null;
}

/**
 * Machine-to-machine auth for MetaTrader EAs, which cannot send a Supabase JWT.
 * The EA sends X-Api-Key; we look up stored salted hashes with the service role
 * and compare in constant time. The resolved user id is the ONLY identity used
 * downstream — data writes stay explicitly scoped with `user_id` filters.
 */
export async function authenticateMachineRequest(
  request: NextRequest,
  platform: 'MT4' | 'MT5',
): Promise<MachineCaller | null> {
  const apiKey = request.headers.get('x-api-key')?.trim();
  if (!apiKey) return null;

  const requestedId = request.headers.get('x-connection-id')?.trim();
  let query = createServiceClient()
    .from('integration_connections')
    .select('id, user_id, platform, api_key_hash, config, status')
    .eq('platform', platform);
  if (requestedId) query = query.eq('id', requestedId);

  const { data, error } = await query;
  if (error || !data) return null;

  for (const raw of data as Array<Record<string, unknown>>) {
    if (raw.status === 'inactive') continue;
    const hash = typeof raw.api_key_hash === 'string' ? raw.api_key_hash : null;
    const config = (raw.config ?? {}) as Record<string, unknown>;
    if (!verifyApiKeyHash(apiKey, hash, config)) continue;
    return {
      userId: String(raw.user_id),
      connectionId: String(raw.id),
      platform,
      token: null,
    };
  }
  return null;
}

/** Constant-time webhook secret check that does not leak secret length. */
export function verifyWebhookSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const left = createHash('sha256').update(provided).digest();
  const right = createHash('sha256').update(expected).digest();
  return timingSafeEqual(left, right);
}
