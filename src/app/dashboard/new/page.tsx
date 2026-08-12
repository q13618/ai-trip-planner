import ComposeForm from '@/components/ComposeForm';
import { requireTenantContext } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: '写一篇' };

export default async function NewPostPage() {
  const { tenant } = await requireTenantContext();
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY || tenant.geminiApiKey);

  return (
    <>
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>写一篇</h1>
        <p className="hint" style={{ marginTop: '0.25rem' }}>
          主题 + 立意是必须你自己想清楚的，剩下的资料、配图、结构交给 Muse。
        </p>
      </div>
      <ComposeForm hasGeminiKey={hasGeminiKey} />
    </>
  );
}
