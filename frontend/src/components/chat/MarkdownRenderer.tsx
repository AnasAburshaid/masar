'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { consumeTableBlock, TableAlignment } from '@/lib/markdownTables';

interface MarkdownRendererProps {
  content: string;
}

interface CodeBlockProps {
  language: string;
  code: string;
}

function sanitizeLinkUrl(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('#')
  ) {
    return trimmed;
  }
  return '#';
}

const CodeBlock: React.FC<CodeBlockProps> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="my-3.5 rounded-[var(--radius-md)] overflow-hidden border border-[var(--border-subtle)] bg-[#0F1219] text-[13px] max-w-full">
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-[#161B26] border-b border-white/10 text-[11px] text-slate-400 font-mono">
        <span className="uppercase font-medium tracking-wider text-slate-300">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
          title="Copy to clipboard"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={2.2} aria-hidden="true" />
              <span className="text-emerald-400 font-medium">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto font-mono text-slate-100 leading-relaxed text-[12.5px] max-w-full">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderTableCellContent(cell: string): React.ReactNode {
  const segments = cell.split(/<br\s*\/?>/gi);
  if (segments.length === 1) {
    return renderInlineText(cell);
  }
  return segments.map((seg, idx) => (
    <React.Fragment key={idx}>
      {idx > 0 && <br />}
      {renderInlineText(seg.trim())}
    </React.Fragment>
  ));
}

function getAlignmentClass(alignment: TableAlignment): string {
  if (alignment === 'center') return 'text-center';
  if (alignment === 'right') return 'text-right';
  return 'text-left';
}

function renderInlineText(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const inlineRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = inlineRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={match.index}
          className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-subtle)] text-[var(--brand-text)] font-mono text-[12.5px] border border-[var(--border-subtle)] break-words"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={match.index} className="font-semibold text-[var(--text-main)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={match.index} className="italic text-[var(--text-main)]">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('[') && token.includes('](')) {
      const closingBracket = token.indexOf('](');
      const linkText = token.slice(1, closingBracket);
      const linkUrl = sanitizeLinkUrl(token.slice(closingBracket + 2, -1));
      const isExternal = linkUrl.startsWith('http');
      tokens.push(
        <a
          key={match.index}
          href={linkUrl}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="text-[var(--brand-text)] underline underline-offset-2 hover:opacity-80 font-medium break-words"
        >
          {linkText}
        </a>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens.length > 0 ? tokens : [text];
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = React.memo(({ content }) => {
  const safeContent = typeof content === 'string' ? content : String(content ?? '');
  const blocks: React.ReactNode[] = [];
  const lines = safeContent.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // 1. Code Block detection
    if (line.trim().startsWith('```')) {
      const language = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // Skip closing ``` (or EOF if unclosed)
      blocks.push(
        <CodeBlock
          key={`code-${i}`}
          language={language}
          code={codeLines.join('\n')}
        />
      );
      continue;
    }

    // 2. Headings
    if (line.startsWith('### ')) {
      blocks.push(
        <h3
          key={`h3-${i}`}
          className="text-[15px] font-semibold text-[var(--text-main)] mt-4 mb-1.5"
        >
          {renderInlineText(line.slice(4))}
        </h3>
      );
      i++;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push(
        <h2
          key={`h2-${i}`}
          className="text-[16px] font-semibold text-[var(--text-main)] mt-5 mb-2 pb-1.5 border-b border-[var(--border-subtle)]"
        >
          {renderInlineText(line.slice(3))}
        </h2>
      );
      i++;
      continue;
    }
    if (line.startsWith('# ')) {
      blocks.push(
        <h1
          key={`h1-${i}`}
          className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-main)] mt-5 mb-2.5"
        >
          {renderInlineText(line.slice(2))}
        </h1>
      );
      i++;
      continue;
    }

    // 3. Blockquotes
    if (line.startsWith('> ')) {
      const quoteLines: string[] = [line.slice(2)];
      i++;
      while (i < lines.length && lines[i].startsWith('> ')) {
        quoteLines.push(lines[i].slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={`quote-${i}`}
          className="my-3 pl-3.5 pr-3 py-2 border-l-2 border-[var(--brand-accent)] bg-[var(--bg-subtle)]/60 rounded-r-[var(--radius-sm)] text-[var(--text-muted)] text-[13.5px] leading-relaxed"
        >
          {quoteLines.map((q, idx) => (
            <p key={idx}>{renderInlineText(q)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // 4. Bullet lists
    if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
      const listItems: { text: string; indent: number }[] = [];
      while (
        i < lines.length &&
        (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))
      ) {
        const itemLine = lines[i];
        const indent = itemLine.search(/\S/);
        listItems.push({
          text: itemLine.trim().slice(2),
          indent,
        });
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2.5 space-y-1.5 pl-5 text-[14px]">
          {listItems.map((item, idx) => (
            <li
              key={idx}
              style={{ marginLeft: `${Math.min(item.indent, 8) * 0.45}rem` }}
              className="list-disc text-[var(--text-main)] leading-[1.6] break-words"
            >
              {renderInlineText(item.text)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // 5. Numbered lists
    if (/^\s*\d+\.\s+/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        listItems.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="my-2.5 space-y-1.5 pl-5 list-decimal text-[14px] text-[var(--text-main)]"
        >
          {listItems.map((item, idx) => (
            <li key={idx} className="leading-[1.6] break-words">
              {renderInlineText(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // 6. Tables & horizontal rules
    if (/^(?:---+|___+|\*\*\*+)$/.test(line.trim())) {
      blocks.push(<hr key={`hr-${i}`} className="my-4 border-[var(--border-subtle)]" />);
      i++;
      continue;
    }

    const parsedTable = consumeTableBlock(lines, i);
    if (parsedTable) {
      blocks.push(
        <div
          key={`table-${i}`}
          className="my-3.5 w-full max-w-full overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px]"
        >
          <table className="w-full min-w-[420px] border-collapse divide-y divide-[var(--border-subtle)]">
            <thead className="bg-[var(--bg-subtle)]/75">
              <tr>
                {parsedTable.headers.map((header, hIdx) => (
                  <th
                    key={hIdx}
                    className={`px-3.5 py-2.5 text-[12px] font-semibold text-[var(--text-main)] border-b border-[var(--border-subtle)] ${getAlignmentClass(
                      parsedTable.alignments[hIdx] || 'left'
                    )}`}
                  >
                    {renderTableCellContent(header)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {parsedTable.rows.map((cells, rIdx) => (
                <tr
                  key={rIdx}
                  className="hover:bg-[var(--bg-subtle)]/40 transition-colors"
                >
                  {cells.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-3.5 py-2.5 align-top text-[var(--text-main)] leading-relaxed whitespace-normal break-words ${getAlignmentClass(
                        parsedTable.alignments[cIdx] || 'left'
                      )}`}
                    >
                      {renderTableCellContent(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      i = parsedTable.nextIndex;
      continue;
    }

    // 7. Regular paragraph / empty line
    if (line.trim().length === 0) {
      i++;
      continue;
    }

    blocks.push(
      <p
        key={`p-${i}`}
        className="my-2 leading-[1.65] text-[var(--text-main)] text-[14px] break-words"
      >
        {renderInlineText(line)}
      </p>
    );
    i++;
  }

  return <div className="space-y-1 min-w-0 max-w-full">{blocks}</div>;
});
MarkdownRenderer.displayName = 'MarkdownRenderer';
