export const INDUSTRY_DIRECTIONS = [
  'AI大模型',
  '芯片半导体',
  '汽车智能制造',
  '软件',
] as const;

export type IndustryDirection = (typeof INDUSTRY_DIRECTIONS)[number];

export type SttEngine = 'offline' | 'builtin' | 'custom';

export type AudioSource = 'system' | 'mic';

export type Theme = 'light' | 'dark';

export interface Settings {
  apiKey: string;
  model: string;
  baseUrl: string;
  sttEngine: SttEngine;
  audioSource: AudioSource;
  customSttUrl: string;
  customSttKey: string;
  opacity: number;
  theme: Theme;
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: '',
  model: 'deepseek-chat',
  baseUrl: 'https://api.deepseek.com',
  sttEngine: 'offline',
  audioSource: 'system',
  customSttUrl: '',
  customSttKey: '',
  opacity: 75,
  theme: 'light',
};

export interface AssistantInputs {
  industryDirection: IndustryDirection;
  corpus: string;
  resume: string;
  jobDescription: string;
}

export const EMPTY_INPUTS: AssistantInputs = {
  industryDirection: 'AI大模型',
  corpus: '',
  resume: '',
  jobDescription: '',
};

export type KbKind = 'doc' | 'link' | 'text';

export interface KbEntry {
  id: string;
  industry: IndustryDirection;
  kind: KbKind;
  title: string;
  source: string;
  content: string;
  createdAt: number;
}

export type AnswerMode = 'normal' | 'brief' | 'expand' | 'regen';

export interface ChatMsg {
  id: string;
  role: 'q' | 'a';
  text: string;
  status: 'streaming' | 'done' | 'error';
  error?: string;
}

export interface InterviewSession {
  id: string;
  startedAt: number;
  endedAt: number;
  industry: IndustryDirection;
  messages: ChatMsg[];
}
