import fs from 'node:fs';
import path from 'node:path';
import { pinyin } from 'pinyin-pro';

const root = process.cwd();
const dataPath = path.join(root, 'data', 'ingredients.json');
const outputPath = path.join(root, 'js', 'pinyin.js');
const checkOnly = process.argv.includes('--check');
const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

function initials(value) {
  const tokens = [];
  for (const [phrase] of value.matchAll(/[\p{Script=Han}]+/gu)) {
    const token = pinyin(phrase, { toneType: 'none', type: 'array', nonZh: 'removed' })
      .map((syllable) => syllable[0]).join('').toLowerCase();
    if (token.length > 1 || phrase === value) tokens.push(token);
    // C14-22醇、DNA钠等保留前缀，避免单字“醇”“钠”产生大量误匹配。
    else if (token && value.endsWith(phrase) && /^[a-z][a-z0-9-]*$/i.test(value.slice(0, -1))) {
      tokens.push(value.slice(0, -1).toLowerCase() + token);
    }
  }
  return tokens;
}

const index = Object.fromEntries(data.ingredients.map((ingredient) => {
  const variants = [ingredient.nameZh, ...ingredient.aliases]
    .flatMap(initials)
    .filter(Boolean);
  return [ingredient.id, [...new Set(variants)].join(' ')];
}));

const output = `// 由 scripts/generate-pinyin.mjs 生成，请勿手工编辑。\nexport const pinyinInitialsById = ${JSON.stringify(index, null, 2)};\n`;

if (checkOnly) {
  if (!fs.existsSync(outputPath) || fs.readFileSync(outputPath, 'utf8').replace(/\r\n/g, '\n') !== output) {
    console.error('拼音索引不是最新版本；请运行 npm run generate:pinyin。');
    process.exit(1);
  }
  console.log(`拼音索引覆盖 ${Object.keys(index).length} 条成分。`);
} else {
  fs.writeFileSync(outputPath, output);
  console.log(`已生成 ${path.relative(root, outputPath)}（${Object.keys(index).length} 条）。`);
}
