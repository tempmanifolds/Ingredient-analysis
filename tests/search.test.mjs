import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../data/ingredients.json' with { type: 'json' };
import { filterIngredients, prepareIngredients } from '../js/search.js';
import { resolveRoute, sortIngredients } from '../js/config.js';

const items = prepareIngredients(data.ingredients, data.categoryMetadata);
const ids = (q, options) => filterIngredients(items, q, options).map((i) => i.id);

test('空输入、全角字符、缩写和可选正文', () => {
  assert.deepEqual(ids('  '), []);
  assert.equal(ids(' ＶＣ ')[0], 'whitening-002');
  assert.ok(!ids('vc').includes('base-003'));
  assert.ok(!ids('EGF').includes('repair-004'));
  assert.ok(ids('EGF', { includeSummary: true }).includes('repair-004'));
  assert.ok(!ids('sodium').includes('base-008'));
});

test('成员中英文名与色号命中原卡一次，完整名称优先', () => {
  for (const [q, id] of [['CI77891', 'safety-002'], ['CI 77492', 'base-050'], ['SCI', 'cleanse-006'],
    ['sodium   cocoyl glycinate', 'cleanse-006'], ['Coco Glucoside', 'cleanse-005'], ['卵磷脂', 'base-027']]) {
    const results = ids(q);
    assert.equal(results[0], id);
    assert.equal(results.filter((key) => key === id).length, 1);
  }
  assert.deepEqual(ids('二裂酵母').sort(), ['repair-005', 'repair-006']);
});

test('双标签仅列一次，按主分类排序，深链接始终打开主分类', () => {
  const byId = new Map(items.map((i) => [i.id, i]));
  const sorted = sortIngredients(items, data.categoryMetadata);
  assert.equal(new Set(sorted.map((i) => i.id)).size, items.length);
  const orders = sorted.map((i) => data.categoryMetadata[i.targetSection].order);
  assert.deepEqual(orders, [...orders].sort((a, b) => a - b));
  for (const item of items.filter((i) => i.categories.length > 1)) {
    const route = resolveRoute('#ingredient%2F' + item.id, byId);
    assert.equal(route.item, item);
    assert.equal(route.target, item.targetSection);
    for (const c of item.categories) assert.ok(ids(data.categoryMetadata[c].label).includes(item.id));
  }
  for (const hash of ['', '#', '#ingredient/missing', '#%E0%A4%A']) {
    assert.equal(resolveRoute(hash, byId).target, 'overview');
  }
});
