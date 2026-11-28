import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: process.env.SITE_URL || 'https://money-signal-hub.moneysignallab.workers.dev',
  output: 'static',
  integrations: [sitemap()],
  trailingSlash: 'ignore',
});
