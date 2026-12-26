# Classifying items

Judge the content, not where it was said. A liability discussion in a DM
counts; a message in a channel called #legal about lunch does not. Read the
`Classifier notes` tab first: her past corrections override the guidance here.

## capture

The item shows a position on the terms of a commercial contract Light is
party to, or would be. Signals:

- A counterparty redline, markup or objection, and how it was answered
- Sales asking "can we accept X" and the answer
- Counsel saying what Light will, will not, or might accept, and under what
  conditions
- Counsel explaining why a clause is drafted the way it is
- A change to Light's own templates and the reason for it
- Escalation of a contract point to the CEO or finance, and the result
- Questions about a signed contract's terms (renewal, termination, caps)

Covers customer agreements (MSA, DPA, order forms, SLAs, NDAs) and vendor or
procurement contracts.

## skip-legal

Legal in nature, but not a commercial contract position. Never stored:

- Employment and people matters: hiring, contracts of employment,
  disciplinaries, grievances, exits, visas
- Disputes, claims, litigation, regulator correspondence
- Corporate and board matters: fundraising, share options, governance, M&A
- Advice sought from or given by external counsel on any of the above
- Data subject requests and security incidents
- Anything marked privileged or confidential legal advice that is not about
  negotiating a commercial contract

Where a thread mixes the two (a customer contract dispute that has turned
into a threatened claim), capture nothing and count it as skip-legal.

## skip

Everything else: scheduling, status updates with no position ("contract sent",
"signed, thanks"), sales pipeline chat, personal messages, newsletters,
automated notifications from SpotDraft, DocuSign or HubSpot.

## Borderline cases

| Item | Label | Why |
|---|---|---|
| "Legal is reviewing, back to you Thursday" | skip | Status, no position |
| Sales says a customer "won't sign without 30 day termination", no reply yet | capture, outcome `open` | The request is useful, and the answer may follow |
| Counsel agrees a one-off concession "just for this deal" | capture | Record the condition; exceptions show where the limits are |
| Pricing or discount discussion with no contract term involved | skip | Commercial, not legal |
| Price increase cap written into the contract | capture | It is a contract term |
| Compliance questionnaire answers (security, SOC 2) | skip | Unless a contractual commitment is being made |
| Counsel's general view shared in a team meeting, no deal attached | capture | General positions are the most reusable; leave counterparty blank |
| Vendor contract for a tool Light is buying | capture | Mark document `Vendor agreement` |

If unsure between capture and skip, capture with `confidence` low and status
`needs review`. If unsure between capture and skip-legal, choose skip-legal:
a missed row is cheaper than a privileged one in the sheet.
