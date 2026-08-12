import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { splitContent } from '@/lib/markdown';

function VideoEmbed({ url, caption }: { url: string; caption?: string }) {
  const isEmbeddable = /youtube\.com\/embed\//.test(url);

  return (
    <figure style={{ margin: '1.75rem 0 0.5rem' }}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          paddingTop: '56.25%',
          borderRadius: 12,
          overflow: 'hidden',
          border: '1px solid var(--border)',
          background: '#000',
        }}
      >
        {isEmbeddable ? (
          <iframe
            src={url}
            title={caption ?? '视频'}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
          />
        ) : (
          <video
            src={url}
            controls
            playsInline
            preload="metadata"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          />
        )}
      </div>
      {caption ? (
        <figcaption
          style={{
            fontFamily: 'var(--font-sans)',
            fontSize: '0.8125rem',
            color: 'var(--text-soft)',
            marginTop: '0.5rem',
            lineHeight: 1.6,
          }}
        >
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

/**
 * 正文渲染。react-markdown 默认不解析原始 HTML，
 * 所以模型生成的内容即使夹带标签也不会变成可执行的 DOM。
 */
export function ArticleBody({ markdown }: { markdown: string }) {
  const segments = splitContent(markdown);

  return (
    <div className="article">
      {segments.map((segment, i) =>
        segment.type === 'video' ? (
          <VideoEmbed key={i} url={segment.url} caption={segment.caption} />
        ) : (
          <ReactMarkdown
            key={i}
            remarkPlugins={[remarkGfm]}
            components={{
              table: ({ children }) => <div className="table-scroll">{children}</div>,
              a: ({ children, href }) => (
                <a href={href} target="_blank" rel="noopener noreferrer nofollow">
                  {children}
                </a>
              ),
              // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
              img: ({ src, alt }) => (
                <figure style={{ margin: '1.75rem 0 0.5rem' }}>
                  {/* 素材来自任意外站，交给浏览器原生 img 处理最稳妥 */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={typeof src === 'string' ? src : ''} alt={alt ?? ''} loading="lazy" />
                  {alt ? (
                    <figcaption
                      style={{
                        fontFamily: 'var(--font-sans)',
                        fontSize: '0.8125rem',
                        color: 'var(--text-soft)',
                        marginTop: '0.5rem',
                        lineHeight: 1.6,
                      }}
                    >
                      {alt}
                    </figcaption>
                  ) : null}
                </figure>
              ),
            }}
          >
            {segment.content}
          </ReactMarkdown>
        ),
      )}
    </div>
  );
}

export default ArticleBody;
