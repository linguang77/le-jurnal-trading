'use client';

import { useCallback } from 'react';
import { getSupabaseClient, dataMode } from '@/lib/supabase/client';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

/**
 * Client helper for the Integration API. In demo mode there is no broker
 * connection and no Supabase JWT, so calls are intentionally not attempted —
 * the UI must say "not available in demo" instead of pretending a sync ran.
 */
export function useIntegrationApi() {
  const call = useCallback(async <T,>(
    path: string,
    options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; headers?: Record<string, string> } = {},
  ): Promise<ApiResult<T>> => {
    if (dataMode !== 'supabase') {
      return {
        ok: false,
        status: 0,
        data: null,
        error: 'Integration API requires live mode. Configure Supabase in Settings first.',
      };
    }
    const supabase = getSupabaseClient();
    const { data: sessionData } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
    const token = sessionData?.session?.access_token;
    if (!token) {
      return { ok: false, status: 401, data: null, error: 'Your session has expired. Please sign in again.' };
    }

    try {
      const response = await fetch(path, {
        method: options.method ?? 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(options.headers ?? {}),
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        cache: 'no-store',
      });
      const text = await response.text();
      let data: unknown = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = text;
        }
      }
      const payload = (typeof data === 'object' && data !== null && 'error' in data ? data : null) as { error?: string } | null;
      return {
        ok: response.ok,
        status: response.status,
        data: (data as T) ?? null,
        error: response.ok ? null : payload?.error ?? `Request failed (${response.status})`,
      };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        data: null,
        error: error instanceof Error ? error.message : 'Network error',
      };
    }
  }, []);

  return { call, mode: dataMode, live: dataMode === 'supabase' };
}
