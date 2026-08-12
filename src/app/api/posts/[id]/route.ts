import { z } from 'zod';
import { and, eq, ne } from 'drizzle-orm';
import { db } from '@/db';
import { posts } from '@/db/schema';
import { requireTenantContext } from '@/lib/auth/session';
import { CATEGORY_KEYS } from '@/lib/categories';
import { slugify } from '@/lib/slug';
import { fail, handleError, ok } from '@/lib/api';

export const runtime = 'nodejs';

const patchSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  subtitle: z.string().max(300).nullish(),
  excerpt: z.string().max(1000).nullish(),
  contentMd: z.string().max(200_000).optional(),
  category: z.enum(CATEGORY_KEYS).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  coverImageUrl: z.string().nullish(),
  tags: z.array(z.string().max(30)).max(8).optional(),
  slug: z.string().max(120).optional(),
});

async function loadOwned(tenantId: string, id: string) {
  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, id), eq(posts.tenantId, tenantId)))
    .limit(1);
  return post ?? null;
}

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { tenant } = await requireTenantContext();
    const { id } = await ctx.params;

    const existing = await loadOwned(tenant.id, id);
    if (!existing) return fail('文章不存在', 404);

    const parsed = patchSchema.safeParse(await request.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? '参数不正确');
    const patch = parsed.data;

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    for (const key of ['title', 'subtitle', 'excerpt', 'contentMd', 'category', 'coverImageUrl', 'tags'] as const) {
      if (patch[key] !== undefined) updates[key] = patch[key];
    }

    if (patch.slug !== undefined) {
      const slug = slugify(patch.slug);
      const clash = await db
        .select({ id: posts.id })
        .from(posts)
        .where(and(eq(posts.tenantId, tenant.id), eq(posts.slug, slug), ne(posts.id, id)))
        .limit(1);
      if (clash.length > 0) return fail('这个链接后缀已经被同站点的另一篇文章占用了');
      updates.slug = slug;
    }

    if (patch.status) {
      updates.status = patch.status;
      // 首次发布时记录发布时间，之后再编辑不改动
      if (patch.status === 'published' && !existing.publishedAt) updates.publishedAt = new Date();
    }

    const [updated] = await db.update(posts).set(updates).where(eq(posts.id, id)).returning();
    return ok({ post: updated });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { tenant } = await requireTenantContext();
    const { id } = await ctx.params;

    const existing = await loadOwned(tenant.id, id);
    if (!existing) return fail('文章不存在', 404);

    await db.delete(posts).where(eq(posts.id, id));
    return ok({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
