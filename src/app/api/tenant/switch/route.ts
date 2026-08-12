import { z } from 'zod';
import { listUserTenants, requireTenantContext, setActiveTenant } from '@/lib/auth/session';
import { fail, handleError, ok } from '@/lib/api';
import { toSafeTenant } from '@/lib/tenants';

export const runtime = 'nodejs';

const schema = z.object({ tenantId: z.string().min(1) });

/** 切换当前操作的博客空间。只允许切到自己有成员身份的租户。 */
export async function POST(request: Request) {
  try {
    const { user } = await requireTenantContext();
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail('参数不正确');

    const owned = await listUserTenants(user.id);
    const target = owned.find((row) => row.tenant.id === parsed.data.tenantId);
    if (!target) return fail('你不是这个博客空间的成员', 403);

    await setActiveTenant(target.tenant.id);
    return ok({ tenant: toSafeTenant(target.tenant) });
  } catch (err) {
    return handleError(err);
  }
}
