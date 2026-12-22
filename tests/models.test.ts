import { describe, it, expect } from 'vitest';
import {
  normalizeBaseUrl,
  defaultBaseUrlForModel,
  findProviderByModel,
  PROVIDERS,
  ALL_MODEL_IDS,
} from '../src/lib/models';

describe('normalizeBaseUrl', () => {
  it('留空时回落到 DeepSeek 默认地址', () => {
    expect(normalizeBaseUrl('')).toBe('https://api.deepseek.com');
    expect(normalizeBaseUrl('', 'deepseek-chat')).toBe('https://api.deepseek.com');
  });

  it('留空时按模型所属服务商回落', () => {
    expect(normalizeBaseUrl('', 'gpt-4o-mini')).toBe('https://api.openai.com/v1');
    expect(normalizeBaseUrl('', 'qwen-plus')).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1');
  });

  it('去除末尾斜杠和误填的 /chat/completions', () => {
    expect(normalizeBaseUrl('https://api.deepseek.com/')).toBe('https://api.deepseek.com');
    expect(normalizeBaseUrl('https://api.deepseek.com/chat/completions')).toBe('https://api.deepseek.com');
    expect(normalizeBaseUrl('https://api.openai.com/v1/chat/completions')).toBe('https://api.openai.com/v1');
  });

  it('缺少协议时自动补 https://', () => {
    expect(normalizeBaseUrl('api.deepseek.com')).toBe('https://api.deepseek.com');
  });

  it('OpenAI / OpenRouter 只填域名时自动补版本前缀', () => {
    expect(normalizeBaseUrl('https://api.openai.com')).toBe('https://api.openai.com/v1');
    expect(normalizeBaseUrl('https://openrouter.ai')).toBe('https://openrouter.ai/api/v1');
  });
});

describe('模型服务商预设', () => {
  it('包含多个服务商与常用模型', () => {
    expect(PROVIDERS.length).toBeGreaterThanOrEqual(6);
    expect(ALL_MODEL_IDS).toEqual(expect.arrayContaining(['deepseek-chat', 'deepseek-reasoner', 'gpt-4o-mini', 'qwen-plus', 'glm-4-flash', 'moonshot-v1-8k']));
    expect(ALL_MODEL_IDS.every((id) => typeof id === 'string' && id.length > 0)).toBe(true);
  });

  it('能根据模型找到服务商和默认地址', () => {
    expect(findProviderByModel('deepseek-chat')?.id).toBe('deepseek');
    expect(findProviderByModel('gpt-4o')?.id).toBe('openai');
    expect(defaultBaseUrlForModel('qwen-turbo')).toContain('dashscope.aliyuncs.com');
    expect(defaultBaseUrlForModel('unknown-model')).toBe('https://api.deepseek.com');
  });
});
