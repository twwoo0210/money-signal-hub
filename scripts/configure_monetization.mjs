import fs from 'node:fs';
import path from 'node:path';

const USAGE = `Usage:
  node scripts/configure_monetization.mjs [options]

Options:
  --domain <url>          Custom site domain (e.g. https://moneysignallab.com or moneysignallab.com)
  --checkout-url <url>    Paid Excel toolkit checkout URL (Kmong, Maily, SmartStore, Gumroad, etc.)
  --adsense-id <id>       Google AdSense Publisher ID (ca-pub-XXXXXXXX or pub-XXXXXXXX)
  --google-verify <token> Google Search Console verification code
  --naver-verify <token>  Naver Search Advisor HTML verification code
  --newsletter-url <url>  External newsletter subscription URL (e.g. Maily/Stibee)
  --nepcon-url <url>      Naver Premium Contents channel URL
  --smartstore-url <url>  Naver SmartStore checkout URL
  --kmong-url <url>       Kmong listing checkout URL
  --dry-run               Print planned changes without writing files
`;

function parseArgs(argv) {
  const opts = { dryRun: false };
  const map = {
    '--domain': 'domain',
    '--checkout-url': 'checkoutUrl',
    '--adsense-id': 'adsenseId',
    '--google-verify': 'googleVerify',
    '--naver-verify': 'naverVerify',
    '--newsletter-url': 'newsletterUrl',
    '--nepcon-url': 'nepconUrl',
    '--smartstore-url': 'smartstoreUrl',
    '--kmong-url': 'kmongUrl',
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      opts.dryRun = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    }
    const eqIdx = arg.indexOf('=');
    let flag = arg;
    let val = undefined;
    if (eqIdx !== -1) {
      flag = arg.slice(0, eqIdx);
      val = arg.slice(eqIdx + 1);
    }
    const key = map[flag];
    if (!key) {
      console.error(`Unknown option: ${flag}\n\n${USAGE}`);
      process.exit(1);
    }
    if (val === undefined) {
      if (i + 1 >= argv.length) {
        console.error(`Missing value for ${flag}\n\n${USAGE}`);
        process.exit(1);
      }
      val = argv[++i];
    }
    opts[key] = val.trim();
  }
  return opts;
}

function normalizeDomain(raw) {
  let url = raw.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  const parsed = new URL(url);
  return `${parsed.protocol}//${parsed.host}`;
}

function normalizeAdsense(raw) {
  const digits = raw.replace(/^ca-pub-/, '').replace(/^pub-/, '').trim();
  if (!/^\d{10,20}$/.test(digits)) {
    throw new Error(`Invalid AdSense Publisher ID: "${raw}". Expected ca-pub-<digits> or pub-<digits>.`);
  }
  return {
    caPub: `ca-pub-${digits}`,
    pub: `pub-${digits}`,
  };
}

function escapeSingleQuoted(val) {
  return String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function replaceSiteKey(content, key, value) {
  const re = new RegExp(`^(\\s*${key}:\\s*)'[^']*',`, 'm');
  if (!re.test(content)) {
    throw new Error(`Could not find key "${key}" in src/config/site.ts`);
  }
  return content.replace(re, `$1'${escapeSingleQuoted(value)}',`);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const hasAction = Boolean(
    opts.domain ||
      opts.checkoutUrl ||
      opts.adsenseId ||
      opts.googleVerify ||
      opts.naverVerify ||
      opts.newsletterUrl ||
      opts.nepconUrl ||
      opts.smartstoreUrl ||
      opts.kmongUrl
  );

  if (!hasAction) {
    console.error(`No configuration flags supplied.\n\n${USAGE}`);
    process.exit(1);
  }

  const rootDir = process.cwd();
  const siteTsPath = path.join(rootDir, 'src', 'config', 'site.ts');
  const astroCfgPath = path.join(rootDir, 'astro.config.mjs');
  const robotsPath = path.join(rootDir, 'public', 'robots.txt');
  const indexNowPath = path.join(rootDir, 'scripts', 'ping_indexnow.mjs');
  const adsTxtPath = path.join(rootDir, 'public', 'ads.txt');

  const updates = [];

  let siteContent = fs.readFileSync(siteTsPath, 'utf8');
  const origSiteContent = siteContent;

  const domainUrl = opts.domain ? normalizeDomain(opts.domain) : null;
  if (domainUrl) {
    siteContent = replaceSiteKey(siteContent, 'siteUrl', domainUrl);
  }
  if (opts.checkoutUrl !== undefined) {
    siteContent = replaceSiteKey(siteContent, 'productCheckoutUrl', opts.checkoutUrl);
  }
  if (opts.googleVerify !== undefined) {
    siteContent = replaceSiteKey(siteContent, 'googleSiteVerification', opts.googleVerify);
  }
  if (opts.naverVerify !== undefined) {
    siteContent = replaceSiteKey(siteContent, 'naverSiteVerification', opts.naverVerify);
  }
  if (opts.newsletterUrl !== undefined) {
    siteContent = replaceSiteKey(siteContent, 'newsletterUrl', opts.newsletterUrl);
  }
  if (opts.nepconUrl !== undefined) {
    siteContent = replaceSiteKey(siteContent, 'nepconUrl', opts.nepconUrl);
  }
  if (opts.smartstoreUrl !== undefined) {
    siteContent = replaceSiteKey(siteContent, 'smartstoreUrl', opts.smartstoreUrl);
  }
  if (opts.kmongUrl !== undefined) {
    siteContent = replaceSiteKey(siteContent, 'kmongUrl', opts.kmongUrl);
  }

  let adsInfo = null;
  if (opts.adsenseId !== undefined) {
    adsInfo = normalizeAdsense(opts.adsenseId);
    siteContent = replaceSiteKey(siteContent, 'adsensePublisherId', adsInfo.caPub);
  }

  if (siteContent !== origSiteContent) {
    updates.push({ file: 'src/config/site.ts', path: siteTsPath, content: siteContent });
  }

  if (domainUrl) {
    const astroOrig = fs.readFileSync(astroCfgPath, 'utf8');
    const astroRe = /(site:\s*process\.env\.SITE_URL\s*\|\|\s*)'https?:\/\/[^']+'/;
    if (!astroRe.test(astroOrig)) {
      throw new Error('Could not locate site fallback URL in astro.config.mjs');
    }
    const astroNext = astroOrig.replace(astroRe, `$1'${domainUrl}'`);
    if (astroNext !== astroOrig) {
      updates.push({ file: 'astro.config.mjs', path: astroCfgPath, content: astroNext });
    }

    const robotsOrig = fs.readFileSync(robotsPath, 'utf8');
    const robotsRe = /^Sitemap:\s*https?:\/\/\S+$/m;
    if (!robotsRe.test(robotsOrig)) {
      throw new Error('Could not locate Sitemap line in public/robots.txt');
    }
    const robotsNext = robotsOrig.replace(robotsRe, `Sitemap: ${domainUrl}/sitemap-index.xml`);
    if (robotsNext !== robotsOrig) {
      updates.push({ file: 'public/robots.txt', path: robotsPath, content: robotsNext });
    }

    const idxOrig = fs.readFileSync(indexNowPath, 'utf8');
    const idxRe = /(const\s+siteUrl\s*=\s*\(process\.env\.SITE_URL\s*\|\|\s*)'https?:\/\/[^']+'/;
    if (!idxRe.test(idxOrig)) {
      throw new Error('Could not locate fallback siteUrl in scripts/ping_indexnow.mjs');
    }
    const idxNext = idxOrig.replace(idxRe, `$1'${domainUrl}'`);
    if (idxNext !== idxOrig) {
      updates.push({ file: 'scripts/ping_indexnow.mjs', path: indexNowPath, content: idxNext });
    }
  }

  if (adsInfo) {
    const adsOrig = fs.readFileSync(adsTxtPath, 'utf8');
    const adsNext = `google.com, ${adsInfo.pub}, DIRECT, f08c47fec0942fa0\n`;
    if (adsNext !== adsOrig) {
      updates.push({ file: 'public/ads.txt', path: adsTxtPath, content: adsNext });
    }
  }

  if (updates.length === 0) {
    console.log('No file changes required (values already match).');
    return;
  }

  for (const u of updates) {
    if (opts.dryRun) {
      console.log(`[DRY-RUN] Would update ${u.file}`);
    } else {
      fs.writeFileSync(u.path, u.content, 'utf8');
      console.log(`[UPDATED] ${u.file}`);
    }
  }

  if (!opts.dryRun) {
    console.log('\nNext: run npm.cmd test && npm.cmd run build && npm.cmd run verify && npm.cmd run deploy:assets');
  }
}

main();
