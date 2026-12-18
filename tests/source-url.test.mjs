import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSourceUrl } from '../js/source-url.js';
import { renderOverviewLinks } from '../js/render.js';

test('来源只接受完整 HTTPS 地址，保留合法的路径、查询与锚点', () => {
  const url = 'https://example.org/a%20b?q=1@2#article';
  assert.equal(parseSourceUrl(url).href, url);
  for (const value of [undefined, null, [url], '', '/local', '//example.org', 'javascript:void(0)',
    'data:text/plain,example', 'http://example.org', 'https://', 'https:///example.org',
    'https://example.org:99999', 'https://a\nb.org', 'https://example.org\\path',
    'https://user:pass@example.org', 'https://example.org@other.org']) {
    assert.equal(parseSourceUrl(value), null, String(value));
  }
});

test('无效地址仍显示出处，只有通过校验的来源生成链接', (t) => {
  const makeNode = (tagName) => ({
    tagName, children: [],
    append(child) { this.children.push(child); },
    get childElementCount() { return this.children.length; },
  });
  const mount = makeNode('span');
  mount.dataset = { sourceIds: 'bad good' };
  globalThis.document = { createElement: makeNode, querySelectorAll: () => [mount] };
  t.after(() => { delete globalThis.document; });
  const source = { type: 'review', subtype: 'review', publisher: '期刊', title: '摘要', checkedAt: '2026-01-01' };
  renderOverviewLinks(new Map([
    ['bad', { ...source, url: 'https://bad host' }],
    ['good', { ...source, url: 'https://example.org/' }],
  ]));
  const [bad, good] = mount.children[0].children;
  assert.equal(bad.tagName, 'span');
  assert.match(bad.textContent, /期刊.*链接无效/);
  assert.equal(bad.href, undefined);
  assert.equal(good.tagName, 'a');
  assert.equal(good.href, 'https://example.org/');
  assert.equal(good.rel, 'noopener noreferrer');
});
