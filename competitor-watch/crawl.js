#!/usr/bin/env node
// Browser crawl for sites whose sitemap is empty or blocked.
// Usage: node competitor-watch/crawl.js <outDir> <domain> [domain...]
// For each domain: follows the homepage redirect to the domain it lands on, seeds from
// robots.txt / sitemap files / probe paths, then follows internal links (comparison and
// blog links first) and searches the rendered text for mentions of Light the company.
// Writes <outDir>/<domain>.json and prints one summary line per domain.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [outDir, ...domains] = process.argv.slice(2);
if (!outDir || !domains.length) {
  console.error('usage: crawl.js <outDir> <domain> [domain...]');
  process.exit(2);
}
const MAX = Number(process.env.CRAWL_MAX || 300);
const RX =
  /light\.inc|\bvs\.? Light\b|\bLight vs\b|Light alternative|alternatives? to Light\b|\bLight ERP\b|\bLight AI\b|(Rillet|Campfire|DualEntry|Numeric|Puzzle|Digits|NetSuite)[^.\n]{0,60}\bLight\b|\bLight\b[^.\n]{0,60}(Rillet|Campfire|DualEntry)/;
const PROBES = ['/vs', '/versus', '/compare', '/comparison', '/alternatives', '/competitors', '/blog', '/resources'];
const prio = (u) =>
  /vs|versus|compar|alternativ|competitor|switch|migrat/i.test(u) ? 0 : /blog|resource|guide|learn|article|post/i.test(u) ? 1 : 2;
const bare = (h) => h.replace(/^www\./, '');

async function crawl(browser, domain) {
  const out = { domain, landedHost: null, visited: 0, ok: 0, errors: 0, status: {}, sitemapUrls: 0, hits: [] };
  const ctx = await browser.newContext({
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  });
  try {
    const first = await ctx.newPage();
    let origin;
    try {
      await first.goto('https://' + domain + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
      origin = new URL(first.url()).origin;
    } catch (e) {
      out.error = 'homepage: ' + String(e.message).split('\n')[0];
      return out;
    } finally {
      await first.close();
    }
    const host = bare(new URL(origin).hostname);
    out.landedHost = host;
    const seen = new Set();
    const queue = [];
    const add = (raw) => {
      try {
        const x = new URL(raw, origin);
        if (!/^https?:$/.test(x.protocol) || bare(x.hostname) !== host) return;
        x.hash = '';
        x.search = '';
        const u = x.toString();
        if (/\.(png|jpe?g|gif|webp|pdf|svg|zip|mp4|css|js|xml|ico|woff2?)$/i.test(u)) return;
        if (!seen.has(u) && seen.size < 5000) {
          seen.add(u);
          queue.push(u);
        }
      } catch {}
    };
    add(origin + '/');
    PROBES.forEach((p) => add(origin + p));

    // Sitemaps: robots.txt entries plus the usual names, one level of index nesting.
    const smaps = new Set([origin + '/sitemap.xml', origin + '/sitemap_index.xml']);
    try {
      const r = await ctx.request.get(origin + '/robots.txt', { timeout: 15000 });
      if (r.ok()) for (const m of (await r.text()).matchAll(/^sitemap:\s*(\S+)/gim)) smaps.add(m[1]);
    } catch {}
    let fetched = 0;
    for (const s of smaps) {
      if (fetched++ > 25) break;
      try {
        const r = await ctx.request.get(s, { timeout: 20000 });
        if (!r.ok()) continue;
        const body = await r.text();
        for (const m of body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
          if (/\.xml(\.gz)?$/i.test(m[1])) smaps.add(m[1]);
          else {
            const before = seen.size;
            add(m[1]);
            if (seen.size > before) out.sitemapUrls++;
          }
        }
      } catch {}
    }

    async function worker() {
      const page = await ctx.newPage();
      while (queue.length && out.visited < MAX) {
        queue.sort((a, b) => prio(a) - prio(b));
        const u = queue.shift();
        out.visited++;
        try {
          const r = await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 25000 });
          const st = r ? r.status() : 0;
          out.status[st] = (out.status[st] || 0) + 1;
          if (st >= 400) continue;
          await page.waitForTimeout(900);
          const { text, links } = await page.evaluate(() => ({
            text: document.body ? document.body.innerText : '',
            links: [...document.querySelectorAll('a[href]')].map((a) => a.href),
          }));
          out.ok++;
          const m = text.match(RX);
          if (m)
            out.hits.push({
              url: u,
              snippet: text.slice(Math.max(0, m.index - 150), m.index + 250).replace(/\s+/g, ' '),
            });
          links.forEach(add);
        } catch {
          out.errors++;
        }
      }
      await page.close();
    }
    await Promise.all([worker(), worker(), worker()]);
    out.discovered = seen.size;
  } finally {
    await ctx.close();
  }
  return out;
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  await Promise.all(
    domains.map(async (d) => {
      const out = await crawl(browser, d).catch((e) => ({ domain: d, error: String(e.message).split('\n')[0], hits: [] }));
      fs.writeFileSync(path.join(outDir, d + '.json'), JSON.stringify(out, null, 1));
      console.log(
        JSON.stringify({
          domain: d,
          landedHost: out.landedHost,
          visited: out.visited,
          ok: out.ok,
          discovered: out.discovered,
          sitemapUrls: out.sitemapUrls,
          status: out.status,
          errors: out.errors,
          error: out.error,
          hits: out.hits.map((h) => h.url),
        })
      );
    })
  );
  await browser.close();
})();
