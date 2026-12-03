# NDA Watcher + Claude NDA reviewer (live)

1. An NDA lands in your Gmail or Slack (any channel or DM you can see).
2. Within about a minute the **NDA Watcher** (a Google Apps Script, runs in Google's cloud) pings Claude.
3. Claude's **NDA reviewer (live)** task reviews it with the `light-legal-counsel` skill and:
   posts everything in your own Slack DM: GREEN / YELLOW / RED, must fix, your calls, clause by clause,
   and a reply ready to copy.
4. You confirm by copying that reply and sending it yourself. The agent is read-only everywhere else:
   it never sends or drafts anything in Gmail or other Slack conversations. RED reviews get no reply text.

Your laptop can be off. An hourly weekday check catches anything the watcher missed and stays silent otherwise.

## Setup: three steps, about 7 minutes

### 1. Claude (2 min)
claude.ai/code/routines > **NDA reviewer (live)** > **Edit**
- Add connectors: **Gmail, Slack, Google Drive**
- Trigger **+** > **API** > check the **Fire URL** matches the one at the top of `Code.gs`
- **Generate token** and copy it (shown once)
- **Save**

### 2. Slack app (2 min)
api.slack.com/apps > **Create New App** > **From a manifest** > pick Light's workspace
- Paste the contents of `slack-app-manifest.yaml` > **Create**
- **Install to Workspace** > **Allow** (if Light's Slack needs admin approval, it waits for an admin)
- Copy the **User OAuth Token** (starts with `xoxp-`)

The app can only search messages you can already see. It cannot post anything.

### 3. Google Apps Script (3 min)
script.google.com > **New project** > name it **NDA Watcher**
- Delete the sample code and paste all of `Code.gs`
- Paste the Claude token and the Slack token at the top > **Save**
- Function menu > **testClaude** > **Run** > approve the permissions.
  Within a few minutes you get "NDA Watcher is connected to Claude. Legal skill: loaded. Tools: all loaded." in Slack.
  If it says the skill or a tool did not load, fix that before going on.
- Function menu > **setup** > **Run**. Done.

## Good to know
- The two tokens sit in the script source. Keep the Apps Script project private to you; do not commit real tokens here.
- Pause: script.google.com > NDA Watcher > **Triggers** (clock icon) > delete the trigger.
- Change what the agent does: edit the task's prompt at claude.ai/code/routines.
