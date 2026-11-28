import fs from 'node:fs';
import path from 'node:path';

const siteUrl = (process.env.SITE_URL || 'https://money-signal-hub.moneysignallab.workers.dev').replace(/\/$/, '');
const host = new URL(siteUrl).host;
const key = 'moneysignallab2026indexnowkey01';
const keyLocation = `${siteUrl}/${key}.txt`;

const sitemapPath = path.resolve(process.cwd(), 'dist', 'sitemap-0.xml');
if (!fs.existsSync(sitemapPath)) {
  console.error('dist/sitemap-0.xml not found. Run npm.cmd run build first.');
  process.exit(1);
}

const xml = fs.readFileSync(sitemapPath, 'utf8');
const urlList = Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g)).map((m) => m[1]);

if (urlList.length === 0) {
  console.error('No URLs found in sitemap-0.xml');
  process.exit(1);
}

const body = JSON.stringify({
  host,
  key,
  keyLocation,
  urlList,
});

const endpoints = [
  'https://api.indexnow.org/indexnow',
  'https://searchadvisor.naver.com/indexnow',
];

for (const ep of endpoints) {
  try {
    const res = await fetch(ep, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body,
    });
    console.log(`${ep} -> HTTP ${res.status} (${urlList.length} URLs submitted)`);
  } catch (err) {
    console.error(`${ep} -> ERROR:`, err.message);
  }
}
