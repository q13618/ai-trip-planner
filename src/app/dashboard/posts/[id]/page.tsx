import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, asc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { generations, postMedia, posts } from '@/db/schema';
import { requireTenantContext } from '@/lib/auth/session';
import PostEditor from '@/components/PostEditor';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { tenant } = await requireTenantContext();
  const { id } = await params;
  const [post] = await db
    .select({ title: posts.title })
    .from(posts)
    .where(and(eq(posts.id, id), eq(posts.tenantId, tenant.id)))
    .limit(1);
  return { title: post?.title ?? '文章' };
}

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { tenant } = await requireTenantContext();
  const { id } = await params;

  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, id), eq(posts.tenantId, tenant.id)))
    .limit(1);
  if (!post) notFound();

  const media = await db
    .select()
    .from(postMedia)
    .where(eq(postMedia.postId, post.id))
    .orderBy(asc(postMedia.position));

  let editorNote: string | undefined;
  if (post.generationId) {
    const [gen] = await db
      .select({ draft: generations.draft })
      .from(generations)
      .where(eq(generations.id, post.generationId))
      .limit(1);
    const draft = gen?.draft as { editorNote?: string } | undefined;
    editorNote = draft?.editorNote || undefined;
  }

  return (
    <>
      <Link href="/dashboard" className="hint" style={{ textDecoration: 'none', display: 'inline-block', marginBottom: '1rem' }}>
        ← 返回文章列表
      </Link>
      <PostEditor
        post={post}
        tenantSlug={tenant.slug}
        media={media.map((m) => ({
          id: m.id,
          url: m.url,
          kind: m.kind,
          caption: m.caption,
          origin: m.origin,
        }))}
        editorNote={editorNote}
      />
    </>
  );
}
