import { useState } from 'react';
import type { Route } from '../lib/nav';
import { loadSessions } from '../lib/storage';
import { loadKb } from '../lib/kb';

export function Overview({
  hasKey,
  onNavigate,
}: {
  hasKey: boolean;
  onNavigate: (r: Route) => void;
}) {
  const [sessions] = useState(() => loadSessions());
  const [kbCount] = useState(() => loadKb().length);
  const last = sessions[0];
  return (
    <div>
      <h1>工作台</h1>
      <p className="sub">校招面试加速器的全局状态与快速入口。</p>

      {!hasKey && (
        <div className="banner">
          <span>尚未配置大模型 API Key，所有 AI 功能需先完成配置。</span>
          <button className="btn primary" onClick={() => onNavigate({ module: 'settings', section: 'model' })}>
            去配置
          </button>
        </div>
      )}

      <div className="ov-grid">
        <div className="panel stat">
          <div className="num">{sessions.length}</div>
          <div className="lbl">累计面试场次</div>
        </div>
        <div className="panel stat">
          <div className="num">{kbCount}</div>
          <div className="lbl">知识库条目</div>
        </div>
        <div className="panel stat">
          <div className="num">{last ? last.messages.filter((m) => m.role === 'q').length : 0}</div>
          <div className="lbl">
            最近一场题数{last ? ` · ${new Date(last.startedAt).toLocaleDateString()}` : ''}
          </div>
        </div>
      </div>

      <section className="panel">
        <h2>快速开始</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={() => onNavigate({ module: 'assistant', section: 'prep' })}>
            开始一场实时面试
          </button>
          <button className="btn" onClick={() => onNavigate({ module: 'knowledge' })}>
            维护知识库
          </button>
          <button className="btn" onClick={() => onNavigate({ module: 'assistant', section: 'history' })}>
            查看历史记录
          </button>
        </div>
      </section>

      <section className="panel">
        <h3>热门岗位推荐</h3>
        <div className="jobs-row">
          <span className="job-chip">大模型算法工程师</span>
          <span className="job-chip">后端开发工程师</span>
          <span className="job-chip">产品经理</span>
          <span className="job-chip">数据分析师</span>
        </div>
        <p className="muted" style={{ marginTop: 10, marginBottom: 0 }}>
          占位推荐位，后续接入求职网站 API 动态展示。
        </p>
      </section>
    </div>
  );
}