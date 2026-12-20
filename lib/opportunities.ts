export interface Opportunity {
  title: string;
  description: string;
  url: string;
  source: string;
  kind: 'programs' | 'scholarships' | 'hackathons';
  region: string;
  deadline?: string;
  opening?: string;
  cutoff?: string;
  resource?: boolean;
  free?: boolean;
}
export type Feed = { checkedAt: string; items: Opportunity[] };

const sources: Record<string, string> = {
  'USEF Nepal': 'usefnepal.org',
  MPOWER: 'www.mpowerfinancing.com',
  CERN: 'careers.cern',
  SWE: 'swe.org',
  Technovation: 'technovationchallenge.org',
  'Smart Cheli': 'smartcheli.org.np',
};
export function isTrusted(item: Opportunity) {
  try {
    const url = new URL(item.url);
    const trusted =
      item.source === 'Devpost'
        ? /^[a-z0-9-]+\.devpost\.com$/.test(url.hostname)
        : sources[item.source] === url.hostname;
    return (
      trusted &&
      url.protocol === 'https:' &&
      !url.port &&
      !url.username &&
      !url.password &&
      [item.title, item.description, item.region].every(
        (x) => typeof x === 'string' && x.length > 0 && x.length <= 300
      )
    );
  } catch {
    return false;
  }
}

export const staleAfter = (feed: Feed) => Date.parse(feed.checkedAt) + 36 * 3600000;
export function expiresAt(item: Opportunity) {
  if (item.resource === true && item.source === 'Smart Cheli' && !item.deadline) return Infinity;
  return Date.parse(item.cutoff || item.deadline || '');
}
export function currentItems(feed: Feed, now: number) {
  if (!(staleAfter(feed) > now) || Date.parse(feed.checkedAt) > now + 60000) return [];
  return feed.items.filter((item) => expiresAt(item) > now);
}
export function when(item: Opportunity, now: number) {
  if (!item.deadline) return 'Check availability';
  const local = (date: string) =>
    new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  if (item.opening && Date.parse(item.opening) > now) return 'Opens ' + local(item.opening);
  const label = item.kind === 'hackathons' ? 'Submit by ' : 'Deadline ';
  return (
    label +
    (item.cutoff
      ? new Date(item.cutoff).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          timeZoneName: 'short',
        })
      : local(item.deadline) + ' · Check time')
  );
}
