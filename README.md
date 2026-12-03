# light-build

Building tools for light

## Competitor ad watch

An agent that finds competitor-run ads and comparison pages targeting Light, captures evidence, and grades each case for cease and desist grounds. The grade is triage for counsel, not legal advice.

- Agent definition: `.claude/agents/competitor-ad-watch.md`
- Keywords, query templates and competitor list: `competitor-watch/keywords.md`
- All cases (source of truth, deduped across runs): `competitor-watch/findings.json`
- Per-run reports: `competitor-watch/reports/YYYY-MM-DD.md`
- Evidence (screenshots and page text): `competitor-watch/evidence/YYYY-MM-DD/`
- Google Sheet tracker: "Light: Competitor Ad Watch" in Google Drive (the link is kept out of the repo; the scheduled task prompt carries it)

### Running it

In Claude Code, from this repo:

```
Run the competitor-ad-watch agent
```

It also runs as a scheduled task on the 1st and 15th of each month.

To capture evidence for a single URL by hand:

```bash
node competitor-watch/capture.js "https://example.com/vs/light" example-vs-light
```

### Adding a competitor or keyword

Edit `competitor-watch/keywords.md`. The agent also appends competitors it discovers.
