import Link from 'next/link';
import { getCurrentUser } from '@/lib/auth/session';
import { CATEGORIES } from '@/lib/categories';

export const dynamic = 'force-dynamic';

const STEPS = [
  { n: '01', title: '给一个主题', body: '一句话描述、一个网页链接、一个 YouTube 链接，或者直接传图片和视频。' },
  { n: '02', title: '写下你的立意', body: '这篇文章想表达什么。立意是骨头，资料只是肉——它决定了整篇文章往哪儿走。' },
  { n: '03', title: '模型收集与整理', body: '抓取你给的链接、检索相关资料与视频，交给 Gemini 组织成有结构的长文。' },
  { n: '04', title: '你来定稿', body: '生成的是草稿。你可以改标题、改正文、换封面，满意了再一键发布。' },
];

export default async function HomePage() {
  const user = await getCurrentUser();

  return (
    <main style={{ minHeight: '100dvh' }}>
      <header
        style={{
          maxWidth: 1040,
          margin: '0 auto',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span style={{ fontWeight: 700, fontSize: '1.0625rem' }}>Muse</span>
        <nav style={{ display: 'flex', gap: '0.5rem' }}>
          {user ? (
            <Link className="btn btn-primary" href="/dashboard">
              进入工作台
            </Link>
          ) : (
            <Link className="btn btn-primary" href="/login">
              登录 / 注册
            </Link>
          )}
        </nav>
      </header>

      <section style={{ maxWidth: 1040, margin: '0 auto', padding: '3.5rem 1.5rem 2rem' }}>
        <p className="chip" style={{ marginBottom: '1.25rem' }}>
          多租户 · 邮箱验证码登录 · Gemini 驱动
        </p>
        <h1
          style={{
            fontSize: 'clamp(2rem, 5vw, 3.25rem)',
            lineHeight: 1.18,
            fontWeight: 800,
            letterSpacing: '-0.02em',
            maxWidth: 720,
          }}
        >
          把一个念头，写成一篇图文并茂的博客
        </h1>
        <p
          style={{
            marginTop: '1.25rem',
            fontSize: '1.0625rem',
            lineHeight: 1.75,
            color: 'var(--text-soft)',
            maxWidth: 620,
          }}
        >
          你提供主题和立意，Muse 负责查资料、配图配视频、组织结构。写出来的是草稿，
          最终拍板的永远是你。
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '2rem', flexWrap: 'wrap' }}>
          <Link className="btn btn-primary" href={user ? '/dashboard/new' : '/login'}>
            开始写第一篇
          </Link>
          <a className="btn btn-ghost" href="#how">
            看看它怎么工作
          </a>
        </div>
      </section>

      <section style={{ maxWidth: 1040, margin: '0 auto', padding: '2rem 1.5rem' }}>
        <h2 style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-soft)', marginBottom: '1rem' }}>
          四个分类，四种写法
        </h2>
        <div
          style={{
            display: 'grid',
            gap: '0.875rem',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          }}
        >
          {CATEGORIES.map((c) => (
            <div key={c.key} className="card" style={{ padding: '1.25rem' }}>
              <div style={{ fontSize: '1.375rem', marginBottom: '0.5rem' }}>{c.emoji}</div>
              <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>{c.label}</div>
              <p className="hint">{c.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" style={{ maxWidth: 1040, margin: '0 auto', padding: '2.5rem 1.5rem 4rem' }}>
        <h2 style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-soft)', marginBottom: '1rem' }}>
          它怎么工作
        </h2>
        <div
          style={{
            display: 'grid',
            gap: '0.875rem',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          }}
        >
          {STEPS.map((s) => (
            <div key={s.n} className="card" style={{ padding: '1.25rem' }}>
              <div
                style={{
                  fontFamily: 'ui-monospace, monospace',
                  fontSize: '0.75rem',
                  color: 'var(--accent)',
                  marginBottom: '0.625rem',
                }}
              >
                {s.n}
              </div>
              <div style={{ fontWeight: 600, marginBottom: '0.375rem' }}>{s.title}</div>
              <p className="hint">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer
        style={{
          borderTop: '1px solid var(--border)',
          padding: '1.5rem',
          textAlign: 'center',
        }}
      >
        <p className="hint">Muse · 一个人也能用，很多人也能用</p>
      </footer>
    </main>
  );
}
