'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

type TenantOption = { id: string; name: string; slug: string };

const LINKS = [
  { href: '/dashboard', label: '文章' },
  { href: '/dashboard/new', label: '写一篇' },
  { href: '/dashboard/settings', label: '设置' },
];

export function DashboardNav({
  tenants,
  activeTenantId,
  email,
}: {
  tenants: TenantOption[];
  activeTenantId: string;
  email: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [switching, setSwitching] = useState(false);

  const active = tenants.find((t) => t.id === activeTenantId);

  async function switchTenant(tenantId: string) {
    setSwitching(true);
    await fetch('/api/tenant/switch', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tenantId }),
    });
    router.refresh();
    setSwitching(false);
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  return (
    <header style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
      <div
        style={{
          maxWidth: 1100,
          margin: '0 auto',
          padding: '0.75rem 1.25rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <Link href="/dashboard" style={{ fontWeight: 700, textDecoration: 'none', color: 'var(--text)' }}>
          Muse
        </Link>

        {tenants.length > 1 ? (
          <select
            className="select"
            style={{ width: 'auto', padding: '0.375rem 0.5rem', fontSize: '0.8125rem' }}
            value={activeTenantId}
            disabled={switching}
            onChange={(e) => switchTenant(e.target.value)}
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="chip">{active?.name}</span>
        )}

        <nav style={{ display: 'flex', gap: '0.25rem', marginLeft: 'auto', alignItems: 'center', flexWrap: 'wrap' }}>
          {LINKS.map((link) => {
            const isActive =
              link.href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                style={{
                  padding: '0.375rem 0.75rem',
                  borderRadius: 8,
                  fontSize: '0.875rem',
                  textDecoration: 'none',
                  color: isActive ? 'var(--accent)' : 'var(--text-soft)',
                  background: isActive ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                {link.label}
              </Link>
            );
          })}
          {active ? (
            <Link
              href={`/blog/${active.slug}`}
              target="_blank"
              style={{
                padding: '0.375rem 0.75rem',
                borderRadius: 8,
                fontSize: '0.875rem',
                textDecoration: 'none',
                color: 'var(--text-soft)',
              }}
            >
              查看站点 ↗
            </Link>
          ) : null}
          <button
            onClick={logout}
            title={email}
            className="hint"
            style={{
              background: 'none',
              border: 0,
              cursor: 'pointer',
              padding: '0.375rem 0.5rem',
            }}
          >
            退出
          </button>
        </nav>
      </div>
    </header>
  );
}

export default DashboardNav;
