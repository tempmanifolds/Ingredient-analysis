import { pinyin } from 'pinyin-pro';

export function initials(value) {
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
