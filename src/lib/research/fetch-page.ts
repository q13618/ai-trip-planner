import { siteUrl } from '../env';
import type { SourceDocument } from './types';

const MAX_TEXT_CHARS = 12000;
const FETCH_TIMEOUT_MS = 12000;

function decodeEntities(input: string) {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    ldquo: '“',
    rdquo: '”',
    mdash: '—',
    ndash: '–',
    hellip: '…',
  };
  return input
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => named[name.toLowerCase()] ?? m);
}

function metaContent(html: string, patterns: RegExp[]) {
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return decodeEntities(m[1]).trim();
  }
  return undefined;
}

/**
 * 极简正文抽取：剥掉脚本/样式/导航，保留段落文本。
 * 不追求 Readability 级别的精度，够喂给模型就行；后续可换成专门的抽取服务。
 */
export function extractReadable(html: string, url: string): SourceDocument {
  const cleaned = html
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<aside[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<form[\s\S]*?<\/form>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const title =
    metaContent(html, [
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i,
      /<title[^>]*>([\s\S]*?)<\/title>/i,
    ]) ?? new URL(url).hostname;

  const siteName = metaContent(html, [
    /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i,
  ]);

  const publishedAt = metaContent(html, [
    /<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["'](?:date|pubdate|publishdate)["'][^>]+content=["']([^"']+)["']/i,
    /<time[^>]+datetime=["']([^"']+)["']/i,
  ]);

  // 段落级抽取：优先 <p> / <li> / <h1-h3>，保留结构感
  const blocks: string[] = [];
  const blockRe = /<(p|li|h1|h2|h3|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(cleaned)) !== null) {
    const tag = m[1].toLowerCase();
    const text = decodeEntities(m[2].replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length < 2) continue;
    if (tag.startsWith('h')) blocks.push(`\n## ${text}`);
    else if (tag === 'li') blocks.push(`- ${text}`);
    else blocks.push(text);
  }

  let text = blocks.join('\n').trim();
  if (text.length < 200) {
    // 结构化抽取失败时退回全文剥标签
    text = decodeEntities(cleaned.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (text.length > MAX_TEXT_CHARS) text = `${text.slice(0, MAX_TEXT_CHARS)}…（内容已截断）`;

  const images: { url: string; alt?: string }[] = [];
  const ogImage = metaContent(html, [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
  ]);
  if (ogImage) images.push({ url: new URL(ogImage, url).href, alt: title });

  // 先整体匹配 img 标签，再分别取 src / alt —— 属性顺序不固定，一条正则同时抓两个不可靠
  const imgRe = /<img\b[^>]*>/gi;
  while ((m = imgRe.exec(cleaned)) !== null && images.length < 8) {
    const tag = m[0];
    const src = tag.match(/\bsrc=["']([^"']+)["']/i)?.[1];
    if (!src) continue;
    try {
      const abs = new URL(src, url).href;
      if (/\.(svg|gif)$/i.test(abs)) continue;
      if (/(logo|icon|avatar|sprite|pixel|spacer)/i.test(abs)) continue;
      const alt = tag.match(/\balt=["']([^"']*)["']/i)?.[1];
      if (!images.some((i) => i.url === abs)) images.push({ url: abs, alt: alt || undefined });
    } catch {
      /* 忽略无法解析的相对地址 */
    }
  }

  return { url, title, siteName, publishedAt, text, images, origin: 'user-link' };
}

export async function fetchPage(
  url: string,
  origin: SourceDocument['origin'] = 'user-link',
): Promise<SourceDocument | null> {
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;

    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        // 指向部署地址而不是代码仓库：被抓的站长要找的是这个抓取行为的责任方，
        // 而且这样不会因为仓库改名而失效
        'user-agent': `Mozilla/5.0 (compatible; MuseBlogBot/1.0; +${siteUrl()})`,
        accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return null;

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('html')) return null;

    const html = await res.text();
    return { ...extractReadable(html, res.url || url), origin };
  } catch {
    return null;
  }
}
