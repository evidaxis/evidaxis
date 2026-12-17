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
// Chart coordinates differ in the 15th digit between macOS and Linux libm; compare to 10 decimals.
const stable = (text: string) => text.replace(/(\d+\.\d{10})\d+/g, '$1');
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
    e_03QFRGK7VQX: ['8be10649986e9867bbef6d61c24a87529c2762bdb5d94606b4107bbd0b43656b', 'a973e0156baf1b07ce312f27a2c507acfeadb3690d1bdcca707e50f5a66bbc48'],
    e_0E3Q2DQH0BA: ['21c5900c513dfa2dab40b034d0dffb7104463402216d311494948760e8fa608b', 'f67dc4e1fe9cb348ab29129e493f76bec6a64215443e225d8577e770f04cc20e'],
    e_1ER3NPA3Y77: ['3084726164486491452701b86c48097378d82322329c3672c0c6c6ae603f8276', 'e03df1398337661657e3bb3b301db654fb3229664523d62369cacbc4603baf77'],
    e_1GSH6ZQHW7B: ['a0747e7172dd6475133063cc805a0aae44bd5ca1df6bafea1930c1ebd03a1827', '5539b4cb35f4d4a1c0070aa02a9c343361ac7fdc7c79ad703385d7bff0140183'],
    e_26C836YXKF2: ['3cacbfb104c86ab1c2c77dd3ee16ea0bf0bb18270c45414676b013e372f45578', '13d5e8f2066ac5446ee0053f44b46000383c5cab66f6dcac6cb8af132c5bf0a2'],
    e_2XFTYTGJT3Z: ['008035a4860a0fdc222c02bdaa40b5da89f534dc5753ece257a36733cf735d3d', 'cf752a113bad6062988ab64a31d01799a3bdd8a3ee399ed400e09f84eb93a94d'],
    e_4249BQNHNVB: ['10cb838e4b2eb4d693b42c76c6003e0969dc37c26fab8e1824f60160ccce6226', '14b56df014ef5d5d6c813ad8d965ea83ad9d6e5af3707fd63248a7ca9ba9a235'],
    e_5WYRYN5H1XY: ['fa1bd200006ae99648c09073eeb573e884239c20aa8f68758b95eb0c568272e0', '6c96697d50c997aa27d51c1d3aef22ada0c6d3dd47b3d14aeed2928033e23afe'],
    e_607VJ9XWYRJ: ['1382f7a1af9f9f2487dc96b392713d685beac300f33152280f870868c3b08afd', '93c0933b8b28693d6984ad9e19003186fc11bbc3a1462fa3da5b3d29046486d0'],
    e_77AC6K7XEWB: ['47370c17aa6c78928ecea3f3c35f28d82834b1dfd6e45fe1533cbe080190c6f7', '89af64949fcb8714ac2da7c2a32a55c167cfc255f8b7870386eca9d138fb1333'],
    e_7X1NF3PMZZM: ['9feaf09c70cb668671183de92da47ffe0536e6297adef55187de5a307e2db72f', '5a7976a0ce8a2e001aa60abf6534f6ede7d923d5b5fef74ae57fb1a20c52db0d'],
    e_92WR5N03859: ['1df34c3950abeead95d2ac80379ba3f37401eedf2175882a0572962ba30dbacf', '77f74a2ac45ddcf470c34924a5abe281d0bb6ee952e557522368f4a122eb8088'],
    e_97SYW64PA3G: ['333cbb886c3c8818a05b1021b09aa65209609c64c96c6e0a3f64c32fbbf346a2', '89a63ee6681998b2f1fc23f738572ff41e2df387b7d4e4f3c4af0ec394800517'],
    e_9SWWW2SWASG: ['d146510a57e698c503cbdb3dda4de8806aee3b20978de97880fe1a2e6188afc3', '5531e3ad208471672540848bfbcdcad25a7043e23e73cfec2bf15649647c932a'],
    e_9VD4D2XPK7H: ['d655d28a890efbcb4c5c806156866edb728cf9ea127d4ab2645ed84357a0755c', '616bceab002514fcb9a8816a5c31f066f0ea36ad22f3471760e1b7e50d30f787'],
    e_9VRK70WNP96: ['3fe11f8f070ddd928209dfde8cbbbb807859839cf222120963470a6684ebd540', '976753a3a878d4c5a6359c7306008a791b792d4a0e109464060cc8a3eb1d675c'],
    e_AZ9YNR6FPQZ: ['1ed872ef0be93a45a08f4f6549679a71dbee8e66ec0db19db90f6bd948592187', '33114f4afb2d48d22c8b750ef3c0826c84d69c095f653d48feb3bd6948ac8285'],
    e_B1Q69HZTTMA: ['82fe1cad77476739b92f3e3300a4bc1486b8d947c42791645a5dc7819e808173', '35d67e305112780199022c4edee83697824f43823b3080dc98350c48d72cbe26'],
    e_D81ZQF8BMQS: ['e49db91a2036190c4a514ec4064ffff32bde99bb59cd20bc37ee52470edb564e', '423699d172b47d38a48c04530b125a5183bcc1aebd1f9db33e04d6399c6335f3'],
    e_EY620A0EAK9: ['1ca59aa400d8e2213d124680e5496623807a9c01fc409582c991c59a2c893783', '1a275e466bd90b6075ffadc84effb9dc408472df9d0ff0a406b6c5587e9aaa77'],
    e_J4DR3YCQCAN: ['674916267259c5483757a889039b05afa20bd9a7d6bc7c4754bae8c58e39cad8', '19908b622f6066a5cf9b5459db16f57dad8026ba7a895b4f286099c5ff748768'],
    e_JPV9HP2D5X4: ['fd672c4cb8d0a82e028df3b8e333c6889e144a28956fd6f250bc95a9abd5490a', 'a71aa22c9a0de610ad028be3d834b1a15d5f91a8c27a5db8fbb736eb0ce943b3'],
    e_MMGH765AVAA: ['1c6c1a638133f398ab882ad26ce7dcb4fb565794d0af4e92ebb120adfcbf0533', 'f8b8db6d3844f1efdc4d3fdafb58ed855ebef1d6aa9aab44058fc373f86065dd'],
    e_N0ZEZQYXT6K: ['30a2cb229741af72e745729d0b0428a60c4bb50dc46aa035d36f9c082789b1ee', 'd6026ce3f0b86bc7ad5a001984dfd8fe22a4aa647eb1a6719c1dacd4271f7b45'],
    e_N73RT0QZ0X4: ['cadedd74931f71913d8caae2c48f6ec13bdf36f8ca7aca44ae85fbafa54a563a', '27151cc647c4cd79d8ce2759bcc293f0a450a24a6dc0730d1f29474d7eb4b99c'],
    e_P6TVM7W57M8: ['0ab4d569218883a4caf92434bcc3a4b2a09379c39a3749a1f6c62ef12b822ffe', 'f597ed36f11e3605d59f0b4178a169a1b8f8688029ffa036f2e340acee7e319b'],
    e_QHYA574DXDQ: ['fc8b7f3db8a5a68031a1e1830f07548bd5066faae3415fb4e32a0603fdc36f5a', '699640466a63f17c3fde28db985ff7b51aeae797277e3c27b82290729c51b52a'],
    e_S7DQ1QJCCMT: ['e2a7bb75c2d5bd23863d9dd6628ec153066e61a79d81e9bd3323bb5b759344d8', '3eab2d22fa8955217db2b834ac0a736bf2362672d926cb8806b9ed165e9517e6'],
    e_Y3HMWAG1BQZ: ['a2855c9b8a0bc1355dde6fad69791a6e7938dceec4c1c97fc7e65e46eebc5625', '28956a2a32f181bef949902df9fd28976a820455cbc84a0d1e777c75afcaecb6'],
  };
  it('renders every protected fixture page and JSON twin byte for byte as before', async () => {
    expect(Object.keys(BEFORE).sort()).toEqual(entityUniverse.map(r => r.entity.entity_id).filter(protectedId).sort());
    for (const [id, [html, json]] of Object.entries(BEFORE)) {
      expect(presentsTemplateB(id)).toBe(false);
      expect(transitionOf(id)).toBeUndefined();
      expect(sha(stable(await page(id))), id).toBe(html);
      expect(sha(stable(await (await GET({ props: { record: archiveEntityById.get(id)! } } as any)).text())), id).toBe(json);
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
