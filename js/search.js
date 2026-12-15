import { pinyinInitialsById } from './pinyin.js';

const normalize = (value) => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');

export function prepareIngredients(ingredients, metadata) {
  return ingredients.map((item) => ({
    ...item,
    names: [item.nameZh, item.inci].filter(Boolean).map(normalize),
    searchAliases: item.aliases.map(normalize),
    pinyinTokens: (pinyinInitialsById[item.id] || '').split(' ').filter(Boolean),
    topics: [
      ...item.categories.flatMap((key) => [metadata[key].label, metadata[key].quickTitle]),
      ...item.functions,
    ].map(normalize),
    summaryText: normalize(item.summary),
  }));
}

function contains(term, query) {
  // 短缩写只在单词开头命中，避免 VC 匹配 AVC、HA 匹配 BHA。
  if (/^[a-z]{1,3}$/.test(query)) return term.split(/[^a-z]+/).some((word) => word.startsWith(query));
  return term.includes(query);
}

function rank(item, query, includeSummary) {
  if (item.names.includes(query)) return 0;
  if (item.searchAliases.includes(query)) return 1;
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
  const normalized = normalize(query);
  if (!normalized) return [];
  const matches = [];
  for (const item of ingredients) {
    const score = rank(item, normalized, includeSummary);
    if (score >= 0) matches.push({ item, score });
  }
  return matches.sort((a, b) => a.score - b.score).map(({ item }) => item);
}
