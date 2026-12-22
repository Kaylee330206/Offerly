import { useRef, useState } from 'react';
import { INDUSTRY_DIRECTIONS, type IndustryDirection, type KbEntry, type KbKind } from '../types';
import type { Route } from '../lib/nav';
import { loadKb, saveKb, entriesOf, fetchUrlText } from '../lib/kb';
import { parseFile, ACCEPT_EXTS } from '../lib/files';
import { toast } from '../lib/toast';

const KIND_LABEL: Record<KbKind, string> = { doc: '文档', link: '链接', text: '文本' };

function uid(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function Knowledge({
  route,
  onRoute,
}: {
  route: Route;
  onRoute: (r: Route) => void;
}) {
  const [entries, setEntries] = useState<KbEntry[]>(() => loadKb());
  const industry = (route.section as IndustryDirection) || INDUSTRY_DIRECTIONS[0];
  const [form, setForm] = useState<'none' | 'link' | 'text'>('none');
  const [linkUrl, setLinkUrl] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const persist = (next: KbEntry[]) => {
    setEntries(next);
    saveKb(next);
  };
  const addEntry = (kind: KbKind, title: string, source: string, content: string) => {
    persist([
      ...entries,
      { id: uid(), industry, kind, title, source, content, createdAt: Date.now() },
    ]);
  };

  const onUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError('');
    setBusy(true);
    for (const file of Array.from(files)) {
      try {
        const content = await parseFile(file);
        if (!content) throw new Error('未解析到文本内容');
        addEntry('doc', file.name, file.name, content);
        toast(`已入库：${file.name}`);
      } catch (e: any) {
        setError(`「${file.name}」解析失败：${e?.message || e}`);
      }
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const onAddLink = async () => {
    setError('');
    setBusy(true);
    try {
      const content = await fetchUrlText(linkUrl);
      let title = linkUrl;
      try {
        title = new URL(linkUrl).hostname;
      } catch {
        /* keep raw */
      }
      addEntry('link', title, linkUrl, content);
      toast('链接已抓取入库');
      setLinkUrl('');
      setForm('none');
    } catch (e: any) {
      setError(e?.message || '抓取失败');
    }
    setBusy(false);
  };

  const onAddText = () => {
    if (!textContent.trim()) {
      setError('请先粘贴内容');
      return;
    }
    addEntry('text', textTitle.trim() || '未命名文本', '', textContent.trim());
    toast('文本已入库');
    setTextTitle('');
    setTextContent('');
    setForm('none');
    setError('');
  };

  const remove = (id: string) => {
    persist(entries.filter((e) => e.id !== id));
    if (route.detail === id) onRoute({ module: 'knowledge', section: industry });
  };

  const list = entriesOf(entries, industry);
  const detail = route.detail ? entries.find((e) => e.id === route.detail) : undefined;

  return (
    <div className="module">
      <nav className="subnav">
        {INDUSTRY_DIRECTIONS.map((d) => (
          <button
            key={d}
            className={industry === d && !route.detail ? 'active' : ''}
            onClick={() => onRoute({ module: 'knowledge', section: d })}
          >
            <span>{d}</span>
            <span className="count">{entriesOf(entries, d).length}</span>
          </button>
        ))}
      </nav>

      <div>
        {detail ? (
          <section className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 style={{ margin: 0 }}>{detail.title}</h2>
              <button className="mini" onClick={() => onRoute({ module: 'knowledge', section: industry })}>
                返回列表
              </button>
            </div>
            <p className="muted mono">
              {KIND_LABEL[detail.kind]} · {detail.source || `${detail.content.length} 字`} ·{' '}
              {new Date(detail.createdAt).toLocaleString()}
            </p>
            <div className="kb-preview">{detail.content}</div>
            <div style={{ marginTop: 12 }}>
              <button className="mini" onClick={() => remove(detail.id)}>
                删除
              </button>
            </div>
          </section>
        ) : (
          <>
            <div className="kb-actions">
              <button className="btn primary" disabled={busy} onClick={() => fileRef.current?.click()}>
                上传文档
              </button>
              <button className="btn" disabled={busy} onClick={() => setForm(form === 'link' ? 'none' : 'link')}>
                添加链接
              </button>
              <button className="btn" disabled={busy} onClick={() => setForm(form === 'text' ? 'none' : 'text')}>
                粘贴文本
              </button>
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT_EXTS}
                multiple
                style={{ display: 'none' }}
                onChange={(e) => onUpload(e.target.files)}
              />
              <span className="muted">支持 PDF / DOCX / TXT / MD / CSV</span>
            </div>

            {form === 'link' && (
              <section className="panel">
                <h3>添加链接</h3>
                <label className="field">
                  <span>网页 URL（自动抓取正文）</span>
                  <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://…" />
                </label>
                <button className="btn primary" disabled={busy || !linkUrl.trim()} onClick={onAddLink}>
                  {busy ? '抓取中…' : '抓取并入库'}
                </button>
              </section>
            )}
            {form === 'text' && (
              <section className="panel">
                <h3>粘贴文本</h3>
                <label className="field">
                  <span>标题（可选）</span>
                  <input value={textTitle} onChange={(e) => setTextTitle(e.target.value)} placeholder="如：字节大模型面经" />
                </label>
                <label className="field">
                  <span>内容</span>
                  <textarea rows={6} value={textContent} onChange={(e) => setTextContent(e.target.value)} placeholder="面经、笔试真题、高频考点、技术要点…" />
                </label>
                <button className="btn primary" onClick={onAddText}>
                  入库
                </button>
              </section>
            )}

            {error && <div className="error" style={{ margin: '0 0 12px' }}>{error}</div>}

            {list.length === 0 ? (
              <div className="kb-empty">
                「{industry}」还没有内容。上传面经或添加行业链接，面试回答会更贴合这个行业。
              </div>
            ) : (
              <div className="kb-list">
                {list.map((e) => (
                  <div
                    className="kb-item"
                    key={e.id}
                    onClick={() => onRoute({ module: 'knowledge', section: industry, detail: e.id })}
                  >
                    <span className={`kb-kind ${e.kind}`}>{KIND_LABEL[e.kind]}</span>
                    <div className="kb-main">
                      <div className="kb-title">{e.title}</div>
                      <div className="kb-source">
                        {e.source || `${e.content.length} 字`} · {new Date(e.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      className="mini"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        remove(e.id);
                      }}
                    >
                      删除
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}