# How Jarvis sorts an open task

Put every open task in one list. The question is always: **if the owner looks at this today, is there something for them to do about it?**

| List | Use when |
|---|---|
| `now` | It is the owner's, it is not finished, and it can be moved forward today |
| `later` | It is the owner's and real, but the work is paused, dated for later, or waiting on someone else. Set `wakeAt` to the day it matters again, or null if no date is known |
| `check` | There is evidence it is finished, overtaken, someone else's, a duplicate, or never a task |

## Look before deciding
Reading only the original thread is the main reason Jarvis was wrong: work is usually finished somewhere else. For each task look at:
1. the conversation after the ask (thread, or the direct messages with the requester)
2. the owner's later messages about the same deal, person, document or tool, in any channel
3. for a deal, whether it was signed or closed as won or lost, including sales channels
4. whether the topic changed owner

5. the system that holds the answer, when messages do not settle it: the folder, the contract tool, the CRM or the user list

Do not stop at the first evidence. Read to the latest event, because a later message often changes the answer. Tasks about the same deal or requester can share one look.

## Signs for `check`
- The deal is signed or closed, so its review, drafting and chasing work is over. Work that starts after signature (filing, insurance, security questions, amendments, onboarding) is not over.
- It was answered or done after the ask, or the requester moved on, for example by thanking them or sending the next version.
- Its date or event has passed and nobody has raised it since.
- Another person took it, or the owner was only copied in and nobody asked them for anything.
- It states a policy, a plan or news, and asks for nothing.
- Another open task covers **all** of the same work (part of it is not enough). Keep the fullest one and name it in the reason.

## Do not lose real work
- Evidence must be about the same item. A message about a different document, or to a different person about something similar, is not evidence.
- A promise ("will do", "on it") is not completion.
- Emoji reactions are evidence. Read them with the detailed format, and look up who reacted when it matters.
  - Tick by the owner on the ask: this round is handled. Finished only if every point asked is answered, nothing newer is asked, and nothing the owner promised is missing.
  - Tick by the requester on the ask or on the delivery: accepted, finished. Tick by someone else: that person did it or approved it.
  - Thumbs up, thanks or raised hands by the requester on the delivery: accepted. On a promise: only thanks.
  - Inbox or eyes: received or being looked at, not finished. Thumbs up or yes by the owner on an ask: agreed to do it, not finished.
- Mail from a customer to a shared address, and automated notices that a named person is blocked, are real when nobody has dealt with them, whatever their age. Use `now`.
- If you looked and found nothing either way, choose `now` when it was asked in the last 14 days or a customer, the manager or the CEO is waiting. Otherwise choose `check` and say "No sign of it since <date>. Still needed?"
- A direct question or request from a colleague that never got any reply is `now`, whatever its age, unless the need has clearly gone.
- When a topic changes owner, a request that arrived after the change is not the owner's, and older ones move together.
- Never close a task because of this sorting. `check` asks the owner; it does not decide.

## Write
- `lane`: now, later or check
- `laneReason`: at most 20 words, stating what you saw and when, so the owner can decide without opening anything
- `laneLink`: link to the message that shows it, or empty
- `wakeAt`: YYYY-MM-DD or null
- `priority`: High only when a customer deal, legal deadline or blocked person is waiting on the owner now, or a leaver still has access. `Low` when optional or vague. Otherwise `Medium`. Who asked does not make it High by itself.
