import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';

/** Consistent JSON error shape for every integration endpoint. */
export function jsonError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): NextResponse {
  const body: Record<string, unknown> = { error: message, code };
  if (details !== undefined) body.details = details;
  return NextResponse.json(body, { status });
}

export function validationDetails(error: ZodError): unknown {
  return error.flatten();
}

export function errorMessage(error: unknown, fallback = 'Internal error'): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
