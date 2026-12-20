import { NextResponse } from 'next/server';
import { FF_SOURCE_URL, fetchFfEvents } from '@/lib/news/forexfactory';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Forex Factory calendar proxy.
 *
 * Transparency: Forex Factory does not publish an official public API. This
 * endpoint reads the widely-used community JSON mirror of its economic calendar
 * and normalises it. No data is fabricated: when the upstream is unreachable
 * the route returns a real error and the UI shows an explicit error state.
 */
export async function GET() {
  try {
    const items = await fetchFfEvents();
    return NextResponse.json({
      items,
      source: 'Forex Factory (community calendar mirror)',
      sourceUrl: FF_SOURCE_URL,
      fetchedAt: new Date().toISOString(),
      count: items.length,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not reach Forex Factory' },
      { status: 502 },
    );
  }
}
