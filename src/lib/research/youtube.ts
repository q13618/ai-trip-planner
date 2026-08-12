import type { VideoCandidate, VideoProvider } from './types';

const YT_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'music.youtube.com'];

export function parseYouTubeId(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (!YT_HOSTS.includes(url.hostname)) return null;

  if (url.hostname === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0];
    return /^[\w-]{11}$/.test(id) ? id : null;
  }
  const v = url.searchParams.get('v');
  if (v && /^[\w-]{11}$/.test(v)) return v;

  const m = url.pathname.match(/^\/(embed|shorts|live|v)\/([\w-]{11})/);
  return m ? m[2] : null;
}

export function isYouTubeUrl(url: string) {
  return parseYouTubeId(url) !== null;
}

export function youTubeCandidate(id: string, extra?: Partial<VideoCandidate>): VideoCandidate {
  return {
    embedUrl: `https://www.youtube.com/embed/${id}`,
    watchUrl: `https://www.youtube.com/watch?v=${id}`,
    title: extra?.title ?? 'YouTube 视频',
    channel: extra?.channel,
    thumbnailUrl: extra?.thumbnailUrl ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    provider: 'youtube',
    origin: extra?.origin ?? 'user-link',
  };
}

/** oEmbed 不需要 API Key，用来拿标题和频道名 */
export async function fetchYouTubeMeta(id: string): Promise<VideoCandidate> {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return youTubeCandidate(id);
    const data = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
    return youTubeCandidate(id, {
      title: data.title,
      channel: data.author_name,
      thumbnailUrl: data.thumbnail_url,
    });
  } catch {
    return youTubeCandidate(id);
  }
}

/** YouTube Data API v3 —— 需要 YOUTUBE_API_KEY，未配置时不启用 */
export class YouTubeSearchProvider implements VideoProvider {
  readonly name = 'youtube';
  constructor(private apiKey: string) {}

  async searchVideos(query: string, limit: number): Promise<VideoCandidate[]> {
    const params = new URLSearchParams({
      part: 'snippet',
      q: query,
      type: 'video',
      maxResults: String(Math.min(limit, 10)),
      safeSearch: 'moderate',
      key: this.apiKey,
    });
    const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`YouTube 检索失败：${res.status}`);
    const data = (await res.json()) as {
      items?: {
        id: { videoId: string };
        snippet: { title: string; channelTitle: string; thumbnails?: { high?: { url: string } } };
      }[];
    };

    return (data.items ?? []).map((item) =>
      youTubeCandidate(item.id.videoId, {
        title: item.snippet.title,
        channel: item.snippet.channelTitle,
        thumbnailUrl: item.snippet.thumbnails?.high?.url,
        origin: 'search',
      }),
    );
  }
}

export class NoopVideoProvider implements VideoProvider {
  readonly name = 'none';
  async searchVideos(): Promise<VideoCandidate[]> {
    return [];
  }
}

export function getVideoProvider(): VideoProvider {
  const provider = (process.env.VIDEO_PROVIDER || 'none').toLowerCase();
  const key = process.env.YOUTUBE_API_KEY;
  if (provider === 'youtube' && key) return new YouTubeSearchProvider(key);
  return new NoopVideoProvider();
}
