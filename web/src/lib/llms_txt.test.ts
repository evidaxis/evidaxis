/**
 * /llms.txt is the short index (SPEC §4.2, at most 50 KiB).
 * /llms-full.txt keeps the previous per-system catalog.
 * Mutation: delete one entity_id from catalogSectionsText in llms_txt.ts.
 * The full-catalog test must then fail (that snapshot id is absent).
 */
import { describe, it, expect } from 'vitest';
import { GET as indexGet } from '../pages/llms.txt';
import { GET as fullGet } from '../pages/llms-full.txt';
import { entities, snapshot } from './data';
import { claimUrn } from './claim_urn';
import { FULL_CATALOG_URL, LLMS_TXT_MAX_BYTES, RISING_MAX_LINES, indexText } from './llms_txt';
import { measurementStateFor } from './measurement';

async function textOf(get: typeof indexGet): Promise<string> {
  const res = get({} as any);
  const out = res instanceof Response ? res : await res;
  return out.text();
}

describe('llms.txt short index', () => {
  it('leads with the header, then status, then Rising, then key resources', async () => {
    const txt = await textOf(indexGet);
    expect(txt.startsWith('# Evidaxis\n')).toBe(true);

    const iStatus = txt.indexOf('## Status (snapshot ');
    const iRising = txt.indexOf('## Rising this period');
    const iKey = txt.indexOf('## Key resources');

    expect(iStatus).toBeGreaterThan(0);
    expect(iRising).toBeGreaterThan(iStatus);
    expect(iKey).toBeGreaterThan(iRising);
    expect(txt).not.toContain('## Catalog (by cohort, alphabetical within cohort)');
  });

  it('stays within 50 KiB', async () => {
    const txt = await textOf(indexGet);
    expect(Buffer.byteLength(txt, 'utf8')).toBeLessThanOrEqual(LLMS_TXT_MAX_BYTES);
  });

  it('bounds 10,000 Rising systems and links to the complete catalog', () => {
    const example = entities.find((e) => measurementStateFor(e, snapshot).positive_signal.state === 'published');
    expect(example).toBeDefined();
    const many = Array.from({ length: 10_000 }, (_, i) => ({ ...example!, entity_id: `e_${String(i).padStart(11, '0')}` }));
    const txt = indexText(many, () => true);
    const section = txt.slice(txt.indexOf('## Rising this period'), txt.indexOf('## Key resources'));
    expect(Buffer.byteLength(txt, 'utf8')).toBeLessThanOrEqual(LLMS_TXT_MAX_BYTES);
    expect((section.match(/^- \[.*\]\(https:\/\/evidaxis\.org\/e\//gm) ?? []).length).toBe(RISING_MAX_LINES);
    expect(section).toContain(`](${FULL_CATALOG_URL})`);
  });

  it('formats machine and verification resources as described Markdown links', async () => {
    const txt = await textOf(indexGet);
    for (const heading of ['## Machine-readable access (no API needed)', '## How to verify']) {
      const section = txt.slice(txt.indexOf(heading)).split(/\n## /)[0];
      const links = section.split('\n').filter((line) => line.startsWith('- '));
      expect(links.length).toBeGreaterThanOrEqual(5);
      for (const line of links) expect(line).toMatch(/^- \[[^\]]+\]\(https:\/\/[^)]+\): .+/);
      expect(section).toContain(`/snapshots/${snapshot.snapshot_date}/snapshot.json)`);
    }
  });

  it('links to the full catalog', async () => {
    const txt = await textOf(indexGet);
    expect(txt).toContain(FULL_CATALOG_URL);
    expect(txt).toContain('https://evidaxis.org/llms-full.txt');
  });

  it('names methodology, coverage, snapshots, cohorts and fields', async () => {
    const txt = await textOf(indexGet);
    expect(txt).toContain('https://evidaxis.org/methodology/current/');
    expect(txt).toContain('https://evidaxis.org/coverage/');
    expect(txt).toContain(`https://evidaxis.org/snapshots/${snapshot.snapshot_date}/`);
    expect(txt).toContain('https://evidaxis.org/ai/cohorts/');
    expect(txt).toContain('https://evidaxis.org/ai/fields/');
  });

  it('exposes status count lines including provisional and spine_complete', async () => {
    const txt = await textOf(indexGet);
    const statusBlock = txt.slice(
      txt.indexOf('## Status (snapshot '),
      txt.indexOf('## Rising this period'),
    );
    for (const key of ['rising_published:', 'registry_members:', 'history_sufficient:', 'two_axis_measurable:', 'gate_eligible:', 'provisional:', 'spine_complete:']) {
      expect(statusBlock).toContain(key);
    }
  });

  it('explains empty Rising state when none converge', async () => {
    const txt = await textOf(indexGet);
    const risingBlock = txt.slice(
      txt.indexOf('## Rising this period'),
      txt.indexOf('## Key resources'),
    );
    if (!/^-\s/m.test(risingBlock)) {
      expect(risingBlock).toMatch(/two independent axes must converge/i);
    }
  });

  it('does not advertise momentum ranking of the machine surface', async () => {
    const txt = await textOf(indexGet);
    expect(txt.toLowerCase()).not.toContain('ranked by momentum');
    expect(txt).not.toMatch(/## Tracked systems.*ranked/i);
  });

  it('includes methodology-registry.json in Key resources', async () => {
    const txt = await textOf(indexGet);
    const keyBlock = txt.slice(txt.indexOf('## Key resources'));
    expect(keyBlock).toContain('https://evidaxis.org/methodology-registry.json');
  });

  it('includes How to verify with the verification bundle URLs', async () => {
    const txt = await textOf(indexGet);
    expect(txt).toContain('## How to verify');
    expect(txt).toContain('/manifest.json');
    expect(txt).toContain('/provenance.json');
    expect(txt).toContain('/SHA256SUMS');
    expect(txt).toMatch(/sha256sum -c SHA256SUMS/);
  });

  it('has no U+2014', async () => {
    const txt = await textOf(indexGet);
    expect(txt).not.toContain('\u2014');
  });
});

describe('llms-full.txt catalog', () => {
  it('lists every snapshot id with the previous name, page, URN and JSON line', async () => {
    const txt = await textOf(fullGet);
    expect(txt).toContain('## Catalog (by cohort, alphabetical within cohort)');
    expect(txt).toMatch(/^### /m);
    const lines = txt.split('\n').filter((line) => line.startsWith('- '));
    const entries = lines.map((line) => {
      const match = line.match(/^- \[(.+)\]\(https:\/\/evidaxis\.org\/e\/([^/]+)\/\): .* Cite-as: ([^.]+(?:\.[^ ]+)*?)\. JSON: https:\/\/evidaxis\.org\/e\/([^ ]+)\.json$/);
      expect(match, line).not.toBeNull();
      return match!;
    });
    expect(new Set(entries.map((m) => m[2]))).toEqual(new Set(entities.map((e) => e.entity_id)));
    expect(entries).toHaveLength(entities.length);
    const byId = new Map(entities.map((e) => [e.entity_id, e]));
    for (const [, name, id, urn, jsonId] of entries) {
      expect(name).toBe(byId.get(id)?.name.replace(/\s*\u2014\s*/g, ', '));
      expect(jsonId).toBe(id);
      expect(urn).toBe(claimUrn(id, snapshot.methodology_version, snapshot.snapshot_date));
    }
    const missing = entities.filter((e) => {
      const page = `https://evidaxis.org/e/${e.entity_id}/`;
      const json = `https://evidaxis.org/e/${e.entity_id}.json`;
      const urn = claimUrn(e.entity_id, snapshot.methodology_version, snapshot.snapshot_date);
      return !txt.includes(page) || !txt.includes(json) || !txt.includes(urn) || !txt.includes(e.entity_id);
    });
    expect(missing.map((e) => e.entity_id)).toEqual([]);
  });

  it('does not advertise momentum ranking', async () => {
    const txt = await textOf(fullGet);
    expect(txt.toLowerCase()).not.toContain('ranked by momentum');
  });

  it('has no U+2014', async () => {
    const txt = await textOf(fullGet);
    expect(txt).not.toContain('\u2014');
  });
});
