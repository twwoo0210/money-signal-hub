import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');

const calcSlugs = [
  'dual-income',
  'salary-compare',
  'yearend-card',
  'irp-pension-isa',
  'nhis-dependent',
  'national-pension',
  'us-stock-tax',
  'retirement-tax',
  'mortgage-ltv',
];

const guideSlugs = [
  'yearend-tax-credit-card-strategy-2026',
  'dual-income-card-deduction-guide-2026',
  'irp-vs-pension-savings-2026',
  'isa-maturity-pension-transfer-2026',
  'nhis-dependent-disqualification-2026',
  'nhis-voluntary-continuation-guide-2026',
  'national-pension-early-vs-deferred-2026',
  'national-pension-income-reduction-2026',
  'us-stock-capital-gains-tax-2026',
  'rent-tax-credit-cash-receipt-2026',
  'retirement-tax-irp-discount-2026',
  'first-home-mortgage-ltv-banggongje-2026',
  'comprehensive-real-estate-tax-2026',
  'hometown-love-donation-tax-2026',
  'year-end-dividend-vs-spring-dividend-2026',
  'december-tax-deadline-calendar-2026',
];

const requiredFiles = [
  'index.html',
  'sitemap-index.xml',
  'rss.xml',
  'robots.txt',
  'ads.txt',
  'og-card.png',
  'moneysignallab2026indexnowkey01.txt',
  'charts/yearend-card-threshold.png',
  'charts/irp-early-penalty.png',
  'charts/nhis-1000man-cliff.png',
  'charts/national-pension-breakeven.png',
  'charts/us-stock-loss-harvest.png',
  'toolkit-preview/sheet_00_dashboard.png',
  'toolkit-preview/sheet_01_dual_card.png',
  'toolkit-preview/sheet_02_irp_isa.png',
  'toolkit-preview/sheet_03_nhis_pension.png',
  'toolkit-preview/sheet_04_us_stock.png',
  'samples/2026_머니시그널랩_맞벌이카드_무료샘플.xlsx',
];

function resolveRouteFile(routePath) {
  const clean = routePath.split('#')[0].split('?')[0];
  if (clean === '/' || clean === '') {
    return path.join(distDir, 'index.html');
  }
  const rel = clean.replace(/^\/+/, '').replace(/\/+$/, '');
  const asDirect = path.join(distDir, rel);
  if (fs.existsSync(asDirect) && fs.statSync(asDirect).isFile()) {
    return asDirect;
  }
  const asHtml = path.join(distDir, `${rel}.html`);
  if (fs.existsSync(asHtml)) return asHtml;
  const asIndex = path.join(distDir, rel, 'index.html');
  if (fs.existsSync(asIndex)) return asIndex;
  return null;
}

function stripTagsToVisibleText(html) {
  const withoutHead = html.replace(/<head[\s\S]*?<\/head>/gi, ' ');
  const withoutScripts = withoutHead
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const text = withoutScripts.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  return text.replace(/\s+/g, ' ').trim();
}

const errors = [];

if (!fs.existsSync(distDir)) {
  console.error('dist/ directory not found. Run npm.cmd run build first.');
  process.exit(1);
}

for (const f of requiredFiles) {
  if (!fs.existsSync(path.join(distDir, f))) {
    errors.push(`Missing required file: dist/${f}`);
  }
}

const staticRoutes = [
  ...calcSlugs.map((s) => `/calculators/${s}`),
  ...guideSlugs.map((s) => `/guides/${s}`),
  '/guides',
  '/checklist',
  '/toolkit',
  '/december',
  '/admin',
  '/about',
  '/privacy',
  '/terms',
  '/contact',
  '/newsletter',
];

for (const route of staticRoutes) {
  const f = resolveRouteFile(route);
  if (!f) {
    errors.push(`Missing route output for ${route}`);
  }
}

function walkHtml(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkHtml(full));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const htmlFiles = walkHtml(distDir);
const deepContentRoutes = new Set([
  ...calcSlugs.map((s) => `/calculators/${s}`),
  ...guideSlugs.map((s) => `/guides/${s}`),
  '/toolkit',
]);

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const rel = '/' + path.relative(distDir, file).replace(/\\/g, '/').replace(/\/index\.html$/, '').replace(/\.html$/, '');
  const routeName = rel === '/index' ? '/' : rel;

  if (!/<title>[^<]+<\/title>/i.test(html)) {
    errors.push(`${routeName}: missing <title>`);
  }
  if (!/<meta\s+name="description"\s+content="[^"]+"/i.test(html)) {
    errors.push(`${routeName}: missing <meta name="description">`);
  }

  const visible = stripTagsToVisibleText(html);
  for (const bad of ['undefined', 'NaN', 'TODO']) {
    if (new RegExp(`\\b${bad}\\b`).test(visible)) {
      errors.push(`${routeName}: leaked token "${bad}" in visible text`);
    }
  }
  if (visible.includes('연결 대기 중')) {
    errors.push(`${routeName}: placeholder text "연결 대기 중" still present`);
  }

  if (routeName === '/admin' && !html.includes('noindex')) {
    errors.push('/admin: missing noindex meta tag');
  }
  if ((routeName === '/' || routeName.startsWith('/calculators/')) && !html.includes('og:image')) {
    errors.push(`${routeName}: missing og:image meta tag`);
  }

  if (deepContentRoutes.has(routeName)) {
    if (!html.includes('application/ld+json')) {
      errors.push(`${routeName}: missing application/ld+json`);
    }
    const charCount = visible.replace(/\s+/g, '').length;
    if (charCount < 1500) {
      errors.push(`${routeName}: visible content too short (${charCount} chars < 1500)`);
    }
  }

  const hrefMatches = html.matchAll(/href="(\/[^"]*)"/g);
  for (const m of hrefMatches) {
    const target = m[1];
    if (!resolveRouteFile(target)) {
      errors.push(`${routeName}: broken internal href="${target}"`);
    }
  }
}

if (errors.length > 0) {
  console.error('SITE VERIFICATION FAILED:');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}

console.log(`VERIFIED OK: ${htmlFiles.length} HTML pages, ${calcSlugs.length} calculators, ${guideSlugs.length} guides, 0 broken links, 0 leaked tokens.`);
