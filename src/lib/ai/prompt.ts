import { getCategory } from '../categories';
import type { ResearchBundle } from '../research/types';
import type { MediaCatalogItem } from './draft';
import type { GenerationInput } from '@/db/schema';

export const SYSTEM_PROMPT = `你是一位中文博客主笔，擅长把零散的资料整理成结构清晰、有观点、可读性强的长文。

铁律：
1. 一切事实必须来自「联网检索简报」「作者提供的资料原文」或作者自述。这些材料里没有的数字、日期、人名、引语，一律不要编造；确实需要但资料缺失时，写进 editorNote 提醒作者补充，而不是猜一个。简报里被标注为未经证实的内容，正文里要保留这份不确定（「据……称」「尚未得到确认」），不能升级成确定事实。
2. 全文必须服务于作者给出的「立意」。立意是这篇文章的骨头，资料只是肉。
3. 结构上先给读者一个进入的理由，再展开，最后收束回立意。不要写"本文将介绍……"这种空转开头。
4. 语言干净利落，不用"在当今这个飞速发展的时代""让我们一起来看看"这类套话，不堆砌形容词，不用夸张的排比煽情。
5. 素材（图片/视频）要插在它真正能帮助理解的位置，并给出有信息量的图注——图注写的是"这张图在说什么"，不是"如图所示"。
6. 输出必须是符合给定 schema 的 JSON，不要额外的解释文字。`;

function formatGrounded(research: ResearchBundle): string {
  const grounded = research.grounded;
  if (!grounded?.brief) return '';

  return [
    '## 联网检索简报',
    '这份简报由资料员通过 Google 搜索整理，是本文事实的主要依据。',
    '括号里的域名是该条信息的来源；标注为「未经证实」「未找到可靠来源」的内容，',
    '在正文里必须保留这个不确定性，不要写成确定的事实。',
    '',
    grounded.brief,
    '',
    grounded.sources.length > 0
      ? ['检索到的来源（写进 sources 时用这些真实链接）：', ...grounded.sources.map((s) => `- ${s.title} — ${s.url}`)].join('\n')
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function formatResearch(research: ResearchBundle): string {
  if (research.documents.length === 0 && research.searchResults.length === 0) {
    return research.grounded?.brief
      ? '（作者没有提供可抓取的链接，请以上面的联网检索简报为事实依据。）'
      : '（本次没有抓到任何外部资料，请完全基于作者的描述与立意来写，并在 editorNote 里说明哪些地方需要作者补充事实。）';
  }

  const parts: string[] = [];

  research.documents.forEach((doc, i) => {
    parts.push(
      [
        `【资料 ${i + 1}】${doc.title}`,
        `来源：${doc.url}${doc.siteName ? `（${doc.siteName}）` : ''}`,
        doc.publishedAt ? `发布时间：${doc.publishedAt}` : '',
        `类型：${doc.origin === 'user-link' ? '作者指定的链接' : '检索得到'}`,
        '内容：',
        doc.text,
      ]
        .filter(Boolean)
        .join('\n'),
    );
  });

  const extra = research.searchResults.filter(
    (r) => !research.documents.some((d) => d.url === r.url),
  );
  if (extra.length > 0) {
    parts.push(
      ['【检索摘要】（只有标题和片段，未抓到全文，引用时请谨慎）', ...extra.map((r) => `- ${r.title} — ${r.snippet} (${r.url})`)].join('\n'),
    );
  }

  return parts.join('\n\n---\n\n');
}

function formatCatalog(catalog: MediaCatalogItem[]): string {
  if (catalog.length === 0) {
    return '（没有可用素材。不要输出 type 为 media 的块。）';
  }
  const lines = catalog.map((m) => {
    const who = m.origin === 'user' ? '作者提供' : '网上检索';
    const kind = m.kind === 'image' ? '图片' : m.kind === 'youtube' ? 'YouTube 视频' : '视频';
    return `- ${m.ref} | ${kind} | ${who} | ${m.description}${m.attribution ? `（${m.attribution}）` : ''}`;
  });
  return [
    '可用素材（在 media 块里用 mediaRef 精确引用下面的 ref）：',
    ...lines,
    '',
    '要求：作者提供的素材必须全部用上；网上检索到的视频按相关性挑选，最多用 2 个，且要在正文里说明为什么值得看。',
  ].join('\n');
}

export function buildDraftPrompt(args: {
  input: GenerationInput;
  research: ResearchBundle;
  catalog: MediaCatalogItem[];
}): string {
  const { input, research, catalog } = args;
  const category = getCategory(input.category);
  const targetWords = input.targetWords ?? 1600;

  return [
    '# 写作任务',
    '',
    `## 主题（作者原话）\n${input.topic}`,
    '',
    `## 立意：这篇文章要表达什么\n${input.thesis || '（作者未指定，请从主题中提炼一个明确的观点）'}`,
    '',
    `## 分类\n${category?.label ?? input.category}——${category?.description ?? ''}`,
    '',
    `## 该分类的写作要求\n${category?.editorialBrief ?? ''}`,
    '',
    `## 篇幅与语气\n目标 ${targetWords} 字左右（±30%），语言：${input.language || '简体中文'}${input.tone ? `，语气：${input.tone}` : ''}。`,
    '',
    '## 素材清单',
    formatCatalog(catalog),
    '',
    formatGrounded(research),
    '',
    '## 作者提供的资料原文',
    formatResearch(research),
    research.notes.length > 0 ? `\n（检索过程备注：${research.notes.join('；')}）` : '',
    '',
    '## 输出',
    [
      '按 schema 输出 JSON。blocks 的组织方式：',
      '- 开头 1-2 个 paragraph 直接切入，交代这件事为什么值得读者花时间；',
      '- 中间用 heading 分 3-5 节，每节 2-4 个 paragraph，必要时用 list 或 quote；',
      '- media 块插在对应论述的紧邻位置；',
      '- 结尾一节回到立意，给出你的判断或建议，不要写"总而言之"式的复读。',
      'sources 只填你真正引用了的链接。editorNote 用来提示作者：哪些说法需要二次核实、还缺什么素材。',
    ].join('\n'),
  ].join('\n');
}
