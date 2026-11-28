import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import { SITE, CALCULATORS } from '../config/site';

export async function GET(context) {
  const guides = await getCollection('guides');
  const guideItems = guides.map((g) => ({
    title: g.data.title,
    pubDate: new Date(g.data.updatedAt),
    description: g.data.description,
    link: `/guides/${g.id}/`,
  }));

  const calcItems = CALCULATORS.map((c) => ({
    title: c.title,
    pubDate: new Date('2026-11-28'),
    description: c.shortDesc,
    link: c.href,
  }));

  return rss({
    title: SITE.siteName,
    description: SITE.siteTagline,
    site: context.site || SITE.siteUrl,
    items: [...calcItems, ...guideItems],
    customData: '<language>ko</language>',
  });
}
