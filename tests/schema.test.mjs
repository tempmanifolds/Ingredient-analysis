import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../data/ingredients.json' with { type: 'json' };
import library from '../data/sources.json' with { type: 'json' };
import { validateSchemas } from '../scripts/schema.mjs';
import { referencedSources, sourceGroups, sourceLabels } from '../js/config.js';

test('保留细分标签，大类与研究设计不可错配', () => {
  assert.deepEqual(validateSchemas(data, library), []);
  assert.deepEqual(new Set(library.sources.map((s) => s.type)), new Set(Object.keys(sourceGroups)));
  assert.deepEqual(new Set(library.sources.map((s) => s.subtype)), new Set(Object.keys(sourceLabels)));
  const copy = structuredClone(library);
  copy.sources.find((s) => s.subtype === 'case-report').type = 'regulation';
  assert.ok(validateSchemas(data, copy).some((e) => e.includes('/subtype')));
});

test('不允许多法域混写、无效日期、旧键或空引文', () => {
  const copy = structuredClone(data);
  const card = copy.ingredients.find((item) => item.id === 'sunscreen-006');
  Object.assign(card.regulations[0], { jurisdiction: 'EU/US', checkedAt: '2026-02-30', sourceIds: [] });
  card.regulation = null;
  const errors = validateSchemas(copy, library);
  for (const field of ['jurisdiction', 'checkedAt', 'sourceIds', 'regulation']) {
    assert.ok(errors.some((e) => e.includes('/' + field + ' ') || e.includes('"' + field + '"')));
  }
});

test('法规引文分属对应法域，包含各地独有的原文', () => {
  const refs = new Map(library.sources.map((s) => [s.id, s]));
  const used = referencedSources(data, []);
  for (const card of data.ingredients) {
    for (const rule of card.regulations) {
      for (const id of rule.sourceIds) {
        assert.ok(used.has(id));
        assert.equal(refs.get(id).jurisdiction, rule.jurisdiction, card.id + ' ' + id);
      }
    }
  }
  const dhhb = data.ingredients.find((item) => item.id === 'sunscreen-006');
  assert.deepEqual(dhhb.regulations.find((r) => r.jurisdiction === 'EU').sourceIds, ['EU-2026-909']);
  assert.deepEqual(dhhb.regulations.find((r) => r.jurisdiction === 'US').sourceIds, ['FDA-M020-2026']);
  assert.ok(dhhb.evidence.sourceIds.includes('SCCS-DHHB-2025'));
});
