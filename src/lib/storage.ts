import 'server-only';
import { randomUUID } from 'crypto';

export type StoredFile = {
  url: string;
  pathname: string;
  size: number;
  contentType: string;
};

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100MB

export function classifyUpload(contentType: string): 'image' | 'video' | null {
  if (IMAGE_TYPES.includes(contentType)) return 'image';
  if (VIDEO_TYPES.includes(contentType)) return 'video';
  return null;
}

export function assertUploadAllowed(file: File) {
  const kind = classifyUpload(file.type);
  if (!kind) {
    throw new Error(`不支持的文件类型：${file.type || '未知'}。图片支持 JPG/PNG/WebP/GIF/AVIF，视频支持 MP4/WebM/MOV。`);
  }
  const limit = kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size > limit) {
    throw new Error(`文件过大（${(file.size / 1024 / 1024).toFixed(1)}MB），${kind === 'image' ? '图片' : '视频'}上限为 ${limit / 1024 / 1024}MB。`);
  }
  return kind;
}

function safeName(name: string) {
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
  return `${randomUUID()}${ext.replace(/[^a-z0-9.]/g, '')}`;
}

/**
 * 存储驱动：生产用 Vercel Blob，本地开发写 public/uploads。
 * 换 S3/R2 时只需要在这里加一个分支。
 */
export async function storeFile(tenantId: string, file: File): Promise<StoredFile> {
  assertUploadAllowed(file);
  const pathname = `tenants/${tenantId}/${safeName(file.name || 'upload')}`;
  const driver = process.env.STORAGE_DRIVER || (process.env.BLOB_READ_WRITE_TOKEN ? 'vercel-blob' : 'local');

  if (driver === 'vercel-blob') {
    const { put } = await import('@vercel/blob');
    const blob = await put(pathname, file, {
      access: 'public',
      contentType: file.type,
      addRandomSuffix: false,
    });
    return { url: blob.url, pathname, size: file.size, contentType: file.type };
  }

  const { mkdir, writeFile } = await import('fs/promises');
  const { join, dirname } = await import('path');
  const target = join(process.cwd(), 'public', 'uploads', pathname);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, Buffer.from(await file.arrayBuffer()));
  return {
    url: `/uploads/${pathname}`,
    pathname,
    size: file.size,
    contentType: file.type,
  };
}
