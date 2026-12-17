import { describe, expect, it } from 'vitest';
import comparison from '../data/comparison-evidence.json';
import replacement from '../data/replacement-evidence.json';
import { publicSource } from './public-source';
import { revealsHandle, type OwnerTypes } from './person_free';

// Every hand-written source in both evidence files, including licence and reason sources.
const refs = (value: unknown): string[] => Array.isArray(value) ? value.flatMap(refs)
  : value && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => ['source', 'sources'].includes(k) ? [v].flat().filter((x): x is string => typeof x === 'string') : refs(v))
  : [];
const all = [...refs(comparison), ...refs(replacement)];
const registry = (llama: { full_name: string; owner_type: 'Organization' | 'User' }): OwnerTypes => ({
  schema_version: 'owner_types_1',
  repos: { 'ggml-org/llama.cpp': { repo_id: 612354784, ...llama }, 'ollama/ollama': { repo_id: 658928958, full_name: 'ollama/ollama', owner_type: 'Organization' } },
});

describe('evidence sources follow the current owner projection', () => {
  it('links a public organisation repository and a file at a revision by its current path', () => {
    const r = registry({ full_name: 'ggml-org/llama.cpp', owner_type: 'Organization' });
    expect(publicSource('gh:612354784', r)).toEqual({ url: 'https://github.com/ggml-org/llama.cpp', label: 'ggml-org/llama.cpp' });
    const rev = 'a'.repeat(40);
    expect(publicSource(`gh:612354784/README.md@${rev}`, r).url).toBe(`https://github.com/ggml-org/llama.cpp/blob/${rev}/README.md`);
  });
  it('a repository moved to a personal account with the same repo_id leaves no old or personal path', () => {
    const moved = registry({ full_name: 'somebody/llama.cpp', owner_type: 'User' });
    for (const ref of all) {
      const out = publicSource(ref, moved);
      const text = `${out.url ?? ''} ${out.label}`;
      expect(text).not.toContain('ggml-org/llama.cpp');
      expect(text).not.toContain('somebody');
      expect(revealsHandle(text, moved)).toBe(false);
    }
    expect(publicSource('gh:612354784', moved).url).toBe('https://api.github.com/repositories/612354784');
  });
  it('evidence names GitHub repositories only by gh:<repo_id>', () => {
    for (const ref of all) expect(ref).not.toMatch(/^https:\/\/(?:www\.)?github\.com\//);
    expect(all.length).toBeGreaterThan(100);
  });
});
