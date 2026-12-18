import { evidenceLabels, jurisdictionLabels, safetyFields, sortIngredients, sourceGroups, sourceLabels } from './config.js';
import { normalizeName } from './search.js';
import { parseSourceUrl } from './source-url.js';

function element(tagName, className, text) {
  const node = document.createElement(tagName);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function evidenceBadge({ scope, level }) {
  const style = scope === 'efficacy' ? level : scope;
  return element('span', `evidence-chip evidence-${style}`, evidenceLabels[scope][level]);
}

function sourceLink(source, fullTitle = false) {
  if (!source) return element('span', '', '来源信息缺失');
  const label = fullTitle ? source.title : source.shortTitle || source.publisher;
  const group = sourceGroups[source.type];
  const detail = sourceLabels[source.subtype];
  const kind = source.type === source.subtype ? group : group + ' · ' + detail;
  const caption = kind + ' · ' + label + '（核对 ' + source.checkedAt + '）';
  const url = parseSourceUrl(source.url);
  if (!url) return element('span', '', caption + '（链接无效）');
  const link = element('a', '', caption);
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = `${source.publisher} · ${source.title}`;
  return link;
}

function appendSourceLinks(container, ids, sources) {
  const links = element('span', 'source-links');
  for (const id of new Set(ids)) links.append(sourceLink(sources.get(id)));
  if (links.childElementCount) container.append(links);
}

export function renderOverviewLinks(sources) {
  const ids = [];
  for (const mount of document.querySelectorAll('[data-source-ids]')) {
    const group = mount.dataset.sourceIds.trim().split(/\s+/);
    appendSourceLinks(mount, group, sources);
    ids.push(...group);
  }
  return ids;
}

function tabLink(id, className, title) {
  const link = element('a', className, title);
  link.href = '#' + id;
  link.dataset.tab = id;
  return link;
}

export function renderNavigation(categories) {
  const allLink = document.querySelector('#nav [data-tab="all"]');
  const quickNav = document.getElementById('quickNav');
  const all = document.getElementById('all');
  for (const { id, icon, label, quickTitle, examples } of categories) {
    allLink.before(tabLink(id, '', `${icon} ${label}`));
    const card = tabLink(id, 'quick-nav-card');
    card.append(element('div', 'emoji', icon), element('div', 'title', quickTitle), element('div', 'desc', examples));
    quickNav.append(card);
    const section = element('section', 'section');
    section.id = id;
    all.before(section);
  }
}

function accordionHeader(item, category) {
  const suffix = category === item.targetSection ? item.id : `${item.id}-${category}`;
  const article = element('article', 'accordion-item');
  article.dataset.ingredientId = item.id;
  article.id = `ingredient-${suffix}`;
  const header = element('button', 'accordion-header');
  header.type = 'button';
  header.id = `ingredient-toggle-${suffix}`;
  header.setAttribute('aria-expanded', 'false');
  header.setAttribute('aria-controls', `ingredient-panel-${suffix}`);
  const title = element('span', 'accordion-title', item.nameZh);
  title.append(evidenceBadge(item.evidence));
  const arrow = element('span', 'arrow', '▼');
  arrow.setAttribute('aria-hidden', 'true');
  header.append(title, arrow);
  const body = element('div', 'accordion-body');
  body.id = `ingredient-panel-${suffix}`;
  body.setAttribute('role', 'region');
  body.setAttribute('aria-labelledby', header.id);
  body.hidden = true;
  article.append(header, body);
  return article;
}

export function renderCategory(section, items, data, sources) {
  const id = section.id;
  const { icon, title, description } = data.categoryMetadata[id];
  const accordion = element('div', 'accordion');
  accordion.dataset.categoryIngredients = id;
  for (const item of items) {
    if (item.categories.includes(id)) accordion.append(accordionHeader(item, id));
  }
  section.append(element('h2', 'section-title', `${icon} ${title}`),
    element('p', 'section-description', description), accordion);
  const guides = data.categoryGuides[id];
  if (!guides?.length) return;
  const container = element('div', 'section-guides');
  for (const guide of guides) {
    const card = element('aside', 'card info-box');
    card.append(element('h3', '', guide.title));
    for (const paragraph of guide.paragraphs) card.append(element('p', '', paragraph));
    appendSourceLinks(card, guide.sourceIds, sources);
    container.append(card);
  }
  section.append(container);
}

function appendIdentity(container, item, query = '') {
  if (item.inci) {
    container.append(element('p', 'ingredient-inci', 'INCI · ' + item.inci));
  }
  if (item.aliases.length) {
    container.append(element('p', 'ingredient-aliases', '别名与检索词 · ' + item.aliases.join('、')));
  }
  if (item.substances) {
    const list = element('dl', 'substance-list');
    const term = normalizeName(query);
    for (const { nameZh, inci, aliases } of item.substances) {
      const line = element('div', 'detail-row');
      const title = element('dt', '', nameZh);
      if (term && [nameZh, inci, ...aliases].some((name) => name && normalizeName(name) === term)) {
        title.append(element('span', 'matched-name', '匹配'));
      }
      line.append(title);
      if (inci) line.append(element('dd', 'substance-inci', 'INCI · ' + inci));
      if (aliases.length) line.append(element('dd', 'substance-alias', '别名 · ' + aliases.join('、')));
      list.append(line);
    }
    container.append(element('strong', '', '成分对照'), list);
  }
  const meta = element('p', 'ingredient-meta');
  const checked = element('time', '', '条目核对 ' + item.updatedAt);
  checked.dateTime = item.updatedAt;
  meta.append(checked);
  for (const rule of item.regulations) {
    meta.append(element('span', 'jurisdiction', jurisdictionLabels[rule.jurisdiction] + '法规'));
  }
  container.append(meta);
}

// 每行只标自己的引文编号，同一篇原文在卡内只生成一个外链。
export function renderDetails(body, item, sources) {
  appendIdentity(body, item);
  const summary = element('p', 'ingredient-summary');
  summary.append(element('span', 'tag tag-mech', '说明'), ' ' + item.summary);
  const functions = element('p', 'ingredient-functions');
  functions.append(element('span', 'tag tag-use', '配方用途'), ' ' + item.functions.join(' · '));
  const list = element('dl', 'safety-profile');
  const refs = new Map();
  function row(label, value, ids = []) {
    const line = element('div', 'detail-row');
    const dd = element('dd', '', value);
    for (const id of new Set(ids)) {
      if (!refs.has(id)) refs.set(id, refs.size + 1);
      const mark = element('sup', 'reference-index', `[${refs.get(id)}]`);
      mark.title = sources.get(id)?.title || '';
      dd.append(mark);
    }
    line.append(element('dt', '', label), dd);
    list.append(line);
  }
  const profile = item.safetyProfile;
  function safetyRow(key) {
    const value = profile[key];
    const text = Array.isArray(value) ? value.join(' ') : value;
    row(safetyFields[key], text || '本站暂无针对该项的资料。', text ? profile.sourceIds?.[key] : []);
  }
  safetyRow('irritationPotential');
  safetyRow('sensitization');
  if (!item.regulations.length) row('法规状态', '本站未记录单项限用结论，具体要求须按法域和用途核对。');
  for (const rule of item.regulations) {
    const text = [rule.summary, rule.limit, rule.conditions].filter(Boolean).join(' ');
    row('法规 · ' + jurisdictionLabels[rule.jurisdiction], text + '（核对 ' + rule.checkedAt + '）', rule.sourceIds);
  }
  row('证据说明', item.evidence.summary, item.evidence.sourceIds);
  safetyRow('specialPopulations');
  body.append(summary, functions, list);
  if (item.cautions.length) {
    const notes = element('div', 'ingredient-cautions');
    const ul = element('ul');
    for (const text of item.cautions) ul.append(element('li', '', text));
    notes.append(element('strong', '', '补充注意'), ul);
    body.append(notes);
  }
  if (refs.size) {
    const ol = element('ol', 'ingredient-references');
    for (const id of refs.keys()) {
      const li = element('li');
      li.append(sourceLink(sources.get(id), true));
      ol.append(li);
    }
    body.append(element('strong', '', '参考来源'), ol);
  }
}

function ingredientLink(item, label, className) {
  const link = element('a', className, label);
  link.href = `#ingredient/${encodeURIComponent(item.id)}`;
  link.dataset.ingredientId = item.id;
  return link;
}

function appendEvidence(container, item, sources) {
  const meta = element('div', 'evidence-meta');
  meta.append(element('span', 'evidence-summary', item.evidence.summary));
  appendSourceLinks(meta, item.evidence.sourceIds, sources);
  container.append(meta);
}

export function appendSearchResults(container, results, sources, query) {
  const fragment = document.createDocumentFragment();
  for (const item of results) {
    const card = element('article', 'card search-result-card');
    const title = element('h3', '', item.nameZh + ' ');
    title.append(evidenceBadge(item.evidence));
    card.append(title);
    appendIdentity(card, item, query);
    card.append(element('p', 'ingredient-summary', item.summary));
    appendEvidence(card, item, sources);
    card.append(ingredientLink(item, '查看详情 →', 'ingredient-action'));
    fragment.append(card);
  }
  container.append(fragment);
}

export function renderAllTable(ingredients, metadata, sources) {
  const fragment = document.createDocumentFragment();
  for (const item of sortIngredients(ingredients, metadata)) {
    const row = element('tr');
    const name = element('td');
    name.append(ingredientLink(item, item.nameZh, 'ingredient-link'));
    const categories = item.categories.map((id) => metadata[id].label).join(' · ');
    const evidence = element('td', 'evidence-cell');
    evidence.append(evidenceBadge(item.evidence));
    const summary = element('td', 'summary-cell', item.summary);
    appendEvidence(summary, item, sources);
    row.append(name, element('td', '', categories), evidence, summary);
    fragment.append(row);
  }
  document.getElementById('allTableBody').replaceChildren(fragment);
}

export function renderBatch(rows) {
  const fragment = document.createDocumentFragment();
  const labels = { exact: '精确匹配', candidate: '待确认', unknown: '未匹配' };
  const counts = { exact: 0, candidate: 0, unknown: 0 };
  for (const { name, kind, matches } of rows) {
    counts[kind]++;
    const row = element('li', 'batch-row');
    const title = element('div', 'batch-name');
    const label = element('strong');
    if (kind === 'exact') {
      const link = ingredientLink(matches[0], name, 'ingredient-link');
      link.setAttribute('aria-label', `${name}，查看${matches[0].nameZh}详情`);
      label.append(link);
    } else label.textContent = name;
    title.append(label, element('span', 'match-' + kind, labels[kind]));
    const detail = element('div', 'batch-detail');
    if (kind === 'exact') {
      const [item] = matches;
      if (name !== item.nameZh) detail.append(element('strong', '', item.nameZh));
      detail.append(element('p', '', item.functions.join(' · ')));
      if (item.regulations.length) {
        const regions = item.regulations.map((rule) => jurisdictionLabels[rule.jurisdiction]);
        detail.append(element('p', 'batch-regulation', '条目含法规记录 · ' + regions.join('、')));
      }
    } else if (kind === 'candidate') {
      detail.append('核对候选名称');
      for (const item of matches) {
        detail.append(ingredientLink(item, item.nameZh, 'ingredient-link'));
      }
    } else {
      detail.append('库中未找到对应名称，请核对拼写或别名。');
    }
    row.append(title, detail);
    fragment.append(row);
  }
  document.getElementById('batchList').replaceChildren(fragment);
  document.getElementById('batchCount').textContent =
    `共 ${rows.length} 项 · 精确匹配 ${counts.exact} · 待确认 ${counts.candidate} · 未匹配 ${counts.unknown}`;
  document.getElementById('batchResults').hidden = false;
}
