# Offer力 · Offerly

> 校招面试加速器 · 本地桌面端 · BYOK

Offer力（Offerly）是由曹凯怡设计的一款面向校招求职者的 macOS 桌面应用：一边听面试官提问，一边用大模型生成分点、加粗关键词的回答提示，帮你在真实面试中快速组织思路。语音识别默认在本机离线完成，亦可配置实时语音大模型。

![Offer力首页截图](docs/screenshot-home.png)

> 本仓库不包含任何 API Key。首次打开应用后，在「设置 → 大模型接入」中填写你自己的 API Key 即可使用。

## 功能特性

- **实时面试助手**：选择行业方向并导入简历 / JD / 知识库资料后，实时识别面试官问题并流式生成回答；支持「精简」「展开」「重新生成」等追问操作。
- **三种语音识别引擎**：
  - 本地离线（默认推荐）：基于 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 的 SenseVoice 模型 + Silero VAD，中英混说，免费免流量；
  - 浏览器内置 Web Speech；
  - 自定义语音 API。
- **两种音源**：麦克风，或系统声音内录（直接采集电脑里播放的面试官声音）。
- **知识库管理**：按行业维护文档、链接与文本资料，支持上传简历 / JD（PDF、Word 等）并自动提取文本。
- **大模型接入**：内置 DeepSeek、OpenAI、通义千问、智谱 GLM、Kimi（月之暗面）、硅基流动、OpenRouter 等常用服务商与模型预设，选择模型自动填入对应 API 地址；也支持任意 OpenAI 兼容接口与自定义模型名，可一键测试连接。
- **本地 + 云端存储**：除本地存储外，还支持连接云端账号，将数据同步 / 备份到对象存储；对象存储可自由配置，支持阿里云 OSS、腾讯云 COS、火山引擎 TOS 等。
- **桌面级体验**：磨砂半透明窗口、不透明度调节、浅色 / 深色主题、命令面板（⌘K）、对话历史记录。
- **隐私优先**：默认所有数据仅保存在本机，也可选择连接云端账号同步到自己的对象存储；API Key 仅保存在本地，默认语音识别完全离线。

> 侧栏中的「模拟面试」「AI 点评」为后续规划模块，当前版本优先实现「实时面试助手」。

## 技术栈

- **桌面端**：Electron 33
- **界面**：React 18 + TypeScript 5 + Vite 5
- **离线语音**：Python 3 + sherpa-onnx（SenseVoice + Silero VAD）+ numpy
- **测试**：Vitest

## 环境要求

- macOS（推荐 Apple Silicon；Intel 未验证）
- Node.js ≥ 18 与 npm
- Python 3.9+（脚本默认使用 `/usr/bin/python3` 创建项目内虚拟环境）

## 快速开始

### 方式一：双击启动（macOS）

直接双击项目根目录的 `offerly启动.command`。脚本会自动完成依赖检查、Electron 修复、Python 虚拟环境准备与语音模型下载，然后打开应用桌面端。

如果应用已经在运行，再次双击会把窗口置于前台。

### 方式二：终端启动

```bash
./start.sh
```

首次运行会自动执行：

1. `npm install` 安装前端与 Electron 依赖；
2. 在项目内创建 `.venv` 并安装 `sherpa-onnx`、`numpy`；
3. 下载 SenseVoice 语音模型到 `resources/models/sense-voice/`（约 240 MB）；
4. 启动桌面端。

### 方式三：手动启动（开发 / 其他平台参考）

```bash
npm install

# Python 离线语音环境
python3 -m venv .venv
.venv/bin/python -m pip install sherpa-onnx numpy

# 构建界面并启动
npm run build
PATH="$PWD/.venv/bin:$PATH" ./node_modules/.bin/electron .
```

首次打开后进入「设置 → 大模型接入」，选择一个模型（如 DeepSeek、OpenAI、通义千问、智谱 GLM、Kimi、硅基流动等），API 地址会自动填入对应服务商地址，再填入你自己的 API Key 并点击「测试连接」即可。也可以选择「自定义兼容模型…」手动填写模型名与 API 地址。

## 使用说明

1. **配置模型**：设置 → 大模型接入 → 选择服务商模型（自动填 API 地址）→ 填 API Key → 测试连接。
2. **准备面试**：实时面试助手 → 面试准备 → 选择行业方向（AI大模型 / 芯片半导体 / 汽车智能制造 / 软件），按需添加简历、JD 与知识库资料。
3. **开始面试**：进入实时对话，选择音源（系统声音可采集电脑内录，麦克风采集现场声音），点击开始即可看到识别出的问题与流式回答。
4. **快捷键**：`⌘K` 打开命令面板，`⌘,` 打开设置，`⌘\` 折叠侧栏。

## 项目结构

```
.
├── electron/            # Electron 主进程与 preload（窗口、离线语音 worker、链接抓取）
├── src/
│   ├── components/      # 侧栏、顶栏、气泡、命令面板等通用组件
│   ├── pages/           # 概览 / 实时面试助手 / 知识库 / 设置
│   ├── lib/             # 大模型、STT 引擎、知识库、提示词、存储等逻辑
│   └── styles.css       # 磨砂玻璃风格样式
├── python/              # stt_worker.py：SenseVoice + VAD 离线识别进程
├── tests/               # Vitest 单元测试
├── docs/                # 产品说明文档
├── start.sh             # 一键启动脚本
└── offerly启动.command   # macOS 双击启动入口
```

## 开发与测试

```bash
npm run dev     # 同时启动 Vite 开发服务与 Electron
npm test        # 运行单元测试
npm run build   # 构建界面到 dist/
OFFERLY_DEV=1 ./start.sh   # 以开发模式（Vite）启动
```

## 数据与隐私

- 大模型 API Key、知识库内容、历史记录默认保存在本机 Electron 用户数据目录 / localStorage，不会上传到任何第三方服务器。
- 如需跨设备使用，可主动连接云端账号，将数据同步到你自己配置的对象存储（支持阿里云 OSS、腾讯云 COS、火山引擎 TOS 等）；是否上云完全由你决定。
- 默认语音识别在本机离线运行；仅当你选择「自定义语音 API」或调用大模型时，相应音频 / 文本才会发送到你配置的服务地址。
- 项目不包含任何内置 API Key。

## 免责声明

本项目仅用于学习与个人求职准备辅助。使用前请确认符合所在地区法律法规以及面试 / 考试的相关规则，请勿用于任何作弊、欺诈或侵犯他人权益的用途。因使用本软件产生的任何后果由使用者自行承担。

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
