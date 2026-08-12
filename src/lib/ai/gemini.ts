import 'server-only';
import { geminiModel } from '../env';

/** 可用 GEMINI_BASE_URL 指向自建网关或本地 mock */
const baseUrl = () =>
  (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');

export type InlinePart = { mimeType: string; data: string };

export type GenerateOptions = {
  system: string;
  prompt: string;
  /** 随 prompt 一起送进模型的图片（base64），让模型能真正"看到"配图 */
  inlineParts?: InlinePart[];
  responseSchema?: unknown;
  /**
   * 模型侧工具，目前只用到 [{ google_search: {} }]。
   * 注意：Gemini 不允许 google_search 与 responseSchema 同时使用，
   * 所以联网检索和结构化写作必须拆成两趟调用。
   */
  tools?: unknown[];
  temperature?: number;
  maxOutputTokens?: number;
  apiKey?: string;
  model?: string;
};

type GroundingChunk = { web?: { uri?: string; title?: string } };

type GeminiResponse = {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    finishReason?: string;
    groundingMetadata?: {
      groundingChunks?: GroundingChunk[];
      webSearchQueries?: string[];
    };
  }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; status?: string };
};

export class GeminiError extends Error {}

function resolveKey(explicit?: string) {
  const key = explicit || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new GeminiError(
      '缺少 GEMINI_API_KEY。请在 Vercel 环境变量或 .env.local 中配置，或在「博客设置」里填入本站点专属的 Key。',
    );
  }
  return key;
}

/** 调用 generateContent，429/5xx 退避重试两次。 */
async function callGemini(options: GenerateOptions): Promise<GeminiResponse> {
  const model = options.model || geminiModel();
  const key = resolveKey(options.apiKey);

  const parts: Record<string, unknown>[] = [{ text: options.prompt }];
  for (const part of options.inlineParts ?? []) {
    parts.push({ inline_data: { mime_type: part.mimeType, data: part.data } });
  }

  const body = {
    system_instruction: { parts: [{ text: options.system }] },
    contents: [{ role: 'user', parts }],
    ...(options.tools ? { tools: options.tools } : {}),
    generationConfig: {
      temperature: options.temperature ?? 0.75,
      maxOutputTokens: options.maxOutputTokens ?? 8192,
      ...(options.responseSchema
        ? { responseMimeType: 'application/json', responseSchema: options.responseSchema }
        : {}),
    },
  };

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500 * attempt));

    let res: Response;
    try {
      res = await fetch(`${baseUrl()}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(180_000),
      });
    } catch (err) {
      lastError = new GeminiError(`调用 Gemini 超时或网络失败：${(err as Error).message}`);
      continue;
    }

    const data = (await res.json().catch(() => ({}))) as GeminiResponse;

    if (!res.ok) {
      const message = data.error?.message ?? `HTTP ${res.status}`;
      // 4xx（除 429）通常是 Key 或参数问题，重试无意义
      if (res.status !== 429 && res.status < 500) {
        throw new GeminiError(`Gemini 返回错误：${message}`);
      }
      lastError = new GeminiError(`Gemini 返回错误：${message}`);
      continue;
    }

    if (data.promptFeedback?.blockReason) {
      throw new GeminiError(`内容被模型安全策略拦截：${data.promptFeedback.blockReason}`);
    }

    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (!text.trim()) {
      lastError = new GeminiError(
        `模型返回了空内容（finishReason: ${data.candidates?.[0]?.finishReason ?? 'unknown'}）`,
      );
      continue;
    }
    return data;
  }

  throw lastError ?? new GeminiError('Gemini 调用失败');
}

function responseText(data: GeminiResponse) {
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
}

export async function generateContent(options: GenerateOptions): Promise<string> {
  return responseText(await callGemini(options));
}

export type GroundedResult = {
  text: string;
  /** grounding 返回的来源，url 已尽力解析成真实地址 */
  sources: { title: string; url: string }[];
  /** 模型实际搜了什么，写进 trace 方便你判断检索质量 */
  queries: string[];
};

/**
 * grounding 给的是 Google 的跳转地址（vertexaisearch.cloud.google.com/grounding-api-redirect/…），
 * 官方文档说明它会在约 30 天后失效。文章里的「参考资料」要长期可用，
 * 所以跟一次重定向把真实地址取出来。
 *
 * 这里不按 host 白名单判断——跳转服务的域名不由我们决定，写死会在它变更时静默失效。
 * 统一尝试解析，拿不到 Location 就用原地址。
 */
async function resolveSourceUrl(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
    const location = res.headers.get('location');
    if (location) return new URL(location, url).href;
    // 有些情况下不返回 3xx，而是直接跟完重定向
    return res.url && res.url !== url ? res.url : url;
  } catch {
    return url;
  }
}

/** 带 Google Search 工具的一趟调用，用来收集资料。 */
export async function generateGrounded(
  options: Omit<GenerateOptions, 'responseSchema' | 'tools'>,
): Promise<GroundedResult> {
  const data = await callGemini({ ...options, tools: [{ google_search: {} }] });
  const meta = data.candidates?.[0]?.groundingMetadata;

  const chunks = (meta?.groundingChunks ?? [])
    .map((c) => c.web)
    .filter((w): w is { uri?: string; title?: string } => Boolean(w?.uri))
    .slice(0, 10);

  const sources = await Promise.all(
    chunks.map(async (w) => ({
      title: w.title || '未命名来源',
      url: await resolveSourceUrl(w.uri!),
    })),
  );

  // 同一个域名可能被引用多次，去重后再交给写作那一趟
  const seen = new Set<string>();
  const deduped = sources.filter((s) => (seen.has(s.url) ? false : (seen.add(s.url), true)));

  return {
    text: responseText(data),
    sources: deduped,
    queries: meta?.webSearchQueries ?? [],
  };
}

/** JSON 模式下偶尔会带 ```json 包裹，这里统一剥掉再解析。 */
export function parseJsonResponse<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new GeminiError('模型没有返回合法的 JSON，请重试一次。');
  }
}
