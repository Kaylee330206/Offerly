import React from 'react';

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

// 安全渲染：仅支持加粗、无序列表、段落；文本经 React 转义，无 XSS 风险。
export function Markdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];
  let k = 0;

  const flushList = () => {
    if (list.length) {
      const idx = k++;
      blocks.push(
        <ul key={`ul-${idx}`}>
          {list.map((item, i) => (
            <li key={i}>{renderInline(item, `li-${idx}-${i}`)}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };
  const flushPara = () => {
    if (para.length) {
      const idx = k++;
      blocks.push(<p key={`p-${idx}`}>{renderInline(para.join(' '), `p-${idx}`)}</p>);
      para = [];
    }
  };

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (/^[-*]\s+/.test(trimmed)) {
      flushPara();
      list.push(trimmed.replace(/^[-*]\s+/, ''));
    } else if (trimmed === '') {
      flushList();
      flushPara();
    } else {
      flushList();
      para.push(trimmed);
    }
  }
  flushList();
  flushPara();

  return <div className="md">{blocks}</div>;
}
