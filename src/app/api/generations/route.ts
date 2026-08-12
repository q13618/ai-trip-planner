import { z } from 'zod';
import { db } from '@/db';
import { generations } from '@/db/schema';
import { requireTenantContext } from '@/lib/auth/session';
import { CATEGORY_KEYS } from '@/lib/categories';
import { fail, handleError, ok } from '@/lib/api';

export const runtime = 'nodejs';

const schema = z.object({
  topic: z.string().min(4, '主题至少写 4 个字').max(4000),
  thesis: z.string().max(1000).default(''),
  category: z.enum(CATEGORY_KEYS),
  sourceUrls: z.array(z.string().url('参考链接必须是完整的 http(s) 地址')).max(10).default([]),
  mediaIds: z.array(z.string()).max(20).default([]),
  tone: z.string().max(100).optional(),
  targetWords: z.number().int().min(400).max(6000).optional(),
});

/** 只创建任务记录，真正的生成由 /api/generations/[id]/run 触发（那一路耗时长）。 */
export async function POST(request: Request) {
  try {
    const { tenant, user } = await requireTenantContext();
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? '参数不正确');

    const [record] = await db
      .insert(generations)
      .values({
        tenantId: tenant.id,
        userId: user.id,
        status: 'queued',
        input: { ...parsed.data, language: '简体中文' },
      })
      .returning();

    return ok({ id: record.id, status: record.status }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
