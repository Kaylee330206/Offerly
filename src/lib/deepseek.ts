import type { Settings } from '../types';
import { normalizeBaseUrl } from './models';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function buildRequestBody(settings: Settings, system: string, user: string) {
  return {
    model: settings.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ] as ChatMessage[],
    temperature: 0.7,
    stream: true,
  };
}

export function describeHttpError(status: number, text: string, url: string): string {
  if (status === 401) return 'API Key 无效（401），请检查 Key 是否填写正确、是否属于当前选择的服务商。';
  if (status === 403) return '请求被拒绝（403）：请检查 Key 权限、账户余额，或网络/代理是否拦截了该请求。';
  if (status === 404) return `接口地址不存在（404）：请检查 API 地址是否正确（当前：${url}）。`;
  if (status === 429) return '请求过于频繁或额度不足（429），请稍后重试或检查账户余额。';
  if (status >= 500) return `服务商暂时不可用（${status}），请稍后重试。`;
  return `请求失败（${status}）：${text.slice(0, 200)}`;
}

interface LlmTestResult {
  ok: boolean;
  status?: number;
  text?: string;
  error?: string;
}

interface LlmStreamResult {
  ok: boolean;
  full?: string;
  status?: number;
  text?: string;
  error?: string;
  aborted?: boolean;
}

interface LlmBridge {
  test?: (p: { url: string; apiKey: string; model: string }) => Promise<LlmTestResult>;
  stream?: (p: { id: string; url: string; apiKey: string; body: unknown }) => Promise<LlmStreamResult>;
  abort?: (id: string) => void;
  onDelta?: (cb: (msg: { id: string; delta: string }) => void) => () => void;
}

function getBridge(): LlmBridge | undefined {
  return (window as unknown as { offerly?: { llm?: LlmBridge } }).offerly?.llm;
}

function randomId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function testConnection(
  settings: Settings,
): Promise<{ ok: boolean; error?: string }> {
  const apiKey = settings.apiKey.trim();
  const model = settings.model.trim();
  if (!apiKey) return { ok: false, error: '请先填写 API Key。' };
  if (!model) return { ok: false, error: '请先填写模型名称。' };

  const base = normalizeBaseUrl(settings.baseUrl, model);
  const endpoint = `${base}/chat/completions`;
  const bridge = getBridge();

  // Electron 中优先走主进程请求，避免 file:// 环境下的 CORS / 代理差异
  if (bridge?.test) {
    try {
      const res = await bridge.test({ url: base, apiKey, model });
      if (res.ok) return { ok: true };
      if (res.status) return { ok: false, error: describeHttpError(res.status, res.text || '', endpoint) };
      return {
        ok: false,
        error: `Failed to fetch：无法连接 ${endpoint}。请检查 API 地址是否正确、网络/代理是否可用；若使用 OpenAI 兼容服务，请确认地址需要带 /v1。`,
      };
    } catch (e: any) {
      return { ok: false, error: e?.message || '测试失败，请检查网络或 API 地址。' };
    }
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 4,
        stream: false,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) return { ok: true };
    const text = await res.text().catch(() => '');
    return { ok: false, error: describeHttpError(res.status, text, endpoint) };
  } catch (e: any) {
    return {
      ok: false,
      error:
        `Failed to fetch：无法连接 ${endpoint}。请检查 API 地址是否正确、网络/代理是否可用；若使用 OpenAI 兼容服务，请确认地址需要带 /v1。` +
        (e?.message ? `（${e.message}）` : ''),
    };
  }
}

export async function streamAnswer(
  settings: Settings,
  system: string,
  user: string,
  onDelta: (delta: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const apiKey = settings.apiKey.trim();
  const model = settings.model.trim();
  if (!apiKey) throw new Error('尚未配置 API Key，请先在「设置 → 大模型接入」中填写。');
  if (!model) throw new Error('尚未填写模型名称，请先在「设置 → 大模型接入」中配置模型。');

  const base = normalizeBaseUrl(settings.baseUrl, model);
  const endpoint = `${base}/chat/completions`;
  const body = buildRequestBody({ ...settings, apiKey, model }, system, user);
  const bridge = getBridge();

  if (bridge?.stream) {
    const id = randomId();
    const off = bridge.onDelta?.((msg) => {
      if (msg.id === id && msg.delta) onDelta(msg.delta);
    });
    const onAbort = () => bridge.abort?.(id);
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const res = await bridge.stream({ id, url: base, apiKey, body });
      if (res.aborted || signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if (!res.ok) {
        if (res.status) throw new Error(describeHttpError(res.status, res.text || '', endpoint));
        throw new Error(
          `无法连接大模型 API（${endpoint}）：网络异常，或被代理/安全策略拦截。请检查 API 地址、网络环境后重试。`,
        );
      }
      return res.full || '';
    } finally {
      off?.();
      signal?.removeEventListener('abort', onAbort);
    }
  }

  // 浏览器 / 网页模式回退：直接 fetch
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    throw new Error(
      `无法连接大模型 API（${endpoint}）：网络异常，或被代理/安全策略拦截。请检查 API 地址与网络环境后重试。`,
    );
  }

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    throw new Error(describeHttpError(res.status, text, endpoint));
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (data === '[DONE]') return full;
      try {
        const json = JSON.parse(data);
        const delta: string | undefined = json.choices?.[0]?.delta?.content;
        if (delta) {
          full += delta;
          onDelta(delta);
        }
      } catch {
        // 忽略不完整的 JSON 行
      }
    }
  }
  return full;
}
