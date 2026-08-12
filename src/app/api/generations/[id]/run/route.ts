import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { generations, posts } from '@/db/schema';
import { requireTenantContext } from '@/lib/auth/session';
import { runGeneration } from '@/lib/ai/pipeline';
import { fail, handleError, ok } from '@/lib/api';

export const runtime = 'nodejs';
/** 抓资料 + 模型写作耗时较长；Vercel Hobby 计划上限 60s，Pro 可用满 300s。 */
export const maxDuration = 300;

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { tenant } = await requireTenantContext();
    const { id } = await ctx.params;

    const [record] = await db
      .select()
      .from(generations)
      .where(and(eq(generations.id, id), eq(generations.tenantId, tenant.id)))
      .limit(1);

    if (!record) return fail('任务不存在', 404);
    if (record.status === 'succeeded' && record.postId) {
      const [post] = await db.select().from(posts).where(eq(posts.id, record.postId)).limit(1);
      return ok({ status: record.status, post: post ?? null });
    }

    const result = await runGeneration(record.id);

    if (result.status === 'failed') {
      return ok({ status: 'failed', error: result.error, trace: result.trace }, { status: 200 });
    }

    const [post] = result.postId
      ? await db.select().from(posts).where(eq(posts.id, result.postId)).limit(1)
      : [null];

    return ok({ status: result.status, trace: result.trace, post });
  } catch (err) {
    return handleError(err);
  }
}
