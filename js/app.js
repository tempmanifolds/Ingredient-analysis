import { orderedCategories, referencedSources, resolveRoute } from './config.js';
import { filterIngredients, isGenericTerm, prepareIngredients } from './search.js';
import { appendSearchResults, renderAllTable, renderCategory, renderDetails, renderNavigation, renderOverviewLinks } from './render.js';

function bindNavigation(data, items, sources) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const rendered = new Set(['overview']);

  function ensureTab(section) {
    if (rendered.has(section.id)) return;
    if (section.id === 'all') renderAllTable(items, data.categoryMetadata, sources);
    else renderCategory(section, items, data, sources);
    rendered.add(section.id);
  }

  function setActiveTab(id) {
    const section = document.getElementById(id);
    if (!section?.classList.contains('section')) return false;
    ensureTab(section);
    document.querySelector('.section.active')?.classList.remove('active');
    section.classList.add('active');
    for (const link of document.querySelectorAll('.nav a')) {
      const current = link.dataset.tab === id;
      link.classList.toggle('active', current);
      if (current) {
        link.setAttribute('aria-current', 'page');
        const nav = link.parentElement;
        if (link.offsetLeft < nav.scrollLeft || link.offsetLeft + link.offsetWidth > nav.scrollLeft + nav.clientWidth) {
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

  function navigate(hash, fromClick = false) {
    const { item, target } = resolveRoute(hash, byId);
    if (!setActiveTab(target)) setActiveTab('overview');
    if (item) {
      const article = document.getElementById('ingredient-' + item.id);
      const header = article.querySelector('.accordion-header');
      toggleAccordion(header, true);
      article.scrollIntoView({ behavior: fromClick ? 'smooth' : 'instant', block: 'start' });
      if (fromClick) header.focus({ preventScroll: true });
    } else if (fromClick) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function applyLocation() {
    navigate(location.hash);
  }

  document.addEventListener('click', (event) => {
    const header = event.target.closest('.accordion-header');
    if (header) return toggleAccordion(header);
    const link = event.target.closest('a[data-ingredient-id], a[data-tab]');
    if (!link || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if ((location.hash || '#overview') !== link.hash) history.pushState(null, '', link.hash);
    navigate(link.hash, true);
  });

  // 打印样式会显示所有分类和总表，打印前补齐未访问的标签页。
  window.addEventListener('beforeprint', () => document.querySelectorAll('.section').forEach(ensureTab));
  window.addEventListener('hashchange', applyLocation);
  applyLocation();
}

function bindSearch(items, sources) {
  const input = document.getElementById('searchInput');
  const includeSummary = document.getElementById('searchSummary');
  const results = document.getElementById('searchResults');
  const overview = document.getElementById('overviewContent');
  const list = document.getElementById('searchResultList');
  const count = document.getElementById('searchCount');
  const more = document.getElementById('showAllResults');
  const limit = 30;
  let composing = false;
  let timer;
  let matches = [];
  let shown = 0;

  function search() {
    const query = input.value.trim();
    results.hidden = !query;
    overview.hidden = Boolean(query);
    list.replaceChildren();
    more.hidden = true;
    matches = [];
    if (!query) return;
    matches = filterIngredients(items, query, { includeSummary: includeSummary.checked });
    const broad = matches.length > 1 && isGenericTerm(query);
    if (broad) count.textContent = `“${query}”匹配 ${matches.length} 条记录。补全英文名称可缩小范围。`;
    else count.textContent = matches.length ? `找到 ${matches.length} 条记录` : '未找到匹配的成分，请尝试其他关键词。';
    shown = broad ? 0 : Math.min(matches.length, limit);
    appendSearchResults(list, matches.slice(0, shown), sources, query);
    if (matches.length > shown) {
      more.textContent = `展开全部 ${matches.length} 条结果`;
      more.hidden = false;
    }
  }

  function schedule(event) {
    clearTimeout(timer);
    if (composing || event?.isComposing) return;
    if (!input.value.trim()) search();
    else timer = setTimeout(search, 100);
  }

  more.addEventListener('click', () => {
    appendSearchResults(list, matches.slice(shown), sources, input.value);
    more.hidden = true;
    list.children[shown]?.querySelector('a.ingredient-action')?.focus({ preventScroll: true });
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
  if (input.value) search();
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
  bindNavigation(data, items, sources);
  bindSearch(items, sources);
}

init().catch((error) => {
  document.getElementById('nav').hidden = true;
  document.getElementById('siteContent').hidden = true;
  document.getElementById('loadError').hidden = false;
  const retry = document.getElementById('retryLoad');
  retry.addEventListener('click', () => location.reload());
  retry.focus();
  console.error(error);
});
