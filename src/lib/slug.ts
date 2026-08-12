/**
 * 生成 URL slug。中文标题无法音译，这里保留 CJK 字符——
 * 现代浏览器和 Next.js 都能正确处理 percent-encoding 后的中文路径。
 */
export function slugify(input: string, maxLength = 60): string {
  const base = input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['"’“”]/g, '')
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');

  return base || 'post';
}

export function randomSuffix(length = 5): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

/** 在已有 slug 集合中找一个不冲突的 slug */
export function uniqueSlug(desired: string, taken: Iterable<string>): string {
  const set = new Set(taken);
  const base = slugify(desired);
  if (!set.has(base)) return base;
  for (let i = 2; i < 50; i++) {
    const candidate = `${base}-${i}`;
    if (!set.has(candidate)) return candidate;
  }
  return `${base}-${randomSuffix()}`;
}

const RESERVED_TENANT_SLUGS = new Set([
  'api',
  'admin',
  'app',
  'blog',
  'dashboard',
  'login',
  'logout',
  'www',
  'static',
  'assets',
  'new',
  'settings',
  'about',
  'help',
  'docs',
  'support',
  'mail',
  'status',
]);

export function isReservedTenantSlug(slug: string) {
  return RESERVED_TENANT_SLUGS.has(slug);
}
