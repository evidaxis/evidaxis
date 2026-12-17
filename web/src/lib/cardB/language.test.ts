import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import Base from '../../layouts/Base.astro';
import Home from '../../pages/index.astro';
import CardB from '../../components/cardB/CardB.astro';
import { GET, getStaticPaths } from '../../pages/styles/[file].css';
import { archiveEntityById } from '../archive';
import { cardBFor } from './context';
import { LAB_CSS, LAB_CSS_FILE, LAB_CSS_HREF } from '../lab-stylesheet';

// The language is one linked, hashed stylesheet in <head>; it is never inlined into the page.
const links = (html: string) => [...html.matchAll(/<link rel="stylesheet" href="([^"]*)" data-language="evidaxis-lab">/g)];
const linkedOnceInHead = (html: string) => {
  const found = links(html);
  expect(found).toHaveLength(1);
  expect(found[0][1]).toBe(LAB_CSS_HREF);
  expect(found[0].index!).toBeLessThan(html.indexOf('</head>'));
};

describe('laboratory language', () => {
  it('names the file by the hash of the bytes it serves', async () => {
    expect(LAB_CSS_FILE).toBe(`evidaxis-lab.${createHash('sha256').update(LAB_CSS).digest('hex').slice(0, 12)}`);
    // The build writes /styles/<file>.css; only the dev server needs the trailing slash.
    expect(LAB_CSS_HREF).toBe(`/styles/${LAB_CSS_FILE}.css${import.meta.env.DEV ? '/' : ''}`);
    expect(getStaticPaths()).toEqual([{ params: { file: LAB_CSS_FILE } }]);
    const response = await GET({} as never);
    expect(response.headers.get('Content-Type')).toBe('text/css; charset=utf-8');
    expect(await response.text()).toBe(LAB_CSS);
    expect(LAB_CSS).toContain('@layer reset, tokens, govuk, base, layout, components, language, site, utilities;');
    expect(LAB_CSS).not.toContain('@font-face');
  });

  it('renders the home page with the language and no em dash', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(Home);
    linkedOnceInHead(html);
    expect(html).not.toContain('@layer reset');
    expect(html).not.toContain('—');
  });

  it('renders a card in the language without changing the ordinary shell', async () => {
    const container = await AstroContainer.create();
    const record = archiveEntityById.get('e_H6PPP8CA9RR')!;
    const card = await container.renderToString(CardB, { props: { model: cardBFor(record), industry: record.entity.industry, industryLabel: record.entity.industry, subNiche: record.entity.sub_niche }, slots: { measurement: '' } });
    const props = { title: 'Record', description: 'Record', canonical: '/' };
    const html = await container.renderToString(Base, { props: { ...props, lab: true }, slots: { default: card } });
    linkedOnceInHead(html);
    expect(html).toMatch(/<body class="lab-page"[\s>]/);
    expect(html).not.toContain('—');
    const ordinary = await container.renderToString(Base, { props });
    expect(links(ordinary)).toHaveLength(0);
    expect(ordinary).not.toContain('lab-page');
  });
});
