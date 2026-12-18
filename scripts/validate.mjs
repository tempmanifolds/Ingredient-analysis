import fs from 'node:fs';
import { validateSchemas } from './schema.mjs';
import path from 'node:path';
import { pinyinInitialsById } from '../js/pinyin.js';
import { evidenceLabels, jurisdictionLabels, orderedCategories, referencedSources, safetyFields, sortIngredients, sourceGroups, sourceLabels } from '../js/config.js';
import { filterIngredients, isGenericTerm, normalizeName, prepareIngredients } from '../js/search.js';
import { parseSourceUrl } from '../js/source-url.js';
import { backgroundIds, functions } from './vocabulary.mjs';

const root = process.cwd();
const failures = [];
const requiredFiles = [
  'index.html', 'about.html', '404.html', 'robots.txt', '.nojekyll',
  'css/main.css', 'js/app.js', 'js/config.js', 'js/render.js', 'js/search.js', 'js/pinyin.js',
  'js/matcher.js', 'js/source-url.js',
  'data/ingredients.json', 'data/sources.json', 'scripts/generate-pinyin.mjs',
  'legacy/护肤品成分研究报告.html', '.github/workflows/pages.yml', '.githooks/pre-commit',
];

function fail(message) {
  failures.push(message);
}

for (const relativePath of requiredFiles) {
  if (!fs.existsSync(path.join(root, relativePath))) fail(`缺少文件：${relativePath}`);
}

const dataPath = path.join(root, 'data', 'ingredients.json');
const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const ingredients = data.ingredients;
const sourceData = JSON.parse(fs.readFileSync(path.join(root, 'data', 'sources.json'), 'utf8'));
const schemaErrors = validateSchemas(data, sourceData);
if (schemaErrors.length) {
  console.error(schemaErrors.join('\n'));
  process.exit(1);
}
const sourceById = new Map(sourceData.sources.map((source) => [source.id, source]));
const sourceIds = new Set(sourceById.keys());
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Singapore' }).format(new Date());
const warnings = [];
const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
const strings = (list) => Array.isArray(list) && list.every(hasText);
const unique = (values) => new Set(values).size === values.length;
const validDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))
  && new Date(date).toISOString().slice(0, 10) === date;

if (!validDate(data.updatedAt) || !validDate(sourceData.updatedAt)) fail('数据文件 updatedAt 无效。');
if (sourceIds.size !== sourceData.sources.length) fail('来源 id 重复。');
for (const source of sourceData.sources) {
  if (!hasText(source.id) || !hasText(source.title)) fail('来源缺少 id 或标题。');
  if (!Object.hasOwn(sourceGroups, source.type) || !Object.hasOwn(sourceLabels, source.subtype)) fail(source.id + ' 来源类型缺少页面标签。');
  const url = parseSourceUrl(source.url);
  if (!url) fail(`${source.id} 链接须为不含用户凭据的有效 HTTPS 地址。`);
  else if (url.hostname === 'pubmed.ncbi.nlm.nih.gov' && !/^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/[1-9]\d*\/$/.test(source.url)) fail(source.id + ' PubMed 地址必须包含有效的 PMID。');
  if (!validDate(source.checkedAt)) fail(`${source.id} 的 checkedAt 无效。`);
}

function validateRefs(label, refs, { optional = false, overview = false } = {}) {
  if (!strings(refs) || !unique(refs) || (!optional && !refs.length)) {
    fail(`${label} 来源缺失、格式错误或重复。`);
    return;
  }
  for (const id of refs) {
    if (!sourceIds.has(id)) fail(`${label} 引用未定义来源 ${id}`);
    if (!overview && backgroundIds.has(id)) fail(`${label} 不得将通用目录 ${id} 作为单项依据。`);
  }
}

function checkRegulation(id, reg) {
  if (typeof reg !== 'object' || !hasText(reg.summary) || !hasText(reg.jurisdiction) || !hasText(reg.status) || !validDate(reg.checkedAt)) {
    fail(`${id} 法规缺少适用法域、状态、说明或有效核对日期。`);
    return;
  }
  validateRefs(id + ' 法规', reg.sourceIds);
  if (!Object.hasOwn(jurisdictionLabels, reg.jurisdiction)) fail(id + ' 法域缺少展示标签。');
  for (const ref of reg.sourceIds) {
    const source = sourceById.get(ref);
    if (source?.jurisdiction !== reg.jurisdiction || !['regulation', 'regulatory-guidance', 'regulatory-record', 'regulatory-review'].includes(source?.subtype)) {
      fail(id + ' ' + reg.jurisdiction + ' 法规来源不符 ' + ref);
    }
  }
  const text = [reg.summary, reg.limit, reg.conditions].join(' ');
  if (reg.effectiveDate && reg.transitionEnd && reg.effectiveDate > reg.transitionEnd) fail(id + ' 法规起止日期颠倒。');
  const dates = new Set([reg.effectiveDate, reg.transitionEnd, reg.reviewOn].filter(Boolean));
  for (const date of dates) {
    if (!text.includes(date)) fail(id + ' 法规节点未在正文说明 ' + date);
  }
  for (const [date] of text.matchAll(/\d{4}-\d{2}-\d{2}/g)) {
    if (date > reg.checkedAt && !dates.has(date)) fail(id + ' 缺少结构化日期 ' + date);
  }
  const pending = [...dates].filter((date) => date > reg.checkedAt).sort();
  if (pending[0] !== reg.reviewOn) fail(id + ' reviewOn 须对应下一次复核日期。');
  for (const date of pending) {
    if (!validDate(date)) fail(`${id} 无效的法规期限 ${date}`);
    const days = (Date.parse(date) - Date.parse(today)) / 86400000;
    if (days <= 183) warnings.push(`${id} 法规期限 ${date} ${days <= 0 ? '已到，请复核表述' : '将在半年内到达'}。`);
  }
}

function checkEvidence(id, evidence) {
  const { scope, level, summary, sourceIds: refs } = evidence || {};
  if (!Object.hasOwn(evidenceLabels, scope) || !Object.hasOwn(evidenceLabels[scope], level) || !hasText(summary)) {
    fail(`${id} 证据范围、等级或说明有误。`);
  }
  validateRefs(id + ' 结论', refs, { optional: scope === 'background' });
  if (!strings(refs)) return;
  if (scope === 'background' && (refs.length || level !== 'insufficient')) fail(`${id} 背景条目不得标示为已有单项证据。`);
  const types = refs.map((ref) => sourceById.get(ref)?.subtype);
  if (scope === 'regulation' && !types.some((type) => /^regulat(ion|ory-(guidance|record|review))$/.test(type))) {
    fail(`${id} 监管结论缺少法规或监管资料。`);
  }
  if (scope === 'efficacy' && ['strong', 'moderate'].includes(level)
    && !types.some((type) => ['clinical-trial', 'randomized-trial', 'systematic-review', 'human-experimental-study'].includes(type))) {
    fail(`${id} 较高等级的功效结论缺少人体研究或系统综述。`);
  }
}

function checkSafety(item) {
  const { id, safetyProfile: profile } = item;
  if (!profile) return fail(`${id} 缺少安全资料。`);
  const map = profile.sourceIds ?? {};
  if (typeof map !== 'object' || Array.isArray(map) || Object.keys(map).some((k) => !Object.hasOwn(safetyFields, k))) {
    fail(`${id} 的安全引文映射无效。`);
  }
  for (const [key, name] of Object.entries(safetyFields)) {
    const value = profile[key];
    if (key === 'specialPopulations' ? !strings(value) : value !== null && !hasText(value)) {
      fail(`${id} 的${name}字段格式错误。`);
    }
    if (value?.length) validateRefs(id + ' ' + name, map[key]);
    else if (map[key] !== undefined) fail(`${id} 的${name}为空，不能挂载来源。`);
  }
  const content = [item.summary, item.cautions, ...item.regulations.flatMap((rule) => [rule.summary, rule.limit, rule.conditions])].join(' ');
  for (const [key, pattern] of [
    ['irritationPotential', /刺激潜力|刺激性取决于|引起刺激|出现刺激|刺痛|灼痛|刺激或干燥/],
    ['sensitization', /致敏|过敏|接触性皮炎/],
    ['specialPopulations', /备孕|孕期|孕妇|婴儿|儿童|哺乳/],
  ]) {
    if (pattern.test(content) && !profile[key]?.length) warnings.push(`${id} 正文提到${safetyFields[key]}，请核对结构化字段。`);
  }
}

const expectedReportSourceIds = [
  ...Array.from({ length: 15 }, (_, index) => `EU-${String(index + 1).padStart(2, '0')}`),
  ...Array.from({ length: 13 }, (_, index) => `US-${String(index + 1).padStart(2, '0')}`),
  ...Array.from({ length: 18 }, (_, index) => `P-${String(index + 1).padStart(2, '0')}`),
];
for (const reportId of expectedReportSourceIds) {
  const sourceId = sourceData.reportSourceMap?.[reportId];
  if (!sourceId) fail(`缺少审查报告来源映射：${reportId}`);
  else if (!sourceIds.has(sourceId)) fail(`${reportId} 映射到未定义来源：${sourceId}`);
}
for (const reportId of Object.keys(sourceData.reportSourceMap || {})) {
  if (!expectedReportSourceIds.includes(reportId)) fail(`存在未知审查报告来源编号：${reportId}`);
}

const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const categories = orderedCategories(data.categoryMetadata);
const allowedCategories = new Set(categories.map(({ id }) => id));
const htmlIds = new Set([...indexHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
if (!categories.length || !unique(categories.map(({ order }) => order))) fail('分类为空或顺序重复。');
for (const { id, icon, title, label, order, quickTitle, examples, description } of categories) {
  if (!/^[a-z]+$/.test(id) || htmlIds.has(id) || !Number.isInteger(order)
    || ![icon, title, label, quickTitle, examples, description].every(hasText)) fail(`分类配置无效 ${id}`);
}
if (!Array.isArray(ingredients) || !ingredients.length) throw new Error('缺少成分列表。');
if (ingredients.length !== data.expectedCount) fail('实际成分数与 expectedCount 不一致。');
if (data.schemaVersion !== 3) fail('成分库需要 schemaVersion 3。');

const editorial = /同\s*\d+\.\d+|页面承认|原页面|原说法|应写|应补|应改|应删除|删除[“"]|医生应|方向合理|建议(?:改|补|删|写)|若保留需|同一卡片内需/;
const ids = new Set();
const names = new Set();
const inciNames = new Set();

function checkIdentity(label, { nameZh, inci, aliases }) {
  if (inci !== null) {
    if (!hasText(inci) || isGenericTerm(inci) || inciNames.has(normalizeName(inci))) {
      fail(`${label} INCI 无效或重复，未确认时请用 null。`);
    } else inciNames.add(normalizeName(inci));
  }
  const terms = [nameZh, inci, ...(Array.isArray(aliases) ? aliases : [])].filter(hasText);
  if (!hasText(nameZh) || !strings(aliases) || !unique(terms.map(normalizeName))
    || aliases.some((v) => isGenericTerm(v) || /^\d{5}$/.test(normalizeName(v)))) {
    fail(`${label} 名称或别名重复、为空或只包含名称碎片。`);
  }
}

function checkSubstances({ id, inci, substances, aliases }) {
  if (substances === undefined) return;
  if (inci !== null || !Array.isArray(substances) || substances.length < 2) {
    fail(`${id} 合并卡应至少列出两个成员，卡片本身不填 INCI。`);
    return;
  }
  const terms = strings(aliases) ? [...aliases] : [];
  for (const [index, member] of substances.entries()) {
    const label = `${id} 第 ${index + 1} 个成员`;
    if (!member || typeof member !== 'object' || Object.keys(member).some((key) => !['nameZh', 'inci', 'aliases'].includes(key))) {
      fail(`${label} 仅用于名称对照，请单独核实该成员的证据与法规。`);
      continue;
    }
    checkIdentity(label, member);
    if (member.inci === null && !member.aliases?.length) fail(`${label} 缺少可对照的 INCI 或别名。`);
    if (strings(member.aliases)) terms.push(member.nameZh, member.inci, ...member.aliases);
  }
  if (!unique(terms.filter(hasText).map(normalizeName))) fail(`${id} 不同成员之间或与整卡别名混用了同一名称。`);
}

for (const item of ingredients) {
  const { id, nameZh, targetSection } = item;
  if (!/^[a-z]+-\d{3}$/.test(id) || ids.has(id)) fail(`不合法或重复的成分 ID ${id}`);
  ids.add(id);
  if (/[()]/.test(nameZh)) fail(id + ' 中文展示名应使用全角括号。');
  if (!hasText(nameZh) || names.has(nameZh)) fail(`${id} 中文名为空或重复。`);
  names.add(nameZh);
  checkIdentity(id, item);
  checkSubstances(item);
  if (!strings(item.categories) || !unique(item.categories) || !item.categories.includes(targetSection)
    || item.categories.some((c) => !allowedCategories.has(c))) fail(`${id} 分类无效、重复或主分类不在分类列表中。`);
  if (!strings(item.functions) || !item.functions.length || !unique(item.functions)
    || item.functions.some((v) => !functions.has(v))) fail(`${id} 配方用途不在受控词表或重复。`);
  if (!hasText(item.summary) || !strings(item.cautions)) fail(`${id} 说明或注意事项格式无效。`);
  if (editorial.test([item.summary, item.evidence?.summary, ...item.regulations.flatMap((rule) => [rule.summary, rule.limit, rule.conditions]), item.cautions].join(' '))) {
    fail(`${id} 含审校批注或编辑指令。`);
  }
  if ('legacyRisk' in item || 'pinyinInitials' in item) fail(`${id} 仍保留旧风险总分或手写拼音。`);
  if (!validDate(item.updatedAt) || item.updatedAt > data.updatedAt) fail(`${id} 条目更新日期无效或晚于成分库日期。`);
  checkEvidence(id, item.evidence);
  if (item.evidence?.scope === 'regulation' && !item.regulations.length) fail(`${id} 监管结论缺少结构化法规记录。`);
  if (!unique(item.regulations.map((rule) => rule.jurisdiction))) fail(id + ' 法域重复。');
  for (const rule of item.regulations) checkRegulation(id, rule);
  checkSafety(item);
}

if (Object.keys(pinyinInitialsById).length !== ingredients.length) fail('构建期拼音索引数量与成分数量不一致。');
for (const id of ids) {
  if (!pinyinInitialsById[id]?.trim()) fail(`${id} 缺少构建期拼音索引。`);
}
for (const [id, guides] of Object.entries(data.categoryGuides)) {
  if (!allowedCategories.has(id)) fail(`指南所属分类不存在 ${id}`);
  for (const guide of guides) {
    if (!hasText(guide.title) || !strings(guide.paragraphs) || !guide.paragraphs.length) fail(`${id} 指南标题或正文无效。`);
    validateRefs(guide.title, guide.sourceIds);
  }
}

const overviewIds = [...indexHtml.matchAll(/data-source-ids="([^"]*)"/g)].flatMap((m) => m[1].trim().split(/\s+/));
validateRefs('首页', [...new Set(overviewIds)], { overview: true });
if ([...backgroundIds].some((id) => !overviewIds.includes(id))) fail('首页背景资料缺少通用目录。');
const historical = new Set(Object.values(sourceData.reportSourceMap));
const categoryCounts = {};
if (!failures.length) {
  const used = referencedSources(data, overviewIds);
  for (const id of sourceIds) {
    if (!used.has(id) && !historical.has(id)) fail(`孤立来源 ${id}`);
  }
  console.log(`页面引用 ${used.size} 条来源，另有 ${sourceIds.size - used.size} 条仅用于历史报告。`);
  const prepared = prepareIngredients(ingredients, data.categoryMetadata);
  const search = (q, options) => filterIngredients(prepared, q, options).map((item) => item.id);
  for (const { id, label } of categories) {
    const members = ingredients.filter((item) => item.categories.includes(id));
    categoryCounts[id] = members.length;
    const found = new Set(search(label));
    if (!members.length || members.some((item) => !found.has(item.id))) fail(`分类 ${id} 为空或无法完整检索。`);
  }
  if (Object.values(categoryCounts).reduce((n, x) => n + x, 0) !== ingredients.reduce((n, x) => n + x.categories.length, 0)) {
    fail('分类展示数与条目标签总数不符。');
  }
  for (const item of ingredients) {
    for (const { nameZh, inci, aliases } of [item, ...(item.substances ?? [])]) {
      for (const query of [nameZh, inci, ...aliases].filter(Boolean)) {
        if (!search(query).includes(item.id)) fail(`${item.id} 无法按名称检索 ${query}`);
      }
    }
  }
  for (const [query, id] of [['yxa', 'whitening-001'], ['tmzs', 'moisture-001'], ['yhx', 'safety-002'],
    ['jejjgyw', 'cleanse-007'], ['VC', 'whitening-002'], ['sodium lauryl sulfate', 'cleanse-001'],
    ['ferulic acid', 'whitening-007'], ['Bifida Ferment Filtrate', 'repair-006'], ['Yeast Extract', 'antiaging-004'],
    ['CI77891', 'safety-002'], ['CI77491', 'base-050'], ['Zinc Oxide', 'safety-002'], ['MCI', 'safety-005'],
    ['Coco Glucoside', 'cleanse-005'], ['α熊果苷', 'whitening-003'], ['Alpha Arbutin', 'whitening-003'],
    ['Sodium Cocoyl Glycinate', 'cleanse-006'], ['Coal Tar', 'cleanse-013'], ['Potassium Sorbate', 'cleanse-014'],
    ['D4', 'cleanse-007'], ['hsjejjgyw', 'cleanse-007'], ['Iron Oxides', 'base-050'], ['Clobetasol', 'safety-003']]) {
    if (search(query)[0] !== id) fail(`${query} 的第一条结果应为 ${id}`);
  }
  for (const [query, wrongId] of [['二裂酵母', 'antiaging-004'], ['Bifida', 'antiaging-004'], ['卵磷脂', 'base-021'],
    ['光甘草定', 'whitening-009'], ['黄芩苷', 'repair-008'], ['奥克立林', 'sunscreen-003'], ['sodium', 'base-008']]) {
    if (search(query).includes(wrongId)) fail(`${query} 不应按名称命中 ${wrongId}`);
  }
  if (search('   ').length || search('EGF').includes('repair-004') || search('txc').includes('whitening-012')
    || search('vc').includes('cleanse-014') || search('vc').includes('base-003')) fail('空检索、短缩写或默认摘要隔离失效。');
  if (!search('防腐剂').includes('safety-008') || !search('EGF', { includeSummary: true }).includes('repair-004')) {
    fail('功能检索或可选说明检索失效。');
  }
  const sorted = sortIngredients(ingredients, data.categoryMetadata);
  const orders = sorted.map((item) => data.categoryMetadata[item.targetSection].order);
  if (orders.some((value, i) => i && value < orders[i - 1])) fail('总表未按主分类顺序排列。');
}

for (const htmlFile of ['index.html', 'about.html', '404.html']) {
  const html = fs.readFileSync(path.join(root, htmlFile), 'utf8');
  if (!html.includes('<link rel="icon"')) fail(`${htmlFile} 缺少站点图标。`);
  if (/\son(?:click|input|change|submit)=/i.test(html)) fail(`${htmlFile} 仍包含内联事件处理器。`);
  if (/(?:href|src)=["']\/(?!\/)/i.test(html)) fail(`${htmlFile} 含域名根路径资源，不兼容 GitHub Pages 项目子路径。`);
  for (const match of html.matchAll(/(?:href|src)=["']([^"'#?]+)["']/gi)) {
    const reference = match[1];
    if (/^(?:https?:|mailto:|tel:|data:)/i.test(reference)) continue;
    const resolved = path.resolve(root, path.dirname(htmlFile), reference);
    if (!fs.existsSync(resolved)) fail(`${htmlFile} 引用的文件不存在：${reference}`);
  }
}

if (/\sstyle=["']/i.test(indexHtml)) fail('首页不应使用内联样式。');
if (/href=["']https?:|data-category-ingredients=|class="accordion-item/.test(indexHtml)) fail('首页含硬编码外链、分类或成分详情。');
if (!htmlIds.has('quickNav') || !indexHtml.includes('id="overviewUpdatedAt">—')) fail('首页缺少动态分类或日期挂载点。');
for (const name of ['Ingredient', 'Category', 'Evidence', 'Source']) {
  if (!indexHtml.includes(`id="overview${name}Count">—`)) fail(`首页统计 ${name} 应由数据生成。`);
}
const appJs = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8');
for (const file of ['ingredients', 'sources']) {
  const preload = htmlIds.has(file + 'Data') && indexHtml.match(/<link\b[^>]*>/g)
    ?.find((link) => link.includes(`id="${file}Data"`));
  if (!preload || !['rel="preload"', `href="./data/${file}.json"`, 'as="fetch"', 'crossorigin'].every((attr) => preload.includes(attr))
    || !appJs.includes(`getElementById('${file}Data').href`)) fail(`${file}.json 未共用相对路径预加载和请求地址。`);
}
if (!indexHtml.includes('<script type="module" src="./js/app.js"></script>')) fail('页面脚本未使用模块化入口。');
const preCommitHook = fs.readFileSync(path.join(root, '.githooks', 'pre-commit'), 'utf8');
if (!preCommitHook.includes('npm run validate')) fail('提交前钩子未执行 npm run validate。');

for (const jsFile of requiredFiles.filter((file) => file.startsWith('js/'))) {
  const source = fs.readFileSync(path.join(root, jsFile), 'utf8');
  if (/\.innerHTML\b/.test(source)) fail(`${jsFile} 仍使用 innerHTML。`);
}

const publishedContent = [indexHtml, JSON.stringify(data)].join('\n');
const prohibitedClaims = [
  '孕妇绝对禁用', 'SPF30 = 延长30倍晒伤时间', 'α-熊果苷效果是β-熊果苷的15倍',
  '抑制能力是曲酸的22倍、熊果苷的100倍', '浓度越高效果越好（30%浓度',
  'MIT单用≤0.01%', '内分泌功能障碍、珊瑚生态破坏', '荧光增白剂</td>',
  '淋洗与驻留类已限用', 'SCCS 评估中、拟限制', '新型温和防腐剂，安全性高',
];
for (const claim of prohibitedClaims) {
  if (publishedContent.includes(claim)) fail(`仍存在已驳回或过度断言：${claim}`);
}

const prohibitedWording = [
  '最强', '首选', '零副作用', '未发现任何副作用', '完美修复', '必须搭配', '必须使用',
  '浓度越高越好', '深层渗透', '唯一缺点是贵', '黄金成分', '全波段反射',
  '同等抗老', '完全洗净', '无体内蓄积', '100%会灼伤', '100% 会灼伤', '同款核心',
];
for (const wording of prohibitedWording) {
  if (publishedContent.includes(wording)) fail(`仍存在禁用措辞：${wording}`);
}

const requiredGuideText = [
  '常见机制之一', '不是按分子量截断的二元开关', '叠加可能增加刺激',
  '保湿、肤感或光学提亮可能即时或数天可见', '严重眼唇舌肿胀',
  '人体研究常受混合暴露', '2 mg/cm²', '双指法', '至少每2小时补涂', '6个月以下婴儿',
];
for (const text of requiredGuideText) {
  if (!publishedContent.includes(text)) fail(`科普页面描述缺少：${text}`);
}
if (indexHtml.includes('<tr><td>VC</td><td>苯甲酸钠</td>')) fail('不得添加 VC 与苯甲酸钠的通用禁配行。');

const regulatorySources = [
  'EU-2024-996', 'EU-2022-1176', 'FDA-SUNSCREEN-ORDER',
  'EU-MIT-2017', 'EU-MCI-MI-2014', 'EU-PARABENS-2014', 'EU-FRAGRANCE-2023', 'EU-FORMALDEHYDE-2022',
  'EU-REACH-2024-1328', 'EU-ZPT-2021', 'EU-COSMETICS-CONSOLIDATED-2026',
  'FDA-DANDRUFF-M032', 'FDA-KETOCONAZOLE-NDA', 'NY-1-4-DIOXANE', 'FDA-HQ-OTC-2022', 'EU-BHT-2022',
  'EU-ETHYL-LAUROYL-2016', 'FDA-AHA', 'FDA-SALICYLIC-ACNE',
];
for (const sourceId of regulatorySources) {
  if (!sourceIds.has(sourceId)) fail(`缺少必要监管来源：${sourceId}`);
}

const researchSources = [
  'PUBMED-NIACINAMIDE-2002', 'PUBMED-PHENYLETHYL-2013', 'PUBMED-HPR-COMBO-2015',
  'PUBMED-PLANT-ANTIAGING-2025', 'PUBMED-GROWTH-FACTOR-2023', 'PUBMED-MINERAL-UV-2016',
  'PUBMED-UVA-FILTERS-2010', 'PUBMED-PAPAIN-2015', 'FDA-KETOCONAZOLE-2-RX',
];
for (const sourceId of researchSources) {
  if (!sourceIds.has(sourceId)) fail(`缺少必要研究来源：${sourceId}`);
}

const requiredSunscreenSources = [
  'EU-ANNEX-VI-UV-FILTERS', 'SCCS-EHMC-2025', 'SCCS-DHHB-2025',
  'FDA-BEMOTRIZINOL-2026', 'CN-NMPA-STSC-2015',
];
for (const sourceId of requiredSunscreenSources) {
  if (!sourceIds.has(sourceId)) fail(`新增防晒剂缺少必要来源：${sourceId}`);
}

const ingredientById = new Map(ingredients.map((item) => [item.id, item]));
const identityChecks = [
  ['antiaging-004', '二裂酵母', '酵母提取物不得使用二裂酵母作为别名'],
  ['repair-004', 'EGF', '寡肽-1不得把EGF保留为搜索别名'],
  ['whitening-012', 'TXC', '双-二乙氧基二甘醇环己烷条目不得保留TXC错误别名'],
  ['whitening-012', '传明酸酯', '双-二乙氧基二甘醇环己烷条目不得保留传明酸酯错误别名'],
  ['base-019', '甜橙油', '酸橙果皮油不得保留甜橙油错误别名'],
  ['cleanse-006', '氨基酸洁面', 'SCI组合条目不得用氨基酸洁面概括'],
];
for (const [id, alias, message] of identityChecks) {
  const list = ingredientById.get(id)?.aliases;
  if (strings(list) && list.some((v) => v.toLowerCase() === alias.toLowerCase())) fail(message);
}

if (ingredientById.get('antiaging-009')?.functions?.includes('抗老')) fail('植醇不得把抗老保留为已确认配方功能。');
if (ingredientById.get('antiaging-012')?.evidence?.level !== 'insufficient') fail('三叶鬼针草提取物应标为独立证据不足。');

warnings.forEach((message) => console.warn(`提醒：${message}`));
if (failures.length) {
  console.error('校验失败：');
  failures.forEach((message) => console.error(`- ${message}`));
  process.exit(1);
}

const groups = ingredients.filter((item) => item.substances);
const members = groups.flatMap((item) => item.substances);
console.log(`校验通过：${ingredients.length} 个唯一条目 ID，${groups.length} 张合并卡，${members.length} 个成员。`);
console.log(`已填 INCI：主记录 ${ingredients.filter((item) => item.inci).length} 条，合并卡成员 ${members.filter((item) => item.inci).length} 条。`);
console.log('分类展示计数：' + Object.entries(categoryCounts).map(([key, count]) => `${key}=${count}`).join(', '));
