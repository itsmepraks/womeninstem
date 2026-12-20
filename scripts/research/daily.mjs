import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { collect } from './sources.mjs';

const { items, review, failures } = await collect();
const now = Date.now();
const unique = new Map();
for (const item of items) {
  // A date without a clock stops showing at the start of that date, UTC.
  if (!item.resource && !(Date.parse(item.cutoff || item.deadline) > now)) continue;
  if (item.opening && !(item.opening < item.deadline)) continue;
  if (!item.title || item.title.length > 160 || /[<>]/.test(item.title)) continue;
  const key = item.url + (item.source === 'SWE' ? item.title : '');
  unique.set(key, item);
}
const candidates = [...unique.values()].sort((a, b) => a.url.localeCompare(b.url));
const sources = new Set(candidates.map((c) => c.source));
if (sources.size < 2 || !candidates.some((c) => c.source !== 'Devpost' && c.deadline))
  throw Error('Insufficient dated organizer sources');
const scores = JSON.parse(
  execFileSync('python3', ['scripts/research/rank.py'], {
    input: JSON.stringify(candidates.map((c) => [c.title, c.description, c.source].join(' '))),
    encoding: 'utf8',
  })
);
if (scores.length !== candidates.length || !scores.every(Number.isFinite))
  throw Error('Invalid ranking');
const ranked = candidates
  .map((item, i) => ({ item, priority: scores[i] + (item.region === 'Asia' ? 0.25 : 0) }))
  .sort((a, b) => b.priority - a.priority);
const rows = ranked.map((x) => x.item);
console.log(
  rows.length,
  'listings from',
  sources.size,
  'sources.',
  review.length,
  'unconfirmed.',
  failures.length,
  'failed.'
);
if (failures.length)
  console.warn('::warning::Some public sources were unavailable. See the research report.');
await writeFile(
  'opportunities.json',
  JSON.stringify({ checkedAt: new Date(now).toISOString(), items: rows }, null, 2) + '\n'
);
await writeFile('research-report.json', JSON.stringify({ review, failures }, null, 2) + '\n');
