// 从 STT 输出中提取新增文本：兼容累计式（内置引擎）与增量分块式（离线/自定义引擎）。
export function extractDelta(prevFull: string, nextFull: string): string {
  const next = nextFull.trim();
  if (!next) return '';
  if (prevFull && next.startsWith(prevFull)) return next.slice(prevFull.length).trim();
  return next;
}

export interface HistoryPair {
  q: string;
  a: string;
}

const MAX_ANSWER_CHARS = 240;

export function buildHistory(pairs: HistoryPair[]): string {
  return pairs
    .filter((p) => p.q.trim() && p.a.trim())
    .map((p) => {
      const a = p.a.trim();
      const clipped = a.length > MAX_ANSWER_CHARS ? `${a.slice(0, MAX_ANSWER_CHARS)}…` : a;
      return `面试官：${p.q.trim()}\n回答：${clipped}`;
    })
    .join('\n\n');
}