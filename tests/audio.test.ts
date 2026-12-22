import { describe, it, expect } from 'vitest';
import { int16ToBase64, pcmToWav } from '../src/lib/audio';

describe('int16ToBase64', () => {
  it('编码为可还原的 base64', () => {
    const pcm = new Int16Array([1, 2, 3, -1]);
    const b64 = int16ToBase64(pcm);
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const back = new Int16Array(bytes.buffer);
    expect(Array.from(back)).toEqual([1, 2, 3, -1]);
  });
});

describe('pcmToWav', () => {
  it('生成正确的 WAV 头', async () => {
    const pcm = new Int16Array([0, 100, -100, 32767]);
    const blob = pcmToWav(pcm, 16000);
    const buf = new DataView(await blob.arrayBuffer());
    const str = (off: number, n: number) =>
      String.fromCharCode(...new Uint8Array(buf.buffer, off, n));
    expect(str(0, 4)).toBe('RIFF');
    expect(str(8, 4)).toBe('WAVE');
    expect(str(12, 4)).toBe('fmt ');
    expect(buf.getUint16(20, true)).toBe(1); // PCM
    expect(buf.getUint16(22, true)).toBe(1); // mono
    expect(buf.getUint32(24, true)).toBe(16000); // sample rate
    expect(buf.getUint16(34, true)).toBe(16); // bits
    expect(str(36, 4)).toBe('data');
    expect(buf.getUint32(40, true)).toBe(pcm.length * 2);
    expect(blob.type).toBe('audio/wav');
  });
});
