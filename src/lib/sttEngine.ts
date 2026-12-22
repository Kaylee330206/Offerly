import type { Settings } from '../types';
import { createRecognizer, isSupported } from './stt';
import { startOffline } from './offlineStt';
import { startCustom } from './customStt';

export interface SttCallbacks {
  onResult: (fullText: string, interimText: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}

export interface SttSession {
  stop: () => void;
}

export async function startStt(settings: Settings, cb: SttCallbacks): Promise<SttSession> {
  if (settings.sttEngine === 'offline') return startOffline(settings, cb);
  if (settings.sttEngine === 'custom') return startCustom(settings, cb);
  return startBuiltin(cb);
}

function startBuiltin(cb: SttCallbacks): SttSession {
  if (!isSupported()) {
    cb.onError('当前环境不支持内置语音识别，请在设置中改用离线或自定义引擎。');
    cb.onEnd();
    return { stop: () => {} };
  }
  let stopped = false;
  let full = '';
  const rec = createRecognizer('zh-CN', {
    onResult: (f, i) => {
      if (f) full = `${full} ${f}`.trim();
      cb.onResult(full, i);
    },
    onError: (m) => cb.onError(m),
    onEnd: () => {
      if (!stopped) rec.start();
      else cb.onEnd();
    },
  });
  rec.start();
  return {
    stop: () => {
      stopped = true;
      rec.stop();
    },
  };
}
