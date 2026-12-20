'use client';

import { useState, useEffect } from 'react';
import { currentItems, expiresAt, staleAfter, type Feed } from './opportunities';

export function useOpportunities() {
  const [feed, setFeed] = useState<Feed>();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let controller: AbortController | undefined;
    async function refresh() {
      if (document.hidden) return;
      setNow(Date.now());
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const res = await fetch('/api/resources/opportunities', {
          cache: 'no-store',
          signal: request.signal,
        });
        if (!res.ok) return;
        const json: Feed = await res.json();
        if (!request.signal.aborted && Array.isArray(json.items)) setFeed(json);
      } catch {
        /* Only keep results while the previous check is still current. */
      }
    }
    refresh();
    const interval = setInterval(refresh, 5 * 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(interval);
      controller?.abort();
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  useEffect(() => {
    const next = feed
      ? [staleAfter(feed), ...feed.items.map(expiresAt)].filter((t) => t > now)
      : [];
    const id = setTimeout(
      () => setNow(Date.now()),
      Math.max(1, Math.min(60000, Math.min(...next) - Date.now() + 1))
    );
    return () => clearTimeout(id);
  }, [feed, now]);
  return { items: feed ? currentItems(feed, now) : [], checkedAt: feed?.checkedAt, now };
}
