import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
};

export function createPreviewServer() {
  return http.createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    function send(status, body, type = contentTypes['.txt']) {
      response.writeHead(status, { 'Content-Type': type });
      response.end(body);
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    } catch {
      return send(400, '请求地址格式错误');
    }
    if (pathname.includes('\0') || pathname.includes('\\')) return send(400, '请求地址格式错误');
    const file = path.resolve(root, pathname === '/' ? 'index.html' : '.' + pathname);
    if (!file.startsWith(root) || pathname.split('/').some((part) => part.startsWith('.'))) {
      return send(403, '无法访问此路径');
    }
    try {
      const body = await readFile(file);
      send(200, body, contentTypes[path.extname(file).toLowerCase()] || 'application/octet-stream');
    } catch (error) {
      if (!['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) return send(500, '文件读取失败');
      const page = await readFile(path.join(root, '404.html')).catch(() => '页面未找到');
      send(404, page, contentTypes['.html']);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createPreviewServer();
  server.listen(Number(process.env.SITE_PORT || 4173), '127.0.0.1', () => {
    console.log('本地预览：http://127.0.0.1:' + server.address().port);
  });
}
