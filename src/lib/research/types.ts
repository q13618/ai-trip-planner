export type SourceDocument = {
  url: string;
  title: string;
  siteName?: string;
  publishedAt?: string;
  /** 正文纯文本，已截断 */
  text: string;
  /** 页面里的候选配图 */
  images?: { url: string; alt?: string }[];
  origin: 'user-link' | 'search';
};

export type VideoCandidate = {
  /** 可嵌入播放的地址（YouTube 用 /embed/<id>） */
  embedUrl: string;
  /** 原始观看地址 */
  watchUrl: string;
  title: string;
  channel?: string;
  thumbnailUrl?: string;
  provider: 'youtube' | 'file' | 'other';
  origin: 'user-link' | 'search';
};

export type SearchResult = {
  url: string;
  title: string;
  snippet: string;
};

/** Gemini 联网检索那一趟的产物 */
export type GroundedBrief = {
  /** 模型整理出的资料简报（Markdown 纯文本） */
  brief: string;
  sources: { title: string; url: string }[];
  /** 模型实际执行的搜索词 */
  queries: string[];
  model: string;
};

export type ResearchBundle = {
  documents: SourceDocument[];
  videos: VideoCandidate[];
  searchResults: SearchResult[];
  /** RESEARCH_PROVIDER=gemini 时才有 */
  grounded?: GroundedBrief;
  notes: string[];
};

/**
 * 检索 provider 接口。当前内置 none / brave / tavily，
 * 换成别的搜索服务只要实现这两个方法。
 */
export interface ResearchProvider {
  readonly name: string;
  search(query: string, limit: number): Promise<SearchResult[]>;
}

export interface VideoProvider {
  readonly name: string;
  searchVideos(query: string, limit: number): Promise<VideoCandidate[]>;
}
