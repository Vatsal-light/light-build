# light-build
Building tools for light

## nda-watcher
Live NDA review: a Google Apps Script spots NDAs in Gmail and Slack and fires the Claude task
"NDA reviewer (live)", which reviews them with the `light-legal-counsel` skill, posts the review in Slack
and leaves an unsent draft reply to confirm. See [nda-watcher/SETUP.md](nda-watcher/SETUP.md).
