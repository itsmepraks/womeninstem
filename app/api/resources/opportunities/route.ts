import { NextResponse } from 'next/server';
import { currentItems, isTrusted, staleAfter, type Feed } from '@/lib/opportunities';

export const dynamic = 'force-dynamic';
const source =
  'https://raw.githubusercontent.com/itsmepraks/womeninstem/opportunity-feed/opportunities.json';
const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  try {
    const response = await fetch(source, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error('No feed');
    const feed: Feed = await response.json();
    const now = Date.now();
    if (
      !Array.isArray(feed.items) ||
      !(staleAfter(feed) > now) ||
      Date.parse(feed.checkedAt) > now + 60000
    )
      throw Error('Stale feed');
    const items = currentItems(feed, now).filter(isTrusted);
    return NextResponse.json({ checkedAt: feed.checkedAt, items }, { headers });
  } catch {
    return NextResponse.json(
      { error: 'Waiting for fresh opportunity checks' },
      { status: 503, headers }
    );
  }
}
