import { z } from 'zod';
import { issueLoginCode } from '@/lib/auth/codes';
import { sendLoginCode } from '@/lib/mail';
import { clientIp, fail, handleError, ok } from '@/lib/api';

export const runtime = 'nodejs';

const schema = z.object({ email: z.string().email('请输入有效的邮箱地址') });

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? '参数不正确');

    const { email, code, ttlMinutes } = await issueLoginCode(parsed.data.email, clientIp(request));
    const result = await sendLoginCode(email, code, ttlMinutes);

    return ok({
      email,
      ttlMinutes,
      // 本地开发未配置 Resend 时直接把验证码回传，方便调试；生产环境不会走到这里
      devCode: 'devCode' in result ? result.devCode : undefined,
    });
  } catch (err) {
    return handleError(err);
  }
}
