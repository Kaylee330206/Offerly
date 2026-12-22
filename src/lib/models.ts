export interface ModelOption {
  id: string;
  label: string;
}

export interface ProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  keyUrl: string;
  models: ModelOption[];
}

export const DEFAULT_BASE_URL = 'https://api.deepseek.com';
export const CUSTOM_MODEL_VALUE = '__custom';

/** 常用 OpenAI 兼容大模型服务商预设 */
export const PROVIDERS: ProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    keyUrl: 'https://platform.deepseek.com/',
    models: [
      { id: 'deepseek-chat', label: 'deepseek-chat（推荐 · 快 · 成本低）' },
      { id: 'deepseek-reasoner', label: 'deepseek-reasoner（深度推理）' },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    models: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini（快 · 成本低）' },
      { id: 'gpt-4o', label: 'gpt-4o' },
      { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
      { id: 'gpt-4.1', label: 'gpt-4.1' },
    ],
  },
  {
    id: 'qwen',
    name: '通义千问（阿里云百炼）',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    keyUrl: 'https://bailian.console.aliyun.com/',
    models: [
      { id: 'qwen-plus', label: 'qwen-plus（均衡）' },
      { id: 'qwen-turbo', label: 'qwen-turbo（快）' },
      { id: 'qwen-max', label: 'qwen-max（能力更强）' },
      { id: 'qwen-long', label: 'qwen-long（长上下文）' },
    ],
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    models: [
      { id: 'glm-4-flash', label: 'glm-4-flash（免费 · 快）' },
      { id: 'glm-4-air', label: 'glm-4-air' },
      { id: 'glm-4-plus', label: 'glm-4-plus' },
    ],
  },
  {
    id: 'moonshot',
    name: '月之暗面 Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    keyUrl: 'https://platform.moonshot.cn/console/api-keys',
    models: [
      { id: 'moonshot-v1-8k', label: 'moonshot-v1-8k' },
      { id: 'moonshot-v1-32k', label: 'moonshot-v1-32k' },
      { id: 'moonshot-v1-128k', label: 'moonshot-v1-128k' },
    ],
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    keyUrl: 'https://cloud.siliconflow.cn/account/ak',
    models: [
      { id: 'deepseek-ai/DeepSeek-V3', label: 'DeepSeek-V3（硅基流动）' },
      { id: 'deepseek-ai/DeepSeek-R1', label: 'DeepSeek-R1（硅基流动）' },
      { id: 'Qwen/Qwen2.5-72B-Instruct', label: 'Qwen2.5-72B-Instruct' },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/settings/keys',
    models: [
      { id: 'openai/gpt-4o-mini', label: 'openai/gpt-4o-mini' },
      { id: 'anthropic/claude-3.5-sonnet', label: 'anthropic/claude-3.5-sonnet' },
      { id: 'google/gemini-2.0-flash-001', label: 'google/gemini-2.0-flash-001' },
    ],
  },
];

export const ALL_MODEL_IDS = PROVIDERS.flatMap((p) => p.models.map((m) => m.id));

export function findProviderByModel(model: string): ProviderPreset | undefined {
  return PROVIDERS.find((p) => p.models.some((m) => m.id === model));
}

export function defaultBaseUrlForModel(model: string): string {
  return findProviderByModel(model)?.baseUrl || DEFAULT_BASE_URL;
}

/**
 * 规范化 API 地址：
 * - 为空时回落到模型所属服务商（或 DeepSeek）的默认地址；
 * - 去掉首尾空白、末尾多余的 / 以及误填的 /chat/completions；
 * - 缺少协议时补 https://；
 * - OpenAI / OpenRouter 只填域名时自动补全 /v1、/api/v1。
 */
export function normalizeBaseUrl(baseUrl: string, model = ''): string {
  let url = (baseUrl || '').trim();
  if (!url) url = defaultBaseUrlForModel(model);
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  url = url.replace(/\/+$/, '');
  url = url.replace(/\/chat\/completions$/i, '');
  if (/^https?:\/\/api\.openai\.com$/i.test(url)) url += '/v1';
  if (/^https?:\/\/openrouter\.ai$/i.test(url)) url += '/api/v1';
  return url;
}
