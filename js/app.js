import { orderedCategories, referencedSources, resolveRoute } from './config.js';
import { filterIngredients, filterTable, isGenericTerm, prepareIngredients } from './search.js';
import { matchIngredients } from './matcher.js';
import { appendSearchResults, renderAllTable, renderBatch, renderCategory, renderDetails, renderNavigation, renderOverviewLinks } from './render.js';

function bindNavigation(data, items, sources, search) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const rendered = new Set(['overview', 'batch']);
  const batchLink = document.getElementById('batchLink');
  const back = document.getElementById('backToBatch');
  const batchList = document.getElementById('batchList');
  const toolbar = document.getElementById('toolbar');
  const updateOffset = () => {
    const sticky = getComputedStyle(toolbar).position === 'sticky';
    document.documentElement.style.scrollPaddingTop = (sticky ? toolbar.offsetHeight + 12 : 12) + 'px';
  };
  new ResizeObserver(updateOffset).observe(toolbar);
  history.scrollRestoration = 'manual';
  back.addEventListener('click', () => history.back());

  function ensureTab(section) {
    if (rendered.has(section.id)) return;
    if (section.id === 'all') bindTable(items, data.categoryMetadata, sources);
    else renderCategory(section, items, data, sources);
    rendered.add(section.id);
  }

  function setActiveTab(id) {
    const section = document.getElementById(id);
    if (!section?.classList.contains('section')) return false;
    ensureTab(section);
    document.querySelector('.section.active')?.classList.remove('active');
    section.classList.add('active');
    for (const link of toolbar.querySelectorAll('a[data-tab]')) {
      const current = link.dataset.tab === id;
      link.classList.toggle('active', current);
      if (current) {
        link.setAttribute('aria-current', 'page');
        const nav = link.parentElement;
        if (nav.id === 'nav' && (link.offsetLeft < nav.scrollLeft || link.offsetLeft + link.offsetWidth > nav.scrollLeft + nav.clientWidth)) {
          nav.scrollLeft = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
        }
      } else link.removeAttribute('aria-current');
    }
    return true;
  }

  function toggleAccordion(header, forceOpen) {
    const article = header.closest('.accordion-item');
    const body = article.querySelector('.accordion-body');
    const open = forceOpen ?? body.hidden;
    if (open && !body.hasChildNodes()) renderDetails(body, byId.get(article.dataset.ingredientId), sources);
    article.classList.toggle('open', open);
    header.setAttribute('aria-expanded', String(open));
    body.hidden = !open;
  }

  function navigate(state, fromClick = false) {
    const { item, target } = resolveRoute(location.hash, byId);
    search.restore(state?.search);
    if (!setActiveTab(target)) setActiveTab('overview');
    batchLink.hidden = Boolean(item && state?.fromBatch && batchList.childElementCount);
    back.hidden = !batchLink.hidden;
    updateOffset();
    let article;
    if (item) {
      article = document.getElementById('ingredient-' + item.id);
      const header = article.querySelector('.accordion-header');
      toggleAccordion(header, true);
      if (fromClick) header.focus({ preventScroll: true });
    }
    const behavior = fromClick && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant';
    if (state?.y !== undefined) {
      window.scrollTo({ top: state.y, behavior: 'instant' });
      if (state.batchIndex !== undefined) batchList.querySelectorAll('a')[state.batchIndex]?.focus();
    } else if (article) {
      article.scrollIntoView({ behavior, block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior });
      if (fromClick && target === 'batch') document.getElementById('batchInput').focus({ preventScroll: true });
    }
  }

  document.addEventListener('click', (event) => {
    const header = event.target.closest('.accordion-header');
    if (header) return toggleAccordion(header);
    const link = event.target.closest('a[data-ingredient-id], a[data-tab]');
    if (!link || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    const previous = { fromBatch: history.state?.fromBatch, y: window.scrollY, search: search.snapshot() };
    const fromBatch = batchList.contains(link);
    if (fromBatch) previous.batchIndex = [...batchList.querySelectorAll('a')].indexOf(link);
    if ((location.hash || '#overview') !== link.hash || previous.search) {
      // 保存视图位置。粘贴的成分表只留在 DOM 中，不写入地址栏或历史记录。
      history.replaceState(previous, '');
      history.pushState({ fromBatch }, '', link.hash);
    }
    navigate({ fromBatch }, true);
  });

  // 打印样式会显示所有分类和总表，打印前补齐未访问的标签页。
  window.addEventListener('beforeprint', () => document.querySelectorAll('.section').forEach(ensureTab));
  window.addEventListener('popstate', (event) => navigate(event.state));
  navigate();
}

function bindSearch(items, sources) {
  const input = document.getElementById('searchInput');
  const includeSummary = document.getElementById('searchSummary');
  const clear = document.getElementById('clearSearch');
  const sections = document.getElementById('sections');
  const list = document.getElementById('searchResultList');
  const count = document.getElementById('searchCount');
  const more = document.getElementById('showAllResults');
  const limit = 30;
  let composing = false;
  let timer;
  let matches = [];
  let shown = 0;
  let previousScroll = 0;

  function search({ restoring = false, expanded = false } = {}) {
    const query = input.value.trim();
    const wasSearching = sections.hidden;
    if (!restoring && !wasSearching && query) previousScroll = window.scrollY;
    sections.hidden = Boolean(query);
    clear.hidden = !input.value;
    list.replaceChildren();
    more.hidden = true;
    matches = [];
    if (!query) {
      count.textContent = '';
      if (wasSearching && !restoring) window.scrollTo(0, previousScroll);
      return;
    }
    matches = filterIngredients(items, query, { includeSummary: includeSummary.checked });
    const broad = matches.length > 1 && isGenericTerm(query);
    if (broad) count.textContent = `“${query}”匹配 ${matches.length} 条记录。补全英文名称可缩小范围。`;
    else count.textContent = matches.length ? `找到 ${matches.length} 条记录` : '未找到匹配的成分，请尝试其他关键词。';
    shown = expanded ? matches.length : broad ? 0 : Math.min(matches.length, limit);
    appendSearchResults(list, matches.slice(0, shown), sources, query);
    if (matches.length > shown) {
      more.textContent = `展开全部 ${matches.length} 条结果`;
      more.hidden = false;
    }
    if (!restoring) window.scrollTo(0, Math.min(window.scrollY, document.querySelector('.header').offsetHeight));
  }

  function schedule(event) {
    clearTimeout(timer);
    if (composing || event?.isComposing) return;
    clear.hidden = !input.value;
    if (!input.value.trim()) search();
    else timer = setTimeout(search, 100);
  }

  more.addEventListener('click', () => {
    appendSearchResults(list, matches.slice(shown), sources, input.value);
    more.hidden = true;
    list.children[shown]?.querySelector('a.ingredient-action')?.focus({ preventScroll: true });
  });
  function clearQuery() {
    clearTimeout(timer);
    input.value = '';
    search();
    input.focus({ preventScroll: true });
  }
  clear.addEventListener('click', clearQuery);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !composing && !event.isComposing) clearQuery();
  });
  input.addEventListener('compositionstart', () => {
    composing = true;
    clearTimeout(timer);
  });
  input.addEventListener('compositionend', () => {
    composing = false;
    schedule();
  });
  input.addEventListener('input', schedule);
  includeSummary.addEventListener('change', schedule);
  input.disabled = false;
  return {
    snapshot() {
      if (!sections.hidden) return null;
      return { query: input.value, summary: includeSummary.checked, expanded: more.hidden, previousScroll };
    },
    restore(saved) {
      clearTimeout(timer);
      composing = false;
      input.value = saved?.query || '';
      if (saved) {
        includeSummary.checked = saved.summary;
        previousScroll = saved.previousScroll;
      }
      search({ restoring: true, expanded: saved?.expanded });
    },
  };
}

function bindTable(items, metadata, sources) {
  const category = document.getElementById('filterCategory');
  const level = document.getElementById('filterLevel');
  const regulation = document.getElementById('filterRegulation');
  const count = document.getElementById('filterCount');
  const filters = [category, level, regulation];
  for (const entry of orderedCategories(metadata)) category.add(new Option(entry.label, entry.id));
  function update() {
    const rows = filterTable(items, { category: category.value, level: level.value, regulation: regulation.value });
    count.textContent = rows.length ? `显示 ${rows.length} 条记录` : '没有符合条件的记录，请调整筛选条件。';
    renderAllTable(rows, metadata, sources);
    document.querySelector('.all-table-card').hidden = !rows.length;
  }
  for (const filter of filters) filter.addEventListener('change', update);
  document.getElementById('resetFilters').addEventListener('click', () => {
    for (const filter of filters) filter.value = '';
    update();
  });
  update();
}

function bindBatch(items) {
  const input = document.getElementById('batchInput');
  const count = document.getElementById('batchCount');
  const results = document.getElementById('batchResults');
  function resetResults() {
    count.textContent = '';
    results.hidden = true;
    document.getElementById('batchList').replaceChildren();
  }
  input.addEventListener('input', resetResults);
  document.getElementById('clearBatch').addEventListener('click', () => {
    input.value = '';
    resetResults();
    input.focus();
  });
  document.getElementById('matchBatch').addEventListener('click', () => {
    resetResults();
    if (input.value.length > 20000) {
      count.textContent = '文本超过 2 万字符，请分段粘贴。';
      return;
    }
    const rows = matchIngredients(input.value, items);
    if (!rows.length) {
      count.textContent = '请先粘贴成分名称。';
      input.focus();
    } else if (rows.length > 500) {
      count.textContent = '一次可匹配 500 项，请分段粘贴。';
    } else {
      renderBatch(rows);
      count.focus({ preventScroll: true });
      count.scrollIntoView({ block: 'start' });
    }
  });
}

async function init() {
  const [ingredientsResponse, sourcesResponse] = await Promise.all([
    fetch(document.getElementById('ingredientsData').href),
    fetch(document.getElementById('sourcesData').href),
  ]);
  if (!ingredientsResponse.ok || !sourcesResponse.ok) throw new Error('HTTP data load failed');
  const [data, sourceData] = await Promise.all([ingredientsResponse.json(), sourcesResponse.json()]);
  const sources = new Map(sourceData.sources.map((source) => [source.id, source]));
  const items = prepareIngredients(data.ingredients, data.categoryMetadata);
  const categories = orderedCategories(data.categoryMetadata);
  renderNavigation(categories);
  const overviewIds = renderOverviewLinks(sources);
  const used = referencedSources(data, overviewIds);
  document.getElementById('overviewIngredientCount').textContent = items.length;
  document.getElementById('overviewCategoryCount').textContent = categories.length;
  document.getElementById('overviewEvidenceCount').textContent = items.filter((i) => i.evidence.sourceIds.length).length;
  document.getElementById('overviewSourceCount').textContent = used.size;
  document.getElementById('overviewUpdatedAt').textContent = data.updatedAt;
  document.getElementById('allCount').textContent = items.length;
  bindBatch(items);
  const search = bindSearch(items, sources);
  bindNavigation(data, items, sources, search);
}

init().catch((error) => {
  document.getElementById('toolbar').hidden = true;
  document.getElementById('siteContent').hidden = true;
  document.getElementById('loadError').hidden = false;
  const retry = document.getElementById('retryLoad');
  retry.addEventListener('click', () => location.reload());
  retry.focus();
  console.error(error);
});
