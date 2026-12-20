import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDeadlineDisplay } from '../../lib/dateHelpers.ts';
import { currentItems, isTrusted } from '../../lib/opportunities.ts';

test('a date-only scholarship deadline stays on the same day in Nepal and New York', () => {
  const previous = process.env.TZ;
  try {
    for (const zone of ['Asia/Kathmandu', 'America/New_York', 'UTC']) {
      process.env.TZ = zone;
      assert.equal(formatDeadlineDisplay('2027-03-01').label, 'Mar 1, 2027');
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('the feed respects the instant of the cutoff in Nepal and rejects old snapshots', () => {
  const cutoff = '2027-03-01T23:59:00+05:45';
  const expires = Date.parse('2027-03-01T18:14:00Z');
  const feed = {
    items: [{ cutoff }, { resource: true, source: 'Smart Cheli' }],
    checkedAt: new Date(expires - 1000).toISOString(),
  };
  assert.equal(currentItems(feed, expires - 1).length, 2);
  assert.equal(currentItems(feed, expires).length, 1);
  assert.equal(currentItems(feed, expires + 36 * 3600000).length, 0);
});
test('rejects lookalike domains and insecure links', () => {
  const item = { source: 'USEF Nepal', title: 'Exchange', description: 'Program', region: 'Asia' };
  const check = (url) => isTrusted({ ...item, url });
  assert.ok(check('https://usefnepal.org/fulbright/'));
  assert.equal(check('https://usefnepal.org.example.com/'), false);
  assert.equal(check('http://usefnepal.org/'), false);
});
