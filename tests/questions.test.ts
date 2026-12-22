import { describe, it, expect } from 'vitest';
import { extractDelta, buildHistory } from '../src/lib/questions';

describe('extractDelta', () => {
  it('累计式输出：取超出上一段的新增部分', () => {
    expect(extractDelta('你好', '你好，请自我介绍')).toBe('，请自我介绍');
  });

  it('增量式输出（离线引擎分块）：整段视为新增', () => {
    expect(extractDelta('上一题的回答', '请讲讲你的项目经历')).toBe('请讲讲你的项目经历');
  });

  it('空输入返回空串', () => {
    expect(extractDelta('abc', '')).toBe('');
    expect(extractDelta('', '   ')).toBe('');
  });

  it('无新增时返回空串', () => {
    expect(extractDelta('你好', '你好')).toBe('');
  });
});

describe('buildHistory', () => {
  it('空历史返回空串', () => {
    expect(buildHistory([])).toBe('');
  });

  it('按 面试官/回答 逐轮拼接', () => {
    const h = buildHistory([
      { q: '自我介绍', a: '我是张三。' },
      { q: '讲讲项目', a: '做过电商系统。' },
    ]);
    expect(h).toContain('面试官：自我介绍');
    expect(h).toContain('回答：我是张三。');
    expect(h).toContain('面试官：讲讲项目');
  });

  it('过长回答截断，避免撑爆上下文', () => {
    const long = '字'.repeat(500);
    const h = buildHistory([{ q: 'q', a: long }]);
    expect(h.length).toBeLessThan(400);
    expect(h).toContain('…');
  });
});