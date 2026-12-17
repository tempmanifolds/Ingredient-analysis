import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createPreviewServer } from '../scripts/serve.mjs';

test('预览服务正确处理错误路径，后续请求仍可用', async (t) => {
  const server = createPreviewServer();
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const [url, status] of [['/%E0%A4%A', 400], ['/%00', 400], ['/a/b/c', 404], ['/', 200], ['/data/ingredients.json?v=a', 200]]) {
    const response = await fetch(base + url);
    assert.equal(response.status, status, url);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const text = await response.text();
    if (status === 404) {
      assert.match(text, /返回成分数据库/);
      assert.doesNotMatch(text, /rel="stylesheet"/);
    }
    if (url.includes('.json')) assert.ok(JSON.parse(text).ingredients.length);
  }
});
