import { destroySession } from '@/lib/auth/session';
import { handleError, ok } from '@/lib/api';

export const runtime = 'nodejs';

export async function POST() {
  try {
    await destroySession();
    return ok({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
