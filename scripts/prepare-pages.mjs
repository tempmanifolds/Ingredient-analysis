import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');
const pages = ['index.html', 'about.html', '404.html'];
const versions = new Map();
const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 12);

// 保留挂载点和可覆盖的文件。若旧产物无法清理，停止构建，避免把过期数据发布出去。
fs.mkdirSync(output, { recursive: true });
if (fs.lstatSync(output).isSymbolicLink()) throw new Error('dist 不能指向其他目录。');
const assets = ['robots.txt', '.nojekyll', 'css', 'js', 'data'];
function prune(directory, top = false) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    const source = path.join(root, path.relative(output, target));
    const keep = !top || [...pages, ...assets].includes(entry.name);
    const stat = keep && fs.statSync(source, { throwIfNoEntry: false });
    if (entry.isSymbolicLink() || !stat || entry.isDirectory() !== stat.isDirectory()) {
      fs.rmSync(target, { recursive: true, force: true, maxRetries: 2 });
    } else if (entry.isDirectory()) prune(target);
  }
}
prune(output, true);

// 直接覆盖同名文件，避免在只允许写入的挂载目录中先 unlink 再创建。
function copyAsset(relative) {
  const source = path.join(root, relative);
  const destination = path.join(output, relative);
  const stat = fs.lstatSync(source);
  if (stat.isFile()) return fs.copyFileSync(source, destination);
  if (!stat.isDirectory()) throw new Error('不支持的发布资源 ' + relative);
  fs.mkdirSync(destination, { recursive: true });
  for (const name of fs.readdirSync(source)) copyAsset(path.join(relative, name));
}
assets.forEach(copyAsset);

// 只改发布副本。页面的预加载链接也是 fetch 的唯一地址。
for (const name of fs.readdirSync(path.join(output, 'data'))) {
  if (!name.endsWith('.json')) continue;
  const file = path.join(output, 'data', name);
  const raw = fs.readFileSync(file, 'utf8');
  const compact = JSON.stringify(JSON.parse(raw));
  fs.writeFileSync(file, compact);
  versions.set('./data/' + name, digest(compact));
  console.log(`${name}：${Buffer.byteLength(raw)} → ${Buffer.byteLength(compact)} 字节`);
}
versions.set('./css/main.css', digest(fs.readFileSync(path.join(output, 'css/main.css'))));

// 模块图共用版本号，确保静态 import 和 modulepreload 复用同一 URL。
const js = path.join(output, 'js');
const modules = fs.readdirSync(js).filter((name) => name.endsWith('.js')).sort()
  .map((name) => [name, fs.readFileSync(path.join(js, name), 'utf8')]);
const version = digest(JSON.stringify(modules));
for (const [name, code] of modules) {
  versions.set('./js/' + name, version);
  const versioned = code.replace(/(\bfrom\s+['"]\.\/[^'"]+\.js)(['"])/g, `$1?v=${version}$2`);
  fs.writeFileSync(path.join(js, name), versioned);
}
for (const page of pages) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  const versioned = html.replace(/(href|src)="(\.\/[^"]+)"/g, (match, attr, url) =>
    versions.has(url) ? `${attr}="${url}?v=${versions.get(url)}"` : match);
  fs.writeFileSync(path.join(output, page), versioned);
}

console.log('GitHub Pages 发布目录已生成：dist/');
