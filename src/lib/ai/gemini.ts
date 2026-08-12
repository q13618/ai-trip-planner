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
  temperature?: number;
  maxOutputTokens?: number;
  apiKey?: string;
  model?: string;
};

type GeminiResponse = {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    finishReason?: string;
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

/** 调用 Gemini generateContent，带一次指数退避重试。 */
export async function generateContent(options: GenerateOptions): Promise<string> {
  const model = options.model || geminiModel();
  const key = resolveKey(options.apiKey);

  const parts: Record<string, unknown>[] = [{ text: options.prompt }];
  for (const part of options.inlineParts ?? []) {
    parts.push({ inline_data: { mime_type: part.mimeType, data: part.data } });
  }

  const body = {
    system_instruction: { parts: [{ text: options.system }] },
    contents: [{ role: 'user', parts }],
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
    return text;
  }

  throw lastError ?? new GeminiError('Gemini 调用失败');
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
