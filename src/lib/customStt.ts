import type { Settings } from '../types';
import type { SttCallbacks, SttSession } from './sttEngine';
import { startPcmCapture, pcmToWav } from './audio';

// 通用自定义语音 API 约定：
//   POST {customSttUrl}，Header: Authorization: Bearer {customSttKey}，Body: 16kHz 单声道 WAV
//   响应 JSON 含 text / result / transcript 之一。
export async function startCustom(settings: Settings, cb: SttCallbacks): Promise<SttSession> {
  if (!settings.customSttUrl.trim()) {
    cb.onError('请先在设置中填写自定义语音 API 地址。');
    cb.onEnd();
    return { stop: () => {} };
  }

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
  const tick = async () => {
    if (stopped || busy) return;
    const pcm = capture.getPcm();
    if (pcm.length < 16000 * 0.8) return;
    capture.reset();
    busy = true;
    try {
      const res = await fetch(settings.customSttUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${settings.customSttKey}`,
          'Content-Type': 'audio/wav',
        },
        body: pcmToWav(pcm),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const text = data.text ?? data.result ?? data.transcript ?? '';
      if (!stopped) cb.onResult(String(text), '');
    } catch (e: any) {
      if (!stopped) cb.onError(`自定义语音 API 调用失败：${e?.message || e}`);
    }
    busy = false;
  };
  const interval = setInterval(tick, 3000);

  return {
    stop: () => {
      stopped = true;
      clearInterval(interval);
      capture.stop();
      cb.onEnd();
    },
  };
}
