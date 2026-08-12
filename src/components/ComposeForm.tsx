'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CATEGORIES } from '@/lib/categories';
import type { Category } from '@/db/schema';

type Asset = { id: string; url: string; kind: string; caption: string | null };
type TraceItem = { step: string; detail?: string; at: string };

const YT_RE = /(?:youtube\.com|youtu\.be)/i;

export function ComposeForm({ hasGeminiKey }: { hasGeminiKey: boolean }) {
  const router = useRouter();
  const [topic, setTopic] = useState('');
  const [thesis, setThesis] = useState('');
  const [category, setCategory] = useState<Category>('professional');
  const [urlInput, setUrlInput] = useState('');
  const [urls, setUrls] = useState<string[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [tone, setTone] = useState('');
  const [targetWords, setTargetWords] = useState(1600);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [running, setRunning] = useState(false);
  const [trace, setTrace] = useState<TraceItem[]>([]);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (pollTimer.current) clearInterval(pollTimer.current); }, []);

  function addUrl() {
    const value = urlInput.trim();
    if (!value) return;
    try {
      new URL(value);
    } catch {
      setError('请填入完整的链接，比如 https://example.com/article');
      return;
    }
    if (!urls.includes(value)) setUrls([...urls, value]);
    setUrlInput('');
    setError('');
  }

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      const form = new FormData();
      for (const file of Array.from(files)) form.append('files', file);
      const res = await fetch('/api/uploads', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '上传失败');
      setAssets((prev) => [...prev, ...data.assets]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setTrace([]);
    setRunning(true);

    try {
      const createRes = await fetch('/api/generations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          topic,
          thesis,
          category,
          sourceUrls: urls,
          mediaIds: assets.map((a) => a.id),
          tone: tone || undefined,
          targetWords,
        }),
      });
      const created = await createRes.json();
      if (!createRes.ok) throw new Error(created.error ?? '创建任务失败');

      // 生成本身是一个长请求；同时轮询状态，把进度实时显示出来
      pollTimer.current = setInterval(async () => {
        try {
          const res = await fetch(`/api/generations/${created.id}`);
          if (!res.ok) return;
          const data = await res.json();
          if (Array.isArray(data.trace)) setTrace(data.trace);
        } catch {
          /* 轮询失败不影响主流程 */
        }
      }, 2500);

      const runRes = await fetch(`/api/generations/${created.id}/run`, { method: 'POST' });
      const result = await runRes.json();

      if (pollTimer.current) clearInterval(pollTimer.current);
      if (Array.isArray(result.trace)) setTrace(result.trace);

      if (!runRes.ok) throw new Error(result.error ?? '生成失败');
      if (result.status === 'failed') throw new Error(result.error ?? '生成失败');
      if (!result.post?.id) throw new Error('生成完成但没有拿到文章，请到文章列表查看');

      router.push(`/dashboard/posts/${result.post.id}`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setRunning(false);
    }
  }

  const canSubmit = topic.trim().length >= 4 && !running && !uploading;

  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: '1.5rem' }}>
      {!hasGeminiKey ? (
        <div
          className="card"
          style={{ padding: '0.875rem 1rem', borderColor: '#f59e0b', background: 'color-mix(in srgb, #f59e0b 8%, var(--surface))' }}
        >
          <p className="hint" style={{ color: 'var(--text)' }}>
            还没有配置 Gemini API Key。请在 Vercel 环境变量里设置 <code>GEMINI_API_KEY</code>，
            或者到「设置」里为这个站点单独填一个。
          </p>
        </div>
      ) : null}

      <section className="card" style={{ padding: '1.25rem' }}>
        <label className="label" htmlFor="topic">
          主题 <span style={{ color: '#dc2626' }}>*</span>
        </label>
        <p className="hint" style={{ marginBottom: '0.5rem' }}>
          用文字描述你想写什么。可以很随意——「上周去京都看红叶，人多得离谱但还是值得」这种就够了。
        </p>
        <textarea
          id="topic"
          className="textarea"
          rows={4}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="想写的主题…"
          required
        />
      </section>

      <section className="card" style={{ padding: '1.25rem' }}>
        <label className="label" htmlFor="thesis">
          立意：这篇文章想表达什么
        </label>
        <p className="hint" style={{ marginBottom: '0.5rem' }}>
          最影响成稿质量的一栏。写清楚你的观点或态度，模型会围绕它组织所有材料。
        </p>
        <textarea
          id="thesis"
          className="textarea"
          rows={3}
          value={thesis}
          onChange={(e) => setThesis(e.target.value)}
          placeholder="例如：想说明「热门景点的拥挤是可以被规划绕开的」，给同样想去的人一份可操作的建议。"
        />
      </section>

      <section className="card" style={{ padding: '1.25rem' }}>
        <span className="label">分类</span>
        <div
          style={{
            display: 'grid',
            gap: '0.625rem',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            marginTop: '0.25rem',
          }}
        >
          {CATEGORIES.map((c) => {
            const active = category === c.key;
            return (
              <button
                type="button"
                key={c.key}
                onClick={() => setCategory(c.key)}
                style={{
                  textAlign: 'left',
                  padding: '0.875rem',
                  borderRadius: 10,
                  border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                  background: active ? 'var(--accent-soft)' : 'var(--surface)',
                  cursor: 'pointer',
                  color: 'var(--text)',
                }}
              >
                <div style={{ fontSize: '1.125rem', marginBottom: '0.25rem' }}>{c.emoji}</div>
                <div style={{ fontWeight: 600, fontSize: '0.9375rem' }}>{c.label}</div>
                <div className="hint" style={{ marginTop: '0.125rem' }}>
                  {c.description}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card" style={{ padding: '1.25rem' }}>
        <span className="label">参考链接</span>
        <p className="hint" style={{ marginBottom: '0.5rem' }}>
          网页链接会被抓取正文，YouTube 链接会被识别成可嵌入的视频。
        </p>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            className="input"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addUrl();
              }
            }}
            placeholder="https://…"
          />
          <button type="button" className="btn btn-ghost" onClick={addUrl}>
            添加
          </button>
        </div>
        {urls.length > 0 ? (
          <ul style={{ marginTop: '0.75rem', display: 'grid', gap: '0.375rem' }}>
            {urls.map((url) => (
              <li
                key={url}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontSize: '0.8125rem',
                  color: 'var(--text-soft)',
                }}
              >
                <span className="chip">{YT_RE.test(url) ? '视频' : '网页'}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                  {url}
                </span>
                <button
                  type="button"
                  onClick={() => setUrls(urls.filter((u) => u !== url))}
                  style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--text-soft)' }}
                >
                  移除
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="card" style={{ padding: '1.25rem' }}>
        <span className="label">你的图片和视频</span>
        <p className="hint" style={{ marginBottom: '0.75rem' }}>
          图片会被模型「看到」后插进合适的段落；视频会内嵌在正文里。图片 ≤10MB，视频 ≤100MB。
        </p>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept="image/*,video/mp4,video/webm,video/quicktime"
          onChange={(e) => upload(e.target.files)}
          disabled={uploading}
          className="input"
          style={{ padding: '0.5rem' }}
        />
        {uploading ? (
          <p className="hint pulsing" style={{ marginTop: '0.5rem' }}>
            上传中…
          </p>
        ) : null}
        {assets.length > 0 ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
              gap: '0.5rem',
              marginTop: '0.875rem',
            }}
          >
            {assets.map((asset) => (
              <div key={asset.id} style={{ position: 'relative' }}>
                {asset.kind === 'image' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={asset.url}
                    alt={asset.caption ?? ''}
                    style={{ width: '100%', height: 78, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }}
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: 78,
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.25rem',
                      background: 'var(--accent-soft)',
                    }}
                  >
                    🎬
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setAssets(assets.filter((a) => a.id !== asset.id))}
                  style={{
                    position: 'absolute',
                    top: 4,
                    right: 4,
                    width: 20,
                    height: 20,
                    borderRadius: 999,
                    border: 0,
                    background: 'rgba(0,0,0,0.6)',
                    color: '#fff',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    lineHeight: 1,
                  }}
                  aria-label="移除"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section className="card" style={{ padding: '1.25rem' }}>
        <button
          type="button"
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="label"
          style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0, marginBottom: showAdvanced ? '0.75rem' : 0 }}
        >
          {showAdvanced ? '▾' : '▸'} 更多设置
        </button>
        {showAdvanced ? (
          <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <div>
              <label className="label" htmlFor="tone">
                语气
              </label>
              <input
                id="tone"
                className="input"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                placeholder="例如：克制、专业；或者轻松、带点自嘲"
              />
            </div>
            <div>
              <label className="label" htmlFor="words">
                目标字数：{targetWords}
              </label>
              <input
                id="words"
                type="range"
                min={600}
                max={4000}
                step={200}
                value={targetWords}
                onChange={(e) => setTargetWords(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>
          </div>
        ) : null}
      </section>

      {error ? (
        <p className="hint" style={{ color: '#dc2626' }}>
          {error}
        </p>
      ) : null}

      {running ? (
        <div className="card" style={{ padding: '1.25rem' }}>
          <p style={{ fontWeight: 600, marginBottom: '0.75rem' }} className="pulsing">
            正在生成…（收集资料 + 写作，通常需要 1-3 分钟，别关页面）
          </p>
          <ol style={{ display: 'grid', gap: '0.5rem' }}>
            {trace.map((item, i) => (
              <li key={i} className="hint" style={{ display: 'flex', gap: '0.5rem' }}>
                <span style={{ color: 'var(--accent)' }}>✓</span>
                <span>
                  {item.step}
                  {item.detail ? ` — ${item.detail}` : ''}
                </span>
              </li>
            ))}
            {trace.length === 0 ? <li className="hint">正在启动…</li> : null}
          </ol>
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: '0.75rem' }}>
        <button className="btn btn-primary" disabled={!canSubmit}>
          {running ? '生成中…' : '生成博客草稿'}
        </button>
      </div>
    </form>
  );
}

export default ComposeForm;
