import { DEFAULT_SETTINGS, type InterviewSession, type Settings } from '../types';
import { normalizeBaseUrl } from './models';

const KEY = 'offerly.settings.v1';
const SESSIONS_KEY = 'offerly.sessions.v1';
const MAX_SESSIONS = 50;

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const merged = { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
    // 兼容旧版本可能存下的空 API 地址，自动补回所选服务商 / DeepSeek 的默认地址
    merged.baseUrl = normalizeBaseUrl(merged.baseUrl, merged.model);
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
}

export function loadSessions(): InterviewSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InterviewSession[]) : [];
  } catch {
    return [];
  }
}

export function saveSession(session: InterviewSession): InterviewSession[] {
  const next = [session, ...loadSessions()].slice(0, MAX_SESSIONS);
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  return next;
}