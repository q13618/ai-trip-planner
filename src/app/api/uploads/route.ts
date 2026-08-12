import { db } from '@/db';
import { mediaAssets } from '@/db/schema';
import { requireTenantContext } from '@/lib/auth/session';
import { classifyUpload, storeFile } from '@/lib/storage';
import { fail, handleError, ok } from '@/lib/api';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const { tenant, user } = await requireTenantContext();
    const form = await request.formData();
    const files = form.getAll('files').filter((f): f is File => f instanceof File);
    if (files.length === 0) return fail('没有收到文件');
    if (files.length > 10) return fail('一次最多上传 10 个文件');

    const saved = [];
    for (const file of files) {
      const kind = classifyUpload(file.type);
      if (!kind) return fail(`不支持的文件类型：${file.type || file.name}`);

      const stored = await storeFile(tenant.id, file);
      const [asset] = await db
        .insert(mediaAssets)
        .values({
          tenantId: tenant.id,
          uploadedBy: user.id,
          kind,
          origin: 'user',
          url: stored.url,
          mimeType: stored.contentType,
          sizeBytes: stored.size,
          caption: file.name.replace(/\.[^.]+$/, ''),
        })
        .returning();
      saved.push(asset);
    }

    return ok({ assets: saved });
  } catch (err) {
    return handleError(err);
  }
}
