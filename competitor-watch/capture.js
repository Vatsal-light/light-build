#!/usr/bin/env node
// Capture evidence for one URL: full-page screenshot plus visible page text.
// Usage: node competitor-watch/capture.js <url> [slug] [outDir]
// Output: <outDir>/<slug>.png, <outDir>/<slug>.txt, and a JSON line on stdout.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [url, slugArg, outArg] = process.argv.slice(2);
if (!url) {
  console.error('usage: capture.js <url> [slug] [outDir]');
  process.exit(2);
}
const today = new Date().toISOString().slice(0, 10);
const outDir = outArg || path.join(__dirname, 'evidence', today);
const slug =
  slugArg ||
  url.replace(/^https?:\/\//, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const result = { url, slug, capturedAt: new Date().toISOString() };
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 900 },
      deviceScaleFactor: 1,
      ignoreHTTPSErrors: false,
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
    });
    const page = await context.newPage();
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    // Scroll through the page so lazy content renders before the screenshot.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 800) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
      window.scrollTo(0, 0);
    });
    const text = await page.evaluate(() => document.body.innerText);
    const header = `URL: ${url}\nFinal URL: ${page.url()}\nTitle: ${await page.title()}\nCaptured (UTC): ${result.capturedAt}\nHTTP status: ${response ? response.status() : 'n/a'}\n\n`;
    fs.writeFileSync(path.join(outDir, `${slug}.txt`), header + text);
    await page.screenshot({ path: path.join(outDir, `${slug}.png`), fullPage: true });
    Object.assign(result, {
      ok: true,
      status: response ? response.status() : null,
      finalUrl: page.url(),
      title: await page.title(),
      screenshot: path.join(outDir, `${slug}.png`),
      text: path.join(outDir, `${slug}.txt`),
      mentionsLight: /\bLight\b/.test(text),
    });
  } catch (err) {
    Object.assign(result, { ok: false, error: String(err.message || err).split('\n')[0] });
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 1);
})();
