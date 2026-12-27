# Keywords and competitors

Light is the AI-native finance platform / ERP at light.inc (general ledger, AP, AR, multi-entity, cards). "Light" is a common word, so always pair it with a finance term or a competitor name, and discard hits about lighting, Light Phone, etc.

## Brand terms

- Light
- light.inc
- Light ERP
- Light AI ERP
- Light accounting / Light accounting software
- Light finance platform
- Light general ledger

## Query templates

Replace `<C>` with each competitor name and `<D>` with its domain.

- `"<C> vs Light"`
- `"Light vs <C>"`
- `"<C>" "Light" comparison ERP`
- `"Light alternative" ERP`
- `"Light alternatives" accounting software`
- `"Light competitors" ERP`
- `"alternative to Light" finance`
- `"switch from Light" ERP`
- `"migrate from Light" accounting`
- `"Light ERP" review`
- `"Light ERP" pricing`
- `"light.inc" alternative`
- `site:<D> "Light" vs`
- `site:<D> "light.inc"`
- `site:<D> inurl:vs OR inurl:compare OR inurl:alternative OR inurl:alternatives`

## Paths to probe on each competitor site

`/vs`, `/vs/light`, `/vs-light`, `/<c>-vs-light`, `/versus`, `/versus/<c>-vs-light`, `/compare`, `/compare/light`, `/compare/<c>-vs-light-erp.html`, `/comparison`, `/alternatives`, `/alternatives/light`, `/alternatives/light-erp-alternative.html`, `/alternatives/best-light-erp-alternatives.html`, `/light-alternative`, `/resources/light-alternatives`, `/<c2>-alternatives` (other competitors' alternatives pages often carry a Light entry), `/lp/light`, `/blog` (search for Light), `/sitemap.xml` (grep for `light`).

Also check language folders (`/en-uk/`, `/fr-fr/`, `/de-de/`, `/de/`) for copies of any page already on file.

## Competitors

Seed list. Append new competitors when a sweep finds them, with the date added.

| Competitor | Domain |
|---|---|
| DualEntry | dualentry.com |
| Rillet | rillet.com |
| Campfire | campfire.ai |
| Numeric | numeric.io |
| Puzzle | puzzle.io |
| Digits | digits.com |
| Lensing (formerly Everest; everest-erp.com redirects) | lensing.ai |
| NetSuite | netsuite.com |
| Sage Intacct | sage.com |
| Ramp | ramp.com |
| Brex | brex.com |
| Cledara (added 2026-12-03) | cledara.com |
| Cloudmaven, reseller of Lensing and NetSuite (added 2026-12-03) | cloudmaven.com |
| Agent F (added 2026-12-26) | agent-f.ai |
| Accounting Seed (added 2026-12-26) | accountingseed.com |

## Wider watch list (no sitemap; use `crawl.js`)

Domains as they resolved on 2026-12-03, rechecked 2026-12-26 with no change.

| Company | Domain to crawl | Note |
|---|---|---|
| Causal | lucanet.com | causal.app redirects to Lucanet |
| Mosaic | hibob.com | mosaic.tech redirects to HiBob |
| Exact Online | exact.com | exactonline.com redirects |
| Fyle | fylehq.com | Now Sage Expense Management; fyle.in returns 502. fylehq.com has a sitemap and crawled fully on 2026-12-26 |
| Airbase | airbase.com | Now part of Paylocity |
| Aleph | aleph.co | Small site |
| Open Ledger | open-ledger.com | Small site |
| Briefcase | trybriefcase.com | Returned 502; confirm the domain |
| Concourse | concourse.com | Pages failed to load |
| QuickBooks | quickbooks.intuit.com | Browser timed out; search only |

## Ad libraries

- Google Ads Transparency Center: `https://adstransparency.google.com/?region=anywhere&domain=<D>`
- Meta Ad Library: `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=ALL&q=<C>%20Light`
- LinkedIn Ad Library: `https://www.linkedin.com/ad-library/search?accountOwner=<C>&keyword=Light`

Google serves text ads as images, so read them with OCR (`tesseract`, installed with `apt-get install -y tesseract-ocr`; set `OMP_THREAD_LIMIT=1`) and search the output for `Light`. Read every variation and the sitelinks, since a competitor can name Light in a sitelink only. The listing is complete when the last `SearchCreatives` response has no continuation token; the "~300 ads" header is an estimate. Too many requests in a short time bring up Google's "unusual traffic" notice: stop and list the gap, do not work around it.

## Watch notes

- Third-party or partner pages seen and left out of scope: erpscorecard.com, accountio.co.uk, erpresearch.com, rfp.wiki, auditfriendly.co, wetheflywheel.com, threadgoldconsulting.com (consultancy), dayfive.ai and abacum.ai (Light partners).
- Passing mentions of Light on competitor sites, no comparison: lensing.ai/mcp-demo and /mcp-demo-2, cledara.com/blog/cledara-works-with-every-accounting-platform-and-erp.
