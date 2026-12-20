import { NextResponse } from 'next/server';
import { getMarketNews } from '@/lib/news/market-news';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Forex + commodity headlines from real public RSS feeds, with an optional AI summary. */
export async function GET() {
  try {
    return NextResponse.json(await getMarketNews());
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not load market news' },
      { status: 502 },
    );
  }
}
