// Zero-dependency Chrome DevTools Protocol helpers for the headless smoke test
// and cover renderer. Uses only Node built-ins (node:http, fetch, WebSocket).

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '../..');
export const ARTIFACTS = join(ROOT, 'artifacts');
export const SCREENSHOT_DIR = join(ARTIFACTS, 'screenshots');
function detectChromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
  ];
  return candidates.find((p) => existsSync(p)) || candidates[0];
}

export const CHROME_PATH = detectChromePath();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
};

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
  return dir;
}

// ---------------------------------------------------------------------------
// Loopback static server (dist/ + optional iframe host page)
// ---------------------------------------------------------------------------

function iframeHostHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Prism Post iframe host</title>
<link rel="icon" href="data:,">

<style>
  html, body { margin: 0; padding: 0; background: #070312; overflow: hidden; }
  #shell { position: fixed; inset: 0; display: grid; place-items: center; }
  iframe { display: block; border: 0; background: #150b2e; }
</style>
</head>
<body>
<div id="shell"><iframe id="game" title="Prism Post"></iframe></div>
<script>
  (function () {
    var q = new URLSearchParams(location.search);
    var w = Math.max(1, parseInt(q.get('w') || '960', 10));
    var h = Math.max(1, parseInt(q.get('h') || '600', 10));
    var src = q.get('src') || './index.html';
    if (!/^(\\.\\/|\\/)/.test(src)) src = './index.html';
    var f = document.getElementById('game');
    f.style.width = w + 'px';
    f.style.height = h + 'px';
    f.dataset.viewport = w + 'x' + h;
    f.src = src;
  })();
</script>
</body>
</html>`;
}

export async function startStaticServer(distDir = join(ROOT, 'dist')) {
  const root = resolve(distDir);
  const requests = [];
  const server = createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      requests.push({ method: req.method, path: url.pathname });
      if (url.pathname === '/__iframe.html') {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(iframeHostHtml());
        return;
      }
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/' || rel === '') rel = '/index.html';
      const file = resolve(root, '.' + rel);
      if (file !== root && !file.startsWith(root + sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('forbidden');
        return;
      }
      if (!existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('not found');
        return;
      }
      const body = readFileSync(file);
      res.writeHead(200, {
        'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(body);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('server error: ' + (err && err.message));
    }
  });
  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => resolveListen());
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    root,
    port,
    baseUrl,
    requests,
    iframeUrl(w, h, src = './index.html', query = '') {
      return `${baseUrl}/__iframe.html?w=${w}&h=${h}&src=${encodeURIComponent(src + query)}`;
    },
    close() {
      return new Promise((resolveClose) => {
        server.closeAllConnections?.();
        server.close(() => resolveClose());
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Chrome process + CDP client
// ---------------------------------------------------------------------------

export class CdpClient {
  constructor(wsUrl, proc, profileDir) {
    this.wsUrl = wsUrl;
    this.proc = proc;
    this.profileDir = profileDir;
    this.nextId = 0;
    this.pending = new Map();
    this.handlers = new Map();
    this.ws = null;
    this.closed = false;
    this.stderr = '';
  }

  async connect() {
    await new Promise((resolveOpen, rejectOpen) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => rejectOpen(new Error('CDP connect timeout')), 10000);
      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolveOpen();
      });
      ws.addEventListener('error', (ev) => {
        clearTimeout(timer);
        rejectOpen(new Error(`CDP websocket error: ${ev?.message || 'unknown'}`));
      });
      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (msg.id !== undefined) {
          const pending = this.pending.get(msg.id);
          if (!pending) return;
          this.pending.delete(msg.id);
          if (msg.error) {
            const err = new Error(`${pending.method}: ${msg.error.message} (${msg.error.code})`);
            err.cdp = msg.error;
            pending.reject(err);
          } else {
            pending.resolve(msg.result);
          }
          return;
        }
        if (msg.method) {
          const list = this.handlers.get(msg.method);
          if (list) for (const fn of [...list]) fn(msg.params || {});
        }
      });
      ws.addEventListener('close', () => {
        this.closed = true;
        for (const pending of this.pending.values()) {
          pending.reject(new Error('CDP connection closed'));
        }
        this.pending.clear();
      });
    });
    return this;
  }

  send(method, params = {}, timeoutMs = 30000) {
    if (this.closed) return Promise.reject(new Error(`CDP closed before ${method}`));
    const id = ++this.nextId;
    return new Promise((resolveSend, rejectSend) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) {
          rejectSend(new Error(`CDP command timed out after ${timeoutMs}ms: ${method}`));
        }
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolveSend(value);
        },
        reject: (err) => {
          clearTimeout(timer);
          rejectSend(err);
        },
        method,
      });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        this.pending.delete(id);
        clearTimeout(timer);
        rejectSend(err);
      }
    });
  }

  on(event, fn) {
    let list = this.handlers.get(event);
    if (!list) {
      list = [];
      this.handlers.set(event, list);
    }
    list.push(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    const list = this.handlers.get(event);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  }

  waitForEvent(event, timeoutMs = 15000, predicate = null) {
    return new Promise((resolveWait, rejectWait) => {
      const timer = setTimeout(() => {
        off();
        rejectWait(new Error(`Timed out waiting for ${event}`));
      }, timeoutMs);
      const handler = (params) => {
        if (predicate && !predicate(params)) return;
        clearTimeout(timer);
        off();
        resolveWait(params);
      };
      const off = this.on(event, handler);
    });
  }

  async evaluate(expression, { awaitPromise = true, returnByValue = true } = {}) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise,
      returnByValue,
      userGesture: true,
    });
    if (res.exceptionDetails) {
      const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text;
      throw new Error(`Evaluate failed: ${desc}\nExpression: ${expression.slice(0, 400)}`);
    }
    return res.result?.value;
  }

  async waitFor(expression, { timeout = 15000, interval = 50, label = expression } = {}) {
    const started = Date.now();
    let lastErr = null;
    while (Date.now() - started < timeout) {
      try {
        const value = await this.evaluate(expression);
        if (value) return value;
      } catch (err) {
        lastErr = err;
      }
      await sleep(interval);
    }
    throw new Error(
      `Timed out waiting for ${String(label).slice(0, 200)}${lastErr ? ` (last error: ${lastErr.message})` : ''}`,
    );
  }

  async close() {
    try {
      await this.send('Browser.close');
    } catch {
      // ignore
    }
    await sleep(120);
    if (this.proc && !this.proc.killed) {
      try {
        this.proc.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
    await sleep(120);
    if (this.proc && !this.proc.killed) {
      try {
        this.proc.kill('SIGKILL');
      } catch {
        // ignore
      }
    }
    if (this.profileDir) {
      try {
        rmSync(this.profileDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 120 });
      } catch {
        // profile cleanup is best effort
      }
    }
  }
}

/**
 * Launch an isolated headless Chrome (muted, loopback only) and attach to its
 * initial about:blank page target.
 */
export async function launchHeadlessChrome({ extraArgs = [], windowSize = '1280,900' } = {}) {
  if (!existsSync(CHROME_PATH)) {
    throw new Error(`Chrome not found at ${CHROME_PATH}; set CHROME_PATH.`);
  }
  ensureDir(ARTIFACTS);
  const profileDir = mkdtempSync(join(ARTIFACTS, 'chrome-profile-'));
  const linuxCiArgs =
    process.platform === 'linux' && process.env.CI
      ? ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader']
      : [];
  const args = [
    '--headless=new',
    ...linuxCiArgs,
    `--user-data-dir=${profileDir}`,
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-component-update',
    '--disable-default-apps',
    '--disable-sync',
    '--disable-background-networking',
    '--disable-component-extensions-with-background-pages',
    '--disable-features=Translate,MediaRouter,OptimizationHints,AutofillServerCommunication',
    '--metrics-recording-only',
    '--no-pings',
    '--hide-scrollbars',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--force-device-scale-factor=1',
    '--force-color-profile=srgb',
    `--window-size=${windowSize}`,
    '--remote-debugging-port=0',
    'about:blank',
    ...extraArgs,
  ];
  const proc = spawn(CHROME_PATH, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    stderr += String(chunk);
    if (stderr.length > 20000) stderr = stderr.slice(-20000);
  });
  const portFile = join(profileDir, 'DevToolsActivePort');
  const deadline = Date.now() + 15000;
  let port = 0;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) {
      throw new Error(`Chrome exited early (${proc.exitCode}): ${stderr.slice(-1200)}`);
    }
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, 'utf8').split(/\r?\n/);
      const p = Number(lines[0]);
      if (p > 0) {
        port = p;
        break;
      }
    }
    await sleep(60);
  }
  if (!port) {
    try {
      proc.kill('SIGKILL');
    } catch {
      // ignore
    }
    throw new Error(`Chrome did not expose a DevTools port: ${stderr.slice(-1200)}`);
  }
  // Wait for /json/list and pick the page target.
  const listDeadline = Date.now() + 8000;
  let target = null;
  while (Date.now() < listDeadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) || null;
      if (target) break;
    } catch {
      // retry
    }
    await sleep(80);
  }
  if (!target) {
    try {
      proc.kill('SIGKILL');
    } catch {
      // ignore
    }
    rmSync(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    throw new Error('Chrome page target was not available');
  }
  const client = new CdpClient(target.webSocketDebuggerUrl, proc, profileDir);
  client.port = port;
  client.stderrLog = () => stderr;
  await client.connect();
  // Headless Chrome flips the page to "hidden" after some raw key events,
  // which would trip the game's real auto-pause. Emulate a focused, visible tab.
  await client.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  return client;
}

/** Enable the CDP domains and collect console errors / exceptions / log errors. */
export async function installDiagnostics(client) {
  const diagnostics = {
    consoleErrors: [],
    consoleWarnings: [],
    exceptions: [],
    logErrors: [],
  };
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Log.enable');
  client.on('Runtime.consoleAPICalled', (p) => {
    const text = (p.args || [])
      .map((a) => (a.value !== undefined ? String(a.value) : a.description || a.type || ''))
      .join(' ');
    if (p.type === 'error') diagnostics.consoleErrors.push(text);
    else if (p.type === 'warning') diagnostics.consoleWarnings.push(text);
  });
  client.on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails || {};
    diagnostics.exceptions.push(d.exception?.description || d.text || 'exception');
  });
  client.on('Log.entryAdded', (p) => {
    const entry = p.entry || {};
    if (entry.level === 'error') diagnostics.logErrors.push(`${entry.source || ''}: ${entry.text || ''}`);
  });
  return diagnostics;
}

/** Resize the top-level viewport (CSS pixels, DPR 1). */
export async function setViewport(client, width, height, { dpr = 1, mobile = false } = {}) {
  await client.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile,
    screenWidth: width,
    screenHeight: height,
  });
  // Give the page a moment to run its resize handler.
  await sleep(140);
}

export async function navigate(client, url, { timeout = 20000 } = {}) {
  const loaded = client.waitForEvent('Page.loadEventFired', timeout);
  await client.send('Page.navigate', { url });
  await loaded;
}

/** Screenshot the current viewport as PNG or WebP; returns a Buffer. */
export async function capture(client, { format = 'png', quality, clip } = {}) {
  const params = { format, fromSurface: true, captureBeyondViewport: false };
  if (format === 'webp' || format === 'jpeg') params.quality = quality ?? 90;
  if (clip) params.clip = { ...clip, scale: clip.scale ?? 1 };
  const res = await client.send('Page.captureScreenshot', params);
  return Buffer.from(res.data, 'base64');
}

/** Dispatch a real key press (keyDown + keyUp) using the US layout code + key. */
export async function pressKey(client, key, code, keyCode, text) {
  const base = {
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
  };
  await client.send('Input.dispatchKeyEvent', {
    type: text ? 'keyDown' : 'rawKeyDown',
    ...base,
    ...(text ? { text, unmodifiedText: text } : {}),
  });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}

export async function pressSpace(client) {
  await pressKey(client, ' ', 'Space', 32, ' ');
}

export async function pressEscape(client) {
  await pressKey(client, 'Escape', 'Escape', 27);
}

export async function pressP(client) {
  await pressKey(client, 'p', 'KeyP', 80, 'p');
}

/** Mouse click at CSS pixel coordinates (relative to the top-level viewport). */
export async function clickAt(client, x, y) {
  await client.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x,
    y,
    button: 'none',
    pointerType: 'mouse',
  });
  await client.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    buttons: 1,
    clickCount: 1,
    pointerType: 'mouse',
  });
  await client.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    buttons: 0,
    clickCount: 1,
    pointerType: 'mouse',
  });
}

/** Touch tap at CSS pixel coordinates (touchStart + touchEnd). */
export async function tapAt(client, x, y) {
  // Desktop headless Chrome only routes Input.dispatchTouchEvent after touch
  // emulation is enabled; without it the command never resolves.
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  try {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }],
    });
    await sleep(30);
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await client.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  }
}
