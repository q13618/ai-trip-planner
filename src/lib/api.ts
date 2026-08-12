import { NextResponse } from 'next/server';
import { AuthError } from './auth/session';

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** 统一的错误出口：认证错误保留状态码，其余一律 500 且不泄漏堆栈。 */
export function handleError(err: unknown) {
  if (err instanceof AuthError) return fail(err.message, err.status);
  const message = err instanceof Error ? err.message : '服务器开小差了，请稍后重试';
  console.error('[api]', err);
  return fail(message, 500);
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for');
  return forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || undefined;
}
