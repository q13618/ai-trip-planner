import Link from 'next/link';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { posts } from '@/db/schema';
import { requireTenantContext } from '@/lib/auth/session';
import { CATEGORIES, categoryLabel, isCategory } from '@/lib/categories';
import { plainExcerpt } from '@/lib/markdown';

export const dynamic = 'force-dynamic';
export const metadata = { title: '文章' };

const STATUS_LABEL: Record<string, string> = {
  draft: '草稿',
  published: '已发布',
  archived: '已归档',
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; status?: string }>;
}) {
  const { tenant } = await requireTenantContext();
  const params = await searchParams;

  const filters = [eq(posts.tenantId, tenant.id)];
  if (isCategory(params.category)) filters.push(eq(posts.category, params.category));
  if (params.status === 'draft' || params.status === 'published' || params.status === 'archived') {
    filters.push(eq(posts.status, params.status));
  }

  const rows = await db
    .select()
    .from(posts)
    .where(and(...filters))
    .orderBy(desc(posts.updatedAt))
    .limit(100);

  const q = (next: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    const merged = { category: params.category, status: params.status, ...next };
    for (const [k, v] of Object.entries(merged)) if (v) sp.set(k, v);
    const s = sp.toString();
    return s ? `/dashboard?${s}` : '/dashboard';
  };

  const filterLink = (label: string, href: string, active: boolean) => (
    <Link
      key={label}
      href={href}
      style={{
        padding: '0.3125rem 0.75rem',
        borderRadius: 999,
        fontSize: '0.8125rem',
        textDecoration: 'none',
        border: '1px solid var(--border)',
        color: active ? '#fff' : 'var(--text-soft)',
        background: active ? 'var(--accent)' : 'var(--surface)',
        borderColor: active ? 'var(--accent)' : 'var(--border)',
      }}
    >
      {label}
    </Link>
  );

  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          marginBottom: '1.5rem',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>{tenant.name}</h1>
          <p className="hint" style={{ marginTop: '0.25rem' }}>
            共 {rows.length} 篇 · 站点地址 /blog/{tenant.slug}
          </p>
        </div>
        <Link className="btn btn-primary" href="/dashboard/new">
          写一篇
        </Link>
      </div>

      <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
        {filterLink('全部分类', q({ category: undefined }), !params.category)}
        {CATEGORIES.map((c) =>
          filterLink(`${c.emoji} ${c.label}`, q({ category: c.key }), params.category === c.key),
        )}
      </div>
      <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
        {filterLink('全部状态', q({ status: undefined }), !params.status)}
        {filterLink('草稿', q({ status: 'draft' }), params.status === 'draft')}
        {filterLink('已发布', q({ status: 'published' }), params.status === 'published')}
        {filterLink('已归档', q({ status: 'archived' }), params.status === 'archived')}
      </div>

      {rows.length === 0 ? (
        <div className="card" style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
          <p style={{ fontWeight: 600, marginBottom: '0.5rem' }}>这里还没有文章</p>
          <p className="hint" style={{ marginBottom: '1.25rem' }}>
            给一个主题和一个立意，剩下的交给 Muse。
          </p>
          <Link className="btn btn-primary" href="/dashboard/new">
            写第一篇
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          {rows.map((post) => (
            <Link
              key={post.id}
              href={`/dashboard/posts/${post.id}`}
              className="card"
              style={{ padding: '1.125rem 1.25rem', textDecoration: 'none', color: 'inherit', display: 'block' }}
            >
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                <span className="chip">{categoryLabel(post.category)}</span>
                <span
                  className="chip"
                  style={{
                    color: post.status === 'published' ? '#15803d' : 'var(--text-soft)',
                    borderColor:
                      post.status === 'published' ? 'color-mix(in srgb, #15803d 35%, transparent)' : 'var(--border)',
                  }}
                >
                  {STATUS_LABEL[post.status]}
                </span>
                <span className="hint" style={{ marginLeft: 'auto' }}>
                  {new Date(post.updatedAt).toLocaleString('zh-CN', { hour12: false })}
                </span>
              </div>
              <h2 style={{ fontSize: '1.0625rem', fontWeight: 650, marginBottom: '0.375rem' }}>{post.title}</h2>
              <p className="hint">{post.excerpt || plainExcerpt(post.contentMd)}</p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
