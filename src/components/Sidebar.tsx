import type { ModuleId, Route } from '../lib/nav';
import { IconBook, IconChat, IconDoc, IconGear, IconGrid, IconMic } from './icons';

const ITEMS: { id: ModuleId; label: string; icon: (p: { size?: number }) => JSX.Element; disabled?: boolean }[] = [
  { id: 'overview', label: '概览', icon: IconGrid },
  { id: 'assistant', label: '实时面试助手', icon: IconMic },
  { id: 'mock', label: '模拟面试', icon: IconChat, disabled: true },
  { id: 'review', label: 'AI 点评', icon: IconDoc, disabled: true },
  { id: 'knowledge', label: '知识库管理', icon: IconBook },
];

export function Sidebar({
  route,
  collapsed,
  onNavigate,
}: {
  route: Route;
  collapsed: boolean;
  onNavigate: (m: ModuleId) => void;
}) {
  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-top drag" />
      <div className="side-brand">
        <span className="logo">Offer力</span>
        {!collapsed && <span className="tagline">校招面试加速器</span>}
      </div>
      <nav className="side-nav nodrag">
        <div className="side-section">工作区</div>
        {ITEMS.map((it) => {
          const Icon = it.icon;
          return (
            <button
              key={it.id}
              className={`side-item ${route.module === it.id ? 'active' : ''} ${
                it.disabled ? 'disabled' : ''
              }`}
              title={it.label}
              disabled={it.disabled}
              onClick={() => onNavigate(it.id)}
            >
              <Icon size={17} />
              <span className="label">{it.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="side-bottom nodrag">
        <button
          className={`side-item ${route.module === 'settings' ? 'active' : ''}`}
          title="设置"
          onClick={() => onNavigate('settings')}
        >
          <IconGear size={17} />
          <span className="label">设置</span>
        </button>
      </div>
    </aside>
  );
}