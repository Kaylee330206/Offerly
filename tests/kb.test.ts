import { describe, it, expect } from 'vitest';
import { stripHtml, buildCorpus, entriesOf, MAX_CORPUS_CHARS } from '../src/lib/kb';
import type { KbEntry } from '../src/types';

function entry(partial: Partial<KbEntry>): KbEntry {
  return {
    id: '1',
    industry: 'AI大模型',
    kind: 'text',
    title: '面经',
    source: '',
    content: 'Transformer 考点',
    createdAt: 0,
    ...partial,
  };
}

describe('stripHtml', () => {
  it('去除脚本样式与标签，保留正文', () => {
    const html = '<html><head><style>body{}</style><script>var a=1;</script></head><body><h1>标题</h1><p>正文&nbsp;内容</p></body></html>';
    const text = stripHtml(html);
    expect(text).toContain('标题');
    expect(text).toContain('正文 内容');
    expect(text).not.toContain('var a');
    expect(text).not.toContain('body{}');
    expect(text).not.toContain('<');
  });

  it('解码常见实体', () => {
    expect(stripHtml('<p>a &amp; b &lt; c &gt; d &quot;e&quot; &#39;f&#39;</p>')).toBe(
      'a & b < c > d "e" \'f\'',
    );
  });
});

describe('buildCorpus', () => {
  it('为空时返回空串', () => {
    expect(buildCorpus([])).toBe('');
  });

  it('带类型与标题注入每条内容', () => {
    const corpus = buildCorpus([
      entry({ kind: 'doc', title: '简历.pdf', content: '经历A' }),
      entry({ kind: 'link', title: '某面经', source: 'https://x.com', content: '考点B' }),
    ]);
    expect(corpus).toContain('【文档：简历.pdf】');
    expect(corpus).toContain('经历A');
    expect(corpus).toContain('【链接：某面经】');
    expect(corpus).toContain('考点B');
  });

  it('超长内容截断并标注', () => {
    const corpus = buildCorpus([entry({ content: '字'.repeat(MAX_CORPUS_CHARS + 500) })]);
    expect(corpus.length).toBeLessThanOrEqual(MAX_CORPUS_CHARS + 50);
    expect(corpus).toContain('已截断');
  });
});

describe('entriesOf', () => {
  it('按行业过滤', () => {
    const all = [entry({ industry: 'AI大模型' }), entry({ id: '2', industry: '软件' })];
    expect(entriesOf(all, '软件')).toHaveLength(1);
    expect(entriesOf(all, '软件')[0].id).toBe('2');
  });
});