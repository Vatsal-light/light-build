# Result: Jarvis

Status: live since 27 December 2026, approved by the owner. All three changes were checked against the approved version: page, sorting of 212 open tasks, both sweep instructions.

## What was wrong
- New tasks only reached the main list if accepted by hand. That almost never happened, so 203 piled up in the inbox and the Today list showed 4 old ones.
- In a random sample of 40 open tasks checked at source, 7 needed action.
- "Still open" verdicts were wrong 13 times out of 18, because only the original conversation was read.
- Over two full days, 9 of 49 requests that needed a task were missed.

## What changed
- Page: three lists (Now, Later, Is this done?), a reason on each task, no accept step, and a reason saved when a task is removed so the sweep can learn from it.
- Sweep: looks beyond the original thread, closes work whoever finished it, keeps one task per deal, sets priority by impact, reports what it could not read, and accounts for every direct request.
- All 212 open tasks sorted: 39 now, 20 later, 153 "is this done?".

## Tests
| Check | Result |
|---|---|
| Page tests in a browser | 39 of 39 pass |
| Sorting against 40 hand-checked tasks | 37 match |
| Independent review, 36 fresh tasks | 33 right; Now list 10 of 12 (83%), below the 90% target |
| After that review | every Now task has been checked at source by a second pass, and the errors found were corrected |
| Replay of two past days | 17 new tasks against 26 before; it caught important requests that were missed, and lost one |
| Retest of the rule for that lost request (channel mentions only) | 37 requests, all accounted for: 4 new, 6 updates, 27 skipped with a reason; the lost request is caught |

## Still in doubt
- The Now list was not scored again on a new sample after the corrections.
- The rules were tuned on the same two days they were replayed on. The first live week is the real test.
- Two small wording changes came after the last retest and are untested: requests a colleague offered to take, and which tools to use for checks.
- Cost per run is not measured. The new sweep reads more than the old one.
- E-signature, HR and huddle content cannot be seen, so "no reply found" means none in the sources that can be searched.
- 153 "is this done?" tasks: the weakest 49 were rechecked and 11 moved to Now, so a few real ones may remain among the rest.

## Round 2: emoji and all other evidence (live since 27 December 2026, approved by the owner)
The owner reported that reactions were ignored. Cause: Slack's short format and its search results hide reactions, and the sweep used both.

- All 212 open tasks rechecked with reactions, full threads and files. 92 looked finished. Independent reviewers challenged all 92: 81 to close, 11 stay open. 23 of the 81 were settled by a reaction.
- The owner's tick means "this round handled", not always "finished". The rule is now: list every point asked, close only if each is answered and nothing promised is missing.
- Trial 1 (three days) found more gaps: the contract queue channel was never read, busy days cut off the oldest messages, tags in group chats were not searched, and won deals show up empty in search.
- Trial 2 (one day, frozen task list): 6 of the 7 tasks the live sweep created from Slack were found again. The missed one was a manager's rule sent to a group. 17 of 18 closes matched the reviewed list; the other rests on a tick alone.
- Untested: the edits made after trial 2 (won deals read from their own channel, two days of overlap on the contract queue, dates on every "later" task, group rules from the manager).
- Go-live check: 81 closed, 131 updated, 1 added; 0 mismatches against the plan, no other task changed, both sweep instructions identical to the approved text. Lists now: 38 now, 69 "is this done?", 25 later.

### First live run, 28 December 2026 (checked at source, read only)
- Finished in about 5 minutes with no source errors. Cost about $1.84 at list price (an estimate from the run log, not a bill).
- 1 added, 0 closed, 3 moved, 1 date pushed back. Nothing closed on 27 December came back. Lists: 41 now, 70 "is this done?", 22 later.
- Right: the new task, one deal moved to Now after a customer replied that morning, one stale request moved to "is this done?".
- Wrong: one deal moved to Now on a 14:35 message, although the task already linked a later direct message (15:22 the same day) saying colleagues were handling it.
- Missed: one waiting task was pushed back although a post in another channel and the CRM both showed the deal as signed.
- Gap: a bot tagged the owner on a contract question a colleague had raised. The sweep ignores bots, so it was not listed.
- Fixes to propose, not live: read the evidence already on the task before moving it and never replace it with older evidence; search the company name everywhere before pushing a date back; count a bot's tag when a colleague's question is behind it.
