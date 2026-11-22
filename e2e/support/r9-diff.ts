// Ronda 9 · phase 0 (docs/mejoras/ronda-9.md §6): readable differences between a saved measure and a new one.
// Pure (no Playwright, no I/O), so the vitest numbers test and the Playwright bodies spec share it.

export interface JsonDiff { path: string; kind: 'changed' | 'missing' | 'added'; expected?: unknown; got?: unknown }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Every difference between `expected` (the baseline) and `got`, as `$.a.b[2]` paths. */
export function diffJson(expected: unknown, got: unknown, path = '$'): JsonDiff[] {
  if (Array.isArray(expected) && Array.isArray(got)) {
    const out: JsonDiff[] = [];
    for (let i = 0; i < Math.max(expected.length, got.length); i++) {
      if (i >= got.length) out.push({ path: `${path}[${i}]`, kind: 'missing', expected: expected[i] });
      else if (i >= expected.length) out.push({ path: `${path}[${i}]`, kind: 'added', got: got[i] });
      else out.push(...diffJson(expected[i], got[i], `${path}[${i}]`));
    }
    return out;
  }
  if (isObject(expected) && isObject(got)) {
    const out: JsonDiff[] = [];
    for (const k of Object.keys(expected)) {
      if (!(k in got)) out.push({ path: `${path}.${k}`, kind: 'missing', expected: expected[k] });
      else out.push(...diffJson(expected[k], got[k], `${path}.${k}`));
    }
    for (const k of Object.keys(got)) if (!(k in expected)) out.push({ path: `${path}.${k}`, kind: 'added', got: got[k] });
    return out;
  }
  return JSON.stringify(expected) === JSON.stringify(got) ? [] : [{ path, kind: 'changed', expected, got }];
}

const show = (v: unknown) => { const s = JSON.stringify(v); return s.length > 160 ? `${s.slice(0, 157)}...` : s; };

/** One line per difference: `changed  $.reports.30.totals.incomeCents  expected 627000  got 640000`. */
export function formatDiffs(diffs: readonly JsonDiff[], limit = 40): string {
  const lines = diffs.slice(0, limit).map((d) => (d.kind === 'changed' ? `changed  ${d.path}  expected ${show(d.expected)}  got ${show(d.got)}`
    : d.kind === 'missing' ? `missing  ${d.path}  expected ${show(d.expected)}  got nothing` : `added    ${d.path}  expected nothing  got ${show(d.got)}`));
  if (diffs.length > limit) lines.push(`... and ${diffs.length - limit} more`);
  return lines.join('\n');
}
