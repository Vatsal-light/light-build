# light-build

Internal Claude plugins for Light.

## legal-capture

Captures legal counsel's contract negotiation positions and reasoning from
Granola, Airspeed, Slack and Gmail into a `Light Legal Playbook` Google Sheet
in her Drive. The sheet is created on first run.

### Install (Claude Code or Cowork)

```
/plugin marketplace add vatsal-light/light-build
/plugin install legal-capture@light-build
```

Then say: `set up legal capture`.

### Install (Claude chat)

Zip `plugins/legal-capture/skills/legal-capture` and upload it as a skill.

### Connectors needed

Google Drive, Google Sheets, Slack, Gmail, Granola, Airspeed.
