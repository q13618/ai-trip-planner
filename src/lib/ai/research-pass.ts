import 'server-only';
import { geminiResearchModel } from '../env';
import { getCategory } from '../categories';
import type { GroundedBrief, SourceDocument } from '../research/types';
import type { GenerationInput } from '@/db/schema';
import { generateGrounded } from './gemini';

const RESEARCH_SYSTEM = `你是一名调查记者的资料员。你的任务不是写文章，而是把写文章需要的事实准备好。

工作方式：
1. 用搜索工具主动查证，不要凭记忆作答。同一件事尽量找两个以上互相独立的来源。
2. 区分「已确认的事实」和「传闻/单一来源的说法」，后者必须明确标注为未经证实。
3. 数字、日期、人名、机构名、引语必须精确，并在后面用括号标出来源域名，例如（reuters.com）。
4. 如果搜到的信息互相矛盾，把矛盾如实列出来，不要自己选一个说法然后当成定论。
5. 如果某个关键问题搜不到可靠答案，明确写出「未找到可靠来源」，不要填补空白。

输出纯文本（可用 Markdown 标题和列表），不要输出 JSON，不要写成文章。`;

function existingContext(documents: SourceDocument[]) {
  if (documents.length === 0) return '（作者没有提供可抓取的链接。）';
  return documents
    .map(
      (doc, i) =>
        `${i + 1}. ${doc.title}（${doc.url}）\n   摘要：${doc.text.slice(0, 600)}`,
    )
    .join('\n');
}

function buildResearchPrompt(input: GenerationInput, documents: SourceDocument[]) {
  const category = getCategory(input.category);
  const isNews = input.category === 'news' || input.category === 'daily';

  return [
    '# 资料收集任务',
    '',
    `## 作者要写的主题\n${input.topic}`,
    '',
    `## 作者的立意（决定了哪些资料是有用的）\n${input.thesis || '（未指定）'}`,
    '',
    `## 文章分类\n${category?.label ?? input.category}——${category?.description ?? ''}`,
    '',
    '## 作者已经提供的资料（不用重复检索，但要注意它们是否与你搜到的信息冲突）',
    existingContext(documents),
    '',
    '## 请检索并整理出以下内容',
    [
      '1. **核心事实清单**：这个主题下已被可靠来源确认的事实，每条标注来源域名。',
      isNews
        ? '2. **时间线**：事件按时间顺序发生了什么，注明日期。特别注意信息的时效性——今天之前最新的进展是什么。'
        : '2. **关键背景**：读者需要知道哪些前置信息才能理解这个主题。',
      '3. **关键数字与出处**：涉及的数据、价格、规模、比例等，逐条给出来源。',
      '4. **不同立场的观点**：至少两方，各自的核心论点和依据。',
      '5. **存疑与矛盾之处**：哪些说法只有单一来源、哪些来源之间互相矛盾、哪些搜不到可靠答案。',
      '6. **对作者立意的检验**：搜到的证据是支持还是反驳作者的立意？如果证据不支持，直接说出来。',
    ].join('\n'),
    '',
    '控制在 1200 字以内，信息密度优先，不要客套话。',
  ].join('\n');
}

/**
 * 联网检索这一趟。
 *
 * 为什么要单独一趟：Gemini 不允许 google_search 工具和 responseSchema 结构化输出同时启用。
 * 拆开之后反而更好——这一趟只管把事实查准（低温度），写作那一趟才管表达（高温度）。
 */
export async function runGroundedResearch(args: {
  input: GenerationInput;
  documents: SourceDocument[];
  apiKey?: string;
}): Promise<GroundedBrief> {
  const model = geminiResearchModel();
  const result = await generateGrounded({
    system: RESEARCH_SYSTEM,
    prompt: buildResearchPrompt(args.input, args.documents),
    // 查事实要稳，不要发挥
    temperature: 0.25,
    maxOutputTokens: 4096,
    apiKey: args.apiKey,
    model,
  });

  return {
    brief: result.text.trim(),
    sources: result.sources,
    queries: result.queries,
    model,
  };
}
