import type { VideoCandidate } from '../research/types';

/** 交给模型的素材清单，模型通过 ref 引用它们 */
export type MediaCatalogItem = {
  ref: string;
  kind: 'image' | 'video' | 'youtube';
  url: string;
  thumbnailUrl?: string;
  description: string;
  origin: 'user' | 'web';
  attribution?: string;
};

export type DraftBlock = {
  type: 'heading' | 'paragraph' | 'list' | 'quote' | 'media';
  text?: string;
  items?: string[];
  mediaRef?: string;
  caption?: string;
};

export type BlogDraft = {
  title: string;
  subtitle?: string;
  excerpt: string;
  tags: string[];
  readingMinutes: number;
  coverMediaRef?: string;
  blocks: DraftBlock[];
  sources: { title: string; url: string }[];
  editorNote?: string;
};

/** Gemini responseSchema（OpenAPI 子集） */
export const DRAFT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: '文章标题，14-30 字，不要书名号' },
    subtitle: { type: 'STRING', description: '副标题，一句话点出立意' },
    excerpt: { type: 'STRING', description: '摘要，60-120 字' },
    tags: { type: 'ARRAY', items: { type: 'STRING' }, description: '3-6 个标签' },
    readingMinutes: { type: 'INTEGER', description: '预计阅读分钟数' },
    coverMediaRef: { type: 'STRING', description: '封面图的 ref，没有合适的就留空字符串' },
    blocks: {
      type: 'ARRAY',
      description: '正文块，按阅读顺序排列',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            enum: ['heading', 'paragraph', 'list', 'quote', 'media'],
          },
          text: { type: 'STRING', description: 'heading/paragraph/quote 的文本，支持行内 Markdown' },
          items: { type: 'ARRAY', items: { type: 'STRING' }, description: 'list 的条目' },
          mediaRef: { type: 'STRING', description: 'media 块引用的素材 ref' },
          caption: { type: 'STRING', description: 'media 块的图注' },
        },
        required: ['type'],
      },
    },
    sources: {
      type: 'ARRAY',
      description: '实际引用到的资料出处',
      items: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          url: { type: 'STRING' },
        },
        required: ['title', 'url'],
      },
    },
    editorNote: {
      type: 'STRING',
      description: '给作者本人看的备注：哪些说法需要核实、还缺什么素材',
    },
  },
  required: ['title', 'excerpt', 'tags', 'readingMinutes', 'blocks', 'sources'],
} as const;

/** 视频在 Markdown 里的自定义指令，渲染层负责解析成播放器 */
export const VIDEO_DIRECTIVE = ':::video';

export function videoDirective(url: string, caption?: string) {
  return caption ? `${VIDEO_DIRECTIVE} ${url} "${caption.replace(/"/g, "'")}"` : `${VIDEO_DIRECTIVE} ${url}`;
}

/** 把模型返回的结构化草稿拼成 Markdown 正文 */
export function assembleMarkdown(draft: BlogDraft, catalog: MediaCatalogItem[]): string {
  const byRef = new Map(catalog.map((m) => [m.ref.toUpperCase(), m]));
  const out: string[] = [];
  const usedRefs = new Set<string>();

  for (const block of draft.blocks ?? []) {
    switch (block.type) {
      case 'heading':
        if (block.text?.trim()) out.push(`## ${block.text.trim()}`);
        break;
      case 'paragraph':
        if (block.text?.trim()) out.push(block.text.trim());
        break;
      case 'quote':
        if (block.text?.trim()) {
          out.push(
            block.text
              .trim()
              .split('\n')
              .map((line) => `> ${line}`)
              .join('\n'),
          );
        }
        break;
      case 'list':
        if (block.items?.length) out.push(block.items.map((i) => `- ${i}`).join('\n'));
        break;
      case 'media': {
        const item = block.mediaRef ? byRef.get(block.mediaRef.trim().toUpperCase()) : undefined;
        if (!item) break;
        usedRefs.add(item.ref.toUpperCase());
        const caption = block.caption?.trim() || item.description;
        if (item.kind === 'image') {
          out.push(`![${caption.replace(/[[\]]/g, '')}](${item.url})`);
        } else {
          out.push(videoDirective(item.url, caption));
        }
        break;
      }
    }
  }

  // 模型漏用的用户素材补在文末 —— 用户上传的东西不该被静默丢弃
  const orphans = catalog.filter((m) => m.origin === 'user' && !usedRefs.has(m.ref.toUpperCase()));
  if (orphans.length > 0) {
    out.push('## 相关素材');
    for (const item of orphans) {
      out.push(
        item.kind === 'image'
          ? `![${item.description.replace(/[[\]]/g, '')}](${item.url})`
          : videoDirective(item.url, item.description),
      );
    }
  }

  if (draft.sources?.length) {
    out.push('## 参考资料');
    out.push(
      draft.sources
        .filter((s) => s.url)
        .map((s, i) => `${i + 1}. [${s.title || s.url}](${s.url})`)
        .join('\n'),
    );
  }

  return out.join('\n\n').trim();
}

export function buildMediaCatalog(
  userMedia: { id: string; kind: string; url: string; caption?: string | null }[],
  videos: VideoCandidate[],
): MediaCatalogItem[] {
  const catalog: MediaCatalogItem[] = [];

  userMedia.forEach((m, i) => {
    const kind = m.kind === 'video' ? 'video' : 'image';
    catalog.push({
      ref: kind === 'image' ? `IMG${i + 1}` : `VID_U${i + 1}`,
      kind,
      url: m.url,
      description: m.caption || (kind === 'image' ? '作者上传的图片' : '作者上传的视频'),
      origin: 'user',
    });
  });

  videos.forEach((v, i) => {
    catalog.push({
      ref: v.origin === 'user-link' ? `VID_L${i + 1}` : `VID_W${i + 1}`,
      kind: v.provider === 'youtube' ? 'youtube' : 'video',
      url: v.embedUrl,
      thumbnailUrl: v.thumbnailUrl,
      description: v.title,
      origin: v.origin === 'user-link' ? 'user' : 'web',
      attribution: v.channel,
    });
  });

  return catalog;
}
