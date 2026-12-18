import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../data/ingredients.json' with { type: 'json' };
import { prepareIngredients } from '../js/search.js';
import { matchIngredients } from '../js/matcher.js';

const items = prepareIngredients(data.ingredients, data.categoryMetadata);
const match = (text) => matchIngredients(text, items);

test('成分表保留顺序、重复项和原文，识别前缀、空行、全角与 INCI', () => {
  assert.deepEqual(match('  , 、；\n成分： '), []);
  const rows = match('A产品：水、ＣＩ７７４９１，甘油; 乙醇、PEG-100 硬脂酸酯\r\n\n其他微量成分：甘油；\nIngredients: Sodium  Hyaluronate, VB3.');
  assert.deepEqual(rows.map((r) => r.name), ['水', 'ＣＩ７７４９１', '甘油', '乙醇', 'PEG-100 硬脂酸酯', '甘油', 'Sodium  Hyaluronate', 'VB3']);
  assert.ok(rows.every((r) => r.kind === 'exact' && r.matches.length === 1));
  assert.deepEqual(rows.map((r) => r.matches[0].id), [
    'base-040', 'base-050', 'moisture-002', 'safety-006', 'base-048', 'moisture-002', 'moisture-019', 'whitening-001',
  ]);
  assert.equal(rows[2].matches[0], items.find((i) => i.id === 'moisture-002'));
});

test('数字定位符、括号和聚合物中的斜杠不能拆成多个成分', () => {
  const rows = match('寡肽-1,3-己烯醇,1,2-Hexanediol，１，３－丙二醇, 3-(4-氯苯氧基)丙-1,2-二醇、丙烯酰二甲基牛磺酸铵/VP 共聚物、甘油（成分 A，B）、烟酰胺');
  assert.deepEqual(rows.map((r) => r.matches[0]?.id), [
    'repair-004', 'base-067', 'moisture-009', 'moisture-018', 'safety-012', 'base-056', 'moisture-002', 'whitening-001',
  ]);
  assert.equal(rows[6].name, '甘油（成分 A，B）');
  assert.equal(rows[6].kind, 'candidate');
});

test('跨条目歧义、宽泛别名和部分名称仅提示候选，完整名称优先', () => {
  const rows = match('二裂酵母、AHA、物理防晒、烟酰、Niacina、甘油（烟酰胺）、氧化铁');
  assert.ok(rows.every((r) => r.kind === 'candidate'));
  assert.deepEqual(rows[0].matches.map((i) => i.id).sort(), ['repair-005', 'repair-006']);
  assert.deepEqual(rows[1].matches.map((i) => i.id).sort(), ['acne-002', 'acne-006']);
  assert.equal(rows[5].matches.length, 2);
  assert.ok(match('水杨酸、泛醇、视黄醇、石榴（PUNICA GRANATUM）果提取物、CI 77891、甘油').every((r) => r.kind === 'exact'));
  assert.deepEqual(match('A醇、Ｂ５').map((r) => r.matches[0].nameZh), ['视黄醇（A醇）', '泛醇（B5）']);
});

test('前一项未收录且以数字结尾时，保留下一个带定位数字的名称', () => {
  const rows = match('全成分：PEG-8,1,2-己二醇,甘油、PEG-8，１，３－丙二醇');
  assert.deepEqual(rows.map((r) => r.name), ['PEG-8', '1,2-己二醇', '甘油', 'PEG-8', '１，３－丙二醇']);
  assert.equal(rows[1].matches[0].id, 'moisture-009');
  assert.equal(rows[4].matches[0].id, 'moisture-018');
});

test('不凭分类、用途、摘要、拼音、通用单词或短片段推断身份', () => {
  for (const row of match('美白、保湿剂、EGF、TXC、yxa、acid、SODIUM、酸、未知成分、<img src=x>')) {
    assert.deepEqual(row, { name: row.name, kind: 'unknown', matches: [] });
  }
});

test('全库条目和成员的名称、INCI、别名都能定位原卡，同卡不重复返回', () => {
  const labels = items.flatMap((item) => [item, ...(item.substances ?? [])].flatMap((part) =>
    [part.nameZh, part.inci, ...part.aliases].filter(Boolean).map((name) => ({ name, item }))));
  const rows = match(labels.map(({ name }) => name).join(','));
  assert.equal(rows.length, labels.length);
  rows.forEach(({ matches }, index) => {
    const { name, item } = labels[index];
    assert.equal(matches.filter((i) => i === item).length, 1, name);
  });
});
