# First-run setup

## Create the sheet

1. Create a Google Sheets file in the user's My Drive titled exactly
   `Light Legal Playbook` (Drive create with the Google Sheets mime type
   `application/vnd.google-apps.spreadsheet`, no content).
2. Rename the default tab to `Evidence log`, then add tabs `Playbook`,
   `Run log` and `Classifier notes` (batch update: `updateSheetProperties`,
   `addSheet`).
3. Write the header row of each tab exactly as listed in `schema.md`.
4. Freeze row 1 and bold it on every tab.
5. Add dropdown validation for the columns with fixed values in `schema.md`
   (`source_type`, `outcome`, `decided_by`, `confidence`, `status`).
6. Do not share the file with anyone. It stays private to her until she
   shares it.

If a step fails, say which one and stop; do not sweep into a half-built sheet.

## First-run notice

Before the first sweep, tell the user in plain words, then wait for a yes:

- What this does: reads your calls (Granola, Airspeed), Slack and Gmail from
  the run window, and keeps only contract negotiation decisions.
- What is stored: the rows described in the schema, in a sheet in your Drive
  that only you can see until you share it.
- What is not stored: anything that is not contract negotiation, including
  employment, disputes and board advice.
- Nothing is treated as an approved position until you mark it approved.
- First window: the last 7 days, unless you prefer another.

Then give her the sheet link.

## Scheduling

After the first successful run, offer to set up a daily run. In Claude Code or
Cowork, create a scheduled task that runs this skill each weekday evening and
has the six connectors attached. In Claude chat, where no schedule is
available, tell her to say "run legal capture" when she wants a sweep; the Run
log means no gap is lost, since each run starts where the last one ended.
