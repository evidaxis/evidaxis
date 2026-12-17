import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import Base from '../../layouts/Base.astro';
import CardB from '../../components/cardB/CardB.astro';
import { archiveEntityById } from '../archive';
import { cardBFor } from './context';
import { CARD_B_CLIENT } from './client';
import { LAB_CSS, LAB_CSS_HREF } from '../lab-stylesheet';

describe('card B layout reserve', () => {
  it('sets hero, tile grid and chart box rules in the linked head stylesheet, before the hero is parsed', async () => {
    const record = archiveEntityById.get('e_H6PPP8CA9RR')!;
    const container = await AstroContainer.create();
    const card = await container.renderToString(CardB, {
      props: { model: cardBFor(record), industry: record.entity.industry, industryLabel: record.entity.industry, subNiche: record.entity.sub_niche },
      slots: { measurement: '<p>Measurement fixture</p>' },
    });
    // Design B: the card carries no stylesheet of its own; its rules live in the language file.
    expect(card).not.toContain('<style');
    const html = await container.renderToString(Base, { props: { title: 'Record', description: 'Record', canonical: '/', lab: true }, slots: { default: card } });
    const link = html.indexOf(`href="${LAB_CSS_HREF}"`);
    expect(link).toBeGreaterThan(-1);
    expect(link).toBeLessThan(html.indexOf('</head>'));
    expect(link).toBeLessThan(html.indexOf('class="card-b-hero"'));
    expect(LAB_CSS).toContain('.card-b-hero{');
    expect(LAB_CSS).toContain('.card-b-tiles{display:grid !important;grid-template-columns:repeat(4,minmax(0,1fr)) !important');
    expect(LAB_CSS).toContain('.card-b-tiles{grid-template-columns:repeat(2,minmax(0,1fr)) !important}');
    expect(LAB_CSS).toContain('.card-b-chart img,.card-b-chart svg{display:block !important;width:100% !important;max-width:800px !important;height:auto !important;aspect-ratio:640/200 !important}');
    expect(LAB_CSS).toContain('.card-b-code .chart-mobile{display:block !important}');
    const charts = [...card.matchAll(/<figure class="card-b-chart"[\s\S]*?<\/figure>/g)];
    const images = charts.map(fig => fig[0].match(/<img\b[^>]*>/)?.[0]).filter((img): img is string => Boolean(img));
    expect(images.length).toBeGreaterThan(0);
    for (const img of images) {
      expect(img).toContain('width="640"');
      expect(img).toContain('height="200"');
    }
    // The weekly bars are inline SVG with a viewBox and size, so their box is known while parsing.
    const bars = [...card.matchAll(/<svg class="chart-(?:desktop|mobile)[^>]*>/g)].map(m => m[0]);
    expect(bars).toHaveLength(2);
    for (const svg of bars) expect(svg).toMatch(/viewBox="0 0 \d+ \d+" width="\d+" height="\d+"/);
  });

  it('does not insert card markup while the client script loads', () => {
    expect(CARD_B_CLIENT.startsWith("document.querySelector('[data-card-b]').onclick=")).toBe(true);
    expect(CARD_B_CLIENT).not.toMatch(/DOMContentLoaded|insertAdjacent|innerHTML|document\.write|createElement/);
  });
});
