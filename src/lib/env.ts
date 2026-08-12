/** 集中读取环境变量，缺失时给出可执行的中文提示。 */

export function requireEnv(name: string, hint?: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`缺少环境变量 ${name}。${hint ?? ''}`.trim());
  }
  return value;
}

export function optionalEnv(name: string, fallback = ''): string {
  return process.env[name] || fallback;
}

export const siteUrl = () =>
  (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

export const rootDomain = () => process.env.NEXT_PUBLIC_ROOT_DOMAIN || '';

export const geminiModel = () => process.env.GEMINI_MODEL || 'gemini-2.5-flash';

/** 资料收集那一趟用的模型，默认与写作同一个 */
export const geminiResearchModel = () => process.env.GEMINI_RESEARCH_MODEL || geminiModel();

/**
 * 联网检索方式。默认走 Gemini 自带的 Google Search grounding ——
 * 不需要额外的搜索 API Key，用的是同一个 GEMINI_API_KEY。
 * 想彻底关掉检索（只用用户给的资料）就设成 none。
 */
export function researchMode(): 'gemini' | 'brave' | 'tavily' | 'none' {
  const raw = (process.env.RESEARCH_PROVIDER || 'gemini').toLowerCase();
  if (raw === 'brave' && process.env.BRAVE_API_KEY) return 'brave';
  if (raw === 'tavily' && process.env.TAVILY_API_KEY) return 'tavily';
  if (raw === 'none') return 'none';
  return 'gemini';
}

export const superAdmins = () =>
  (process.env.SUPER_ADMINS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export function isSuperAdmin(email: string) {
  return superAdmins().includes(email.toLowerCase());
}

/** 开发模式下没配 Resend 时，把验证码打到服务端日志里，方便本地调试。 */
export const isDevMailFallback = () =>
  !process.env.RESEND_API_KEY && process.env.NODE_ENV !== 'production';
