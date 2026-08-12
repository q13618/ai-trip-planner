import 'server-only';
import { cookies } from 'next/headers';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '@/db';
import { sessions, users, memberships, tenants } from '@/db/schema';
import type { Tenant, User, Membership } from '@/db/schema';

export const SESSION_COOKIE = 'muse_session';
export const ACTIVE_TENANT_COOKIE = 'muse_tenant';
const SESSION_TTL_DAYS = 30;

export function hashToken(token: string) {
  const secret = process.env.AUTH_SECRET || 'dev-only-insecure-secret';
  return createHash('sha256').update(`${token}.${secret}`).digest('hex');
}

export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export async function createSession(userId: string, userAgent?: string) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await db.insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
    userAgent: userAgent?.slice(0, 300),
  });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });

  return { token, expiresAt };
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }
  jar.delete(SESSION_COOKIE);
  jar.delete(ACTIVE_TENANT_COOKIE);
}

export type SessionUser = User;

/** 读取当前登录用户，未登录返回 null。 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);

  return rows[0]?.user ?? null;
}

export type TenantContext = {
  user: SessionUser;
  tenant: Tenant;
  membership: Membership;
  allTenants: { tenant: Tenant; membership: Membership }[];
};

export async function listUserTenants(userId: string) {
  const rows = await db
    .select({ tenant: tenants, membership: memberships })
    .from(memberships)
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .where(eq(memberships.userId, userId));
  return rows;
}

/**
 * 解析「当前正在操作的租户」：优先用 cookie 里选中的，否则取第一个。
 * 这是多租户隔离的唯一入口 —— 所有写操作都必须经过它拿 tenantId。
 */
export async function getTenantContext(): Promise<TenantContext | null> {
  const user = await getCurrentUser();
  if (!user) return null;

  const all = await listUserTenants(user.id);
  if (all.length === 0) return null;

  const jar = await cookies();
  const preferred = jar.get(ACTIVE_TENANT_COOKIE)?.value;
  const picked = all.find((row) => row.tenant.id === preferred) ?? all[0];

  return {
    user,
    tenant: picked.tenant,
    membership: picked.membership,
    allTenants: all,
  };
}

export async function setActiveTenant(tenantId: string) {
  const jar = await cookies();
  jar.set(ACTIVE_TENANT_COOKIE, tenantId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

/** 供 API route 使用：没有上下文就抛 AuthError。 */
export async function requireTenantContext(): Promise<TenantContext> {
  const ctx = await getTenantContext();
  if (!ctx) throw new AuthError('请先登录', 401);
  return ctx;
}

export function canManageTenant(membership: Membership) {
  return membership.role === 'owner' || membership.role === 'admin';
}
