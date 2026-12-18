import { pinyinInitialsById } from './pinyin.js';

export function normalizeName(value) {
  // 统一色号空格和单词之间的连字符，保留 PEG-32、1,2-己二醇等数字定位符。
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
    .replace(/\bci(?=\d)/g, 'ci ')
    .replace(/([a-z])-(?=[a-z])/g, '$1 ')
    .replace(/([αβ])[- ](?=\p{Script=Han})/gu, '$1');
}

// 常见英文名称片段只能按完整单词查找，不能作为独立别名。
export function isGenericTerm(value) {
  return /^(acid|oil|sodium|glycol|sulfate|glucoside|chloride|lauryl|laureth|distearate|ci)$/.test(normalizeName(value));
}

export function prepareIngredients(ingredients, metadata) {
  return ingredients.map((item) => {
    const identities = [item, ...(item.substances ?? [])];
    return {
      ...item,
      names: identities.flatMap(({ nameZh, inci }) => [nameZh, inci]).filter(Boolean).map(normalizeName),
      searchAliases: identities.flatMap(({ aliases }) => aliases).map(normalizeName),
      pinyinTokens: (pinyinInitialsById[item.id] || '').split(' ').filter(Boolean),
      topics: [
        ...item.categories.flatMap((key) => [metadata[key].label, metadata[key].quickTitle]),
        ...item.functions,
      ].map(normalizeName),
      summaryText: normalizeName(item.summary),
    };
  });
}

function contains(term, query) {
  // 短缩写只在单词开头命中，避免 VC 匹配 AVC、HA 匹配 BHA。
  if (/^[a-z]{1,3}$/.test(query)) return term.split(/[^a-z]+/).some((word) => word.startsWith(query));
  return term.includes(query);
}

function rank(item, query, includeSummary, generic) {
  if (item.names.includes(query)) return 0;
  if (item.searchAliases.includes(query)) return 1;
  if (generic) {
    const hasWord = (name) => name.split(/[^a-z]+/).includes(query);
    if (item.names.some(hasWord) || item.searchAliases.some(hasWord)) return 6;
    return includeSummary && hasWord(item.summaryText) ? 8 : -1;
  }
  if (item.names.some((value) => value.startsWith(query))) return 2;
  if (item.searchAliases.some((value) => value.startsWith(query))) return 3;
  if (item.pinyinTokens.includes(query)) return 4;
  if (query.length > 1 && item.pinyinTokens.some((value) => value.startsWith(query))) return 5;
  if (item.names.some((value) => contains(value, query)) || item.searchAliases.some((value) => contains(value, query))) return 6;
  if (item.topics.some((value) => contains(value, query))) return 7;
  if (includeSummary && item.summaryText.includes(query)) return 8;
  return -1;
}

export function filterIngredients(ingredients, query, { includeSummary = false } = {}) {
  const normalized = normalizeName(query);
  if (!normalized) return [];
  const generic = isGenericTerm(normalized);
  const matches = [];
  for (const item of ingredients) {
    const score = rank(item, normalized, includeSummary, generic);
    if (score >= 0) matches.push({ item, score });
  }
  return matches.sort((a, b) => a.score - b.score).map(({ item }) => item);
}

// 标示义务、名称辨析和机构意见也是法规记录，但不一定涉及禁限用或限量。
const restrictionStatuses = new Set([
  'prohibited-in-cosmetics', 'restricted', 'restricted-as-preservative', 'restricted-by-member-and-use',
  'allowed-with-conditions', 'allowed-with-limits', 'impurity-limits', 'preservative-limits-only',
  'transitioning-restriction', 'drug-approval-paths',
]);

export function filterTable(items, { category, level, regulation }) {
  return items.filter((item) => {
    if (category && !item.categories.includes(category)) return false;
    if (level && level !== item.evidence.level) return false;
    if (regulation === 'recorded') return item.regulations.length > 0;
    if (regulation === 'restricted') {
      return item.regulations.some((rule) => rule.limit || restrictionStatuses.has(rule.status));
    }
    return true;
  });
}
