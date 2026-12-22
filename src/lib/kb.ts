import type { IndustryDirection, KbEntry, KbKind } from '../types';

const KEY = 'offerly.kb.v1';
export const MAX_CORPUS_CHARS = 12000;

const KIND_LABEL: Record<KbKind, string> = { doc: '文档', link: '链接', text: '文本' };

export function loadKb(): KbEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as KbEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveKb(entries: KbEntry[]): void {
  localStorage.setItem(KEY, JSON.stringify(entries));
}

export function entriesOf(entries: KbEntry[], industry: IndustryDirection): KbEntry[] {
  return entries.filter((e) => e.industry === industry);
}

export function buildCorpus(entries: KbEntry[]): string {
  if (!entries.length) return '';
  let text = entries
    .map((e) => `【${KIND_LABEL[e.kind]}：${e.title}】\n${e.content.trim()}`)
    .join('\n\n');
  if (text.length > MAX_CORPUS_CHARS) {
    text = `${text.slice(0, MAX_CORPUS_CHARS)}\n…（知识库内容过长，已截断）`;
  }
  return text;
}

export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface FetchBridge {
  fetchUrl?: (url: string) => Promise<{ ok: boolean; html?: string; error?: string }>;
}

export async function fetchUrlText(url: string): Promise<string> {
  const u = url.trim();
  if (!/^https?:\/\//i.test(u)) throw new Error('请输入 http(s) 开头的链接');

  const bridge = (window as unknown as { offerly?: FetchBridge }).offerly;
  let html: string;
  if (bridge?.fetchUrl) {
    const res = await bridge.fetchUrl(u);
    if (!res.ok) throw new Error(res.error || '抓取失败');
    html = res.html || '';
  } else {
    const res = await fetch(u);
    if (!res.ok) throw new Error(`抓取失败（HTTP ${res.status}）`);
    html = await res.text();
  }

  const text = stripHtml(html);
  if (!text) throw new Error('未能从该链接提取到正文');
  return text;
}