import { VIDEO_DIRECTIVE } from './ai/draft';

export type ContentSegment =
  | { type: 'markdown'; content: string }
  | { type: 'video'; url: string; caption?: string };

const DIRECTIVE_RE = new RegExp(`^${VIDEO_DIRECTIVE}\\s+(\\S+)(?:\\s+"([^"]*)")?\\s*$`);

/** 把正文拆成 Markdown 片段和视频片段，视频交给播放器组件渲染。 */
export function splitContent(markdown: string): ContentSegment[] {
  const segments: ContentSegment[] = [];
  let buffer: string[] = [];

  const flush = () => {
    const content = buffer.join('\n').trim();
    if (content) segments.push({ type: 'markdown', content });
    buffer = [];
  };

  for (const line of (markdown ?? '').split('\n')) {
    const match = line.trim().match(DIRECTIVE_RE);
    if (match) {
      flush();
      segments.push({ type: 'video', url: match[1], caption: match[2] || undefined });
    } else {
      buffer.push(line);
    }
  }
  flush();
  return segments;
}

/** 粗略估算中文阅读时长：中文按 400 字/分钟，英文单词按 220 词/分钟。 */
export function estimateReadingMinutes(markdown: string): number {
  const text = markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[#>*`\-]/g, ' ');
  const cjk = (text.match(/[一-鿿]/g) ?? []).length;
  const words = (text.replace(/[一-鿿]/g, ' ').match(/[a-zA-Z0-9']+/g) ?? []).length;
  return Math.max(1, Math.round(cjk / 400 + words / 220));
}

export function plainExcerpt(markdown: string, length = 120): string {
  const text = (markdown ?? '')
    .split('\n')
    .filter((line) => !line.startsWith('#') && !line.startsWith(VIDEO_DIRECTIVE) && !line.startsWith('!['))
    .join(' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > length ? `${text.slice(0, length)}…` : text;
}
