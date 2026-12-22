import type { Settings } from '../types';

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

export async function testConnection(
  settings: Settings,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${settings.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey}`,
      },
      body: JSON.stringify({
        model: settings.model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 1,
        stream: false,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) return { ok: true };
    const text = await res.text().catch(() => '');
    return { ok: false, error: `HTTP ${res.status}：${text.slice(0, 120)}` };
  } catch (e: any) {
    return { ok: false, error: e?.message || '网络异常，请检查 API 地址' };
  }
}

export async function streamAnswer(
  settings: Settings,
  system: string,
  user: string,
  onDelta: (delta: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${settings.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey}`,
      },
      body: JSON.stringify(buildRequestBody(settings, system, user)),
      signal,
    });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    throw new Error(
      '无法连接 DeepSeek API：网络异常，或被公司安全策略/代理拦截。请更换网络环境（如个人热点），或在安全管控中将该域名加白。',
    );
  }

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    if (res.status === 401) {
      throw new Error('API Key 无效（401），请在设置中检查 Key 是否正确。');
    }
    if (res.status === 403) {
      throw new Error(
        '请求被拒绝（403）：该域名可能被公司安全策略/代理拦截（云壳-防护记录-域名拦截）。请放行该域名或更换网络环境。',
      );
    }
    throw new Error(`DeepSeek 请求失败（${res.status}）：${text.slice(0, 200)}`);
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
