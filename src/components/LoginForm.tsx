'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type Step = 'email' | 'code';

export function LoginForm({ redirectTo = '/dashboard' }: { redirectTo?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step === 'code') codeInput.current?.focus();
  }, [step]);

  async function requestCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError('');
    setPending(true);
    try {
      const res = await fetch('/api/auth/request-code', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '发送失败');

      setStep('code');
      setCooldown(60);
      setNotice(
        data.devCode
          ? `本地开发模式：验证码是 ${data.devCode}（未配置 Resend，邮件没有真的发出）`
          : `验证码已发到 ${email}，${data.ttlMinutes} 分钟内有效`,
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setPending(true);
    try {
      const res = await fetch('/api/auth/verify-code', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '验证失败');

      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setPending(false);
    }
  }

  return (
    <div className="card" style={{ padding: '2rem', maxWidth: 400, width: '100%' }}>
      <h1 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.375rem' }}>
        {step === 'email' ? '登录 Muse' : '输入验证码'}
      </h1>
      <p className="hint" style={{ marginBottom: '1.5rem' }}>
        {step === 'email'
          ? '用邮箱收验证码即可登录，没有账号会自动为你创建一个博客空间。'
          : `我们给 ${email} 发了一个 6 位数字验证码。`}
      </p>

      {step === 'email' ? (
        <form onSubmit={requestCode}>
          <label className="label" htmlFor="email">
            邮箱地址
          </label>
          <input
            id="email"
            className="input"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <button className="btn btn-primary" style={{ width: '100%', marginTop: '1rem' }} disabled={pending || !email}>
            {pending ? '发送中…' : '发送验证码'}
          </button>
        </form>
      ) : (
        <form onSubmit={verify}>
          <label className="label" htmlFor="code">
            6 位验证码
          </label>
          <input
            id="code"
            ref={codeInput}
            className="input"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            style={{ letterSpacing: '0.5em', fontSize: '1.125rem', textAlign: 'center' }}
            required
          />
          <button
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '1rem' }}
            disabled={pending || code.length !== 6}
          >
            {pending ? '验证中…' : '登录'}
          </button>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.875rem' }}>
            <button
              type="button"
              className="hint"
              style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
              onClick={() => {
                setStep('email');
                setCode('');
                setNotice('');
              }}
            >
              换个邮箱
            </button>
            <button
              type="button"
              className="hint"
              style={{
                background: 'none',
                border: 0,
                cursor: cooldown > 0 ? 'default' : 'pointer',
                padding: 0,
                opacity: cooldown > 0 ? 0.5 : 1,
              }}
              disabled={cooldown > 0 || pending}
              onClick={() => requestCode()}
            >
              {cooldown > 0 ? `${cooldown}s 后可重发` : '重新发送'}
            </button>
          </div>
        </form>
      )}

      {notice ? (
        <p className="hint" style={{ marginTop: '1rem', color: 'var(--accent)' }}>
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="hint" style={{ marginTop: '0.75rem', color: '#dc2626' }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default LoginForm;
