import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { posts } from '@/db/schema';
import { getTenantBySlug } from '@/lib/tenants';
import { categoryLabel } from '@/lib/categories';
import ArticleBody from '@/components/ArticleBody';

export const dynamic = 'force-dynamic';

async function load(tenantSlug: string, postSlug: string) {
  const tenant = await getTenantBySlug(decodeURIComponent(tenantSlug));
  if (!tenant || !tenant.isPublic) return null;

  const [post] = await db
    .select()
    .from(posts)
    .where(
      and(
        eq(posts.tenantId, tenant.id),
        eq(posts.slug, decodeURIComponent(postSlug)),
        eq(posts.status, 'published'),
      ),
    )
    .limit(1);

  return post ? { tenant, post } : null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tenantSlug: string; postSlug: string }>;
}) {
  const { tenantSlug, postSlug } = await params;
  const data = await load(tenantSlug, postSlug);
  if (!data) return { title: '文章不存在' };

  return {
    title: data.post.title,
    description: data.post.excerpt ?? data.post.subtitle ?? undefined,
    openGraph: {
      title: data.post.title,
      description: data.post.excerpt ?? undefined,
      type: 'article',
      images: data.post.coverImageUrl ? [data.post.coverImageUrl] : undefined,
    },
  };
}

export default async function PublicPostPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; postSlug: string }>;
}) {
  const { tenantSlug, postSlug } = await params;
  const data = await load(tenantSlug, postSlug);
  if (!data) notFound();

  const { tenant, post } = data;

  // 浏览计数，失败不影响渲染
  void db
    .update(posts)
    .set({ viewCount: sql`${posts.viewCount} + 1` })
    .where(eq(posts.id, post.id))
    .catch(() => undefined);

  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '2.5rem 1.25rem 5rem' }}>
      <Link href={`/blog/${tenant.slug}`} className="hint" style={{ textDecoration: 'none' }}>
        ← {tenant.name}
      </Link>

      <header style={{ margin: '1.75rem 0 2rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.875rem', flexWrap: 'wrap' }}>
          <span className="chip">{categoryLabel(post.category)}</span>
          {post.publishedAt ? (
            <time className="hint" dateTime={post.publishedAt.toISOString()}>
              {post.publishedAt.toLocaleDateString('zh-CN')}
            </time>
          ) : null}
          {post.readingMinutes ? <span className="hint">· 约 {post.readingMinutes} 分钟</span> : null}
        </div>
        <h1 style={{ fontSize: 'clamp(1.625rem, 4vw, 2.375rem)', fontWeight: 800, lineHeight: 1.3, letterSpacing: '-0.02em' }}>
          {post.title}
        </h1>
        {post.subtitle ? (
          <p style={{ marginTop: '0.75rem', fontSize: '1.0625rem', color: 'var(--text-soft)', lineHeight: 1.7 }}>
            {post.subtitle}
          </p>
        ) : null}
      </header>

      {post.coverImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={post.coverImageUrl}
          alt=""
          style={{
            width: '100%',
            maxHeight: 420,
            objectFit: 'cover',
            borderRadius: 14,
            marginBottom: '2rem',
            border: '1px solid var(--border)',
          }}
        />
      ) : null}

      <ArticleBody markdown={post.contentMd} />

      {(post.tags ?? []).length > 0 ? (
        <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap', marginTop: '2.5rem' }}>
          {post.tags.map((tag) => (
            <span key={tag} className="chip">
              #{tag}
            </span>
          ))}
        </div>
      ) : null}

      <footer style={{ marginTop: '3rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border)' }}>
        <p className="hint">
          发表于 {tenant.name} · 由 <Link href="/">Muse</Link> 协作写成
        </p>
      </footer>
    </main>
  );
}
