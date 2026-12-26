# Sheet schema

Header rows are written exactly as the column names below, in this order.

## Tab: Evidence log

One row per decision captured. Append only.

| Column | Content |
|---|---|
| row_id | `EV-` plus a running number, e.g. `EV-0042` |
| captured_at | Date of the capture run, `YYYY-MM-DD` |
| decision_date | Date the decision was made in the source |
| source_type | `granola`, `airspeed`, `slack`, `gmail` |
| source_id | Meeting, call, thread or message ID from the connector |
| source_link | Link to the meeting, call, Slack message or Gmail thread |
| counterparty | Customer or vendor name; blank if a general position |
| deal_context | What matters for the decision: deal size, segment, region, regulated customer, urgency |
| document | `MSA`, `DPA`, `Order Form`, `NDA`, `SLA`, `Vendor agreement`, `Other` |
| template_version | Version or date of Light's template in play; `unknown` if not stated |
| clause | Topic from the clause list below |
| clause_ref | Clause number if mentioned |
| request | What the other side or sales asked for |
| requested_by | `counterparty`, `sales`, `internal` |
| position | What counsel said, in her terms |
| outcome | `accepted`, `rejected`, `countered`, `escalated`, `open` |
| counter_offer | The fallback she offered, if any |
| reasoning | Why, from her own words; `not stated` if none given |
| conditions | Anything the answer depends on ("only above GBP 100k ARR", "only with CFO approval") |
| decided_by | `counsel`, `ceo`, `finance`, `sales`, `other` |
| verbatim | Exact quote from the source, or blank |
| confidence | `high`, `medium`, `low` |
| status | `draft`, `needs review`, `approved`, `edited`, `rejected` |
| review_note | Counsel's note on review |
| supersedes | `row_id` of an earlier row this decision replaces |

## Tab: Playbook

One row per clause per template version. Written only in playbook mode, with
counsel's confirmation.

| Column | Content |
|---|---|
| clause | Topic from the clause list |
| document | As above |
| template_version | Version the position applies to |
| standard_position | What Light's template says and the default answer |
| acceptable_fallbacks | Ordered list of concessions sales may be offered, each with its conditions |
| hard_no | What is never accepted |
| reasoning | Why, in plain words a salesperson can repeat |
| approver | Who must sign off each fallback (`none`, `counsel`, `finance`, `ceo`) |
| customer_facing_wording | Approved language sales can send |
| evidence | `row_id`s from the Evidence log this is based on |
| status | `draft`, `approved`, `retired` |
| approved_by | Name |
| approved_on | Date |

## Tab: Run log

| Column | Content |
|---|---|
| run_at | Timestamp of the run |
| window_start | Start of the sweep window |
| window_end | End of the sweep window; the next run starts here |
| scanned | Items read, by source, e.g. `granola 4, airspeed 2, slack 61, gmail 38` |
| captured | Rows appended |
| skipped_legal | Count classified skip-legal |
| skipped | Count classified skip |
| sources_missing | Connectors that could not be read |
| notes | Anything unusual |

## Tab: Classifier notes

| Column | Content |
|---|---|
| added_on | Date |
| example | One line describing the kind of item, with no confidential detail |
| correct_label | `capture`, `skip-legal`, `skip` |
| why | Counsel's reason |

## Clause list

Use these labels so rows group cleanly. If nothing fits, use `Other: <topic>`
and keep the wording consistent with earlier rows.

Liability cap, Indemnities, Warranties, Term and renewal, Termination,
Payment terms, Fees and price increases, Service levels and credits,
Data protection, Sub-processors, Data location and transfers,
Security and audit rights, Breach notification, Confidentiality,
Intellectual property, Publicity and logo use, Governing law and jurisdiction,
Assignment and change of control, Insurance, Force majeure, AI and data use,
Order of precedence, Non-solicitation, Exclusivity.
