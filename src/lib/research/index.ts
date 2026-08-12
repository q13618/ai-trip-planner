import { researchMode } from '../env';
import { fetchPage } from './fetch-page';
import { getSearchProvider } from './search';
import { fetchYouTubeMeta, getVideoProvider, parseYouTubeId } from './youtube';
import type { ResearchBundle, SourceDocument, VideoCandidate } from './types';

export * from './types';
export { parseYouTubeId, isYouTubeUrl } from './youtube';

const VIDEO_FILE_RE = /\.(mp4|webm|mov|m4v)(\?|$)/i;

export type GatherOptions = {
  topic: string;
  thesis: string;
  sourceUrls: string[];
  /** 全网检索条数上限，0 表示不检索 */
  searchLimit?: number;
  videoLimit?: number;
  onProgress?: (step: string, detail?: string) => void;
};

/**
 * 收集资料：用户给的链接一定会抓；全网检索和视频检索取决于 provider 是否配置。
 * 任何一路失败都只降级、不抛错 —— 写作流程不应该因为一个链接挂掉而中断。
 */
export async function gatherResearch(options: GatherOptions): Promise<ResearchBundle> {
  const { topic, thesis, sourceUrls, onProgress } = options;
  const searchLimit = options.searchLimit ?? 6;
  const videoLimit = options.videoLimit ?? 3;

  const documents: SourceDocument[] = [];
  const videos: VideoCandidate[] = [];
  const notes: string[] = [];

  // 1) 用户提供的链接
  const pageUrls: string[] = [];
  for (const raw of sourceUrls) {
    const url = raw.trim();
    if (!url) continue;

    const ytId = parseYouTubeId(url);
    if (ytId) {
      onProgress?.('解析 YouTube 链接', url);
      videos.push(await fetchYouTubeMeta(ytId));
      continue;
    }
    if (VIDEO_FILE_RE.test(url)) {
      videos.push({
        embedUrl: url,
        watchUrl: url,
        title: '用户提供的视频',
        provider: 'file',
        origin: 'user-link',
      });
      continue;
    }
    pageUrls.push(url);
  }

  if (pageUrls.length > 0) {
    onProgress?.('抓取参考链接', `${pageUrls.length} 个`);
    const pages = await Promise.all(pageUrls.map((u) => fetchPage(u, 'user-link')));
    pages.forEach((page, i) => {
      if (page) documents.push(page);
      else notes.push(`无法抓取 ${pageUrls[i]}，已跳过（可能需要登录或屏蔽了抓取）。`);
    });
  }

  // 2) 全网检索（provider 未配置时自动跳过）
  const searchProvider = getSearchProvider();
  let searchResults: ResearchBundle['searchResults'] = [];
  if (searchProvider.name !== 'none' && searchLimit > 0) {
    const query = [topic, thesis].filter(Boolean).join(' ').slice(0, 300);
    onProgress?.('全网检索', `${searchProvider.name}: ${query}`);
    try {
      searchResults = await searchProvider.search(query, searchLimit);
      const seen = new Set(documents.map((d) => d.url));
      const toFetch = searchResults.filter((r) => !seen.has(r.url)).slice(0, 4);
      const fetched = await Promise.all(toFetch.map((r) => fetchPage(r.url, 'search')));
      for (const doc of fetched) if (doc) documents.push(doc);
    } catch (err) {
      notes.push(`全网检索失败，仅使用已有资料：${(err as Error).message}`);
    }
  } else if (researchMode() === 'none') {
    notes.push('检索已关闭（RESEARCH_PROVIDER=none），本次只使用你提供的链接与素材。');
  }
  // researchMode() === 'gemini' 时不在这里检索，由 runGroundedResearch 单独一趟完成

  // 3) 相关视频
  const videoProvider = getVideoProvider();
  if (videoProvider.name !== 'none' && videoLimit > 0) {
    onProgress?.('检索相关视频', videoProvider.name);
    try {
      const found = await videoProvider.searchVideos(topic, videoLimit);
      const seen = new Set(videos.map((v) => v.watchUrl));
      for (const v of found) if (!seen.has(v.watchUrl)) videos.push(v);
    } catch (err) {
      notes.push(`视频检索失败：${(err as Error).message}`);
    }
  } else {
    notes.push('未配置视频检索 provider（VIDEO_PROVIDER），只使用你提供的视频。');
  }

  return { documents, videos, searchResults, notes };
}
