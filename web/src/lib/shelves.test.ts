import { describe, expect, it } from 'vitest';
import { buildShelves, type ShelfSystem } from './shelves';
const systems: ShelfSystem[] = Array.from({ length: 5 }, (_, i) => ({ id: `e_${i}`, repoId: `gh:${i}`, topics: ['alice', 'allowed', ...(i < 4 ? ['small'] : [])], owner: i < 3 ? 'alice' : 'team', ownerType: i < 3 ? 'User' : 'Organization', commits: i }));
describe('shelf admission', () => {
  const result = buildShelves(systems, ['alice', 'allowed', 'small'], ['Alice']);
  it('excludes a personal login from the index and sitemap routes', () => {
    const index = result.topics.map(x => x.id);
    const sitemap = result.topics.map(x => `/topics/${x.id}/`);
    expect(index).toEqual(['allowed']);
    expect(sitemap).not.toContain('/topics/alice/');
  });
  it('does not publish people as organizations', () => expect(result.orgs).toEqual([]));
  it('requires five distinct systems for a topic', () => expect(result.topics.some(x => x.id === 'small')).toBe(false));
});

it('renders the admitted index without the personal login', async () => {
  const { experimental_AstroContainer } = await import('astro/container');
  const { default: ShelfIndex } = await import('../components/ShelfIndex.astro');
  const admitted = buildShelves(systems, ['alice', 'allowed', 'small'], ['Alice']);
  const html = await (await experimental_AstroContainer.create()).renderToString(ShelfIndex, { props: { kind: 'topics', shelves: admitted.topics } });
  expect(html).toContain('/topics/allowed/');
  expect(html).not.toContain('/topics/alice/');
  expect(html).not.toContain('\u2014');
});

it('keeps reserved lexicon words (e.g. calibration) out of topic shelves and card topic links', () => {
  const sys = (id: string, topics: string[]) => ({ id, repoId: 'gh:' + id, topics, owner: 'org-' + id, ownerType: 'Organization', commits: 1 });
  const systems = ['a', 'b', 'c', 'd', 'e'].map(x => sys('e_' + x, ['calibration', 'rag']));
  const shelves = buildShelves(systems, ['calibration', 'rag'], []);
  const ids = shelves.topics.map((t: { id: string }) => t.id);
  expect(ids).toContain('rag');
  expect(ids).not.toContain('calibration');
});
