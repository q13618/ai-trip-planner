import { z } from 'zod';
import { and, eq, ne } from 'drizzle-orm';
import { db } from '@/db';
import { tenants } from '@/db/schema';
import { canManageTenant, requireTenantContext } from '@/lib/auth/session';
import { isReservedTenantSlug, slugify } from '@/lib/slug';
import { toSafeTenant } from '@/lib/tenants';
import { fail, handleError, ok } from '@/lib/api';

export const runtime = 'nodejs';

const schema = z.object({
  name: z.string().min(1).max(80).optional(),
  slug: z.string().min(2).max(40).optional(),
  tagline: z.string().max(160).nullish(),
  about: z.string().max(2000).nullish(),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, '主题色需要是 #RRGGBB 格式')
    .optional(),
  isPublic: z.boolean().optional(),
  geminiApiKey: z.string().max(200).nullish(),
});

export async function PATCH(request: Request) {
  try {
    const { tenant, membership } = await requireTenantContext();
    if (!canManageTenant(membership)) return fail('只有站点的所有者或管理员可以修改设置', 403);

    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? '参数不正确');

    const updates: Record<string, unknown> = {};
    for (const key of ['name', 'tagline', 'about', 'accentColor', 'isPublic', 'geminiApiKey'] as const) {
      if (parsed.data[key] !== undefined) updates[key] = parsed.data[key];
    }

    if (parsed.data.slug !== undefined) {
      const slug = slugify(parsed.data.slug);
      if (isReservedTenantSlug(slug)) return fail('这个站点地址是系统保留字，请换一个');
      const clash = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(and(eq(tenants.slug, slug), ne(tenants.id, tenant.id)))
        .limit(1);
      if (clash.length > 0) return fail('这个站点地址已经被占用了');
      updates.slug = slug;
    }

    if (Object.keys(updates).length === 0) return ok({ tenant: toSafeTenant(tenant) });

    const [updated] = await db.update(tenants).set(updates).where(eq(tenants.id, tenant.id)).returning();
    return ok({ tenant: toSafeTenant(updated) });
  } catch (err) {
    return handleError(err);
  }
}
