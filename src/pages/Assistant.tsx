import { useEffect, useRef, useState } from 'react';
import {
  INDUSTRY_DIRECTIONS,
  EMPTY_INPUTS,
  type AssistantInputs,
  type AnswerMode,
  type ChatMsg,
  type IndustryDirection,
  type InterviewSession,
  type Settings,
} from '../types';
import type { Route } from '../lib/nav';
import { SYSTEM_PROMPT, buildUserMessage } from '../lib/prompt';
import { streamAnswer } from '../lib/deepseek';
import { startStt, type SttSession } from '../lib/sttEngine';
import { loadKb, entriesOf, buildCorpus } from '../lib/kb';
import { loadSessions, saveSession } from '../lib/storage';
import { parseFile, ACCEPT_EXTS } from '../lib/files';
import { extractDelta, buildHistory, type HistoryPair } from '../lib/questions';
import { ChatBubble } from '../components/ChatBubble';
import { toast } from '../lib/toast';

const COMMIT_DELAY = 1200;

function uid(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

interface Job {
  question: string;
  aiId: string;
  mode: AnswerMode;
  baseText?: string;
}

function modeExtra(mode: AnswerMode, baseText?: string): string {
  if (mode === 'brief') {
    return `\n\n【已有回答】\n${baseText || ''}\n\n【额外要求】请把已有回答精简到 80 字以内，保留最关键的点，仍按口语分点输出。`;
  }
  if (mode === 'expand') {
    return `\n\n【已有回答】\n${baseText || ''}\n\n【额外要求】请把已有回答展开到 350 字左右，补充细节、例子与数据，仍保持口语化。`;
  }
  return '';
}

function UploadZone({
  title,
  placeholder,
  value,
  fileName,
  onParsed,
  onClear,
}: {
  title: string;
  placeholder: string;
  value: string;
  fileName: string;
  onParsed: (text: string, name: string) => void;
  onClear: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [paste, setPaste] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [err, setErr] = useState('');

  const handleFile = async (f: File | undefined) => {
    if (!f) return;
    setParsing(true);
    setErr('');
    try {
      const text = await parseFile(f);
      if (!text) throw new Error('未解析到文本内容');
      onParsed(text, f.name);
      setPaste(false);
    } catch (e: any) {
      setErr(e?.message || '解析失败');
    }
    setParsing(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="upload-zone">
      <h3>{title}</h3>
      {fileName && (
        <div className="upload-file">
          <span>{fileName}</span>
          <button className="mini" onClick={onClear}>
            移除
          </button>
        </div>
      )}
      <div className="upload-actions">
        <button className="btn" disabled={parsing} onClick={() => fileRef.current?.click()}>
          {parsing ? '解析中…' : '上传文件'}
        </button>
        <button className="mini" onClick={() => setPaste((p) => !p)}>
          {paste ? '收起粘贴' : '粘贴文本'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT_EXTS}
          style={{ display: 'none' }}
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>
      {paste && (
        <textarea
          rows={5}
          style={{ marginTop: 10 }}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onParsed(e.target.value, '')}
        />
      )}
      {err && <div className="msg-error">{err}</div>}
    </div>
  );
}

export function Assistant({
  settings,
  route,
  onRoute,
  onListening,
}: {
  settings: Settings;
  route: Route;
  onRoute: (r: Route) => void;
  onListening?: (v: boolean | null) => void;
}) {
  const section = route.section || 'prep';
  const [inputs, setInputs] = useState<AssistantInputs>(EMPTY_INPUTS);
  const [kb] = useState(() => loadKb());
  const [sessions, setSessions] = useState<InterviewSession[]>(() => loadSessions());
  const [resumeName, setResumeName] = useState('');
  const [jdName, setJdName] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [manualQ, setManualQ] = useState('');
  const [error, setError] = useState('');
  const startedAtRef = useRef<number>(Date.now());

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;
  const messagesRef = useRef<ChatMsg[]>([]);
  const sessionRef = useRef<SttSession | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const queueRef = useRef<Job[]>([]);
  const processingRef = useRef(false);
  const lastFullRef = useRef('');
  const pendingRef = useRef('');
  const commitTimerRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const hasKey = !!settings.apiKey.trim();
  const busy = messages.some((m) => m.status === 'streaming');
  const linked = entriesOf(kb, inputs.industryDirection);

  const setListen = (v: boolean) => {
    setListening(v);
    onListening?.(v);
  };

  const setMsgs = (updater: (prev: ChatMsg[]) => ChatMsg[]) => {
    setMessages((prev) => {
      const next = updater(prev);
      messagesRef.current = next;
      return next;
    });
  };
  const patchMsg = (id: string, patch: Partial<ChatMsg>) =>
    setMsgs((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  const appendMsg = (id: string, delta: string) =>
    setMsgs((prev) => prev.map((m) => (m.id === id ? { ...m, text: m.text + delta } : m)));

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, interim]);

  const stopListening = () => {
    sessionRef.current?.stop();
    sessionRef.current = null;
    setListen(false);
    setInterim('');
    if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
  };

  const historyBefore = (aiId: string): string => {
    const msgs = messagesRef.current;
    const idx = msgs.findIndex((m) => m.id === aiId);
    const pairs: HistoryPair[] = [];
    for (let i = 0; i < idx; i += 1) {
      if (msgs[i].role === 'q') {
        const a = msgs[i + 1];
        if (a && a.role === 'a' && a.status === 'done' && a.id !== aiId) {
          pairs.push({ q: msgs[i].text, a: a.text });
        }
      }
    }
    return buildHistory(pairs);
  };

  const processQueue = async () => {
    if (processingRef.current) return;
    const job = queueRef.current.shift();
    if (!job) return;
    processingRef.current = true;
    patchMsg(job.aiId, { text: '', status: 'streaming', error: undefined });
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const user =
        buildUserMessage(inputsRef.current, job.question, historyBefore(job.aiId)) +
        modeExtra(job.mode, job.baseText);
      await streamAnswer(settingsRef.current, SYSTEM_PROMPT, user, (d) => appendMsg(job.aiId, d), ctrl.signal);
      patchMsg(job.aiId, { status: 'done' });
    } catch (e: any) {
      if (e?.name === 'AbortError') patchMsg(job.aiId, { status: 'done' });
      else patchMsg(job.aiId, { status: 'error', error: e?.message || '生成失败，请检查 API Key 与网络。' });
    } finally {
      processingRef.current = false;
      abortRef.current = null;
      void processQueue();
    }
  };

  const enqueue = (job: Job) => {
    queueRef.current.push(job);
    void processQueue();
  };

  const commitQuestion = (text: string) => {
    const q = text.trim();
    if (!q) return;
    const qId = uid();
    const aId = uid();
    setMsgs((prev) => [
      ...prev,
      { id: qId, role: 'q', text: q, status: 'done' },
      { id: aId, role: 'a', text: '', status: 'streaming' },
    ]);
    enqueue({ question: q, aiId: aId, mode: 'normal' });
  };

  const scheduleCommit = () => {
    if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
    commitTimerRef.current = window.setTimeout(() => {
      const text = pendingRef.current.trim();
      pendingRef.current = '';
      if (text) commitQuestion(text);
    }, COMMIT_DELAY);
  };

  const startListening = async () => {
    setError('');
    setListen(true);
    lastFullRef.current = '';
    const session = await startStt(settingsRef.current, {
      onResult: (full, i) => {
        const delta = extractDelta(lastFullRef.current, full);
        if (delta) {
          lastFullRef.current = full;
          pendingRef.current = `${pendingRef.current} ${delta}`.trim();
        }
        if (i) {
          // 正在说话：取消待提交并实时显示（已定稿 + 当前这句）
          if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
        } else if (delta) {
          scheduleCommit();
        }
        setInterim(`${pendingRef.current} ${i}`.trim());
      },
      onError: (m) => setError(m),
      onEnd: () => setListen(false),
    });
    sessionRef.current = session;
  };

  useEffect(() => {
    if (section === 'live') {
      startedAtRef.current = Date.now();
      void startListening();
    } else {
      stopListening();
      onListening?.(null);
    }
    return () => {
      stopListening();
      onListening?.(null);
      abortRef.current?.abort();
      if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  const startInterview = () => {
    const corpus = buildCorpus(entriesOf(kb, inputs.industryDirection));
    const next = { ...inputs, corpus };
    setInputs(next);
    inputsRef.current = next;
    setMsgs(() => []);
    onRoute({ module: 'assistant', section: 'live' });
  };

  const endInterview = () => {
    stopListening();
    abortRef.current?.abort();
    queueRef.current = [];
    pendingRef.current = '';
    const msgs = messagesRef.current;
    if (msgs.some((m) => m.role === 'q')) {
      const session: InterviewSession = {
        id: uid(),
        startedAt: startedAtRef.current,
        endedAt: Date.now(),
        industry: inputsRef.current.industryDirection,
        messages: msgs.map((m) => ({ ...m, status: m.status === 'streaming' ? 'done' : m.status })),
      };
      setSessions(saveSession(session));
      toast('本场面试已归档到历史记录');
      onRoute({ module: 'assistant', section: 'history', detail: session.id });
    } else {
      onRoute({ module: 'assistant', section: 'history' });
    }
  };

  const onAction = (msg: ChatMsg, mode: AnswerMode) => {
    const idx = messagesRef.current.findIndex((m) => m.id === msg.id);
    const q = idx > 0 ? messagesRef.current[idx - 1] : null;
    enqueue({
      question: q && q.role === 'q' ? q.text : msg.text,
      aiId: msg.id,
      mode,
      baseText: msg.text,
    });
  };

  const submitManual = () => {
    const q = manualQ.trim();
    if (!q) return;
    setManualQ('');
    commitQuestion(q);
  };

  const setField = (patch: Partial<AssistantInputs>) => setInputs((p) => ({ ...p, ...patch }));

  /* ---------- 二级 · 面试准备 ---------- */
  if (section === 'prep') {
    const docs = linked.filter((e) => e.kind === 'doc').length;
    const links = linked.filter((e) => e.kind === 'link').length;
    const texts = linked.filter((e) => e.kind === 'text').length;
    return (
      <div className="prep">
        <h1>面试准备</h1>
        <p className="sub">三步配置，开始后进入对话看板并自动监听面试官问题。</p>

        <section className="panel">
          <div className="step-head">
            <span className="step-num">1</span>
            <h2>选择行业方向</h2>
          </div>
          <div className="industry-grid">
            {INDUSTRY_DIRECTIONS.map((d) => (
              <button
                key={d}
                className={`industry-opt ${inputs.industryDirection === d ? 'selected' : ''}`}
                onClick={() => setField({ industryDirection: d as IndustryDirection })}
              >
                {d}
              </button>
            ))}
          </div>
          <div className="kb-summary">
            {linked.length > 0 ? (
              <>
                <span className="dot">●</span>
                <span>
                  已关联「{inputs.industryDirection}」知识库：{docs} 份文档、{links} 个链接、{texts} 段文本
                </span>
              </>
            ) : (
              <span>该行业暂无知识库内容，可先去配置，也可直接开始（回答将基于模型通用知识）。</span>
            )}
            <button className="link" onClick={() => onRoute({ module: 'knowledge' })}>
              去管理知识库
            </button>
          </div>
        </section>

        <section className="panel">
          <div className="step-head">
            <span className="step-num">2</span>
            <h2>上传简历与岗位 JD</h2>
          </div>
          <div className="upload-grid">
            <UploadZone
              title="候选人简历（可选）"
              placeholder="粘贴简历内容，回答会结合你的真实经历…"
              value={inputs.resume}
              fileName={resumeName}
              onParsed={(text, name) => {
                setField({ resume: text });
                setResumeName(name);
              }}
              onClear={() => {
                setField({ resume: '' });
                setResumeName('');
              }}
            />
            <UploadZone
              title="目标岗位 JD（可选）"
              placeholder="粘贴目标岗位职责与技能要求…"
              value={inputs.jobDescription}
              fileName={jdName}
              onParsed={(text, name) => {
                setField({ jobDescription: text });
                setJdName(name);
              }}
              onClear={() => {
                setField({ jobDescription: '' });
                setJdName('');
              }}
            />
          </div>
          <p className="muted" style={{ marginTop: 12, marginBottom: 0 }}>
            简历与 JD 均可留空，填写后回答会结合你的真实经历与岗位要求。
          </p>
        </section>

        <section className="panel">
          <div className="step-head">
            <span className="step-num">3</span>
            <h2>开始面试</h2>
          </div>
          <div className="prep-start">
            <button className="btn primary big" disabled={!hasKey} onClick={startInterview}>
              开始面试
            </button>
            {!hasKey && (
              <span className="muted">
                尚未配置 API Key，
                <button className="link" onClick={() => onRoute({ module: 'settings', section: 'model' })}>
                  去设置
                </button>
              </span>
            )}
          </div>
        </section>
      </div>
    );
  }

  /* ---------- 二级 · 历史记录 ---------- */
  if (section === 'history') {
    const detail = route.detail ? sessions.find((s) => s.id === route.detail) : undefined;
    if (detail) {
      return (
        <div className="session-view">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h1 style={{ margin: 0 }}>
              {detail.industry} · {new Date(detail.startedAt).toLocaleString()}
            </h1>
            <button className="mini" onClick={() => onRoute({ module: 'assistant', section: 'history' })}>
              返回列表
            </button>
          </div>
          <section className="panel">
            <div className="messages" style={{ maxHeight: '60vh' }}>
              {detail.messages.map((m) => (
                <ChatBubble key={m.id} msg={m} busy={false} onAction={() => {}} />
              ))}
            </div>
          </section>
          <p className="muted">「AI 点评」即将上线，届时可对本场回答逐题复盘。</p>
        </div>
      );
    }
    return (
      <div>
        <h1>历史记录</h1>
        <p className="sub">每场面试结束后自动归档，可回看逐题问答。</p>
        {sessions.length === 0 ? (
          <div className="kb-empty">还没有面试记录。开始一场实时面试后会自动归档到这里。</div>
        ) : (
          <div className="hist-list">
            {sessions.map((s) => (
              <div
                className="hist-item"
                key={s.id}
                onClick={() => onRoute({ module: 'assistant', section: 'history', detail: s.id })}
              >
                <span className="industry-tag">{s.industry}</span>
                <div className="kb-main">
                  <div className="kb-title">{new Date(s.startedAt).toLocaleString()}</div>
                  <div className="hist-when">
                    时长 {Math.max(1, Math.round((s.endedAt - s.startedAt) / 60000))} 分钟
                  </div>
                </div>
                <span className="hist-count">{s.messages.filter((m) => m.role === 'q').length} 题</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ---------- 二级 · 实时对话（看板） ---------- */
  return (
    <div className="board-wrap">
      <div className="board">
        <div className="board-head">
          <div className="board-head-left">
            <span className="industry-tag">{inputs.industryDirection}</span>
            <span className={`status ${listening ? 'on' : ''}`}>
              <span className="dot" />
              {listening ? '监听中' : '已暂停'}
            </span>
          </div>
          <div className="board-head-right">
            <button className="mini" onClick={() => (listening ? stopListening() : void startListening())}>
              {listening ? '暂停' : '继续'}
            </button>
            <button className="mini" onClick={endInterview}>
              结束面试
            </button>
          </div>
        </div>

        <div className="messages" ref={scrollRef}>
          {messages.length === 0 && !interim && (
            <div className="board-empty">开始说话后，面试官的问题会实时出现在这里。</div>
          )}
          {messages.map((m) => (
            <ChatBubble key={m.id} msg={m} busy={busy} onAction={onAction} />
          ))}
          {interim && (
            <div className="msg q">
              <span className="msg-label">面试官</span>
              <div className="bubble q-bubble live">
                {interim}
                <span className="cursor">▍</span>
              </div>
            </div>
          )}
        </div>

        {error && <div className="error">{error}</div>}

        <div className="board-input">
          <input
            value={manualQ}
            onChange={(e) => setManualQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitManual();
            }}
            placeholder="语音识别不可用时，可手动输入面试官问题"
          />
          <button className="btn primary" onClick={submitManual} disabled={!manualQ.trim()}>
            发送
          </button>
        </div>
      </div>
    </div>
  );
}