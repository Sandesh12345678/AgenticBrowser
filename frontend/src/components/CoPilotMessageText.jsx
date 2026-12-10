import React, { useState } from 'react';
import { Copy, Check, ExternalLink } from 'lucide-react';

/**
 * Renders inline formatting: [label](url), ***bold italic***, **bold**, *italic*, `code`, and bare https:// links.
 */
function renderInline(text, onOpenUrl) {
  if (!text) return null;
  const tokenRegex = /(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|https?:\/\/[^\s<>()]+[^\s<>().,;!?])/g;
  const parts = [];
  let lastIdx = 0;
  let match;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];

    if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        parts.push(
          <button
            key={match.index}
            type="button"
            onClick={() => onOpenUrl?.(href)}
            title={`Open ${href} in new tab`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              background: 'none',
              border: 'none',
              padding: 0,
              color: 'var(--accent-primary)',
              textDecoration: 'underline',
              cursor: 'pointer',
              font: 'inherit',
              fontWeight: 500,
              textAlign: 'left',
              wordBreak: 'break-word',
              userSelect: 'text'
            }}
          >
            <span>{label}</span>
            <ExternalLink size={11} style={{ flexShrink: 0 }} />
          </button>
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith('***') && token.endsWith('***') && token.length > 6) {
      parts.push(
        <strong key={match.index} style={{ fontWeight: 700, fontStyle: 'italic', color: 'inherit' }}>
          {token.slice(3, -3)}
        </strong>
      );
    } else if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      parts.push(
        <strong key={match.index} style={{ fontWeight: 650, color: 'inherit' }}>
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push(
        <em key={match.index} style={{ fontStyle: 'italic', color: 'inherit' }}>
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '11.5px',
            padding: '1px 5px',
            borderRadius: '4px',
            background: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-subtle)',
            userSelect: 'text'
          }}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (/^https?:\/\//i.test(token)) {
      parts.push(
        <button
          key={match.index}
          type="button"
          onClick={() => onOpenUrl?.(token)}
          title={`Open ${token} in new tab`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            background: 'none',
            border: 'none',
            padding: 0,
            color: 'var(--accent-primary)',
            textDecoration: 'underline',
            cursor: 'pointer',
            font: 'inherit',
            textAlign: 'left',
            wordBreak: 'break-all',
            userSelect: 'text'
          }}
        >
          <span>{token}</span>
          <ExternalLink size={11} style={{ flexShrink: 0 }} />
        </button>
      );
    }
    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <div
      style={{
        margin: '4px 0',
        borderRadius: '9px',
        border: '1px solid var(--border-subtle)',
        background: 'var(--bg-base)',
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 9px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface-elevated)',
          fontSize: '10px',
          color: 'var(--text-muted)'
        }}
      >
        <span style={{ textTransform: 'uppercase', fontWeight: 600 }}>{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            background: 'transparent',
            border: 'none',
            color: copied ? 'var(--accent-emerald)' : 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: '10px',
            fontWeight: 600,
            padding: '2px 4px',
            borderRadius: '4px'
          }}
        >
          {copied ? <Check size={11} /> : <Copy size={11} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre
        style={{
          margin: 0,
          padding: '8px 10px',
          overflowX: 'auto',
          fontFamily: 'var(--font-mono)',
          fontSize: '11.5px',
          lineHeight: 1.5,
          color: 'var(--text-primary)',
          userSelect: 'text',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word'
        }}
      >
        {code}
      </pre>
    </div>
  );
}

function parseTableCells(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map(cell => cell.trim());
}

function isTableDivider(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = parseTableCells(trimmed);
  return cells.length > 0 && cells.every(c => /^:?-{2,}:?$/.test(c));
}

function MarkdownTable({ rows, onOpenUrl }) {
  if (!rows || rows.length === 0) return null;
  const [header, ...body] = rows;

  return (
    <div
      style={{
        overflowX: 'auto',
        margin: '4px 0',
        borderRadius: '8px',
        border: '1px solid var(--border-subtle)',
        background: 'var(--bg-surface)'
      }}
    >
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: '12px',
          textAlign: 'left'
        }}
      >
        <thead>
          <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
            {header.map((cell, idx) => (
              <th
                key={idx}
                style={{
                  padding: '6px 9px',
                  fontWeight: 650,
                  color: 'var(--text-primary)',
                  whiteSpace: 'nowrap'
                }}
              >
                {renderInline(cell, onOpenUrl)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, rIdx) => (
            <tr
              key={rIdx}
              style={{
                borderBottom: rIdx < body.length - 1 ? '1px solid var(--border-subtle)' : 'none'
              }}
            >
              {header.map((_, cIdx) => (
                <td
                  key={cIdx}
                  style={{
                    padding: '6px 9px',
                    color: 'var(--text-secondary)',
                    verticalAlign: 'top'
                  }}
                >
                  {renderInline(row[cIdx] || '', onOpenUrl)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderMarkdownBlock(segment, segIdx, onOpenUrl) {
  const lines = segment.split('\n');
  const elements = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      elements.push(<div key={`${segIdx}-sp-${i}`} style={{ height: '3px' }} />);
      i += 1;
      continue;
    }

    // Markdown table detection (header row + |---|---| divider)
    if (trimmed.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      const tableRows = [parseTableCells(trimmed)];
      i += 2; // skip header and divider
      while (i < lines.length && lines[i].trim().includes('|')) {
        tableRows.push(parseTableCells(lines[i]));
        i += 1;
      }
      elements.push(<MarkdownTable key={`${segIdx}-tbl-${i}`} rows={tableRows} onOpenUrl={onOpenUrl} />);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      elements.push(
        <div
          key={`${segIdx}-hr-${i}`}
          style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 0' }}
        />
      );
      i += 1;
      continue;
    }

    // Heading (# .. ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      elements.push(
        <div
          key={`${segIdx}-h-${i}`}
          style={{
            fontWeight: 700,
            fontSize: level === 1 ? '14.5px' : level === 2 ? '13.5px' : '13px',
            color: 'var(--text-primary)',
            marginTop: elements.length > 0 ? '4px' : '0px',
            userSelect: 'text'
          }}
        >
          {renderInline(headingMatch[2], onOpenUrl)}
        </div>
      );
      i += 1;
      continue;
    }

    // Blockquote
    const quoteMatch = trimmed.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      elements.push(
        <div
          key={`${segIdx}-q-${i}`}
          style={{
            borderLeft: '3px solid var(--accent-primary)',
            paddingLeft: '9px',
            color: 'var(--text-secondary)',
            fontStyle: 'italic',
            margin: '2px 0',
            userSelect: 'text'
          }}
        >
          {renderInline(quoteMatch[1], onOpenUrl)}
        </div>
      );
      i += 1;
      continue;
    }

    // Bullet list item (preserving indentation)
    const leadingSpaces = rawLine.match(/^(\s*)/)?.[1]?.length || 0;
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      const indentPx = Math.min(24, Math.floor(leadingSpaces / 2) * 12) + 2;
      elements.push(
        <div
          key={`${segIdx}-b-${i}`}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '7px',
            paddingLeft: `${indentPx}px`,
            userSelect: 'text'
          }}
        >
          <span style={{ color: 'var(--accent-primary)', fontWeight: 700, lineHeight: 1.5 }}>
            {leadingSpaces >= 2 ? '◦' : '•'}
          </span>
          <span style={{ flex: 1, userSelect: 'text' }}>{renderInline(bulletMatch[1], onOpenUrl)}</span>
        </div>
      );
      i += 1;
      continue;
    }

    // Numbered list item
    const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
    if (numMatch) {
      const indentPx = Math.min(24, Math.floor(leadingSpaces / 2) * 12) + 2;
      elements.push(
        <div
          key={`${segIdx}-n-${i}`}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '6px',
            paddingLeft: `${indentPx}px`,
            userSelect: 'text'
          }}
        >
          <span style={{ color: 'var(--accent-primary)', fontWeight: 650, fontSize: '12px', minWidth: '17px' }}>
            {numMatch[1]}
          </span>
          <span style={{ flex: 1, userSelect: 'text' }}>{renderInline(numMatch[2], onOpenUrl)}</span>
        </div>
      );
      i += 1;
      continue;
    }

    // Normal paragraph line
    elements.push(
      <div key={`${segIdx}-p-${i}`} style={{ userSelect: 'text' }}>
        {renderInline(rawLine, onOpenUrl)}
      </div>
    );
    i += 1;
  }

  return (
    <div key={segIdx} style={{ display: 'flex', flexDirection: 'column', gap: '4px', userSelect: 'text' }}>
      {elements}
    </div>
  );
}

/**
 * Rich, safe Markdown renderer for Co-Pilot chat messages.
 */
export default function CoPilotMessageText({ text, onOpenUrl }) {
  if (!text) return null;

  const normalized = String(text).replace(/\r\n/g, '\n');
  const segments = normalized.split(/(```[\s\S]*?```)/g);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        fontSize: '13px',
        lineHeight: 1.55,
        userSelect: 'text',
        wordBreak: 'break-word'
      }}
    >
      {segments.map((segment, segIdx) => {
        if (segment.startsWith('```') && segment.endsWith('```') && segment.length >= 6) {
          const inner = segment.slice(3, -3);
          const firstNewline = inner.indexOf('\n');
          const language = firstNewline !== -1 ? inner.slice(0, firstNewline).trim() : '';
          const code = firstNewline !== -1 ? inner.slice(firstNewline + 1) : inner;
          return <CodeBlock key={segIdx} language={language} code={code.trimEnd()} />;
        }
        return renderMarkdownBlock(segment, segIdx, onOpenUrl);
      })}
    </div>
  );
}
