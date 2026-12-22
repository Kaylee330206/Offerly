import type { SttCallbacks, SttSession } from './sttEngine';
import type { Settings } from '../types';
import { startPcmCapture, int16ToBase64 } from './audio';

interface OfflineApi {
  init: () => Promise<{ ok: boolean; error?: string }>;
  feed: (b64: string) => Promise<{ ok: boolean; full?: string; partial?: string; error?: string }>;
  reset: () => Promise<{ ok: boolean }>;
}

function getApi(): OfflineApi | null {
  return (window as any).offerly?.sttOffline ?? null;
}

export async function startOffline(settings: Settings, cb: SttCallbacks): Promise<SttSession> {
  const api = getApi();
  if (!api) {
    cb.onError('离线语音仅在桌面端可用：请用 npm run dev 启动桌面端，或在设置中改用内置/自定义引擎。');
    cb.onEnd();
    return { stop: () => {} };
  }

  const init = await api.init();
  if (!init.ok) {
    cb.onError(`离线语音引擎启动失败：${init.error || ''}`);
    cb.onEnd();
    return { stop: () => {} };
  }
  api.reset?.().catch(() => {});

  let capture;
  try {
    capture = await startPcmCapture(settings.audioSource);
  } catch (e: any) {
    cb.onError(`无法采集音频：${e?.message || e}`);
    cb.onEnd();
    return { stop: () => {} };
  }

  let stopped = false;
  let busy = false;

  // 真·流式：每 ~180ms 喂一次音频，worker 回传 full(已定稿) + partial(当前这句实时文字)
  const tick = async () => {
    if (stopped || busy) return;
    const pcm = capture.getPcm();
    if (pcm.length < 1600) return; // <0.1s 忽略
    capture.reset();
    busy = true;
    try {
      const res = await api.feed(int16ToBase64(pcm));
      if (stopped) return;
      if (!res.ok) {
        cb.onError(res.error || '识别失败');
      } else {
        cb.onResult(res.full || '', res.partial || '');
      }
    } catch (e: any) {
      if (!stopped) cb.onError(`识别失败：${e?.message || e}`);
    } finally {
      busy = false;
    }
  };
  const interval = setInterval(tick, 180);

  return {
    stop: () => {
      stopped = true;
      clearInterval(interval);
      capture.stop();
      api.reset?.().catch(() => {});
      cb.onEnd();
    },
  };
}