// Pings IndexNow (Bing, Yandex, Seznam, Naver; Bing also feeds ChatGPT and Copilot search)
// with only the URLs that are new or changed since the last deploy.
import fs from 'node:fs/promises';
const cfg = JSON.parse(await fs.readFile('site.config.json', 'utf8'));
const key = process.env.INDEXNOW_KEY;
const now = (await fs.readFile('dist/sitemap.xml', 'utf8')).matchAll(/<loc>(.*?)<\/loc><lastmod>(.*?)<\/lastmod>/g);
const current = new Map([...now].map((m) => [m[1], m[2]]));
let previous = new Map();
try {
  const res = await fetch(`${cfg.siteUrl}/sitemap.xml?ts=${Date.now()}`);
  if (res.ok) previous = new Map([...(await res.text()).matchAll(/<loc>(.*?)<\/loc><lastmod>(.*?)<\/lastmod>/g)].map((m) => [m[1], m[2]]));
} catch {}
const changed = [...current].filter(([u, d]) => previous.get(u) !== d).map(([u]) => u);
if (!changed.length) { console.log('IndexNow: nothing changed'); process.exit(0); }
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(cfg.siteUrl).host, key, keyLocation: `${cfg.siteUrl}/${key}.txt`, urlList: changed.slice(0, 10000) }),
});
console.log(`IndexNow: ${changed.length} URLs -> HTTP ${res.status}`);
