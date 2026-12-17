import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import Page from '../../pages/e/[id]/index.astro';
import { GET } from '../../pages/e/[id].json';
import * as imageSitemap from '../../pages/sitemap-card-b-images.xml';
import { archiveEntityById, entityUniverse } from '../archive';
import { deriveMeasurementState } from '../measurement';
import { buildCardB } from './build';
import { bRecords, cardBFor, contextFor } from './context';
import { HEADLINE_EXPERIMENT, cardIndexability, isIndexable, isTemplateB, presentsTemplateB } from './policy.mjs';
import { FORMER_A_MIGRATION, transitionOf, transitions } from './presentation.mjs';
import { systemFeed } from './exports';
import { cardSitemapEntry } from './sitemap.mjs';

// CARD-PRESENTATION-POLICY-2026-12-16: every card outside the headline experiment
// renders template B and is admitted by its measurements, not its age.
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const twin = async (record: typeof entityUniverse[number]) => (await GET({ props: { record } } as any)).json();
const page = async (id: string, record = archiveEntityById.get(id)!) => {
  const container = await AstroContainer.create();
  // Dev rendering annotates elements with the absolute source path and line; the hash must not depend on them.
  return (await container.renderToString(Page, { props: { record }, params: { id } })).replace(/ data-astro-source-(?:file|loc)="[^"]*"/g, '');
};
const robots = (html: string) => html.match(/<meta name="robots" content="([^"]*)"/)?.[1];
const protectedId = (id: string) => HEADLINE_EXPERIMENT.has(`https://evidaxis.org/e/${id}/`);
// A former A arm system first measured on 2026-10-10: one week of history at the fixture cutoff.
const ONE_WEEK = 'e_A466AX07Z8F';

describe('former A cards move to template B', () => {
  it('serves B to every card outside the 48 shells and keeps the historical assignment for analysis', () => {
    for (const { entity: { entity_id: id } } of entityUniverse) {
      expect(presentsTemplateB(id), id).toBe(!protectedId(id));
      expect(bRecords.some(r => r.entity.entity_id === id), id).toBe(!protectedId(id));
    }
    // The experiment arm is unchanged: former A systems still read as arm A.
    expect(isTemplateB(ONE_WEEK)).toBe(false);
    expect(entityUniverse.filter(r => !isTemplateB(r.entity.entity_id) && !protectedId(r.entity.entity_id)).length).toBeGreaterThan(0);
  });

  it('records the transition only for former A systems of the reviewed inventory', () => {
    for (const { entity: { entity_id: id } } of entityUniverse) {
      expect(transitionOf(id), id).toBe(!isTemplateB(id) && !protectedId(id) ? FORMER_A_MIGRATION.snapshot : undefined);
    }
    expect(FORMER_A_MIGRATION.snapshot).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(FORMER_A_MIGRATION.released).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(FORMER_A_MIGRATION.released >= FORMER_A_MIGRATION.snapshot).toBe(true);
  });

  it('indexes a former A card with one week of history and two measured values, and lists it in the sitemap', async () => {
    const record = archiveEntityById.get(ONE_WEEK)!;
    expect(record.lastSeenSnapshot).toBe(record.latestSnapshot);
    const json = await twin(record);
    expect(json.measurement_state.history_sufficiency.state).toBe('insufficient');
    expect(json.display.template).toBe('B');
    const measured = new Set(json.readings.filter((r: any) => r.entity_id === ONE_WEEK && r.source && r.date
      && ['commits', 'commit_series', 'citations', 'citation_series', 'dependents', 'dependents_series', 'stars'].includes(r.key)
      && (Number.isFinite(r.value) || (Array.isArray(r.value) && r.value.length > 0))).map((r: any) => r.key));
    expect(measured.size).toBeGreaterThanOrEqual(2);
    expect(isIndexable(json)).toBe(true);
    expect(json.indexability).toEqual({ ...cardIndexability(json), lastmod: FORMER_A_MIGRATION.released });
    expect(cardSitemapEntry(json)).toEqual({ lastmod: FORMER_A_MIGRATION.released });
    const html = await page(ONE_WEEK);
    expect(html).toContain('data-card-b');
    expect(robots(html)).toMatch(/^index, follow/);
    expect(html).toContain(`<link rel="canonical" href="https://evidaxis.org/e/${ONE_WEEK}/">`);
    expect(json.canonical).toBe(`https://evidaxis.org/e/${ONE_WEEK}/`);
  });

  it('keeps a card without two measurements out of the index and the sitemap, with its reason', () => {
    const source = archiveEntityById.get('e_093XKS44M6Q')!;
    expect(presentsTemplateB(source.entity.entity_id)).toBe(true);
    const r = structuredClone(source);
    Object.assign(r.entity.axes.github_commit_velocity, { recent_weekly_commits: null, stars_not_scored: null, slope: null, cohort_z: null });
    r.entity.github_repo = ''; r.entity.axes_present = []; r.entity.convergent_axes = [];
    const base = contextFor(source);
    const m = buildCardB(r, { ...base, state: deriveMeasurementState(r.entity, r.snapshot, 1), commits: [], history: [], daily: null, repoApi: null, repoUrl: null, repoLabel: 'not linked' });
    const record = { entity: r.entity, canonical: `https://evidaxis.org/e/${r.entity.entity_id}/`, display: m.display, readings: m.readings };
    expect(cardIndexability(record)).toEqual({ indexable: false, reason: 'fewer_than_two_measurements' });
    expect(cardSitemapEntry({ ...record, indexability: { ...cardIndexability(record), lastmod: FORMER_A_MIGRATION.released } })).toBeNull();
    // A card outside the shells without its B projection is a build defect, never indexable.
    expect(cardIndexability({ entity: r.entity, measurement_state: { history_sufficiency: { state: 'sufficient' } } }))
      .toEqual({ indexable: false, reason: 'missing_b_projection' });
  });

  it('renders a card without two measurements with noindex, its reason, and outside both sitemaps', async () => {
    // A later admission (A parity, never published as A) with no series under its
    // id and its other readings missing: the page stays, the index does not take it.
    const r = structuredClone(archiveEntityById.get('e_093XKS44M6Q')!);
    const id = 'e_0000000000Z';
    r.entity.entity_id = id;
    Object.assign(r.entity.axes.github_commit_velocity, { recent_weekly_commits: null, stars_not_scored: null, slope: null, cohort_z: null });
    r.entity.axes_present = []; r.entity.convergent_axes = []; r.entity.openalex_work_ids = [];
    expect(presentsTemplateB(id) && !isTemplateB(id) && transitionOf(id) === undefined).toBe(true);
    const html = await page(id, r);
    expect(html).toContain('data-card-b');
    expect(robots(html)).toBe('noindex, follow');
    expect(html).toContain(`<link rel="canonical" href="https://evidaxis.org/e/${id}/">`);
    const json = await twin(r);
    expect(json.indexability).toEqual({ indexable: false, reason: 'fewer_than_two_measurements', lastmod: r.lastSeenSnapshot });
    expect(cardSitemapEntry(json)).toBeNull();
    bRecords.push(r);
    try {
      expect(await (await imageSitemap.GET({} as any)).text()).not.toContain(`/e/${id}/`);
    } finally {
      bRecords.pop();
    }
  });

  it('keeps the transition gap event of a former A in its feeds after the next snapshot', () => {
    // Fixture former A last measured 2026-10-10; transition recorded at the fixture's 2026-10-17.
    const id = 'e_35VTV5C2TMS', transition = '2026-10-17';
    const record = archiveEntityById.get(id)!;
    expect(record.lastSeenSnapshot < transition && transitionOf(id) !== undefined).toBe(true);
    transitions.set(id, transition);
    try {
      const m = cardBFor(record);
      expect(m.release.startsWith(transition + '-')).toBe(true);
      const gap = `${m.url}#observation-${transition}`;
      expect(systemFeed(m).items.filter(i => i.id === gap)).toHaveLength(1);
      const next = { ...m, availability: { ...m.availability, latest_snapshot: '2026-10-24' } };
      expect(systemFeed(next).items.filter(i => i.id === gap)).toHaveLength(1);
    } finally {
      transitions.delete(id);
    }
  });

  it('moves lastmod to the release date only for converted cards', async () => {
    let converted = 0;
    for (const record of entityUniverse) {
      const id = record.entity.entity_id;
      const json = await twin(record);
      const entry = cardSitemapEntry(json);
      if (!entry) continue;
      const migrated = transitionOf(id) !== undefined;
      expect(entry.lastmod, id).toBe(migrated && record.lastSeenSnapshot < FORMER_A_MIGRATION.released ? FORMER_A_MIGRATION.released : record.lastSeenSnapshot);
      if (migrated) converted++;
      // Protected shells keep their JSON bytes: no added publication field.
      expect('indexability' in json, id).toBe(!protectedId(id));
    }
    expect(converted).toBeGreaterThan(0);
  }, 120_000);
});

describe('the 48 headline-experiment shells', () => {
  // Hashes of the rendered page and JSON twin of all 29 protected fixture systems,
  // taken on efd3bd4bc29 before the migration. A changed byte blocks the release.
  const BEFORE: Record<string, [string, string]> = {
    e_03QFRGK7VQX: ['1472dc7a5b7d91180ea02f9a2c8ec82dd9940a3aa40797e1f98e39c46f0bd401', '64d59b444a17793a9293ca9734804fa9b10305092969a077e3cf17b1f374b566'],
    e_0E3Q2DQH0BA: ['4741061b7391ab6065da27f5633629f7d5d1624c82f78a6287d3531bd1e95d61', 'f67dc4e1fe9cb348ab29129e493f76bec6a64215443e225d8577e770f04cc20e'],
    e_1ER3NPA3Y77: ['3a5c4a4a29af3ab6567c3234ec4853159d508f6eebba1734a329f751196e0b0b', '5bf162277cbaf5cca14a0bab8a50449cb5ee291a5da268b819c68e4a2b182c58'],
    e_1GSH6ZQHW7B: ['87abb1c02f06d469e26753b083a596403c588081b4faea9021039e98b39ab39a', '926f82560f0906af19523f2826e4e3a7e91283ffee4003beaa2a1f9025e2552e'],
    e_26C836YXKF2: ['8927ba403d8c1dac4175b615deff214acfe35b916e8dc7f292459f62b66a3833', '13d5e8f2066ac5446ee0053f44b46000383c5cab66f6dcac6cb8af132c5bf0a2'],
    e_2XFTYTGJT3Z: ['9044112bdcab8fba9ff209be25c00eb0faa7eeba06340c979e0587e8d64b8621', '54c8ca4ba31a15229963fd7e27a6237ed9e1e3bd0d5aea13b49d9f9def1fa70d'],
    e_4249BQNHNVB: ['076203b5f292a0e49dfa949fcc45ca0a24f0256f13a42ba0727f3aa5ce9138ae', '116201deea5b45f58e70ff518f710dba927ec1134b761140ff57089584ae4108'],
    e_5WYRYN5H1XY: ['7bee99005a1716fcffccb30e9dca2810e0c32d59bca0ea42093e73462e60dd7d', 'df94d1ce499f2679ba9059de214a48a43669ed42718e8343378f644f7c90b730'],
    e_607VJ9XWYRJ: ['cb25fc737be88216b01285309400019621bf0726847bf6009697bcd246794bf7', 'f3b3d893168e522017d1b401d82a22148135bdec61610edca4191b8e5a05dda6'],
    e_77AC6K7XEWB: ['3ec24998958452cf7cdd7523a0c30a80b2ba029561812b497e7844bd34954e73', 'd7b6f952c11faec10e2cb0eb0f7d38e40e536711e3ac80e2aa7c9f58b9bd7ae2'],
    e_7X1NF3PMZZM: ['c16b9ee80894d6e465a4d7d9407bc47735e28df9a2040d350661b6bd4150bdff', '0202575da289d56a42a0358bd54d236a02200da916e0975d5c0de97e842aa244'],
    e_92WR5N03859: ['a512371134669db5d1b2971eb7bb550051f543c3fd832bf503a9f620b37455da', 'e5dde9b6f9807b8b0eb117df2d2075971bbb42f09f0737f8556ee832e6932abb'],
    e_97SYW64PA3G: ['e1b1e447ad55ef36420f3eed4cce7c0c0a0ae054346a95ff18d20da7a074804e', 'd9f4c11c49eca06a0661dcc189c38827dd91b74a1063bc469292a3f2b3d10749'],
    e_9SWWW2SWASG: ['e6588030369ed1c3a0b12cc11c00aed622aaa158cb770dd6a061ec5b723f5069', '43021b11141ae8060df5187063d7868f724cc47066edd9d636ec424471a6f8d9'],
    e_9VD4D2XPK7H: ['aae95b705280448a0bb6aeab5f957c6cb90ce1053850ac5a5fccf4195d016c6a', '301648dc92a8036c663c69b3d2e453a516e8ec7ebaed17fbc92df6b84a195287'],
    e_9VRK70WNP96: ['23b9fe3184a89c17241252442e44654e5c72154095af7cfc278f2de9a3aba8f1', '56cbc93871be83c1a7a9407ecbf12789afc6539ec472621a88292c4f4501af39'],
    e_AZ9YNR6FPQZ: ['2667ba2506a02ab711b9c600225e4e3ed576f06aabb57a066de08b1d2a69c381', '33114f4afb2d48d22c8b750ef3c0826c84d69c095f653d48feb3bd6948ac8285'],
    e_B1Q69HZTTMA: ['5f5fabffcaae1963d67f45d62a24e8f7797c94167aea48433b96e2a720bde3be', '4324ef5a14eb5c5c165bb467580453facc461f8e7d0ba55d1cb89a98fe16f479'],
    e_D81ZQF8BMQS: ['d3daca7884450c508d91b667802f451afcb77a0b94c3498e4fb7b9b293271e82', '423699d172b47d38a48c04530b125a5183bcc1aebd1f9db33e04d6399c6335f3'],
    e_EY620A0EAK9: ['afb54863abe7df768c3a0b3c4813b1c0edbe525c806bc8e6b72cec681a5d1e59', '516bbadb63f187affa56b6fcf0658be946fab2df5875aa3f33a2e7869789599d'],
    e_J4DR3YCQCAN: ['786c88ab0244b848af1de92de5dfd70fc6ca3cfac77a82104904087862dddf93', '15e39ff87d535fe0af7087f2f583abc76d015273bf3d644a5e0c4b44266fefb3'],
    e_JPV9HP2D5X4: ['88caaec435a2ebaf4e1b4cf0bf5bff5c6ca655f718fa49bf4c09024180898085', '3488e31c870500269108501dae212133d3cd2f95426c4a0604fa6259adb7ac35'],
    e_MMGH765AVAA: ['dc6fc658a5a27d09d3ac5515685d024f31f77403eb52ab8350bc74916488d4fa', '600831b686ef76c2dec35caa564ae6c42daa03ad646980eab2a435e4a89be0a4'],
    e_N0ZEZQYXT6K: ['e6f904aa0a5c0dea3686e67280955caab8f05283312fdb3a2b459cc6d45210d4', 'deb7eca936f39c11069e41697104d3fad9ff79df95bbbd1b5509491fa08b18a3'],
    e_N73RT0QZ0X4: ['e402efb26f668031929ee8d4fe71972b31f59dfe60637162b30c217926ec10aa', '41fb89add0b7bc526b3df75924948cb8e15aa53d82e799720681a643d496e6ee'],
    e_P6TVM7W57M8: ['a40c61b19dcf3a44206a9f0f22b82270180e1fa4cdf2d186e9dcafae4f17855d', '69b5197cff8e1279e339aa97bdb25ab6b7ab0261148ee2e7aa318acf07ec1dbb'],
    e_QHYA574DXDQ: ['fc8b7f3db8a5a68031a1e1830f07548bd5066faae3415fb4e32a0603fdc36f5a', '956135c02886b0bb3dfd3e3b1ec927c3d9e63264e48ba1e7888c7b24eff3ca56'],
    e_S7DQ1QJCCMT: ['d72b133433cb23e5d682bd0484e50c1774513bb839cf1b2651d168c93f7abf9d', '3eab2d22fa8955217db2b834ac0a736bf2362672d926cb8806b9ed165e9517e6'],
    e_Y3HMWAG1BQZ: ['43883747c96e039f26ed1a1e72fc51c03f5da716d48339599be95fe28173f833', 'ee85f6e4f5add59d49e4083589e60c9248ccb4d01e9b6a85f24b1be3108ed6a6'],
  };
  it('renders every protected fixture page and JSON twin byte for byte as before', async () => {
    expect(Object.keys(BEFORE).sort()).toEqual(entityUniverse.map(r => r.entity.entity_id).filter(protectedId).sort());
    for (const [id, [html, json]] of Object.entries(BEFORE)) {
      expect(presentsTemplateB(id)).toBe(false);
      expect(transitionOf(id)).toBeUndefined();
      const rendered = await page(id);
      // Diagnostic for CI: print the page once when its bytes differ, to compare platforms.
      if (sha(rendered) !== html) console.log('SHELL-HTML ' + id + ' ' + Buffer.from(rendered).toString('base64'));
      expect(sha(rendered), id).toBe(html);
      expect(sha(await (await GET({ props: { record: archiveEntityById.get(id)! } } as any)).text()), id).toBe(json);
    }
  });
  it('keeps the four-observation rule and the pre-migration lastmod for the shells', () => {
    const id = 'e_S7DQ1QJCCMT';
    for (const state of ['sufficient', 'insufficient']) {
      const json = { entity: { entity_id: id }, canonical: `https://evidaxis.org/e/${id}/`, last_seen_snapshot: '2026-10-17', measurement_state: { history_sufficiency: { state } } };
      expect(isIndexable(json)).toBe(state === 'sufficient');
      expect(cardSitemapEntry(json)).toEqual(state === 'sufficient' ? { lastmod: '2026-10-17' } : null);
    }
  });
});
