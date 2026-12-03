/**
 * NDA Watcher
 * Runs every minute in Google's cloud (your laptop can be off).
 * Checks Gmail and Slack for new NDAs and hands each one to the Claude "NDA reviewer (live)" agent,
 * which reviews it, posts the review in your Slack DM and leaves an unsent draft reply for you to confirm.
 *
 * SETUP: paste your two tokens below (the Claude URL is already filled in), then run setup() once and approve the permissions.
 */

// ===== PASTE YOUR VALUES HERE =====
const CLAUDE_FIRE_URL  = 'https://api.anthropic.com/v1/claude_code/routines/trig_01Vdojeic7WG6tPFwL6HPU9N/fire'; // must match the Fire URL shown at claude.ai/code/routines > NDA reviewer (live) > API trigger
const CLAUDE_TOKEN     = 'PASTE_CLAUDE_TOKEN_HERE';  // the token shown once when you click Generate token
const SLACK_USER_TOKEN = 'PASTE_SLACK_TOKEN_HERE';   // xoxp-... from the NDA Watcher Slack app
// ==================================

const MY_SLACK_ID = 'U0B1XAU9GC8';
const GMAIL_QUERY = 'newer_than:1d -in:sent -in:chats ' +
  '(NDA OR MNDA OR "non-disclosure" OR "non disclosure" OR "confidentiality agreement")';
const SLACK_TERMS = ['NDA', 'MNDA', 'non-disclosure', '"confidentiality agreement"'];
const DOC_LINK = /docs\.google\.com|drive\.google\.com/i;
const DOC_FILE = /\.(docx?|pdf)$/i;
const KEEP_DAYS = 3;

/** Run once. Starts the every-minute check and marks today's existing NDAs as already seen. */
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('check').timeBased().everyMinutes(1).create();
  run_(true);
  console.log('NDA Watcher is on. New NDAs from now on go to Claude.');
}

/** Called every minute by the trigger. */
function check() {
  run_(false);
}

/** Sends a test to Claude, to confirm the URL and token work. */
function testClaude() {
  const ok = sendToClaude_('source=test note=Connection test from NDA Watcher. Nothing to review.');
  console.log(ok ? 'Claude accepted the test.' : 'Claude rejected the test. Check the URL and token.');
}

function run_(seedOnly) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  const props = PropertiesService.getScriptProperties();
  try {
    const seen = JSON.parse(props.getProperty('seen') || '{}');
    const now = Date.now();
    checkGmail_(seen, now, seedOnly);
    checkSlack_(seen, now, seedOnly);
    Object.keys(seen).forEach(function (k) {
      if (now - seen[k].t > KEEP_DAYS * 86400000) delete seen[k];
    });
    props.setProperty('seen', JSON.stringify(seen));
  } finally {
    lock.releaseLock();
  }
}

function checkGmail_(seen, now, seedOnly) {
  const me = Session.getActiveUser().getEmail().toLowerCase();
  GmailApp.search(GMAIL_QUERY, 0, 20).forEach(function (thread) {
    const key = 'gm:' + thread.getId();
    const lastDate = thread.getLastMessageDate().getTime();
    if (seen[key] && seen[key].d >= lastDate) return; // nothing new in this thread

    const msgs = thread.getMessages();
    const last = msgs[msgs.length - 1];
    const fromMe = last.getFrom().toLowerCase().indexOf(me) !== -1;
    const hasDoc = last.getAttachments().some(function (a) { return DOC_FILE.test(a.getName()); }) ||
                   DOC_LINK.test(last.getPlainBody());
    // Send a thread the first time we see it, and again only when a new document arrives.
    const shouldSend = !fromMe && (!seen[key] || hasDoc);

    if (shouldSend && !seedOnly) {
      const text = 'source=gmail thread_id=' + thread.getId() +
        ' from=' + clean_(last.getFrom()) + ' subject=' + clean_(thread.getFirstMessageSubject());
      if (!sendToClaude_(text)) return; // not marked as seen, so it is retried next minute
    }
    seen[key] = { t: now, d: lastDate };
  });
}

function checkSlack_(seen, now, seedOnly) {
  const after = Utilities.formatDate(new Date(now - 2 * 86400000), 'UTC', 'yyyy-MM-dd');
  SLACK_TERMS.forEach(function (term) {
    const res = UrlFetchApp.fetch('https://slack.com/api/search.messages?query=' +
      encodeURIComponent(term + ' after:' + after) + '&sort=timestamp&sort_dir=desc&count=20', {
      headers: { Authorization: 'Bearer ' + SLACK_USER_TOKEN },
      muteHttpExceptions: true
    });
    const body = JSON.parse(res.getContentText());
    if (!body.ok) { console.warn('Slack search failed: ' + body.error); return; }

    body.messages.matches.forEach(function (m) {
      if (!m.channel || m.user === MY_SLACK_ID || m.bot_id || m.subtype === 'bot_message') return;
      const msgKey = 'slm:' + m.channel.id + ':' + m.ts;
      if (seen[msgKey]) return;

      const threadTs = ((m.permalink || '').match(/thread_ts=([\d.]+)/) || [])[1] || m.ts;
      const threadKey = 'sl:' + m.channel.id + ':' + threadTs;
      const hasDoc = (m.files && m.files.length > 0) || DOC_LINK.test(m.text || '');
      // Send a thread the first time we see it, and again only when a new document is shared.
      const shouldSend = !seen[threadKey] || hasDoc;

      if (shouldSend && !seedOnly) {
        const text = 'source=slack permalink=' + m.permalink +
          ' channel=' + m.channel.id + ' ts=' + m.ts + ' thread_ts=' + threadTs;
        if (!sendToClaude_(text)) return;
      }
      seen[msgKey] = { t: now };
      seen[threadKey] = { t: now };
    });
  });
}

function sendToClaude_(text) {
  const res = UrlFetchApp.fetch(CLAUDE_FIRE_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + CLAUDE_TOKEN,
      'anthropic-beta': 'experimental-cc-routine-2026-04-01',
      'anthropic-version': '2023-06-01'
    },
    payload: JSON.stringify({ text: text }),
    muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  if (code !== 200) console.error('Claude returned ' + code + ': ' + res.getContentText());
  return code === 200;
}

function clean_(s) {
  return String(s || '').replace(/["\\\n\r]/g, ' ').slice(0, 150);
}
