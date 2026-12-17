import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTitle, checkUrl } from '../scripts/check-links.mjs';

test('题录匹配忽略标点、大小写和排版，翻译标题使用原题核对', () => {
  const source = { title: '题名译文', originalTitle: 'Study of <i>A</i>: phase 2' };
  assert.equal(checkTitle(source, { title: 'Study of A — Phase 2.' }), '');
  assert.ok(checkTitle(source, { title: 'Study of A, phase 3.' }));
  assert.ok(checkTitle(source, undefined));
});

test('用模拟响应区分失效、访问受限和正常链接，全程离线', async () => {
  const run = (status, body = 'example') => checkUrl('https://example.org', async () =>
    new Response(body, { status, headers: { 'content-type': 'text/html' } }));
  for (const status of [404, 410]) assert.ok((await run(status)).error);
  for (const status of [202, 403, 429, 503]) assert.ok((await run(status)).warning);
  assert.ok((await run(200, '<title>Just a moment...</title>')).warning);
  assert.ok((await run(200, '')).warning);
  assert.deepEqual(await run(200), {});
});
