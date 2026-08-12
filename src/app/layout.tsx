import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Muse — AI 协作的多租户博客平台',
    template: '%s · Muse',
  },
  description:
    '给一个主题和一个立意，Muse 会收集资料、整理素材，写成一篇图文并茂的博客。支持多租户，每个人都有自己独立的博客空间。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
