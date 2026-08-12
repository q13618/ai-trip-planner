import 'server-only';
import { eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { generations, mediaAssets, postMedia, posts, tenants } from '@/db/schema';
import type { Generation, GenerationInput, GenerationTrace } from '@/db/schema';
import { gatherResearch } from '../research';
import type { ResearchBundle } from '../research/types';
import { slugify, uniqueSlug } from '../slug';
import { geminiModel, geminiResearchModel, researchMode } from '../env';
import { generateContent, parseJsonResponse } from './gemini';
import { runGroundedResearch } from './research-pass';
import { assembleMarkdown, buildMediaCatalog, DRAFT_RESPONSE_SCHEMA, type BlogDraft } from './draft';
import { buildDraftPrompt, SYSTEM_PROMPT } from './prompt';

const MAX_INLINE_IMAGES = 4;
const MAX_INLINE_BYTES = 4 * 1024 * 1024;

async function trace(id: string, current: GenerationTrace[], step: string, detail?: string) {
  const next = [...current, { step, detail, at: new Date().toISOString() }];
  await db.update(generations).set({ trace: next }).where(eq(generations.id, id));
  return next;
}

/** 把用户上传的图片读成 base64，让模型真的能"看见"它们再决定插在哪。 */
async function inlineUserImages(urls: string[]) {
  const parts: { mimeType: string; data: string }[] = [];
  for (const url of urls.slice(0, MAX_INLINE_IMAGES)) {
    try {
      const absolute = url.startsWith('http')
        ? url
        : `${(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')}${url}`;
      const res = await fetch(absolute, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength > MAX_INLINE_BYTES) continue;
      parts.push({
        mimeType: res.headers.get('content-type') || 'image/jpeg',
        data: buf.toString('base64'),
      });
    } catch {
      /* 读不到就算了，不影响写作 */
    }
  }
  return parts;
}

async function nextSlug(tenantId: string, title: string) {
  const base = slugify(title);
  const existing = await db
    .select({ slug: posts.slug })
    .from(posts)
    .where(eq(posts.tenantId, tenantId));
  return uniqueSlug(base, existing.map((r) => r.slug));
}

/**
 * 完整的生成流程：抓资料 → 检索 → 交给 Gemini 写 → 落成一篇草稿。
 * 每一步都写进 generations.trace，前端轮询即可展示进度。
 */
export async function runGeneration(generationId: string): Promise<Generation> {
  const [record] = await db.select().from(generations).where(eq(generations.id, generationId)).limit(1);
  if (!record) throw new Error('生成任务不存在');
  if (record.status === 'succeeded') return record;

  const input = record.input as GenerationInput;
  let steps = record.trace ?? [];

  try {
    await db.update(generations).set({ status: 'researching' }).where(eq(generations.id, record.id));
    steps = await trace(record.id, steps, '开始收集资料');

    const research: ResearchBundle = await gatherResearch({
      topic: input.topic,
      thesis: input.thesis,
      sourceUrls: input.sourceUrls ?? [],
      onProgress: (step, detail) => {
        // 进度是尽力而为的：写 trace 失败不该中断生成
        void trace(record.id, steps, step, detail).then((t) => {
          steps = t;
        });
      },
    });

    steps = await trace(
      record.id,
      steps,
      '资料收集完成',
      `${research.documents.length} 篇文章 / ${research.videos.length} 个视频`,
    );

    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, record.tenantId)).limit(1);
    const apiKey = tenant?.geminiApiKey || undefined;

    // 联网检索单独一趟：google_search 工具不能和 responseSchema 共存
    if (researchMode() === 'gemini') {
      steps = await trace(record.id, steps, '联网检索资料', geminiResearchModel());
      try {
        research.grounded = await runGroundedResearch({
          input,
          documents: research.documents,
          apiKey,
        });
        steps = await trace(
          record.id,
          steps,
          '检索完成',
          research.grounded.queries.length > 0
            ? `搜索词：${research.grounded.queries.slice(0, 5).join(' / ')}`
            : `${research.grounded.sources.length} 个来源`,
        );
      } catch (err) {
        // 检索失败不该让整篇文章写不出来，降级成「只用已有资料」
        const message = (err as Error).message;
        research.notes.push(`联网检索失败，改为只使用已有资料：${message}`);
        steps = await trace(record.id, steps, '联网检索失败，已降级', message);
      }
    }

    const userMedia =
      input.mediaIds?.length > 0
        ? await db.select().from(mediaAssets).where(inArray(mediaAssets.id, input.mediaIds))
        : [];

    const catalog = buildMediaCatalog(
      userMedia.map((m) => ({ id: m.id, kind: m.kind, url: m.url, caption: m.caption })),
      research.videos,
    );

    const inlineParts = await inlineUserImages(
      userMedia.filter((m) => m.kind === 'image').map((m) => m.url),
    );

    await db
      .update(generations)
      .set({ status: 'writing', research: research as unknown, model: geminiModel() })
      .where(eq(generations.id, record.id));
    steps = await trace(record.id, steps, '交给模型写作', geminiModel());

    const raw = await generateContent({
      system: SYSTEM_PROMPT,
      prompt: buildDraftPrompt({ input, research, catalog }),
      inlineParts,
      responseSchema: DRAFT_RESPONSE_SCHEMA,
      apiKey,
      temperature: 0.8,
    });

    const draft = parseJsonResponse<BlogDraft>(raw);
    if (!draft.title || !Array.isArray(draft.blocks)) {
      throw new Error('模型返回的草稿缺少标题或正文结构');
    }

    const contentMd = assembleMarkdown(draft, catalog);
    const cover = draft.coverMediaRef
      ? catalog.find(
          (m) => m.ref.toUpperCase() === draft.coverMediaRef!.trim().toUpperCase() && m.kind === 'image',
        )
      : undefined;
    const fallbackCover =
      cover ??
      catalog.find((m) => m.kind === 'image' && m.origin === 'user') ??
      catalog.find((m) => m.kind === 'image');

    const slug = await nextSlug(record.tenantId, draft.title);

    const [post] = await db
      .insert(posts)
      .values({
        tenantId: record.tenantId,
        authorId: record.userId,
        slug,
        title: draft.title.trim(),
        subtitle: draft.subtitle?.trim() || null,
        excerpt: draft.excerpt?.trim() || null,
        contentMd,
        category: input.category,
        status: 'draft',
        coverImageUrl: fallbackCover?.url ?? null,
        tags: Array.isArray(draft.tags) ? draft.tags.slice(0, 8) : [],
        thesis: input.thesis,
        readingMinutes: Number.isFinite(draft.readingMinutes) ? draft.readingMinutes : null,
        generationId: record.id,
      })
      .returning();

    if (catalog.length > 0) {
      await db.insert(postMedia).values(
        catalog.map((m, i) => ({
          postId: post.id,
          mediaId: userMedia.find((u) => u.url === m.url)?.id ?? null,
          kind: m.kind,
          url: m.url,
          thumbnailUrl: m.thumbnailUrl ?? null,
          caption: m.description,
          origin: m.origin,
          attribution: m.attribution ?? null,
          position: i,
        })),
      );
    }

    steps = await trace(record.id, steps, '草稿已生成', post.title);

    const [updated] = await db
      .update(generations)
      .set({
        status: 'succeeded',
        draft: draft as unknown,
        postId: post.id,
        finishedAt: new Date(),
      })
      .where(eq(generations.id, record.id))
      .returning();

    return updated;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const [failed] = await db
      .update(generations)
      .set({
        status: 'failed',
        error: message,
        finishedAt: new Date(),
        trace: [...steps, { step: '生成失败', detail: message, at: new Date().toISOString() }],
      })
      .where(eq(generations.id, record.id))
      .returning();
    return failed;
  }
}
