// URL 会自动补正多余斜杠、反斜杠和换行。先拒绝这些输入及带身份信息的地址。
export function parseSourceUrl(value) {
  if (typeof value !== 'string' || /[\s\\\u0000-\u001f\u007f]/.test(value)) return null;
  const authority = /^https:\/\/([^/?#]+)/.exec(value)?.[1];
  if (!authority || authority.includes('@')) return null;
  try {
    return new URL(value);
  } catch {
    return null;
  }
}
