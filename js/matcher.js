import { isGenericTerm, normalizeName } from './search.js';

// aliases 中也有方便搜索的用途和上位词，只能提示候选。按完整词核对，避免误伤化学名。
const broadAliases = new Set([
  '抓水剂', '细胞间脂质', '防晒剂', '物理防晒', '矿物防晒', '化学防晒',
  '硫酸盐表活', '肌氨酸表活', '去屑', '药用去屑', '甲醛释放体', '珠光剂',
  '硅油聚合物', '硅弹性体', '环硅氧烷', '聚季铵盐', 'polyquaternium', 'β羟基酸', 'bifida',
]);

function cleanLabel(value) {
  return value.trim()
    .replace(/^(?:(?:[a-z]?产品|全?成[分份]表?|普通成分|(?:其他)?微量成分|配料表?|ingredients?|inci)\s*[:：]\s*)+/i, '')
    .replace(/[。.]$/, '').trim();
}

function splitLabel(text, byName) {
  const names = [];
  let start = 0;
  let depth = 0;
  let numericComma = -1;
  function add(end) {
    const name = cleanLabel(text.slice(start, end));
    // 数字串可能横跨两个名称，如“寡肽-1,3-己烯醇”或“PEG-8,1,2-己二醇”。
    // 优先保留完整名称，其次用逗号两侧的名称确认边界。
    if (numericComma >= start && !byName.has(key(name))) {
      const left = cleanLabel(text.slice(start, numericComma));
      const right = cleanLabel(text.slice(numericComma + 1, end));
      if (left.length > 1 && (byName.has(key(left)) || byName.has(key(right)))) {
        names.push(left, right);
        return;
      }
    }
    if (name) names.push(name);
  }
  // 先跳过 1,2-、1,3- 等定位数字，斜杠可属于聚合物名，不作为分隔符。
  const marks = /(?<![0-9０-９])[0-9０-９](?:[,，][ \t]*[0-9０-９]){1,8}(?=[ \t]*[-－‐‑–])|[()（）\[\]【】,，、;；\r\n]/g;
  for (const { 0: mark, index } of text.matchAll(marks)) {
    if (mark.length > 1) {
      if (!depth && index > start) numericComma = index + 1;
    } else if ('(（[【'.includes(mark)) depth++;
    else if (')）]】'.includes(mark)) depth = Math.max(0, depth - 1);
    else if (!depth || mark === '\n' || mark === '\r') {
      add(index);
      start = index + 1;
      depth = 0;
    }
  }
  add(text.length);
  return names;
}

function key(value) {
  return normalizeName(value.replace(/[‐‑–]/g, '-')).replace(/\s+/g, '');
}

// 只比对名称。全文搜索里的拼音、功效和说明文字不能用来确定原料身份。
export function matchIngredients(text, items) {
  const byName = new Map();
  const entries = items.map((item) => {
    const names = item.names.map(key);
    const aliases = item.searchAliases.map(key);
    // 单一原料可识别“乙醇（酒精）”的主名。只去掉已知别名或简称，不截取合并卡、植物名和化学式。
    const title = names[0].match(/^([^()]+)\(([^()]+)\)$/);
    if (title && item.inci && !item.substances?.length) {
      if (['a醇', 'b5'].includes(title[2])) aliases.push(title[2]);
      if (aliases.includes(title[2]) || title[2] === key(item.inci)) names.push(title[1]);
    }
    const entry = { item, names, terms: [...new Set([...names, ...aliases])] };
    for (const term of entry.terms) {
      if (!byName.has(term)) byName.set(term, []);
      byName.get(term).push(entry);
    }
    return entry;
  });
  return splitLabel(text, byName).map((name) => {
    const query = key(name);
    const exact = byName.get(query);
    const result = (kind, found) => ({ name, kind, matches: found.map(({ item }) => item) });
    if (exact) {
      if (exact.length > 1) return result('candidate', exact);
      if (!exact[0].names.includes(query)) {
        // 搜索别名中也有配方用途和上位词，例如“防晒剂”“二裂酵母”。
        if (broadAliases.has(query)) return result('candidate', exact);
        const family = entries.filter(({ names }) => names.some((n) => n.startsWith(query)));
        if (family.length > 1) return result('candidate', [...new Set([...exact, ...family])]);
      }
      return result('exact', exact);
    }

    const pair = query.match(/^([^()]+)\(([^()]+)\)$/);
    if (pair) {
      const found = [...new Set(pair.slice(1).flatMap((part) => byName.get(part) ?? []))];
      if (found.length) return result('candidate', found);
    }
    if (isGenericTerm(query) || !/(?:\p{Script=Han}.*\p{Script=Han}|[a-z]{4})/u.test(query)) return result('unknown', []);
    const possible = entries.filter(({ terms }) => terms.some((term) => term.includes(query)));
    return result(possible.length ? 'candidate' : 'unknown', possible.slice(0, 3));
  });
}
