import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured =
  url.startsWith('https://') && anonKey.length > 20 && !url.includes('your-project');

let browserClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!browserClient) {
    browserClient = createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return browserClient;
}

/** Data mode is explicit; falls back to demo when Supabase is not configured. */
export const dataMode: 'demo' | 'supabase' =
  process.env.NEXT_PUBLIC_DATA_MODE === 'supabase' && isSupabaseConfigured ? 'supabase' : 'demo';
