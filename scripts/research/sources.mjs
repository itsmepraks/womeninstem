// Only fetch links under known organizer paths. Never follow arbitrary feed links.
const monthNames =
  'January February March April May June July August September October November December'.split(
    ' '
  );
const months = monthNames.join('|');
const longDate = '(' + months + ') (\\d{1,2}), (20\\d{2})';
const pad = (n) => String(n).padStart(2, '0');
function date(year, month, day) {
  const iso = `${year}-${pad(month)}-${pad(day)}`;
  if (!Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso)
    throw Error('Invalid date');
  return iso;
}
function fromMatch(match) {
  return date(match[3], monthNames.indexOf(match[1]) + 1, match[2]);
}
function single(text, pattern) {
  const matches = [...text.matchAll(new RegExp(pattern, 'gi'))];
  if (!matches.length || new Set(matches.map((m) => m[0].toLowerCase())).size !== 1) return;
  return matches[0];
}

export function clean(html) {
  return html
    .replace(
      /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<[^>]+>/gi,
      ' '
    )
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&#(?:8217|039);|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .replace(/ ,/g, ',')
    .trim();
}
async function read(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(18000) });
  if (!response.ok) throw Error('HTTP ' + response.status);
  const text = await response.text();
  if (!text || text.length > 5000000) throw Error('Unexpected response size');
  return text;
}

export function links(html, base, pattern) {
  const links = new Set();
  for (const match of html.matchAll(/<a\b[^>]*?\bhref=["']([^"'?#]+)["']/gi)) {
    let url;
    try {
      url = new URL(match[1], base);
    } catch {
      continue;
    }
    if (
      url.origin === new URL(base).origin &&
      !url.username &&
      !url.password &&
      pattern.test(url.pathname)
    )
      links.add(url.href);
  }
  return [...links].slice(0, 15);
}

export function parsePage(source, url, html) {
  const text = clean(html);
  const title = clean(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
  if (
    !title ||
    /(?:applications|registration|submissions) (?:are |is |have |has )?(?:now )?closed\b|status:\s*closed|page not found/i.test(
      text
    )
  )
    return [];
  const base = { source, url, title, kind: 'programs', region: 'Global' };
  if (source === 'USEF Nepal') {
    const m = single(
      text,
      'Status: Open (?:Application )?Deadline: ' + longDate + ' \\[11:59 PM\\]'
    );
    if (!m) return [];
    const d = fromMatch(m);
    // USEF runs multiple programs with different clocks. Never assume Nepal time.
    const knownUgrad = url.endsWith('/global-ugrad/') && d === '2027-01-11';
    const nepal = text.includes(m[0].split('Deadline: ')[1].split(' [')[0] + ', 11:59 PM NPT');
    return [
      {
        ...base,
        region: 'Asia',
        description:
          'Nepal · Check citizenship, education and residency requirements with USEF Nepal.',
        deadline: d,
        cutoff: knownUgrad ? d + 'T23:59:00-05:00' : nepal ? d + 'T23:59:00+05:45' : undefined,
      },
    ];
  }
  if (source === 'MPOWER') {
    const m = single(text, 'The Scholarship ends on ' + longDate + ', at 11:59 pm EST');
    if (!m || !/international students?/i.test(text) || !/scholarship/i.test(title)) return [];
    const d = fromMatch(m);
    return [
      {
        ...base,
        kind: 'scholarships',
        region: 'Americas',
        deadline: d,
        cutoff: d + 'T23:59:00-05:00',
        description:
          'International students · Check the eligible schools, degree and visa requirements in the US or Canada.',
      },
    ];
  }
  if (source === 'CERN') {
    const m = single(
      text,
      'Apply now Before (\\d{2})/(\\d{2})/(20\\d{2}) at (\\d{2}:\\d{2}) \\(Geneva Time\\)'
    );
    if (!m || !/student/i.test(title)) return [];
    const deadline = date(m[3], m[2], m[1]);
    const zone = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Zurich',
      timeZoneName: 'longOffset',
    })
      .formatToParts(new Date(deadline + 'T12:00Z'))
      .find((p) => p.type === 'timeZoneName')
      .value.slice(3);
    return [
      {
        ...base,
        region: 'Europe',
        deadline,
        cutoff: deadline + 'T' + m[4] + ':00' + zone,
        description:
          'Student research in Geneva · Check your field, semesters completed and previous CERN placements.',
      },
    ];
  }
  if (source === 'Technovation') {
    const m = single(
      text,
      'Registration Deadline \\(Students and Mentors\\): ' + longDate + ' at 23:59 UTC'
    );
    if (!m) return [];
    const d = fromMatch(m);
    return [
      {
        ...base,
        title: 'Technovation Challenge',
        deadline: d,
        cutoff: d + 'T23:59:00Z',
        description: 'Student teams and mentors · Register before the project submission deadline.',
        free: true,
      },
    ];
  }
  if (source === 'Smart Cheli') {
    if (!text.includes('STEAM Programs') || !text.includes('Coding') || !text.includes('girls'))
      return [];
    return [
      {
        ...base,
        region: 'Asia',
        title: 'Smart Cheli workshops for girls',
        description:
          'Nepal · Explore coding and engineering workshops. Ask the organizer about current availability.',
        resource: true,
      },
    ];
  }
  if (source === 'SWE') {
    const results = [];
    for (const [name, next] of [
      ['Collegiate/Graduate Scholars', 'Emerging First Year Scholars'],
      ['Emerging First Year Scholars', 'India Scholars'],
    ]) {
      const section = text.split(name)[1]?.split(next)[0] || '';
      const m = single(section, 'Deadline: ' + longDate);
      const open = single(section, 'Open date: ' + longDate);
      if (m && (open || section.includes('Now accepting applications')))
        results.push({
          ...base,
          kind: 'scholarships',
          title: 'SWE ' + name,
          opening: open && fromMatch(open),
          deadline: fromMatch(m),
          description:
            'Society of Women Engineers · Check degree accreditation and GPA requirements.',
        });
    }
    return results;
  }
  return [];
}

export function hackathon(h) {
  if (
    h.open_state !== 'open' ||
    h.invite_only !== false ||
    h.winners_announced ||
    h.displayed_location?.location !== 'Online' ||
    !/^https:\/\/[a-z0-9-]+\.devpost\.com\/$/.test(h.url) ||
    typeof h.title !== 'string' ||
    !h.title.trim()
  )
    return;
  const m = h.submission_period_dates?.match(/ - ([A-Z][a-z]{2}) (\d{1,2}), (20\d{2})$/);
  if (!m) return;
  const deadline = date(m[3], monthNames.findIndex((n) => n.startsWith(m[1])) + 1, m[2]);
  return {
    source: 'Devpost',
    url: h.url,
    title: clean(h.title).slice(0, 145),
    region: 'Global',
    kind: 'hackathons',
    deadline,
    description: 'Online hackathon · Check the age, country and team rules before entering.',
  };
}

const indexes = [
  [
    'USEF Nepal',
    'https://usefnepal.org/',
    /^\/fulbright\/(?!for-us-citizens|.*(?:us-scholar|nepali-citizens|alumni))[a-z0-9-]+\/(?:program-information\/|about\/)?$/,
  ],
  ['MPOWER', 'https://www.mpowerfinancing.com/scholarships', /^\/scholarships\/[a-z0-9-]+\/?$/],
  ['CERN', 'https://careers.cern/jobs/', /^\/jobs\/[a-z0-9-]*student[a-z0-9-]*\/$/],
  ['SWE', 'https://swe.org/apply-for-a-swe-scholarship/'],
  ['Technovation', 'https://technovationchallenge.org/competition/'],
  ['Smart Cheli', 'https://smartcheli.org.np/program/'],
];
export async function collect() {
  const items = [],
    review = [],
    failures = [];
  async function attempt(url, work) {
    try {
      await work(await read(url));
    } catch (e) {
      failures.push({ url, reason: e.message.slice(0, 100) });
    }
  }
  await Promise.all(
    indexes.map(([source, root, pattern]) =>
      attempt(root, async (html) => {
        const parse = (url, page) => {
          const rows = parsePage(source, url, page);
          if (rows.length) items.push(...rows);
          else if (!/Status: Closed/i.test(clean(page))) review.push(url);
        };
        if (!pattern) return parse(root, html);
        const pages = links(html, root, pattern);
        if (!pages.length) throw Error('No organizer links found');
        for (const url of pages) await attempt(url, (page) => parse(url, page));
      })
    )
  );
  for (let i = 1; i <= 3; i++)
    await attempt('https://devpost.com/api/hackathons?status=open&page=' + i, (body) => {
      for (const h of JSON.parse(body).hackathons) {
        try {
          const row = hackathon(h);
          if (row) items.push(row);
        } catch {
          review.push('https://devpost.com/hackathons');
        }
      }
    });
  return { items, review, failures };
}
