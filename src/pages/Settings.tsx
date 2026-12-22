import { useState } from 'react';
import type { Settings as SettingsType, Theme } from '../types';
import type { Route } from '../lib/nav';
import { SETTINGS_SECTIONS } from '../lib/nav';
import { testConnection } from '../lib/deepseek';
import {
  PROVIDERS,
  ALL_MODEL_IDS,
  CUSTOM_MODEL_VALUE,
  findProviderByModel,
  defaultBaseUrlForModel,
} from '../lib/models';

const KNOWN_BASE_URLS = PROVIDERS.map((p) => p.baseUrl).filter(Boolean);

export function Settings({
  settings,
  onChange,
  route,
  onRoute,
  firstRun,
  onDone,
}: {
  settings: SettingsType;
  onChange: (s: SettingsType) => void;
  route: Route;
  onRoute: (r: Route) => void;
  firstRun?: boolean;
  onDone?: () => void;
}) {
  const set = (patch: Partial<SettingsType>) => onChange({ ...settings, ...patch });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null);
  const section = route.section || 'model';
  const isCustomModel = !ALL_MODEL_IDS.includes(settings.model);
  const provider = findProviderByModel(settings.model);
  const fallbackBaseUrl = defaultBaseUrlForModel(settings.model);

  const selectModel = (value: string) => {
    if (value === CUSTOM_MODEL_VALUE) {
      set({ model: '' });
      return;
    }
    const nextProvider = findProviderByModel(value);
    const current = settings.baseUrl.trim().replace(/\/+$/, '');
    const isEmptyOrPreset = !current || KNOWN_BASE_URLS.some((b) => b.replace(/\/+$/, '') === current);
    set({
      model: value,
      ...(nextProvider && isEmptyOrPreset ? { baseUrl: nextProvider.baseUrl } : {}),
    });
  };

  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testConnection(settings);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <div className="module">
      <nav className="subnav">
        {Object.entries(SETTINGS_SECTIONS).map(([id, label]) => (
          <button
            key={id}
            className={section === id ? 'active' : ''}
            onClick={() => onRoute({ module: 'settings', section: id })}
          >
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div>
        {firstRun && section === 'model' && (
          <div className="banner">
            <span>首次使用：请先配置大模型 API Key，配置完成后即可开始面试。</span>
            {settings.apiKey.trim() && (
              <button className="btn primary" onClick={onDone}>
                配置完成，去概览
              </button>
            )}
          </div>
        )}

        {section === 'model' && (
          <section className="panel">
            <h2>大模型接入</h2>
            <p className="muted">
              接入你自己的大模型服务，AI 推理费用由对应服务商按量计费。支持 DeepSeek、OpenAI、通义千问、智谱 GLM、Kimi、硅基流动、OpenRouter
              等 OpenAI 兼容接口；API Key 仅保存在本地，不会上传。
            </p>
            <label className="field">
              <span>API Key</span>
              <input
                type="password"
                className="mono"
                value={settings.apiKey}
                onChange={(e) => set({ apiKey: [REDACTED] })}
                placeholder="sk-..."
                autoComplete="off"
              />
            </label>
            <label className="field">
              <span>模型</span>
              <select
                value={isCustomModel ? CUSTOM_MODEL_VALUE : settings.model}
                onChange={(e) => selectModel(e.target.value)}
              >
                {PROVIDERS.map((p) => (
                  <optgroup key={p.id} label={p.name}>
                    {p.models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value={CUSTOM_MODEL_VALUE}>自定义兼容模型…</option>
              </select>
            </label>
            {isCustomModel && (
              <label className="field">
                <span>自定义模型名</span>
                <input value={settings.model} onChange={(e) => set({ model: e.target.value })} placeholder="模型名称" />
              </label>
            )}
            <label className="field">
              <span>API 地址</span>
              <input
                className="mono"
                value={settings.baseUrl}
                onChange={(e) => set({ baseUrl: e.target.value })}
                placeholder={fallbackBaseUrl}
              />
              <span className="muted" style={{ fontSize: 12 }}>
                切换上方模型会自动填入对应服务商的默认地址；留空时使用 {fallbackBaseUrl}
              </span>
            </label>
            <div className="test-row">
              <button className="btn" onClick={runTest} disabled={testing || !settings.apiKey.trim()}>
                {testing ? '测试中…' : '测试连接'}
              </button>
              {testResult?.ok && <span className="test-ok">✓ 连接正常</span>}
              {testResult && !testResult.ok && <span className="test-fail">✗ {testResult.error}</span>}
            </div>
            <div className="guide">
              <h3>如何获取 API Key</h3>
              <a
                className="btn"
                href={provider?.keyUrl || 'https://platform.deepseek.com/'}
                target="_blank"
                rel="noreferrer"
              >
                前往 {provider?.name || '服务商'} 获取 API Key
              </a>
              {provider && provider.id !== 'deepseek' ? (
                <ol className="steps">
                  <li>打开 {provider.name} 控制台，注册并登录账号</li>
                  <li>进入 API Key / 密钥管理页面，创建一个新的 Key</li>
                  <li>复制生成的 Key，粘贴到上方输入框</li>
                  <li>确认「模型」与「API 地址」为对应服务商（一般已自动填好），点击「测试连接」</li>
                </ol>
              ) : (
                <ol className="steps">
                  <li>打开 DeepSeek 开放平台，注册并登录账号</li>
                  <li>进入左侧「API Keys」页面</li>
                  <li>点击「创建 API Key」，命名（如“Offer力”）</li>
                  <li>复制生成的 Key（sk- 开头），粘贴到上方输入框并测试连接</li>
                </ol>
              )}
            </div>
          </section>
        )}

        {section === 'stt' && (
          <section className="panel">
            <h2>语音转文字引擎</h2>
            <label className="radio">
              <input type="radio" checked={settings.sttEngine === 'offline'} onChange={() => set({ sttEngine: 'offline' })} />
              <span>本地离线（推荐 · 免费 · 免流量费，基于 SenseVoice）</span>
            </label>
            <label className="radio">
              <input type="radio" checked={settings.sttEngine === 'builtin'} onChange={() => set({ sttEngine: 'builtin' })} />
              <span>浏览器内置（Web Speech，需联网，桌面端可能不可用）</span>
            </label>
            <label className="radio">
              <input type="radio" checked={settings.sttEngine === 'custom'} onChange={() => set({ sttEngine: 'custom' })} />
              <span>自定义语音 API（接入更优语音模型）</span>
            </label>
            {settings.sttEngine === 'custom' && (
              <div className="custom-stt">
                <label className="field">
                  <span>语音 API 地址</span>
                  <input className="mono" value={settings.customSttUrl} onChange={(e) => set({ customSttUrl: e.target.value })} placeholder="https://your-stt-endpoint/transcribe" />
                </label>
                <label className="field">
                  <span>语音 API Key</span>
                  <input type="password" className="mono" value={settings.customSttKey} onChange={(e) => set({ customSttKey: e.target.value })} placeholder="Bearer Token" />
                </label>
                <p className="muted">
                  约定：POST 该地址，Header 带 Authorization: Bearer Key，Body 为 16kHz 单声道 WAV，响应 JSON 含 text / result / transcript 字段。
                </p>
              </div>
            )}

            <label className="field" style={{ marginTop: 14 }}>
              <span>音源（识别谁的声音）</span>
              <div className="theme-row">
                <button
                  className={`btn ${settings.audioSource === 'system' ? 'primary' : ''}`}
                  onClick={() => set({ audioSource: 'system' })}
                >
                  系统声音（电脑内录 · 推荐）
                </button>
                <button
                  className={`btn ${settings.audioSource === 'mic' ? 'primary' : ''}`}
                  onClick={() => set({ audioSource: 'mic' })}
                >
                  麦克风
                </button>
              </div>
            </label>
            {settings.audioSource === 'system' && (
              <p className="muted">
                「系统声音」抓取电脑播放的声音（面试官从电脑里出来的语音）。首次使用请在系统设置里允许本应用「屏幕录制」权限。
              </p>
            )}

            <p className="muted">
              本地离线引擎仅在桌面端（npm run dev）可用，首次启动需下载模型。识别异常时可切换引擎或手动输入问题。
            </p>
          </section>
        )}

        {section === 'appearance' && (
          <section className="panel">
            <h2>外观与不透明度</h2>
            <label className="field">
              <span>主题</span>
              <div className="theme-row">
                <button className={`btn ${settings.theme === 'light' ? 'primary' : ''}`} onClick={() => set({ theme: 'light' as Theme })}>
                  浅色玻璃
                </button>
                <button className={`btn ${settings.theme === 'dark' ? 'primary' : ''}`} onClick={() => set({ theme: 'dark' as Theme })}>
                  深色玻璃
                </button>
              </div>
            </label>
            <label className="field">
              <span>面板不透明度（{settings.opacity}%）</span>
              <input
                type="range"
                min={60}
                max={95}
                value={settings.opacity}
                onChange={(e) => set({ opacity: Number(e.target.value) })}
              />
            </label>
            <p className="muted">
              不透明度越低，越能透看到桌面与背后窗口；文字对比度会自动保证可读。桌面端透明窗口效果最佳。
            </p>
          </section>
        )}
      </div>
    </div>
  );
}