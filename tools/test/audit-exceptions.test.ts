// The dev-only advisories accepted as exceptions live in two places: pnpm-workspace.yaml (what `pnpm audit` ignores) and
// docs/decisiones.md (why). They must list the same ids, so an exception is never added without being written down.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../..');
const GHSA = /GHSA(?:-[23456789cfghjmpqrvwx]{4}){3}/g;

function yamlIds() {
  const yaml = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');
  const block = yaml.slice(yaml.indexOf('ignoreGhsas:'));
  return [...block.matchAll(/^\s+- (GHSA-\S+)$/gm)].map((m) => m[1]!).sort();
}
function decisionIds() {
  const doc = readFileSync(join(root, 'docs/decisiones.md'), 'utf8');
  const start = doc.indexOf('## 2026-12-26 · Mantenimiento · `pnpm audit`');
  const end = doc.indexOf('\n## ', start + 1);
  // Only the table rows («| GHSA-… |»): the text also names the advisories that an upgrade fixed.
  const rows = doc.slice(start, end < 0 ? undefined : end).split('\n').filter((l) => /^\| GHSA-/.test(l));
  return [...new Set(rows.map((l) => l.match(GHSA)![0]))].sort();
}

describe('pnpm audit exceptions', () => {
  it('pnpm-workspace.yaml ignores exactly the advisories decisiones.md lists', () => {
    expect(yamlIds().length).toBeGreaterThan(0);
    expect(yamlIds()).toEqual(decisionIds());
  });
});
