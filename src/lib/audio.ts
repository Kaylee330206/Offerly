export interface PcmCapture {
  stop: () => void;
  getPcm: () => Int16Array;
  reset: () => void;
}

function floatTo16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function concat(chunks: Int16Array[]): Int16Array {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Int16Array(len);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

const SAMPLE_RATE = 16000;
const MAX_SECONDS = 30;

export type AudioSource = 'system' | 'mic';

async function acquireStream(source: AudioSource): Promise<MediaStream> {
  if (source === 'system') {
    // 抓"电脑系统声音"（面试官从电脑里出来的声音）。首次需允许"屏幕录制"权限。
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    if (stream.getAudioTracks().length === 0) {
      stream.getTracks().forEach((t) => t.stop());
      throw new Error('未捕获到系统声音：请在系统设置里允许本应用"屏幕录制"，或在设置中把音源改为麦克风。');
    }
    return stream;
  }
  return navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: false },
  });
}

// 采集 PCM（16kHz 单声道 int16），滚动保留最近 30 秒。
export async function startPcmCapture(audioSource: AudioSource = 'system'): Promise<PcmCapture> {
  const stream = await acquireStream(audioSource);
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const silent = ctx.createGain();
  silent.gain.value = 0;

  let chunks: Int16Array[] = [];
  let total = 0;
  const maxSamples = SAMPLE_RATE * MAX_SECONDS;

  processor.onaudioprocess = (e) => {
    const pcm = floatTo16(e.inputBuffer.getChannelData(0));
    chunks.push(pcm);
    total += pcm.length;
    while (total > maxSamples && chunks.length > 1) {
      total -= chunks[0].length;
      chunks.shift();
    }
  };

  source.connect(processor);
  processor.connect(silent);
  silent.connect(ctx.destination);

  return {
    stop: () => {
      processor.disconnect();
      source.disconnect();
      silent.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
    },
    getPcm: () => concat(chunks),
    reset: () => {
      chunks = [];
      total = 0;
    },
  };
}

export function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CH));
  }
  return btoa(bin);
}

export function pcmToWav(pcm: Int16Array, sampleRate = SAMPLE_RATE): Blob {
  const dataSize = pcm.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  new Int16Array(buffer, 44).set(pcm);
  return new Blob([buffer], { type: 'audio/wav' });
}
