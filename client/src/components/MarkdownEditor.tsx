import { useState, type KeyboardEvent, type ReactNode, type RefObject, type SelectHTMLAttributes } from 'react';
import {
  Bold,
  Code2,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
} from 'lucide-react';
import { RichText } from './RichText';

type Format = 'bold' | 'italic' | 'link' | 'heading' | 'bullet' | 'numbered' | 'quote' | 'inlineCode' | 'codeBlock';

const TOOLS: Array<{ format: Format; label: string; icon: typeof Bold }> = [
  { format: 'bold', label: 'Bold', icon: Bold },
  { format: 'italic', label: 'Italic', icon: Italic },
  { format: 'link', label: 'Link', icon: Link2 },
  { format: 'heading', label: 'Heading', icon: Heading2 },
  { format: 'bullet', label: 'Bulleted list', icon: List },
  { format: 'numbered', label: 'Numbered list', icon: ListOrdered },
  { format: 'quote', label: 'Quote', icon: Quote },
  { format: 'inlineCode', label: 'Inline code', icon: Code2 },
  { format: 'codeBlock', label: 'Code block', icon: Code2 },
];

interface Props {
  value: string;
  onChange: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement>;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onSelect?: SelectHTMLAttributes<HTMLTextAreaElement>['onSelect'];
  onBlur?: SelectHTMLAttributes<HTMLTextAreaElement>['onBlur'];
  placeholder?: string;
  rows: number;
  maxLength: number;
  autoFocus?: boolean;
  compact?: boolean;
  children?: ReactNode;
}

export function MarkdownEditor({
  value,
  onChange,
  textareaRef,
  onKeyDown,
  onSelect,
  onBlur,
  placeholder,
  rows,
  maxLength,
  autoFocus,
  compact,
  children,
}: Props) {
  const [preview, setPreview] = useState(false);

  function formatText(format: Format) {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart ?? value.length;
    const end = textarea.selectionEnd ?? start;
    const selected = value.slice(start, end);
    let next = value;
    let selectionStart = start;
    let selectionEnd = end;

    if (format === 'heading' || format === 'bullet' || format === 'numbered' || format === 'quote') {
      const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const lineEnd = value.indexOf('\n', end);
      const through = lineEnd === -1 ? value.length : lineEnd;
      const lines = value.slice(lineStart, through).split('\n');
      const prefix = format === 'heading' ? '# ' : format === 'bullet' ? '- ' : format === 'numbered' ? '1. ' : '> ';
      const formatted = lines.map((line) => `${prefix}${line}`).join('\n');
      next = value.slice(0, lineStart) + formatted + value.slice(through);
      selectionStart = lineStart;
      selectionEnd = lineStart + formatted.length;
    } else {
      const markers =
        format === 'bold' ? ['**', '**'] :
        format === 'italic' ? ['*', '*'] :
        format === 'link' ? ['[', '](https://)'] :
        format === 'inlineCode' ? ['`', '`'] :
        ['```\n', '\n```'];
      const selectedText = selected || (format === 'link' ? 'link text' : format === 'codeBlock' ? 'code' : 'text');
      const replacement = `${markers[0]}${selectedText}${markers[1]}`;
      next = value.slice(0, start) + replacement + value.slice(end);
      selectionStart = start + markers[0].length;
      selectionEnd = selectionStart + selectedText.length;
      if (format === 'link') {
        selectionStart = start + markers[0].length + selectedText.length + 2;
        selectionEnd = selectionStart + 'https://'.length;
      }
    }

    if (next.length > maxLength) return;
    onChange(next);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(selectionStart, selectionEnd);
    });
  }

  return (
    <div className={`markdown-editor ${compact ? 'markdown-editor-compact' : ''}`}>
      <div className="markdown-toolbar" role="toolbar" aria-label="Markdown formatting">
        <div className="markdown-tools">
          {TOOLS.map(({ format, label, icon: Icon }) => (
            <button
              key={format}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => formatText(format)}
              className="markdown-tool-button"
              aria-label={label}
              title={label}
            >
              <Icon size={16} strokeWidth={2} />
            </button>
          ))}
        </div>
        <div className="markdown-mode-switch" aria-label="Editor mode">
          <button type="button" onClick={() => setPreview(false)} aria-pressed={!preview}>
            Write
          </button>
          <button type="button" onClick={() => setPreview(true)} aria-pressed={preview}>
            Preview
          </button>
        </div>
      </div>
      {preview ? (
        <div className="markdown-preview">
          {value.trim() ? <RichText text={value} /> : <p className="text-sm text-stone-500">Nothing to preview yet.</p>}
        </div>
      ) : (
        <div className="relative">
          <textarea
            ref={textareaRef}
            autoFocus={autoFocus}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={onKeyDown}
            onSelect={onSelect}
            onBlur={onBlur}
            placeholder={placeholder}
            rows={rows}
            maxLength={maxLength}
            className="markdown-source w-full resize-y bg-transparent text-[16px] leading-7 outline-none placeholder:text-stone-500"
          />
          {children}
        </div>
      )}
    </div>
  );
}
