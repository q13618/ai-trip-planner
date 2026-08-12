import { redirect } from 'next/navigation';
import DashboardNav from '@/components/DashboardNav';
import { getCurrentUser, getTenantContext } from '@/lib/auth/session';
import { ensurePersonalTenant } from '@/lib/tenants';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // 老账号或异常情况下没有租户时，补一个，保证工作台始终可用
  let ctx = await getTenantContext();
  if (!ctx) {
    await ensurePersonalTenant(user);
    ctx = await getTenantContext();
  }
  if (!ctx) redirect('/login');

  return (
    <div style={{ minHeight: '100dvh' }}>
      <DashboardNav
        tenants={ctx.allTenants.map((t) => ({ id: t.tenant.id, name: t.tenant.name, slug: t.tenant.slug }))}
        activeTenantId={ctx.tenant.id}
        email={ctx.user.email}
      />
      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '1.75rem 1.25rem 4rem' }}>{children}</main>
    </div>
  );
}
