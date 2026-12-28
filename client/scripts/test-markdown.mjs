// Run: node --experimental-strip-types scripts/test-markdown.mjs
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import rehypeHighlight from 'rehype-highlight';
import {
  copyMarkdownCode,
  MAX_POST_LENGTH,
  remarkSocialLinks,
  safeMarkdownHref,
} from '../src/lib/markdown.ts';

const render = (source) =>
  renderToStaticMarkup(
    createElement(ReactMarkdown, {
      remarkPlugins: [remarkGfm, remarkSocialLinks],
      rehypePlugins: [rehypeSanitize, [rehypeHighlight, { detect: true, ignoreMissing: true }]],
      components: {
        pre: ({ children }) =>
          createElement('figure', { className: 'markdown-code-block' },
            createElement('figcaption', null, 'Code'),
            createElement('pre', null, children)),
        code: ({ className, children }) => createElement('code', { className }, children),
        table: ({ children }) =>
          createElement('div', { className: 'markdown-table-scroll' },
            createElement('table', null, children)),
      },
      children: source,
    }),
  );

{
  const html = render(
    '# Heading\n\n**bold** *italic* ~~strike~~\n\n- one\n- [x] done\n\n> quoted\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n`inline`\n\n[site](https://example.com)\n\n#Chirpergram @alice',
  );
  for (const fragment of ['<h1>Heading</h1>', '<strong>bold</strong>', '<em>italic</em>', '<del>strike</del>', '<input', '<blockquote>', '<table>', '<code>inline</code>', 'href="https://example.com"', 'href="/hashtag/chirpergram"', 'href="/alice"']) {
    assert.ok(html.includes(fragment), `renders ${fragment}`);
  }
}

{
  const html = render('```typescript\nconst count: number = 42;\n```');
  assert.match(html, /language-typescript/);
  assert.match(html, /hljs/);
  assert.match(html, /hljs-number/);
}

{
  const html = render(
    '<script>alert(1)</script><img src=x onerror=alert(1)>\n\n[x](javascript:alert%281%29)',
  );
  assert.doesNotMatch(html, /<script|onerror|href="javascript:/i);
  assert.equal(safeMarkdownHref('javascript:alert(1)'), null);
  assert.equal(safeMarkdownHref('data:text/html,hi'), null);
  assert.equal(safeMarkdownHref('//evil.example/path'), null);
  assert.equal(safeMarkdownHref('https://example.com'), 'https://example.com');
  assert.equal(safeMarkdownHref('mailto:test@example.com'), 'mailto:test@example.com');
}

{
  const longSource = `\`\`\`python\n${Array.from({ length: 600 }, (_, i) => `print(${i})`).join('\n')}\n\`\`\``;
  const html = render(longSource);
  const text = html.replace(/<[^>]+>/g, '');
  assert.match(text, /print\(599\)/, 'long blocks retain their final line');
  assert.equal(MAX_POST_LENGTH, 10_000);

  let copied = '';
  await copyMarkdownCode('line one\nline two', { writeText: async (value) => { copied = value; } });
  assert.equal(copied, 'line one\nline two');
  await assert.rejects(() => copyMarkdownCode('code', undefined), /Clipboard access is unavailable/);
}

{
  const plain = render('A plain post with #tag and @person.');
  assert.match(plain, /A plain post with/);
  assert.match(plain, /href="\/hashtag\/tag"/);
  assert.match(plain, /href="\/person"/);
}

console.log('markdown tests passed');
