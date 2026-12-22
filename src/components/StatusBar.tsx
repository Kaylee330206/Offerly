import type { Settings } from '../types';

const ENGINE_LABEL: Record<Settings['sttEngine'], string> = {
  offline: '本地离线引擎',
  builtin: '内置 WebSpeech',
  custom: '自定义语音 API',
};

export function StatusBar({
  settings,
  listening,
}: {
  settings: Settings;
  listening: boolean | null;
}) {
  const hasKey = !!settings.apiKey.trim();
  return (
    <footer className="statusbar">
      <span>引擎 · {ENGINE_LABEL[settings.sttEngine]}</span>
      <span>模型 · {settings.model || '未设置'}</span>
      <span className={hasKey ? 'ok' : 'warn'}>Key · {hasKey ? '已配置' : '未配置'}</span>
      {listening !== null && <span className={listening ? 'ok' : ''}>监听 · {listening ? 'ON' : 'OFF'}</span>}
      <span style={{ marginLeft: 'auto' }}>Offer力 v0.2.0</span>
    </footer>
  );
}