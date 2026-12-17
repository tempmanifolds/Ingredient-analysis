import test from 'node:test';
import assert from 'node:assert/strict';
import { pinyinInitialsById as index } from '../js/pinyin.js';
import { initials } from '../scripts/pinyin.mjs';

test('按词段生成首字母，支持合并卡成员', () => {
  assert.deepEqual(initials('二氧化钛+氧化锌'), ['eyht', 'yhx']);
  assert.deepEqual(initials('硅油（聚二甲基硅氧烷/Dimethicone）'), ['gy', 'jejjgyw']);
  assert.ok(index['cleanse-007'].split(' ').includes('hsjejjgyw'));
});

test('保留数字和字母前缀，避免单字母误匹配', () => {
  for (const [name, token] of [['C14-22醇', 'c14-22c'], ['DNA钠', 'dnan'], ['RNA钠', 'rnan']]) {
    assert.deepEqual(initials(name), [token]);
  }
  assert.deepEqual(initials('Aqua'), []);
});
