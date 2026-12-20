# Daily research

[GitHub Actions](https://github.com/itsmepraks/womeninstem/actions/workflows/opportunities.yml) runs daily at 00:17 UTC (06:02 Kathmandu). Run it manually to retry a failure. The research job has read-only repository access. The separate publisher writes a snapshot to the dedicated `opportunity-feed` branch. Do not store other files there.

The public [feed](https://raw.githubusercontent.com/itsmepraks/womeninstem/opportunity-feed/opportunities.json) is read through `/api/resources/opportunities`. The API and the browser reject expired items and reports older than 36 hours. Published times take precedence. A date with no clock is removed at 00:00 UTC on that day, which can hide an item early. Never project a previous deadline into a new year. An undated Smart Cheli resource provides contact information only.

USEF Nepal, MPOWER and CERN are crawled from bounded organizer indexes. SWE, Technovation and Smart Cheli use dedicated page checks. Devpost covers up to three pages of public online contests. The model ranks only the collected public text against four fixed English queries, with a priority boost for Nepal sources. It cannot decide eligibility or supply dates. Review the workflow's `report` artifact for unsupported pages and fetch failures. Partial runs omit failed listings. A failed overall run leaves the previous publication in place until stale.

For a local check, install `requirements.txt` in a Python 3.12 virtual environment, activate it, then run from the repo root with Node 22 or newer.

```sh
node --test scripts/research/*.test.mjs
node scripts/research/daily.mjs
```

The ranker uses [MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2) with a pinned revision and file digests. The first run downloads the model. Review `opportunities.json` and `research-report.json` locally. Neither generated file belongs on main. When adding a source, update the parser, tests and the trusted host list in `lib/opportunities.ts`.
