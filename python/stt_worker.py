#!/usr/bin/env python3
"""Offer力 本地离线语音 worker —— SenseVoice(准，中英混说) + Silero VAD。

稳定版实时字幕：只识别 VAD 检出的"当前这一句干净语音"(vad.current_segment)，不混入静音/前文。
并增加：
  - VAD 门槛/最短语音：减少远处、零星声音被误识别；
  - 能量门限：过于微弱(远端)的声音直接忽略；
  - 术语校正：常见英文缩写/专有名词规范化（可在此扩展）。

协议：
  启动：{"ready": true, "model": "sensevoice-vad"}
  feed：{"id":1,"cmd":"feed","pcm_base64":"<int16 LE 16kHz mono>"} -> {"id":1,"full":"...","partial":"..."}
  reset：{"id":1,"cmd":"reset"} -> {"id":1,"full":"","partial":""}
  flush：{"id":1,"cmd":"flush"} -> {"id":1,"full":"...","partial":""}
  出错：{"error":"..."} / {"id":1,"error":"..."}
"""
import sys
import json
import base64
import os
import re

TAG = re.compile(r"<\|[^|]*\|>")
SR = 16000
PARTIAL_GROWTH = 0.25
MIN_PARTIAL_SEC = 0.4
MAX_SEC = 15
ENERGY_MIN = 0.006          # 低于此能量的音频视为远端/噪声，忽略
VAD_THRESHOLD = 0.6         # 越高越严格(减少远处误识别)
MIN_SPEECH_DURATION = 0.3

# 英文/专有名词校正（可自行增删）
TERMFIX = [
    (re.compile(r"deep\s*(?:secret|seek|sec|sick)\s*a\.?i\.?", re.I), "DeepSeek AI"),
    (re.compile(r"deep\s*(?:secret|seek|sec|sick)", re.I), "DeepSeek"),
    (re.compile(r"git\s*hub", re.I), "GitHub"),
    (re.compile(r"chat\s*gpt", re.I), "ChatGPT"),
    (re.compile(r"open\s*ai", re.I), "OpenAI"),
    (re.compile(r"tensor\s*flow", re.I), "TensorFlow"),
    (re.compile(r"\bapi\b", re.I), "API"),
    (re.compile(r"\bsdk\b", re.I), "SDK"),
    (re.compile(r"\bltv\b", re.I), "LTV"),
    (re.compile(r"\broi\b", re.I), "ROI"),
    (re.compile(r"\bllm\b", re.I), "LLM"),
    (re.compile(r"\brag\b", re.I), "RAG"),
    (re.compile(r"\bsql\b", re.I), "SQL"),
    (re.compile(r"\bgpu\b", re.I), "GPU"),
    (re.compile(r"\bcpu\b", re.I), "CPU"),
    (re.compile(r"\bui\b", re.I), "UI"),
    (re.compile(r"\bux\b", re.I), "UX"),
    (re.compile(r"\bai\b", re.I), "AI"),
]


def fix_terms(t):
    for pat, rep in TERMFIX:
        t = pat.sub(rep, t)
    return t


def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def main():
    d = os.environ.get("OFFERLY_SENSEVOICE_DIR", "")
    model = os.path.join(d, "model.int8.onnx")
    tokens = os.path.join(d, "tokens.txt")
    vad_path = os.path.join(d, "silero_vad.onnx")
    for p in (model, tokens, vad_path):
        if not os.path.exists(p):
            emit({"error": f"语音模型文件缺失：{p}"})
            return

    try:
        import numpy as np
        import sherpa_onnx
    except Exception as e:  # noqa: BLE001
        emit({"error": f"缺少依赖，请 pip install sherpa-onnx：{e}"})
        return

    def rms(a):
        return float(np.sqrt(np.mean(a * a))) if a.size else 0.0

    try:
        rec = sherpa_onnx.OfflineRecognizer.from_sense_voice(
            model=model, tokens=tokens, num_threads=4, use_itn=True, language="zh"
        )
        vc = sherpa_onnx.VadModelConfig()
        vc.silero_vad.model = vad_path
        vc.silero_vad.threshold = VAD_THRESHOLD
        vc.silero_vad.min_silence_duration = 0.6
        vc.silero_vad.min_speech_duration = MIN_SPEECH_DURATION
        vc.sample_rate = SR
        vad = sherpa_onnx.VoiceActivityDetector(vc, buffer_size_in_seconds=30)
    except Exception as e:  # noqa: BLE001
        emit({"error": f"模型加载失败：{e}"})
        return

    emit({"ready": True, "model": "sensevoice-vad"})
    finalized = ""
    last_partial = ""
    last_n = 0

    def asr(a):
        if a.size == 0:
            return ""
        st = rec.create_stream()
        st.accept_waveform(SR, a)
        rec.decode_stream(st)
        return fix_terms(TAG.sub("", st.result.text).strip())

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception:  # noqa: BLE001
            continue
        rid = req.get("id")
        cmd = req.get("cmd", "feed")
        try:
            if cmd == "reset":
                vad.reset()
                finalized = ""
                last_partial = ""
                last_n = 0
                emit({"id": rid, "full": "", "partial": ""})
                continue
            if cmd == "flush":
                try:
                    cs = vad.current_segment
                    if cs is not None:
                        a = np.array(cs.samples, dtype=np.float32)
                        if rms(a) >= ENERGY_MIN:
                            t = asr(a)
                            if t:
                                finalized += t
                except Exception:  # noqa: BLE001
                    pass
                vad.reset()
                last_partial = ""
                last_n = 0
                emit({"id": rid, "full": finalized, "partial": ""})
                continue

            raw = base64.b64decode(req.get("pcm_base64", ""))
            a = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
            if a.size:
                vad.accept_waveform(a)

            drained = False
            while not vad.empty():
                seg = vad.front
                seg_a = np.array(seg.samples, dtype=np.float32)
                vad.pop()
                if rms(seg_a) >= ENERGY_MIN:  # 过滤远端/微弱声音
                    t = asr(seg_a)
                    if t:
                        finalized += t
                drained = True
            if drained:
                last_partial = ""
                last_n = 0
                emit({"id": rid, "full": finalized, "partial": ""})
                continue

            cs = vad.current_segment
            if cs is not None:
                raw_samples = np.array(cs.samples, dtype=np.float32)
                cur_n = raw_samples.size
                if (
                    cur_n >= SR * MIN_PARTIAL_SEC
                    and (cur_n - last_n) >= SR * PARTIAL_GROWTH
                    and rms(raw_samples) >= ENERGY_MIN
                ):
                    last_n = cur_n
                    b = raw_samples[-SR * MAX_SEC:] if cur_n > SR * MAX_SEC else raw_samples
                    last_partial = asr(b)
            emit({"id": rid, "full": finalized, "partial": last_partial})
        except Exception as e:  # noqa: BLE001
            emit({"id": rid, "error": str(e)})


if __name__ == "__main__":
    main()