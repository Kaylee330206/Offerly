import { useEffect, useState, type CSSProperties } from 'react';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { StatusBar } from './components/StatusBar';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette';
import { Overview } from './pages/Overview';
import { Assistant } from './pages/Assistant';
import { Knowledge } from './pages/Knowledge';
import { Settings } from './pages/Settings';
import { loadSettings, saveSettings } from './lib/storage';
import { subscribeToasts, type ToastItem } from './lib/toast';
import { ASSISTANT_SECTIONS, MODULE_LABEL, SETTINGS_SECTIONS, type ModuleId, type Route } from './lib/nav';
import type { Settings as SettingsType } from './types';

function defaultRoute(m: ModuleId): Route {
  if (m === 'assistant') return { module: 'assistant', section: 'prep' };
  if (m === 'settings') return { module: 'settings', section: 'model' };
  return { module: m };
}

function buildCrumbs(route: Route): string[] {
  const c = [MODULE_LABEL[route.module]];
  if (route.module === 'assistant' && route.section) {
    c.push(ASSISTANT_SECTIONS[route.section] || route.section);
    if (route.section === 'history' && route.detail) c.push('场次详情');
  }
  if (route.module === 'knowledge') {
    if (route.section) c.push(route.section);
    if (route.detail) c.push('条目详情');
  }
  if (route.module === 'settings' && route.section) {
    c.push(SETTINGS_SECTIONS[route.section] || route.section);
  }
  return c;
}

const clampAlpha = (x: number) => Math.min(0.95, Math.max(0.3, x));

export default function App() {
  const [settings, setSettings] = useState<SettingsType>(() => loadSettings());
  const [route, setRoute] = useState<Route>(() =>
    loadSettings().apiKey.trim() ? { module: 'overview' } : { module: 'settings', section: 'model' },
  );
  const [firstRun, setFirstRun] = useState(() => !loadSettings().apiKey.trim());
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [listening, setListening] = useState<boolean | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => subscribeToasts(setToasts), []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!e.metaKey && !e.ctrlKey) return;
      const k = e.key.toLowerCase();
      if (k === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (k === ',') {
        e.preventDefault();
        setRoute({ module: 'settings', section: 'model' });
      } else if (e.key === '\\') {
        e.preventDefault();
        setCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const updateSettings = (s: SettingsType) => {
    setSettings(s);
    saveSettings(s);
  };

  const factor = settings.opacity / 75;
  const glassVars = {
    '--g-sidebar': clampAlpha(0.72 * factor),
    '--g-panel': clampAlpha(0.55 * factor),
    '--g-card': clampAlpha(0.78 * factor),
  } as CSSProperties;

  const inLive = route.module === 'assistant' && route.section === 'live';

  const commands: PaletteCommand[] = [
    { label: '概览 / 工作台', hint: '一级', run: () => setRoute({ module: 'overview' }) },
    { label: '实时面试助手 / 面试准备', hint: '二级', run: () => setRoute({ module: 'assistant', section: 'prep' }) },
    { label: '实时面试助手 / 实时对话', hint: '二级', run: () => setRoute({ module: 'assistant', section: 'live' }) },
    { label: '实时面试助手 / 历史记录', hint: '二级', run: () => setRoute({ module: 'assistant', section: 'history' }) },
    { label: '知识库管理', hint: '一级', run: () => setRoute({ module: 'knowledge' }) },
    { label: '设置 / 大模型接入', hint: '二级', run: () => setRoute({ module: 'settings', section: 'model' }) },
    { label: '设置 / 语音转文字引擎', hint: '二级', run: () => setRoute({ module: 'settings', section: 'stt' }) },
    { label: '设置 / 外观与不透明度', hint: '二级', run: () => setRoute({ module: 'settings', section: 'appearance' }) },
    { label: collapsed ? '展开侧栏' : '折叠侧栏', hint: '⌘\\', run: () => setCollapsed((c) => !c) },
  ];

  return (
    <div className="shell" data-theme={settings.theme} style={glassVars}>
      <Sidebar route={route} collapsed={collapsed} onNavigate={(m) => setRoute(defaultRoute(m))} />
      <div className="main">
        <Topbar
          crumbs={buildCrumbs(route)}
          listening={inLive ? listening : null}
          opacity={settings.opacity}
          onOpacity={(n) => updateSettings({ ...settings, opacity: n })}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenSettings={() => setRoute({ module: 'settings', section: 'model' })}
        />
        <div className="content">
          {route.module === 'overview' && (
            <Overview hasKey={!!settings.apiKey.trim()} onNavigate={setRoute} />
          )}
          {route.module === 'assistant' && (
            <Assistant settings={settings} route={route} onRoute={setRoute} onListening={setListening} />
          )}
          {route.module === 'knowledge' && <Knowledge route={route} onRoute={setRoute} />}
          {route.module === 'settings' && (
            <Settings
              settings={settings}
              onChange={updateSettings}
              route={route}
              onRoute={setRoute}
              firstRun={firstRun}
              onDone={() => {
                setFirstRun(false);
                setRoute({ module: 'overview' });
              }}
            />
          )}
        </div>
        <StatusBar settings={settings} listening={inLive ? listening : null} />
      </div>

      <CommandPalette open={paletteOpen} commands={commands} onClose={() => setPaletteOpen(false)} />
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === 'err' ? 'err' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}