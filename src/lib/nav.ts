export type ModuleId = 'overview' | 'assistant' | 'mock' | 'review' | 'knowledge' | 'settings';

export interface Route {
  module: ModuleId;
  section?: string;
  detail?: string;
}

export const MODULE_LABEL: Record<ModuleId, string> = {
  overview: '概览',
  assistant: '实时面试助手',
  mock: '模拟面试',
  review: 'AI 点评',
  knowledge: '知识库管理',
  settings: '设置',
};

export const ASSISTANT_SECTIONS: Record<string, string> = {
  prep: '面试准备',
  live: '实时对话',
  history: '历史记录',
};

export const SETTINGS_SECTIONS: Record<string, string> = {
  model: '大模型接入',
  stt: '语音转文字引擎',
  appearance: '外观与不透明度',
};