import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { memberships, users } from '@/db/schema';
import { canManageTenant, requireTenantContext } from '@/lib/auth/session';
import SettingsForm from '@/components/SettingsForm';
import { toSafeTenant } from '@/lib/tenants';

export const dynamic = 'force-dynamic';
export const metadata = { title: '设置' };

const ROLE_LABEL: Record<string, string> = { owner: '所有者', admin: '管理员', author: '作者' };

export default async function SettingsPage() {
  const { tenant, membership } = await requireTenantContext();

  const members = await db
    .select({ email: users.email, role: memberships.role, joinedAt: memberships.createdAt })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.tenantId, tenant.id));

  return (
    <>
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>设置</h1>
        <p className="hint" style={{ marginTop: '0.25rem' }}>
          这些设置只影响当前站点「{tenant.name}」。
        </p>
      </div>

      <SettingsForm
        tenant={toSafeTenant(tenant)}
        canManage={canManageTenant(membership)}
        platformKeyConfigured={Boolean(process.env.GEMINI_API_KEY)}
      />

      <section className="card" style={{ padding: '1.25rem', marginTop: '1.25rem', maxWidth: 680 }}>
        <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: '0.75rem' }}>成员</h2>
        <div style={{ display: 'grid', gap: '0.5rem' }}>
          {members.map((m) => (
            <div
              key={m.email}
              style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', fontSize: '0.875rem' }}
            >
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.email}</span>
              <span className="chip">{ROLE_LABEL[m.role] ?? m.role}</span>
            </div>
          ))}
        </div>
        <p className="hint" style={{ marginTop: '0.875rem' }}>
          邀请协作者的功能还没开放。数据结构（invitations 表）已经就位，等你需要多人协作时再打开。
        </p>
      </section>
    </>
  );
}
