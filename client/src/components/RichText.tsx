import { Children, isValidElement, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { copyMarkdownCode, remarkSocialLinks, safeMarkdownHref } from '../lib/markdown';

function textContent(value: ReactNode): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(textContent).join('');
  if (isValidElement<{ children?: ReactNode }>(value)) return textContent(value.props.children);
  return '';
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const codeElement = Children.toArray(children).find((child) =>
    isValidElement<{ className?: string; children?: ReactNode }>(child),
  );
  const code = isValidElement<{ className?: string; children?: ReactNode }>(codeElement)
    ? codeElement
    : null;
  const language = code?.props.className?.match(/language-([\w-]+)/)?.[1];

  async function copyCode() {
    try {
      await copyMarkdownCode(textContent(code?.props.children ?? children), navigator.clipboard);
      setCopied(true);
      setCopyError(false);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      setCopyError(true);
    }
  }

  return (
    <figure className="markdown-code-block" onClick={(event) => event.stopPropagation()}>
      <figcaption className="markdown-code-header">
        <span>{language || 'Code'}</span>
        <button type="button" onClick={copyCode} className="markdown-copy-button" aria-label="Copy code">
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copyError ? 'Copy failed' : copied ? 'Copied' : 'Copy'}
        </button>
      </figcaption>
      <pre className="markdown-code-scroll">
        <code className={code?.props.className}>{code?.props.children ?? children}</code>
      </pre>
    </figure>
  );
}

export function RichText({ text }: { text: string }) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkSocialLinks]}
        rehypePlugins={[
          rehypeSanitize,
          [rehypeHighlight, { detect: true, ignoreMissing: true }],
        ]}
        components={{
          a({ href, children }) {
            const safeHref = safeMarkdownHref(href);
            if (!safeHref) return <>{children}</>;
            if (safeHref.startsWith('/hashtag/')) {
              return (
                <Link to={safeHref} className="markdown-link" onClick={(event) => event.stopPropagation()}>
                  {children}
                </Link>
              );
            }
            if (safeHref.startsWith('/') && /^\/[\w-]+\/?$/.test(safeHref)) {
              return (
                <Link to={safeHref} className="markdown-link" onClick={(event) => event.stopPropagation()}>
                  {children}
                </Link>
              );
            }
            const external = /^https?:\/\//i.test(safeHref);
            return (
              <a
                href={safeHref}
                target={external ? '_blank' : undefined}
                rel={external ? 'noopener noreferrer nofollow' : undefined}
                className="markdown-link"
                onClick={(event) => event.stopPropagation()}
              >
                {children}
              </a>
            );
          },
          pre: CodeBlock,
          code({ className, children }) {
            return <code className={className}>{children}</code>;
          },
          table({ children }) {
            return (
              <div className="markdown-table-scroll">
                <table>{children}</table>
              </div>
            );
          },
          input({ checked, type }) {
            return <input type={type} checked={checked} disabled aria-label="Task status" />;
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
