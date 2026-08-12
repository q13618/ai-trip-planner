import 'server-only';
import { createHash, randomInt } from 'crypto';
import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { loginCodes, users } from '@/db/schema';
import { AuthError } from './session';

const CODE_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
/** 同一邮箱 15 分钟内最多申请 5 次验证码 */
const MAX_REQUESTS_PER_WINDOW = 5;
const REQUEST_WINDOW_MINUTES = 15;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hashCode(email: string, code: string) {
  const secret = process.env.AUTH_SECRET || 'dev-only-insecure-secret';
  return createHash('sha256').update(`${email}:${code}:${secret}`).digest('hex');
}

export function generateCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/**
 * 签发验证码。返回明文 code，由调用方负责发信；
 * 数据库里只保存哈希，即使库被读走也无法反推验证码。
 */
export async function issueLoginCode(rawEmail: string, requestIp?: string) {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) throw new AuthError('邮箱格式不正确', 400);

  const windowStart = new Date(Date.now() - REQUEST_WINDOW_MINUTES * 60 * 1000);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(loginCodes)
    .where(and(eq(loginCodes.email, email), gte(loginCodes.createdAt, windowStart)));

  if (count >= MAX_REQUESTS_PER_WINDOW) {
    throw new AuthError('验证码请求过于频繁，请稍后再试', 429);
  }

  const code = generateCode();
  const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000);

  await db.insert(loginCodes).values({
    email,
    codeHash: hashCode(email, code),
    expiresAt,
    requestIp,
  });

  return { email, code, expiresAt, ttlMinutes: CODE_TTL_MINUTES };
}

/**
 * 校验验证码；成功则返回（必要时创建）用户。
 * 新用户在这里被创建 —— 邮箱验证码登录天然就是「注册即登录」。
 */
export async function verifyLoginCode(rawEmail: string, rawCode: string) {
  const email = normalizeEmail(rawEmail);
  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code)) throw new AuthError('验证码应为 6 位数字', 400);

  const [record] = await db
    .select()
    .from(loginCodes)
    .where(and(eq(loginCodes.email, email), isNull(loginCodes.consumedAt)))
    .orderBy(desc(loginCodes.createdAt))
    .limit(1);

  if (!record) throw new AuthError('请先获取验证码', 400);
  if (record.expiresAt.getTime() < Date.now()) throw new AuthError('验证码已过期，请重新获取', 400);
  if (record.attempts >= MAX_ATTEMPTS) throw new AuthError('尝试次数过多，请重新获取验证码', 429);

  if (record.codeHash !== hashCode(email, code)) {
    await db
      .update(loginCodes)
      .set({ attempts: record.attempts + 1 })
      .where(eq(loginCodes.id, record.id));
    throw new AuthError('验证码不正确', 400);
  }

  await db
    .update(loginCodes)
    .set({ consumedAt: new Date() })
    .where(eq(loginCodes.id, record.id));

  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, existing.id));
    return { user: existing, isNewUser: false };
  }

  const [created] = await db
    .insert(users)
    .values({ email, displayName: email.split('@')[0], lastLoginAt: new Date() })
    .returning();

  return { user: created, isNewUser: true };
}
