import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import CardB from '../../components/cardB/CardB.astro';
import { archiveEntityById } from '../archive';
import { cardBFor } from './context';
import { CARD_B_CLIENT } from './client';

const styleBeforeHero = (html: string) => {
  const hero = html.indexOf('class="card-b-hero"');
  const rule = html.lastIndexOf('.card-b-hero{');
  expect(hero).toBeGreaterThan(-1);
  expect(rule).toBeGreaterThan(-1);
  expect(rule).toBeLessThan(hero);
  return html.slice(html.lastIndexOf('<style', rule), html.indexOf('</style>', rule));
};

describe('card B layout reserve', () => {
  it('applies hero, mobile order and chart box rules before the hero is parsed', async () => {
    const record = archiveEntityById.get('e_H6PPP8CA9RR')!;
    const container = await AstroContainer.create();
    const html = await container.renderToString(CardB, {
      props: { model: cardBFor(record), industry: record.entity.industry, industryLabel: record.entity.industry, subNiche: record.entity.sub_niche },
      slots: { measurement: '<p>Measurement fixture</p>' },
    });
    const style = styleBeforeHero(html);
    expect(style).toContain('.card-b-readings{order:-1}');
    expect(style).toContain('aspect-ratio:640/200');
    expect(style).toContain('.card-b-chart img,.card-b-chart svg{display:block;width:100%;max-width:800px;height:auto;aspect-ratio:640/200}');
    const charts = [...html.matchAll(/<figure class="card-b-chart"[\s\S]*?<\/figure>/g)];
    const images = charts.map(fig => fig[0].match(/<img\b[^>]*>/)?.[0]).filter((img): img is string => Boolean(img));
    expect(images.length).toBeGreaterThan(0);
    for (const img of images) {
      expect(img).toContain('width="640"');
      expect(img).toContain('height="200"');
    }
  });

  it('does not insert card markup while the client script loads', () => {
    expect(CARD_B_CLIENT.startsWith("document.querySelector('[data-card-b]').onclick=")).toBe(true);
    expect(CARD_B_CLIENT).not.toMatch(/DOMContentLoaded|insertAdjacent|innerHTML|document\.write|createElement/);
  });
});
