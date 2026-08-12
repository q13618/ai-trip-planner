import Link from 'next/link';
import { redirect } from 'next/navigation';
import LoginForm from '@/components/LoginForm';
import { getCurrentUser } from '@/lib/auth/session';

export const metadata = { title: '登录' };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect('/dashboard');

  return (
    <main
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1rem',
        gap: '1.5rem',
      }}
    >
      <Link href="/" style={{ fontWeight: 700, fontSize: '1.125rem', textDecoration: 'none', color: 'var(--text)' }}>
        Muse
      </Link>
      <LoginForm />
      <p className="hint" style={{ maxWidth: 400, textAlign: 'center' }}>
        登录即表示你同意我们只把你的邮箱用于登录与通知。验证码在数据库中以哈希形式存储。
      </p>
    </main>
  );
}
