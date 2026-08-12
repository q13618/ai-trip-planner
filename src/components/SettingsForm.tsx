'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SafeTenant } from '@/lib/tenants';

export function SettingsForm({
  tenant,
  canManage,
  platformKeyConfigured,
}: {
  /** 不含 API Key 明文，只带一个 hasGeminiKey 标记 */
  tenant: SafeTenant;
  canManage: boolean;
  platformKeyConfigured: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(tenant.name);
  const [slug, setSlug] = useState(tenant.slug);
  const [tagline, setTagline] = useState(tenant.tagline ?? '');
  const [about, setAbout] = useState(tenant.about ?? '');
  const [accentColor, setAccentColor] = useState(tenant.accentColor ?? '#2563eb');
  const [isPublic, setIsPublic] = useState(tenant.isPublic);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/tenant', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name,
          slug,
          tagline: tagline || null,
          about: about || null,
          accentColor,
          isPublic,
          ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '保存失败');
      setSlug(data.tenant.slug);
      setGeminiApiKey('');
      setMessage('已保存');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function clearKey() {
    setSaving(true);
    await fetch('/api/tenant', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ geminiApiKey: null }),
    });
    setSaving(false);
    setMessage('已清除本站点的 Gemini Key，之后会使用平台默认 Key');
    router.refresh();
  }

  return (
    <form onSubmit={save} style={{ display: 'grid', gap: '1.25rem', maxWidth: 680 }}>
      <section className="card" style={{ padding: '1.25rem', display: 'grid', gap: '1rem' }}>
        <div>
          <label className="label" htmlFor="name">
            站点名称
          </label>
          <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} disabled={!canManage} />
        </div>
        <div>
          <label className="label" htmlFor="slug">
            站点地址
          </label>
          <input id="slug" className="input" value={slug} onChange={(e) => setSlug(e.target.value)} disabled={!canManage} />
          <p className="hint" style={{ marginTop: '0.375rem' }}>
            公开访问地址：/blog/{slug}
          </p>
        </div>
        <div>
          <label className="label" htmlFor="tagline">
            一句话简介
          </label>
          <input id="tagline" className="input" value={tagline} onChange={(e) => setTagline(e.target.value)} disabled={!canManage} />
        </div>
        <div>
          <label className="label" htmlFor="about">
            关于
          </label>
          <textarea id="about" className="textarea" rows={4} value={about} onChange={(e) => setAbout(e.target.value)} disabled={!canManage} />
        </div>
        <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <label className="label" htmlFor="accent">
              主题色
            </label>
            <input
              id="accent"
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              disabled={!canManage}
              style={{ width: 56, height: 34, border: '1px solid var(--border)', borderRadius: 8, background: 'none' }}
            />
          </div>
          <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.875rem', marginTop: '1.25rem' }}>
            <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} disabled={!canManage} />
            公开这个站点（关闭后已发布的文章也不对外可见）
          </label>
        </div>
      </section>

      <section className="card" style={{ padding: '1.25rem' }}>
        <label className="label" htmlFor="gemini">
          本站点专属的 Gemini API Key
        </label>
        <p className="hint" style={{ marginBottom: '0.5rem' }}>
          {tenant.hasGeminiKey
            ? '当前已设置专属 Key（不回显）。留空保存不会改动它。'
            : platformKeyConfigured
              ? '当前使用平台默认 Key。填入后本站点的生成将走你自己的额度。'
              : '平台还没有配置默认 Key，必须在这里填一个才能生成文章。'}
        </p>
        <input
          id="gemini"
          className="input"
          type="password"
          autoComplete="off"
          value={geminiApiKey}
          onChange={(e) => setGeminiApiKey(e.target.value)}
          placeholder="AIza…"
          disabled={!canManage}
        />
        {tenant.hasGeminiKey && canManage ? (
          <button type="button" className="btn btn-ghost" style={{ marginTop: '0.75rem' }} onClick={clearKey} disabled={saving}>
            清除专属 Key
          </button>
        ) : null}
      </section>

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

      {canManage ? (
        <div>
          <button className="btn btn-primary" disabled={saving}>
            {saving ? '保存中…' : '保存设置'}
          </button>
        </div>
      ) : (
        <p className="hint">你是这个站点的作者，只有所有者或管理员能修改设置。</p>
      )}
    </form>
  );
}

export default SettingsForm;
