import { z } from 'zod';
import { verifyLoginCode } from '@/lib/auth/codes';
import { createSession, setActiveTenant } from '@/lib/auth/session';
import { ensurePersonalTenant } from '@/lib/tenants';
import { fail, handleError, ok } from '@/lib/api';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/, '验证码应为 6 位数字'),
});

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? '参数不正确');

    const { user, isNewUser } = await verifyLoginCode(parsed.data.email, parsed.data.code);
    const tenant = await ensurePersonalTenant(user);

    await createSession(user.id, request.headers.get('user-agent') ?? undefined);
    await setActiveTenant(tenant.id);

    return ok({
      user: { id: user.id, email: user.email, displayName: user.displayName },
      tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name },
      isNewUser,
    });
  } catch (err) {
    return handleError(err);
  }
}
