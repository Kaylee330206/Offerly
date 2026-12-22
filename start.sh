#!/usr/bin/env bash
# Offer力 一键启动脚本（双击 .command 或终端运行均可；已在运行则置于前台）
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$APP_DIR" || exit 1

pause_and_exit() {
  echo ""
  echo "✖ $1"
  if [ -t 0 ]; then
    read -r -n 1 -p "按任意键关闭此窗口…" _ || true
    echo ""
  fi
  exit "${2:-1}"
}

# 去掉从微信/浏览器下载带来的隔离标记（否则 macOS Gatekeeper 会拦截双击运行）
xattr -dr com.apple.quarantine "$APP_DIR" >/dev/null 2>&1 || true

# ---- 找到可用的 node / npm（Finder 双击时的 PATH 通常不含 node）----
find_node_bin() {
  local c candidates=()
  c="$(command -v node 2>/dev/null || true)"
  [ -n "$c" ] && candidates+=("$(dirname "$c")")
  candidates+=(
    /opt/homebrew/bin
    /usr/local/bin
    "$HOME/.local/bin"
    "$HOME/.qwenworkcn/bin/node/bin"
    "$HOME/.volta/bin"
  )
  for c in "$HOME"/.nvm/versions/node/*/bin \
           "$HOME"/Library/Application\ Support/fnm/node-versions/*/installation/bin; do
    [ -d "$c" ] && candidates+=("$c")
  done
  for c in "${candidates[@]}"; do
    if [ -n "$c" ] && [ -x "$c/node" ] && [ -x "$c/npm" ]; then
      echo "$c"
      return 0
    fi
  done
  return 1
}

NODE_BIN="$(find_node_bin || true)"
if [ -z "$NODE_BIN" ]; then
  pause_and_exit "没有找到 Node.js（需要 v18 及以上）。请先安装 Node.js（https://nodejs.org/）后再双击启动。"
fi
export PATH="$NODE_BIN:$PATH"

# 若本应用已在运行，直接置于前台，避免端口冲突
if pgrep -f "$APP_DIR/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" >/dev/null 2>&1; then
  echo "▶ Offer力 已在运行，正在尝试置于前台…（若没看到窗口，用 Cmd+Tab 切到 Electron）"
  osascript -e 'tell application "Electron" to activate' >/dev/null 2>&1 || true
  exit 0
fi

echo "▶ 启动 Offer力 · 校招面试加速器 ..."

if [ ! -d node_modules ]; then
  echo "▶ 首次运行，正在安装依赖（可能需要几分钟）..."
  ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install --no-audit --no-fund \
    || pause_and_exit "依赖安装失败，请检查网络后重试。"
fi

# Electron 本体缺失/不完整时自动补装
ELECTRON_BIN="$APP_DIR/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
if [ ! -x "$ELECTRON_BIN" ]; then
  echo "▶ 正在修复 Electron 运行环境 ..."
  ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ node node_modules/electron/install.js \
    || pause_and_exit "Electron 下载失败，请检查网络后重试。"
  [ -x "$ELECTRON_BIN" ] || pause_and_exit "Electron 安装不完整，请稍后重试。"
fi

# ---- 离线语音依赖：项目内 .venv（sherpa-onnx + numpy，无 torch，轻量）----
PY_BIN="$APP_DIR/.venv/bin/python"
if ! "$PY_BIN" -c "import sherpa_onnx, numpy" >/dev/null 2>&1; then
  echo "▶ 准备离线语音依赖（首次可能需要几分钟）..."
  BASE_PY="/usr/bin/python3"
  [ -x "$BASE_PY" ] || BASE_PY="$(command -v python3 || true)"
  [ -n "$BASE_PY" ] || pause_and_exit "没有找到 python3，请先安装 Python 3 后重试。"
  if [ ! -x "$PY_BIN" ]; then
    "$BASE_PY" -m venv "$APP_DIR/.venv" || pause_and_exit "创建 Python 虚拟环境失败。"
  fi
  "$PY_BIN" -m pip install -q -i https://mirrors.aliyun.com/pypi/simple/ --timeout 60 sherpa-onnx numpy \
    || pause_and_exit "离线语音依赖安装失败，请检查网络后重试。"
fi
# 让 Electron 主进程里 spawn('python3') 用到上面这个虚拟环境
export PATH="$APP_DIR/.venv/bin:$PATH"

# 离线语音模型：SenseVoice（准，中英混说）+ Silero VAD（随产品目录，首次自动下载）
MODEL_DIR="$APP_DIR/resources/models/sense-voice"
if [ ! -f "$MODEL_DIR/model.int8.onnx" ]; then
  echo "▶ 首次下载语音模型 SenseVoice（约 240MB）..."
  mkdir -p "$MODEL_DIR"
  HF="https://hf-mirror.com/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/main"
  curl -sL "$HF/model.int8.onnx" -o "$MODEL_DIR/model.int8.onnx"
  curl -sL "$HF/tokens.txt" -o "$MODEL_DIR/tokens.txt"
  curl -sL "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx" -o "$MODEL_DIR/silero_vad.onnx"
fi

# 直接运行已构建好的界面（OFFERLY_DEV=1 时改用 vite 开发服务）
if [ "${OFFERLY_DEV:-0}" = "1" ]; then
  echo "▶ 正在打开桌面端（开发模式，按 Ctrl+C 或关闭此窗口退出）"
  npm run dev
else
  if [ ! -f "$APP_DIR/dist/index.html" ]; then
    echo "▶ 首次构建界面 ..."
    npm run build || pause_and_exit "界面构建失败。"
  fi
  echo "▶ 正在打开桌面端（按 Ctrl+C 或关闭此窗口退出）"
  "$ELECTRON_BIN" "$APP_DIR"
fi
STATUS=$?
if [ "$STATUS" -ne 0 ]; then
  pause_and_exit "Offer力 启动失败（退出码 $STATUS），请把上面的报错信息发给开发者。" "$STATUS"
fi
