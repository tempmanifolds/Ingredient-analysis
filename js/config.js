// 页面、搜索和校验共用同一份分类元数据和排序规则。
export function resolveRoute(hash, byId) {
  let route;
  try {
    route = decodeURIComponent(hash.replace(/^#/, '')) || 'overview';
  } catch {
    route = 'overview';
  }
  if (!route.startsWith('ingredient/')) return { target: route };
  const item = byId.get(route.slice('ingredient/'.length));
  return item ? { item, target: item.targetSection } : { target: 'overview' };
}

export function orderedCategories(metadata) {
  return Object.entries(metadata)
    .map(([id, values]) => ({ id, ...values }))
    .sort((a, b) => a.order - b.order);
}

export function sortIngredients(ingredients, metadata) {
  return [...ingredients].sort((a, b) =>
    metadata[a.targetSection].order - metadata[b.targetSection].order
    || a.nameZh.localeCompare(b.nameZh, 'zh-CN'));
}

export const evidenceLabels = {
  efficacy: { strong: '功效证据较强', moderate: '功效 · 人体研究', limited: '功效证据有限', insufficient: '功效证据不足' },
  regulation: { strong: '法规与监管', moderate: '法规与监管', limited: '监管资料有限' },
  safety: { strong: '使用指导', moderate: '安全评估', limited: '安全资料有限' },
  function: { limited: '配方用途', insufficient: '原料资料' },
  background: { insufficient: '缺少单项证据' },
};

export const jurisdictionLabels = { EU: '欧盟', US: '美国', CN: '中国', 'US-NY': '美国纽约州' };

export const sourceGroups = {
  'regulation': '法规原文',
  'guidance': '指引与监管资料',
  'assessment': '科学与专家评估',
  'human-observational': '人体与观察研究',
  'experimental': '实验与比较研究',
  'review': '文献综述',
  'database': '参考数据库',
  'industry-media': '行业与媒体'
};

export const sourceLabels = {
  regulation: '法规',
  'regulatory-guidance': '监管指引',
  'scientific-opinion': '科学意见',
  'clinical-guidance': '专业指导',
  'consumer-guidance': '公众指引',
  'regulatory-record': '监管记录',
  'regulatory-review': '监管审评',
  'randomized-trial': '随机试验',
  'clinical-trial': '人体研究',
  'systematic-review': '系统综述',
  'human-experimental-study': '人体实验',
  'open-label-combination-study': '开放复配研究',
  'optical-study': '光学研究',
  'comparative-study': '比较研究',
  'preclinical-study': '临床前研究',
  'expert-review': '专家评估',
  'regulatory-database': '监管数据库',
  'reference-database': '资料库',
  review: '综述',
  'pilot-study': '先导研究',
  'observational-study': '观察研究',
  'technical-data': '行业技术资料',
  'case-report': '病例报告',
  'institutional-report': '媒体报道',
  patent: '专利申请',
};

export const safetyFields = {
  irritationPotential: '刺激与耐受',
  sensitization: '致敏提示',
  specialPopulations: '特殊人群',
};

export function referencedSources(data, overviewIds) {
  const ids = new Set(overviewIds);
  function add(list = []) {
    for (const id of list) ids.add(id);
  }
  for (const item of data.ingredients) {
    add(item.evidence.sourceIds);
    for (const rule of item.regulations) add(rule.sourceIds);
    for (const field of Object.keys(safetyFields)) add(item.safetyProfile.sourceIds?.[field]);
  }
  for (const guide of Object.values(data.categoryGuides).flat()) add(guide.sourceIds);
  return ids;
}
