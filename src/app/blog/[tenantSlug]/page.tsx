import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { posts } from '@/db/schema';
import { getTenantBySlug } from '@/lib/tenants';
import { CATEGORIES, categoryLabel, isCategory } from '@/lib/categories';
import { plainExcerpt } from '@/lib/markdown';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ tenantSlug: string }> }) {
  const { tenantSlug } = await params;
  const tenant = await getTenantBySlug(decodeURIComponent(tenantSlug));
  if (!tenant) return { title: '站点不存在' };
  return {
    title: tenant.name,
    description: tenant.tagline ?? undefined,
  };
}

export default async function TenantBlogPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { tenantSlug } = await params;
  const { category } = await searchParams;
  const tenant = await getTenantBySlug(decodeURIComponent(tenantSlug));
  if (!tenant || !tenant.isPublic) notFound();

  const filters = [eq(posts.tenantId, tenant.id), eq(posts.status, 'published')];
  if (isCategory(category)) filters.push(eq(posts.category, category));

  const rows = await db
    .select()
    .from(posts)
    .where(and(...filters))
    .orderBy(desc(posts.publishedAt))
    .limit(60);

  const accent = tenant.accentColor || '#2563eb';

  return (
    <main style={{ maxWidth: 780, margin: '0 auto', padding: '3rem 1.25rem 5rem' }}>
      <header style={{ marginBottom: '2.5rem' }}>
        <h1 style={{ fontSize: 'clamp(1.75rem, 4vw, 2.5rem)', fontWeight: 800, letterSpacing: '-0.02em' }}>
          {tenant.name}
        </h1>
        {tenant.tagline ? (
          <p style={{ marginTop: '0.625rem', color: 'var(--text-soft)', fontSize: '1.0625rem' }}>{tenant.tagline}</p>
        ) : null}
        {tenant.about ? (
          <p className="hint" style={{ marginTop: '0.75rem', maxWidth: 600 }}>
            {tenant.about}
          </p>
        ) : null}
      </header>

      <nav style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap', marginBottom: '2rem' }}>
        {[{ key: undefined, label: '全部' }, ...CATEGORIES.map((c) => ({ key: c.key, label: `${c.emoji} ${c.label}` }))].map(
          (item) => {
            const active = category === item.key || (!category && !item.key);
            const href = item.key
              ? `/blog/${tenant.slug}?category=${item.key}`
              : `/blog/${tenant.slug}`;
            return (
              <Link
                key={item.label}
                href={href}
                style={{
                  padding: '0.3125rem 0.75rem',
                  borderRadius: 999,
                  fontSize: '0.8125rem',
                  textDecoration: 'none',
                  border: `1px solid ${active ? accent : 'var(--border)'}`,
                  background: active ? accent : 'var(--surface)',
                  color: active ? '#fff' : 'var(--text-soft)',
                }}
              >
                {item.label}
              </Link>
            );
          },
        )}
      </nav>

      {rows.length === 0 ? (
        <p className="hint">这里还没有公开的文章。</p>
      ) : (
        <div style={{ display: 'grid', gap: '1.75rem' }}>
          {rows.map((post) => (
            <article key={post.id} style={{ borderBottom: '1px solid var(--border)', paddingBottom: '1.75rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.625rem' }}>
                <span className="chip">{categoryLabel(post.category)}</span>
                {post.publishedAt ? (
                  <time className="hint" dateTime={post.publishedAt.toISOString()}>
                    {post.publishedAt.toLocaleDateString('zh-CN')}
                  </time>
                ) : null}
                {post.readingMinutes ? <span className="hint">· 约 {post.readingMinutes} 分钟</span> : null}
              </div>
              <Link
                href={`/blog/${tenant.slug}/${encodeURIComponent(post.slug)}`}
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <h2 style={{ fontSize: '1.375rem', fontWeight: 700, lineHeight: 1.4 }}>{post.title}</h2>
              </Link>
              {post.subtitle ? (
                <p style={{ marginTop: '0.375rem', color: 'var(--text-soft)' }}>{post.subtitle}</p>
              ) : null}
              <p className="hint" style={{ marginTop: '0.625rem', lineHeight: 1.8 }}>
                {post.excerpt || plainExcerpt(post.contentMd, 140)}
              </p>
            </article>
          ))}
        </div>
      )}

      <footer style={{ marginTop: '3rem' }}>
        <p className="hint">
          由 <Link href="/">Muse</Link> 驱动
        </p>
      </footer>
    </main>
  );
}
