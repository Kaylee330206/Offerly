export interface SttCallbacks {
  onResult: (finalText: string, interimText: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}

export interface Recognizer {
  supported: boolean;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => any;

function getCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSupported(): boolean {
  return getCtor() !== null;
}

function mapError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return '麦克风权限被拒绝，请在系统设置中允许本应用访问麦克风。';
    case 'network':
      return '内置语音引擎网络异常。可改用浏览器打开本应用，或在设置中接入自定义语音 API。';
    case 'no-speech':
      return '未检测到语音，请靠近麦克风重试。';
    case 'audio-capture':
      return '未找到麦克风设备。';
    case 'aborted':
      return '识别已中止。';
    default:
      return `语音识别出错：${code}`;
  }
}

export function createRecognizer(lang: string, cb: SttCallbacks): Recognizer {
  const Ctor = getCtor();
  if (!Ctor) {
    return { supported: false, start: () => {}, stop: () => {} };
  }
  const rec = new Ctor();
  rec.lang = lang;
  rec.continuous = true;
  rec.interimResults = true;

  rec.onresult = (e: any) => {
    let finalText = '';
    let interimText = '';
    for (let i = e.resultIndex; i < e.results.length; i += 1) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interimText += r[0].transcript;
    }
    cb.onResult(finalText, interimText);
  };
  rec.onerror = (e: any) => cb.onError(mapError(e.error));
  rec.onend = () => cb.onEnd();

  return {
    supported: true,
    start: () => {
      try {
        rec.start();
      } catch {
        // 已在运行时忽略
      }
    },
    stop: () => {
      try {
        rec.stop();
      } catch {
        // 忽略
      }
    },
  };
}
