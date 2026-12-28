export const MAX_POST_LENGTH = 10_000;

interface MarkdownNode {
  type: string;
  value?: string;
  url?: string;
  children?: MarkdownNode[];
}

const SOCIAL_TOKEN = /([#@][\w]+)/g;

function isMarkdownNode(value: unknown): value is MarkdownNode {
  return !!value && typeof value === 'object' && 'type' in value && typeof value.type === 'string';
}

function linkifySocialText(value: string): MarkdownNode[] {
  const nodes: MarkdownNode[] = [];
  let cursor = 0;
  for (const match of value.matchAll(SOCIAL_TOKEN)) {
    const token = match[0];
    const index = match.index ?? 0;
    if (index > cursor) nodes.push({ type: 'text', value: value.slice(cursor, index) });
    const isHashtag = token.startsWith('#');
    const path = isHashtag
      ? `/hashtag/${encodeURIComponent(token.slice(1).toLowerCase())}`
      : `/${token.slice(1)}`;
    nodes.push({
      type: 'link',
      url: path,
      children: [{ type: 'text', value: token }],
    });
    cursor = index + token.length;
  }
  if (cursor < value.length) nodes.push({ type: 'text', value: value.slice(cursor) });
  return nodes.length ? nodes : [{ type: 'text', value }];
}

export function remarkSocialLinks() {
  return (tree: unknown) => {
    function visit(node: MarkdownNode) {
      if (!Array.isArray(node.children) || ['link', 'linkReference', 'code', 'inlineCode', 'html'].includes(node.type)) {
        return;
      }

      node.children = node.children.flatMap((child) => {
        if (child.type === 'text' && typeof child.value === 'string') return linkifySocialText(child.value);
        visit(child);
        return [child];
      });
    }

    if (isMarkdownNode(tree)) visit(tree);
  };
}

export function safeMarkdownHref(href: string | undefined): string | null {
  if (!href || /[\u0000-\u001f]/.test(href)) return null;
  if (href.startsWith('//') || href.startsWith('\\\\')) return null;
  if (/^mailto:/i.test(href)) {
    return /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(href) ? href : null;
  }
  try {
    const url = new URL(href, 'https://chirpergram.invalid');
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (url.origin !== 'https://chirpergram.invalid' && !/^https?:\/\//i.test(href)) return null;
    return href;
  } catch {
    return null;
  }
}

export async function copyMarkdownCode(
  text: string,
  clipboard: Pick<Clipboard, 'writeText'> | undefined,
): Promise<void> {
  if (!clipboard) throw new Error('Clipboard access is unavailable');
  await clipboard.writeText(text);
}
