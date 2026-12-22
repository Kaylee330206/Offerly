import { describe, it, expect } from 'vitest';
import { buildRequestBody } from '../src/lib/deepseek';
import { DEFAULT_SETTINGS } from '../src/types';

describe('buildRequestBody', () => {
  it('构造正确的 DeepSeek 请求体', () => {
    const body = buildRequestBody(DEFAULT_SETTINGS, 'SYS', 'USER');
    expect(body.model).toBe('deepseek-chat');
    expect(body.stream).toBe(true);
    expect(body.temperature).toBe(0.7);
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0]).toEqual({ role: 'system', content: 'SYS' });
    expect(body.messages[1]).toEqual({ role: 'user', content: 'USER' });
  });

  it('使用自定义模型', () => {
    const body = buildRequestBody({ ...DEFAULT_SETTINGS, model: 'deepseek-reasoner' }, 's', 'u');
    expect(body.model).toBe('deepseek-reasoner');
  });
});
