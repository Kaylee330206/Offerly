const { app, BrowserWindow, session, shell, ipcMain, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const readline = require('readline');

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const WORKER_PATH = path.join(__dirname, '../python/stt_worker.py');
// 语音模型随产品目录：开发时在 <项目>/resources/models，打包后在 app 资源目录。
function resolveModelDir() {
  const candidates = [
    path.join(__dirname, '../resources/models/sense-voice'),
    path.join(process.resourcesPath || '', 'models', 'sense-voice'),
    path.join(app.getPath('userData'), 'stt-models', 'sense-voice'),
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(path.join(c, 'model.int8.onnx'))) return c;
  }
  return candidates[0];
}
const SENSEVOICE_DIR = resolveModelDir();

// ---------- 本地离线语音 worker 管理 ----------
let worker = null;
let workerReady = false;
let readyPromise = null;
let reqId = 0;
const pending = new Map();

function startWorker() {
  if (worker && workerReady) return Promise.resolve({ ok: true });
  if (readyPromise) return readyPromise;

  readyPromise = new Promise((resolve, reject) => {
    const env = {
      ...process.env,
      OFFERLY_SENSEVOICE_DIR: SENSEVOICE_DIR,
    };
    let settled = false;
    const finishReady = (err) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve({ ok: true });
    };

    try {
      worker = spawn('python3', [WORKER_PATH], { env });
    } catch (e) {
      finishReady(e);
      readyPromise = null;
      return;
    }

    const timer = setTimeout(() => {
      finishReady(new Error('语音引擎启动超时（首次需下载模型，请稍后重试）'));
    }, 180000);

    const rl = readline.createInterface({ input: worker.stdout });
    rl.on('line', (line) => {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (msg.ready) {
        workerReady = true;
        clearTimeout(timer);
        finishReady(null);
        return;
      }
      if (msg.error && msg.id === undefined) {
        clearTimeout(timer);
        finishReady(new Error(msg.error));
        return;
      }
      if (msg.id !== undefined && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error));
        else p.resolve(msg);
      }
    });

    worker.on('error', (e) => {
      clearTimeout(timer);
      finishReady(e);
      worker = null;
      workerReady = false;
      readyPromise = null;
    });

    worker.on('exit', () => {
      clearTimeout(timer);
      worker = null;
      workerReady = false;
      readyPromise = null;
      for (const [, p] of pending) p.reject(new Error('语音引擎已退出'));
      pending.clear();
      finishReady(new Error('语音引擎退出'));
    });
  });

  return readyPromise;
}

ipcMain.handle('stt:offline:init', async () => {
  try {
    await startWorker();
    return { ok: true };
  } catch (e) {
    readyPromise = null;
    return { ok: false, error: String((e && e.message) || e) };
  }
});

function sendToWorker(payload) {
  if (!worker || !workerReady) return Promise.resolve({ ok: false, error: '语音引擎未就绪' });
  const id = ++reqId;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, error: '识别超时' });
    }, 30000);
    pending.set(id, {
      resolve: (msg) => {
        clearTimeout(timer);
        resolve({ ok: true, full: msg.full || '', partial: msg.partial || '' });
      },
      reject: (err) => {
        clearTimeout(timer);
        resolve({ ok: false, error: String((err && err.message) || err) });
      },
    });
    worker.stdin.write(JSON.stringify({ id, ...payload }) + '\n');
  });
}

ipcMain.handle('stt:offline:feed', async (_e, pcmBase64) => {
  return sendToWorker({ cmd: 'feed', pcm_base64: pcmBase64 });
});

ipcMain.handle('stt:offline:reset', async () => {
  return sendToWorker({ cmd: 'reset' });
});

// ---------- 知识库链接抓取（主进程发起，规避浏览器 CORS） ----------
ipcMain.handle('kb:fetchUrl', async (_e, url) => {
  try {
    const u = String(url || '');
    if (!/^https?:\/\//i.test(u)) return { ok: false, error: '请输入 http(s) 开头的链接' };
    const res = await fetch(u, {
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'Mozilla/5.0 (Offerly KB Fetcher)' },
    });
    if (!res.ok) return { ok: false, error: `抓取失败（HTTP ${res.status}）` };
    const html = await res.text();
    return { ok: true, html: html.slice(0, 2000000) };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
});

// ---------- 大模型请求代理（主进程发起，避免 file:// 页面受 CORS 限制） ----------
const llmStreams = new Map();

function isHttpUrl(u) {
  return typeof u === 'string' && /^https?:\/\//i.test(u);
}

ipcMain.handle('llm:test', async (_e, payload) => {
  const { url, apiKey, model } = payload || {};
  if (!isHttpUrl(url) || !apiKey || !model) return { ok: false, error: '参数不完整' };
  try {
    const res = await fetch(`${url}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 4,
        stream: false,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) return { ok: true };
    const text = await res.text().catch(() => '');
    return { ok: false, status: res.status, text: text.slice(0, 500) };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
});

ipcMain.handle('llm:stream', async (event, payload) => {
  const { id, url, apiKey, body } = payload || {};
  if (!id || !isHttpUrl(url) || !apiKey || !body) return { ok: false, error: '参数不完整' };
  const ctrl = new AbortController();
  llmStreams.set(id, ctrl);
  try {
    const res = await fetch(`${url}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '');
      return { ok: false, status: res.status, text: text.slice(0, 500) };
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let full = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (data === '[DONE]') return { ok: true, full };
        try {
          const json = JSON.parse(data);
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) {
            full += delta;
            if (!event.sender.isDestroyed()) event.sender.send('llm:delta', { id, delta });
          }
        } catch {
          // 忽略不完整的 JSON 行
        }
      }
    }
    return { ok: true, full };
  } catch (e) {
    if (ctrl.signal.aborted) return { ok: false, aborted: true };
    return { ok: false, error: String((e && e.message) || e) };
  } finally {
    llmStreams.delete(id);
  }
});

ipcMain.on('llm:abort', (_e, id) => {
  const ctrl = llmStreams.get(id);
  if (ctrl) ctrl.abort();
});

// ---------- 窗口 ----------
function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1080,
    minHeight: 720,
    title: 'Offer力 · 校招面试加速器',
    transparent: true,
    backgroundColor: '#00000000',
    vibrancy: 'under-window',
    visualEffectState: 'active',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 14 },
    roundedCorners: true,
    hasShadow: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media');
  });

  // 允许抓"系统声音"(loopback)：用于识别面试官从电脑里出来的音频
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer
      .getSources({ types: ['screen'] })
      .then((sources) => {
        if (!sources || sources.length === 0) return callback({});
        callback({ video: sources[0], audio: 'loopback' });
      })
      .catch(() => callback({}));
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) shell.openExternal(url);
    return { action: 'deny' };
  });

  if (DEV_URL) {
    win.loadURL(DEV_URL);
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (worker) worker.kill();
  // 关闭窗口即退出，避免 macOS 下"进程还在、窗口没了"导致再次打开无反应
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on('before-quit', () => {
  if (worker) worker.kill();
});
