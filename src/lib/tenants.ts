import 'server-only';
import { eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { memberships, tenants } from '@/db/schema';
import type { Tenant, User } from '@/db/schema';
import { isReservedTenantSlug, randomSuffix, slugify } from './slug';

/** 为 slug 找一个数据库里没被占用的变体 */
async function availableSlug(desired: string): Promise<string> {
  const base = slugify(desired) || 'blog';
  const candidates = [base, ...Array.from({ length: 4 }, (_, i) => `${base}-${i + 2}`)];
  const taken = new Set(
    (
      await db
        .select({ slug: tenants.slug })
        .from(tenants)
        .where(inArray(tenants.slug, candidates))
    ).map((r) => r.slug),
  );

  for (const candidate of candidates) {
    if (!taken.has(candidate) && !isReservedTenantSlug(candidate)) return candidate;
  }
  return `${base}-${randomSuffix()}`;
}

/**
 * 新用户首次登录时自动开一个属于自己的博客空间。
 * 平台从「只有我自己用」到「别人也能用」，靠的就是这一步对每个人都一视同仁。
 */
export async function ensurePersonalTenant(user: User) {
  const existing = await db
    .select({ tenant: tenants })
    .from(memberships)
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .where(eq(memberships.userId, user.id))
    .limit(1);

  if (existing.length > 0) return existing[0].tenant;

  const handle = user.email.split('@')[0];
  const slug = await availableSlug(handle);

  const [tenant] = await db
    .insert(tenants)
    .values({
      slug,
      name: `${user.displayName || handle} 的博客`,
      tagline: '由 AI 协作写成的个人博客',
    })
    .returning();

  await db.insert(memberships).values({
    tenantId: tenant.id,
    userId: user.id,
    role: 'owner',
  });

  return tenant;
}

export type SafeTenant = Omit<Tenant, 'geminiApiKey'> & { hasGeminiKey: boolean };

/**
 * 去掉 API Key 后的租户对象。凡是要传给客户端组件或 API 响应的租户数据都必须过这一层——
 * 站点里的「作者」角色也能打开设置页，密钥不该出现在页面 payload 里。
 */
export function toSafeTenant(tenant: Tenant): SafeTenant {
  const { geminiApiKey, ...rest } = tenant;
  return { ...rest, hasGeminiKey: Boolean(geminiApiKey) };
}

export async function getTenantBySlug(slug: string) {
  const [tenant] = await db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
  return tenant ?? null;
}
