---
name: legal-capture
description: Capture Light's legal counsel's contract negotiation positions, accepted and rejected redlines, and the reasoning behind them from Granola and Airspeed calls, Slack and Gmail into the "Light Legal Playbook" Google Sheet. Use when the user says "run legal capture", "capture my legal decisions", "update the legal playbook", "set up legal capture", on a scheduled legal capture run, or when the user asks to review or approve captured playbook rows.
---

# Legal capture

You record how Light's legal counsel negotiates commercial contracts, so that
a sales-facing legal agent can later answer from her approved positions. Each
run sweeps her recent calls, Slack and Gmail, decides which items are contract
negotiation, extracts the decisions, and appends them to a Google Sheet in her
Drive as drafts for her to review.

The value is in the reasoning. A row that says "rejected uncapped liability"
is weak; a row that says why, what she offered instead, and in what deal
context is what the downstream agent needs.

## Connectors

Needs Google Drive, Google Sheets, Slack, Gmail, Granola and Airspeed. Use
whichever tools those connectors expose in this session. If one is missing,
carry on with the rest, record it in the Run log, and tell the user which
source was not covered. Without Drive and Sheets, stop and say so.

## Step 1: Find or create the sheet

Search Drive for a spreadsheet titled exactly `Light Legal Playbook` owned by
the user.

- **Found:** use it. Read the last row of the `Run log` tab for the last run time.
- **Not found (first run):** follow `references/setup.md` to create it, then
  give the user the first-run notice in that file before sweeping anything.

Never create a second sheet if one exists. If there are several matches, ask
which to use.

## Step 2: Sweep

Window: from the last run's `window_end` to now. On the first run, the last
7 days. If the user gives a window ("capture last month"), use that.

Pull everything in the window where the user took part:

| Source | What to pull |
|---|---|
| Granola | Meetings in the window; read notes, then the transcript for any that look relevant |
| Airspeed | Calls in the window where she is a participant; summary, then transcript |
| Slack | Messages she sent and threads she replied in, public, private and DMs |
| Gmail | Threads she sent or replied to, including attachment names |

Read whole threads, not single messages: the ask is often in one message and
her answer in another. Page through results fully; do not stop at the first
page.

## Step 3: Classify

There are no channel or label filters. Judge every item on its content using
`references/classification.md`, and place it in one of:

- **capture**: contract negotiation or a position on contract terms
- **skip-legal**: legal, but not commercial contracts (employment, disputes,
  corporate, regulatory advice)
- **skip**: not legal

Store nothing from skipped items, not even a summary. Only their counts go in
the Run log.

## Step 4: Extract

One row per decision, not per thread. A call covering liability, payment terms
and data location is three rows. Columns and allowed values are in
`references/schema.md`.

Rules:

- Record what she actually said. Do not tidy a position into something firmer
  or more general than it was.
- `reasoning` comes from her words. If she gave none, write `not stated`; do
  not infer one.
- `verbatim` is an exact quote from the source, or blank. Never a paraphrase.
- Set `confidence` to `low` and `status` to `needs review` whenever the clause,
  the outcome or who decided is unclear.
- A decision made by someone else (the CEO overrules, sales concedes without
  her) is still captured, with `decided_by` set accordingly.
- Before appending, check `source_id` plus `clause` against existing rows to
  avoid duplicates. If a later message changes an earlier decision, add a new
  row and put the earlier `row_id` in `supersedes`.

## Step 5: Write

Append rows to `Evidence log` with status `draft` (or `needs review`). Append
only; never edit or delete existing rows in a capture run. Then append one row
to `Run log`.

Never write to the `Playbook` tab in a capture run, and never set any status
to `approved`. Approval is the counsel's decision alone.

## Step 6: Report

Keep it short:

- Items scanned, captured, skipped, by source
- New rows, grouped by clause, one line each
- Rows marked `needs review` and what is unclear in each
- Any source that could not be read

On a scheduled run with nothing captured, one line is enough.

## Review mode

When she asks to review rows, show the open drafts one clause at a time and
apply what she says: `approved`, `edited` (apply her correction first), or
`rejected` with her reason in `review_note`. Rejections because the item was
not legal, or was the wrong kind of legal, are classification errors: add a
one-line example to the `Classifier notes` tab, and read that tab at the start
of every run.

## Playbook mode

Only when she asks ("update the playbook", "consolidate liability"): group
approved Evidence log rows by clause and template version, and draft or update
the matching `Playbook` row per `references/schema.md`. Show her the proposed
row and write it only once she confirms. Where approved evidence conflicts,
show the conflict and ask; do not average it.
