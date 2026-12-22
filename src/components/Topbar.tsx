import { IconSearch } from './icons';

export function Topbar({
  crumbs,
  listening,
  opacity,
  onOpacity,
  onOpenPalette,
  onOpenSettings,
}: {
  crumbs: string[];
  listening: boolean | null;
  opacity: number;
  onOpacity: (n: number) => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <header className="topbar drag">
      <div className="crumb nodrag">
        {crumbs.map((c, i) => (
          <span key={i}>
            {i > 0 && <span className="sep"> / </span>}
            <span className={i === crumbs.length - 1 ? 'cur' : ''}>{c}</span>
          </span>
        ))}
      </div>
      <div className="topbar-right nodrag">
        {listening !== null && (
          <span className={`status ${listening ? 'on' : ''}`}>
            <span className="dot" />
            {listening ? '监听中' : '已暂停'}
          </span>
        )}
        <span className="opacity-ctl">
          透明
          <input
            type="range"
            min={60}
            max={95}
            value={opacity}
            onChange={(e) => onOpacity(Number(e.target.value))}
          />
          {opacity}%
        </span>
        <button className="mini" onClick={onOpenPalette} title="命令面板 (⌘K)">
          <IconSearch size={13} /> ⌘K
        </button>
        <button className="mini" onClick={onOpenSettings} title="设置 (⌘,)">
          设置
        </button>
      </div>
    </header>
  );
}