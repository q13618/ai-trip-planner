import { researchMode } from '../env';
import type { ResearchProvider, SearchResult } from './types';

/** 默认 provider：不做全网检索，只使用用户给的链接。 */
export class NoopSearchProvider implements ResearchProvider {
  readonly name = 'none';
  async search(): Promise<SearchResult[]> {
    return [];
  }
}

export class BraveSearchProvider implements ResearchProvider {
  readonly name = 'brave';
  constructor(private apiKey: string) {}

  async search(query: string, limit: number): Promise<SearchResult[]> {
    const params = new URLSearchParams({ q: query, count: String(Math.min(limit, 10)) });
    const res = await fetch(`https://api.search.brave.com/res/v1/web/search?${params}`, {
      headers: { accept: 'application/json', 'x-subscription-token': this.apiKey },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Brave 检索失败：${res.status}`);
    const data = (await res.json()) as {
      web?: { results?: { url: string; title: string; description?: string }[] };
    };
    return (data.web?.results ?? []).map((r) => ({
      url: r.url,
      title: r.title,
      snippet: r.description ?? '',
    }));
  }
}

export class TavilySearchProvider implements ResearchProvider {
  readonly name = 'tavily';
  constructor(private apiKey: string) {}

  async search(query: string, limit: number): Promise<SearchResult[]> {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        query,
        max_results: Math.min(limit, 10),
        search_depth: 'advanced',
        include_answer: false,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`Tavily 检索失败：${res.status}`);
    const data = (await res.json()) as {
      results?: { url: string; title: string; content?: string }[];
    };
    return (data.results ?? []).map((r) => ({
      url: r.url,
      title: r.title,
      snippet: r.content ?? '',
    }));
  }
}

/**
 * 关键词搜索 provider。RESEARCH_PROVIDER=gemini 时这里返回 Noop——
 * 检索由 Gemini 自带的 Google Search grounding 单独一趟完成，见 src/lib/ai/research-pass.ts。
 */
export function getSearchProvider(): ResearchProvider {
  switch (researchMode()) {
    case 'brave':
      return new BraveSearchProvider(process.env.BRAVE_API_KEY!);
    case 'tavily':
      return new TavilySearchProvider(process.env.TAVILY_API_KEY!);
    default:
      return new NoopSearchProvider();
  }
}
