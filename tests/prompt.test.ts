import { describe, it, expect } from 'vitest';
import { SYSTEM_PROMPT, buildUserMessage } from '../src/lib/prompt';
import { EMPTY_INPUTS, type AssistantInputs } from '../src/types';

describe('SYSTEM_PROMPT', () => {
  it('包含核心约束', () => {
    expect(SYSTEM_PROMPT).toContain('Offer力');
    expect(SYSTEM_PROMPT).toContain('回答锚点优先级');
    expect(SYSTEM_PROMPT).toContain('严禁编造');
    expect(SYSTEM_PROMPT).toContain('**关键词**');
  });

  it('v3：包含追问处理与窄窗输出约束', () => {
    expect(SYSTEM_PROMPT).toContain('追问处理');
    expect(SYSTEM_PROMPT).toContain('conversation_history');
    expect(SYSTEM_PROMPT).toContain('不用标题、表格');
    expect(SYSTEM_PROMPT).toContain('知识库管理');
  });
});

describe('buildUserMessage', () => {
  it('三类文档为空时标注未提供', () => {
    const msg = buildUserMessage(EMPTY_INPUTS, '你了解 Transformer 吗？');
    expect(msg).toContain('【行业方向】\nAI大模型');
    expect(msg).toContain('【行业知识库】\n（未提供）');
    expect(msg).toContain('【候选人简历】\n（未提供）');
    expect(msg).toContain('【岗位JD】\n（未提供）');
    expect(msg).toContain('【面试官当前问题】\n你了解 Transformer 吗？');
  });

  it('提供文档时原样注入', () => {
    const inputs: AssistantInputs = {
      industryDirection: '软件',
      corpus: '高频考点：进程与线程',
      resume: '做过电商项目',
      jobDescription: '负责后端开发',
    };
    const msg = buildUserMessage(inputs, '讲讲进程和线程');
    expect(msg).toContain('高频考点：进程与线程');
    expect(msg).toContain('做过电商项目');
    expect(msg).toContain('负责后端开发');
    expect(msg).not.toContain('（未提供）');
  });

  it('提供对话历史时注入追问上下文', () => {
    const msg = buildUserMessage(EMPTY_INPUTS, '能再具体点吗？', '面试官：讲讲项目\n回答：做过电商系统。');
    expect(msg).toContain('【对话历史】');
    expect(msg).toContain('做过电商系统。');
    expect(msg.indexOf('【对话历史】')).toBeLessThan(msg.indexOf('【面试官当前问题】'));
  });

  it('无对话历史时不出现该段', () => {
    const msg = buildUserMessage(EMPTY_INPUTS, '你好');
    expect(msg).not.toContain('【对话历史】');
  });
});
