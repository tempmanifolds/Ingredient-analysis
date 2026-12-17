import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const normalize = (title) => title.normalize('NFKC').toLowerCase().replace(/<[^>]+>|[^\p{L}\p{N}]/gu, '');
const pubmed = 'pubmed.ncbi.nlm.nih.gov';

export function checkTitle(source, record) {
  if (!record?.title) return '未返回题录';
  if (normalize(source.originalTitle || source.title) !== normalize(record.title)) return '题名不一致 ' + record.title;
  return '';
}

export async function checkUrl(url, request = fetch) {
  let reader;
  try {
    const response = await request(url, { signal: AbortSignal.timeout(15000) });
    reader = response.body?.getReader();
    const { status } = response;
    if (status === 404 || status === 410) return { error: 'HTTP ' + status };
    if (status !== 200 || !reader) return { warning: 'HTTP ' + status };
    const chunk = await reader.read();
    if (chunk.done) return { warning: '空响应' };
    if (response.headers.get('content-type')?.includes('text/html')) {
      const html = new TextDecoder().decode(chunk.value.slice(0, 4096));
      if (/captcha|<title>Just a moment|verify that you|Checking your browser|access denied/i.test(html)) {
        return { warning: '疑似验证页' };
      }
      if (/\.pdf$/i.test(new URL(url).pathname)) return { warning: 'PDF 链接返回 HTML' };
    }
    return {};
  } catch (error) {
    return { warning: error.cause?.code || error.message };
  } finally {
    await reader?.cancel().catch(() => {});
  }
}

async function run() {
  const { sources } = JSON.parse(fs.readFileSync(new URL('../data/sources.json', import.meta.url), 'utf8'));
  const records = sources.filter((s) => new URL(s.url).hostname === pubmed);
  const links = sources.filter((s) => new URL(s.url).hostname !== pubmed);
  let errors = 0;
  let warnings = 0;
  let matched = 0;
  function report(source, { error, warning }) {
    if (error) errors++;
    if (warning) warnings++;
    if (error || warning) console.log(error ? '异常' : '待核实', source.id, error || warning, source.url);
  }

  // 用批量题录接口验证 PMID，避免逐页向 PubMed 发送大量请求。
  for (let i = 0; i < records.length; i += 35) {
    if (i) await delay(500);
    const batch = records.slice(i, i + 35);
    const ids = batch.map((s) => new URL(s.url).pathname.split('/')[1]);
    try {
      const url = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=' + ids.join(',') + '&retmode=json';
      const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (!response.ok) throw new Error('NCBI HTTP ' + response.status);
      const { result } = await response.json();
      if (!result?.uids) throw new Error('NCBI 未返回结果');
      batch.forEach((source, index) => {
        const error = checkTitle(source, result[ids[index]]);
        if (!error) matched++;
        report(source, { error });
      });
    } catch (error) {
      for (const source of batch) report(source, { warning: error.message });
    }
  }
  console.log('PubMed 题名一致', matched, '/', records.length);
  // 每个主机串行，最多三个主机同时访问。只读检查，不写回 checkedAt。
  const groups = new Map();
  for (const source of links) {
    const host = new URL(source.url).hostname;
    if (!groups.has(host)) groups.set(host, []);
    groups.get(host).push(source);
  }
  const queue = [...groups.values()].sort((a, b) => b.length - a.length);
  async function worker() {
    while (queue.length) {
      for (const source of queue.shift()) {
        report(source, await checkUrl(source.url));
        await delay(400);
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  console.log('共', sources.length, '项，异常', errors, '项，待核实', warnings, '项。');
  if (errors) process.exitCode = 1;
  else if (warnings) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run();
