import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

for (const file of ['index.html', 'about.html', '404.html']) {
  test(file + ' 在加载资源前设置 CSP，允许页面所需的资源', () => {
    // 浏览器解析 HTML 时先统一换行，计算内联哈希时保留首尾空白。
    const html = readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r\n?/g, '\n');
    const meta = html.match(/<meta\b(?=[^>]*\bhttp-equiv="Content-Security-Policy")[^>]*\bcontent="([^"]+)"/i);
    assert.ok(meta, '缺少 CSP');
    assert.ok(meta.index < html.search(/<(?:link|style|script|img)\b|<\/head>/i), 'CSP 应位于 head 内且早于资源');
    const policy = new Map();
    for (const rule of meta[1].split(';').filter((s) => s.trim())) {
      const [name, ...values] = rule.trim().split(/\s+/);
      assert.ok(!policy.has(name), '重复指令 ' + name);
      policy.set(name, values);
    }
    for (const name of ['default-src', 'base-uri', 'form-action']) assert.deepEqual(policy.get(name), ["'none'"], name);
    assert.ok(policy.get('img-src')?.includes('data:'), '需要允许内嵌站点图标');
    if (file !== '404.html') assert.deepEqual(policy.get('style-src'), ["'self'"]);
    if (file === 'index.html') {
      for (const name of ['script-src', 'connect-src']) assert.deepEqual(policy.get(name), ["'self'"], name);
    }
    if (file === '404.html') {
      for (const tag of ['style', 'script']) {
        const blocks = [...html.matchAll(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>', 'gi'))];
        assert.ok(blocks.length, '缺少内联 ' + tag);
        const hashes = blocks.map(([, code]) => "'sha256-" + createHash('sha256').update(code).digest('base64') + "'");
        assert.deepEqual(policy.get(tag + '-src'), hashes, '内联 ' + tag + ' 的哈希与 CSP 不符');
      }
    }
  });
}
