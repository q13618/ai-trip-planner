import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { generations, posts } from '@/db/schema';
import { requireTenantContext } from '@/lib/auth/session';
import { fail, handleError, ok } from '@/lib/api';

export const runtime = 'nodejs';

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { tenant } = await requireTenantContext();
    const { id } = await ctx.params;

    const [record] = await db
      .select()
      .from(generations)
      .where(and(eq(generations.id, id), eq(generations.tenantId, tenant.id)))
      .limit(1);

    if (!record) return fail('任务不存在', 404);

    let post = null;
    if (record.postId) {
      const [row] = await db
        .select({ id: posts.id, slug: posts.slug, title: posts.title })
        .from(posts)
        .where(eq(posts.id, record.postId))
        .limit(1);
      post = row ?? null;
    }

    return ok({
      id: record.id,
      status: record.status,
      trace: record.trace,
      error: record.error,
      model: record.model,
      post,
    });
  } catch (err) {
    return handleError(err);
  }
}
