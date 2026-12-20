import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePage, links, hackathon } from './sources.mjs';

test('USEF requires an open status and one unambiguous deadline', () => {
  const url = 'https://usefnepal.org/fulbright/global-ugrad/';
  const page = '<h1>Global UGRAD</h1>Status: Open Deadline: January 11, 2027 [11:59 PM]';
  const parse = (s) => parsePage('USEF Nepal', url, s);
  assert.equal(new Date(parse(page)[0].cutoff).toISOString(), '2027-01-12T04:59:00.000Z');
  assert.deepEqual(parse(page.replace('Open', 'Closed')), []);
  assert.deepEqual(parse(page + ' ' + page.replace('11,', '12,')), []);
  assert.equal(parse(page.replace('2027', '2028'))[0].cutoff, undefined);
  assert.throws(() => parse(page.replace('January 11', 'February 31')));
});
test('links cannot leave an organizer or inject credentials', () => {
  const items = [
    '/jobs/student/',
    '/jobs/student/',
    'https://user@careers.cern/jobs/student/',
    '//other.com/jobs/student/',
    '/jobs/admin/',
  ];
  assert.deepEqual(
    links(
      items.map((url) => '<a href="' + url + '">Job</a>').join(''),
      'https://careers.cern/',
      /^\/jobs\/student\/$/
    ),
    ['https://careers.cern/jobs/student/']
  );
});
test('Devpost accepts only public, open, remote contests with a valid date', () => {
  const h = {
    open_state: 'open',
    invite_only: false,
    displayed_location: { location: 'Online' },
    url: 'https://demo.devpost.com/',
    title: 'Challenge',
    submission_period_dates: 'Dec 10, 2026 - Jan 02, 2027',
  };
  assert.equal(hackathon(h).deadline, '2027-01-02');
  for (const change of [
    { open_state: 'ended' },
    { invite_only: true },
    { url: 'https://devpost.com.evil.org/' },
    { submission_period_dates: 'unknown' },
  ])
    assert.equal(hackathon({ ...h, ...change }), undefined);
});
test('SWE first year dates are isolated from India and continuing students', () => {
  const page =
    '<h1>Scholarships</h1>Collegiate/Graduate Scholars Now accepting applications Deadline: February 1, 2027 Emerging First Year Scholars Open date: February 8, 2027 Deadline: March 31, 2027 India Scholars Deadline: May 1, 2027';
  const rows = parsePage('SWE', 'https://swe.org/', page);
  assert.deepEqual(
    rows.map((r) => r.deadline),
    ['2027-02-01', '2027-03-31']
  );
  assert.equal(rows[1].opening, '2027-02-08');
});
