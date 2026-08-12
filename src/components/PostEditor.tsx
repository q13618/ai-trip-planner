'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import ArticleBody from '@/components/ArticleBody';
import { CATEGORIES } from '@/lib/categories';
import type { Category, Post } from '@/db/schema';

type Media = { id: string; url: string; kind: string; caption: string | null; origin: string };

export function PostEditor({
  post,
  tenantSlug,
  media,
  editorNote,
}: {
  post: Post;
  tenantSlug: string;
  media: Media[];
  editorNote?: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(post.title);
  const [subtitle, setSubtitle] = useState(post.subtitle ?? '');
  const [excerpt, setExcerpt] = useState(post.excerpt ?? '');
  const [slug, setSlug] = useState(post.slug);
  const [category, setCategory] = useState<Category>(post.category);
  const [tags, setTags] = useState((post.tags ?? []).join('、'));
  const [contentMd, setContentMd] = useState(post.contentMd);
  const [coverImageUrl, setCoverImageUrl] = useState(post.coverImageUrl ?? '');
  const [status, setStatus] = useState(post.status);

  const [mode, setMode] = useState<'edit' | 'preview'>('preview');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const images = media.filter((m) => m.kind === 'image');

  async function save(next?: { status?: typeof status }) {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/posts/${post.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title,
          subtitle: subtitle || null,
          excerpt: excerpt || null,
          slug,
          category,
          contentMd,
          coverImageUrl: coverImageUrl || null,
          tags: tags
            .split(/[、,，\s]+/)
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 8),
          ...(next?.status ? { status: next.status } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '保存失败');

      setSlug(data.post.slug);
      if (next?.status) setStatus(next.status);
      setMessage(next?.status === 'published' ? '已发布' : next?.status === 'draft' ? '已转为草稿' : '已保存');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm(`确定删除《${post.title}》？这个操作不可撤销。`)) return;
    setSaving(true);
    const res = await fetch(`/api/posts/${post.id}`, { method: 'DELETE' });
    if (res.ok) {
      router.push('/dashboard');
      router.refresh();
    } else {
      setError('删除失败');
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '0.25rem' }}>
          {(['preview', 'edit'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              style={{
                padding: '0.375rem 0.875rem',
                borderRadius: 8,
                fontSize: '0.875rem',
                cursor: 'pointer',
                border: `1px solid ${mode === m ? 'var(--accent)' : 'var(--border)'}`,
                background: mode === m ? 'var(--accent-soft)' : 'var(--surface)',
                color: mode === m ? 'var(--accent)' : 'var(--text-soft)',
              }}
            >
              {m === 'preview' ? '预览' : '编辑'}
            </button>
          ))}
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button className="btn btn-ghost" onClick={() => save()} disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </button>
          {status === 'published' ? (
            <>
              <a
                className="btn btn-ghost"
                href={`/blog/${tenantSlug}/${encodeURIComponent(slug)}`}
                target="_blank"
                rel="noreferrer"
              >
                查看线上 ↗
              </a>
              <button className="btn btn-ghost" onClick={() => save({ status: 'draft' })} disabled={saving}>
                转为草稿
              </button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={() => save({ status: 'published' })} disabled={saving}>
              发布
            </button>
          )}
          <button className="btn btn-danger" onClick={remove} disabled={saving}>
            删除
          </button>
        </div>
      </div>

      {message ? (
        <p className="hint" style={{ color: 'var(--accent)' }}>
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="hint" style={{ color: '#dc2626' }}>
          {error}
        </p>
      ) : null}

      {editorNote ? (
        <div className="card" style={{ padding: '1rem 1.125rem', borderColor: 'var(--accent)' }}>
          <div style={{ fontSize: '0.8125rem', fontWeight: 600, marginBottom: '0.375rem' }}>模型给你的备注</div>
          <p className="hint">{editorNote}</p>
        </div>
      ) : null}

      {mode === 'edit' ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div className="card" style={{ padding: '1.25rem', display: 'grid', gap: '1rem' }}>
            <div>
              <label className="label" htmlFor="title">
                标题
              </label>
              <input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="subtitle">
                副标题
              </label>
              <input id="subtitle" className="input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="excerpt">
                摘要
              </label>
              <textarea
                id="excerpt"
                className="textarea"
                rows={2}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
              />
            </div>
            <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <div>
                <label className="label" htmlFor="category">
                  分类
                </label>
                <select
                  id="category"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as Category)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.emoji} {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="slug">
                  链接后缀
                </label>
                <input id="slug" className="input" value={slug} onChange={(e) => setSlug(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="tags">
                  标签（顿号分隔）
                </label>
                <input id="tags" className="input" value={tags} onChange={(e) => setTags(e.target.value)} />
              </div>
            </div>

            {images.length > 0 ? (
              <div>
                <span className="label">封面图</span>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
                    gap: '0.5rem',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setCoverImageUrl('')}
                    style={{
                      height: 72,
                      borderRadius: 8,
                      cursor: 'pointer',
                      border: `2px solid ${!coverImageUrl ? 'var(--accent)' : 'var(--border)'}`,
                      background: 'var(--surface)',
                      color: 'var(--text-soft)',
                      fontSize: '0.75rem',
                    }}
                  >
                    不用封面
                  </button>
                  {images.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setCoverImageUrl(img.url)}
                      style={{
                        padding: 0,
                        border: `2px solid ${coverImageUrl === img.url ? 'var(--accent)' : 'var(--border)'}`,
                        borderRadius: 8,
                        overflow: 'hidden',
                        cursor: 'pointer',
                        background: 'none',
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt={img.caption ?? ''}
                        style={{ width: '100%', height: 72, objectFit: 'cover', display: 'block' }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="card" style={{ padding: '1.25rem' }}>
            <label className="label" htmlFor="content">
              正文（Markdown）
            </label>
            <p className="hint" style={{ marginBottom: '0.5rem' }}>
              图片用 <code>![图注](链接)</code>；视频单独占一行，写成 <code>:::video 链接 &quot;图注&quot;</code>。
            </p>
            <textarea
              id="content"
              className="textarea"
              rows={26}
              value={contentMd}
              onChange={(e) => setContentMd(e.target.value)}
              style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.875rem', lineHeight: 1.7 }}
            />
          </div>
        </div>
      ) : (
        <article className="card" style={{ padding: 'clamp(1.5rem, 4vw, 3rem)' }}>
          {coverImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverImageUrl}
              alt=""
              style={{
                width: '100%',
                maxHeight: 380,
                objectFit: 'cover',
                borderRadius: 12,
                marginBottom: '1.75rem',
                border: '1px solid var(--border)',
              }}
            />
          ) : null}
          <h1 style={{ fontSize: 'clamp(1.5rem, 3.5vw, 2.125rem)', fontWeight: 800, lineHeight: 1.3 }}>{title}</h1>
          {subtitle ? (
            <p style={{ marginTop: '0.625rem', fontSize: '1.0625rem', color: 'var(--text-soft)' }}>{subtitle}</p>
          ) : null}
          <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap', margin: '1rem 0 2rem' }}>
            <span className="chip">{CATEGORIES.find((c) => c.key === category)?.label}</span>
            {post.readingMinutes ? <span className="chip">约 {post.readingMinutes} 分钟</span> : null}
            {(post.tags ?? []).map((t) => (
              <span key={t} className="chip">
                #{t}
              </span>
            ))}
          </div>
          <ArticleBody markdown={contentMd} />
        </article>
      )}
    </div>
  );
}

export default PostEditor;
