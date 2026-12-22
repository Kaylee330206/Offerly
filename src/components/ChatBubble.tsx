import type { AnswerMode, ChatMsg } from '../types';
import { Markdown } from '../lib/markdown';

export function ChatBubble({
  msg,
  busy,
  onAction,
}: {
  msg: ChatMsg;
  busy: boolean;
  onAction: (msg: ChatMsg, mode: AnswerMode) => void;
}) {
  if (msg.role === 'q') {
    return (
      <div className="msg q">
        <span className="msg-label">面试官</span>
        <div className="bubble q-bubble">{msg.text}</div>
      </div>
    );
  }

  return (
    <div className="msg a">
      <span className="msg-label">AI</span>
      {(msg.text || msg.status === 'streaming') && (
        <div className="bubble a-bubble">
          {msg.status === 'streaming' && !msg.text && <span className="thinking">思考中…</span>}
          <Markdown text={msg.text} />
          {msg.status === 'streaming' && msg.text && <span className="cursor">▍</span>}
        </div>
      )}
      {msg.status === 'error' && <div className="msg-error">{msg.error || '生成失败'}</div>}
      {msg.status === 'done' && msg.text && (
        <div className="msg-actions">
          <button className="mini" disabled={busy} onClick={() => onAction(msg, 'regen')}>
            重新生成
          </button>
          <button className="mini" disabled={busy} onClick={() => onAction(msg, 'brief')}>
            精简
          </button>
          <button className="mini" disabled={busy} onClick={() => onAction(msg, 'expand')}>
            展开
          </button>
        </div>
      )}
    </div>
  );
}