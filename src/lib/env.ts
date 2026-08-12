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
