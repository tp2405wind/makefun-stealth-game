// cdp.mjs — minimal headless-Chrome driver over the DevTools pipe.
// Real keyboard/mouse input, screenshots, viewport emulation, and a
// collector for console errors and non-file network requests.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME_BIN
  || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';

export async function launchBrowser() {
  const profile = mkdtempSync(join(tmpdir(), 'floatworks-chrome-'));
  const proc = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
    '--disable-gpu', '--disable-background-networking', '--no-first-run',
    '--hide-scrollbars', '--force-device-scale-factor=1',
    '--remote-debugging-pipe', `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
       env: { ...process.env, HOME: profile } });

  let nextId = 1;
  const pending = new Map();
  const issues = [];
  let buffer = '';
  let loadWaiter = null;

  proc.stdio[4].setEncoding('utf8');
  proc.stdio[4].on('data', (chunk) => {
    buffer += chunk;
    let cut;
    while ((cut = buffer.indexOf('\0')) >= 0) {
      const raw = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 1);
      if (!raw) continue;
      const msg = JSON.parse(raw);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      } else if (msg.method === 'Page.loadEventFired' && loadWaiter) {
        loadWaiter(); loadWaiter = null;
      } else if (msg.method === 'Runtime.exceptionThrown') {
        issues.push(`exception: ${msg.params.exceptionDetails?.text || 'unknown'}`);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        issues.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
      } else if (msg.method === 'Network.requestWillBeSent') {
        const url = msg.params.request.url;
        if (!url.startsWith('file:') && !url.startsWith('data:')
            && !url.startsWith('http://127.0.0.1:')) issues.push(`network: ${url}`);
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        issues.push(`log: ${msg.params.entry.text}`);
      }
    }
  });

  let sessionId = null;
  function send(method, params = {}, session = true) {
    const id = nextId++;
    const msg = { id, method, params };
    if (session && sessionId) msg.sessionId = sessionId;
    return new Promise((resolve) => {
      pending.set(id, resolve);
      proc.stdio[3].write(JSON.stringify(msg) + '\0');
    });
  }

  const targets = await send('Target.getTargets', {}, false);
  const page = targets.result.targetInfos.find((t) => t.type === 'page');
  const attached = await send('Target.attachToTarget',
    { targetId: page.targetId, flatten: true }, false);
  sessionId = attached.result.sessionId;

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride',
    { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  return {
    issues,
    sleep,
    async goto(url) {
      const loaded = new Promise((r) => { loadWaiter = r; });
      await send('Page.navigate', { url });
      await Promise.race([loaded, sleep(8000)]);
      await sleep(350);
    },
    async viewport(width, height) {
      await send('Emulation.setDeviceMetricsOverride',
        { width, height, deviceScaleFactor: 1, mobile: false });
      await sleep(220);
    },
    async evaluate(expression) {
      const res = await send('Runtime.evaluate',
        { expression, returnByValue: true, awaitPromise: true });
      if (res.result?.exceptionDetails) {
        throw new Error(res.result.exceptionDetails.text || 'evaluate failed');
      }
      return res.result?.result?.value;
    },
    async key(code, down = true) {
      const vk = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyE: 69, KeyF: 70,
                   KeyR: 82, KeyP: 80, ShiftLeft: 16, Space: 32,
                   ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39 }[code] || 0;
      await send('Input.dispatchKeyEvent', {
        type: down ? 'keyDown' : 'keyUp', code, key: code.replace('Key', '').toLowerCase(),
        windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
      });
    },
    async tap(code, holdMs = 90) {
      await this.key(code, true);
      await sleep(holdMs);
      await this.key(code, false);
    },
    async mouseMove(x, y) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    },
    async click(x, y) {
      await this.mouseMove(x, y);
      await send('Input.dispatchMouseEvent',
        { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await sleep(60);
      await send('Input.dispatchMouseEvent',
        { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    },
    async screenshot() {
      const res = await send('Page.captureScreenshot',
        { format: 'jpeg', quality: 86, captureBeyondViewport: false });
      return Buffer.from(res.result.data, 'base64');
    },
    async close() {
      try { await send('Browser.close', {}, false); } catch { /* already gone */ }
      proc.kill('SIGKILL');
      rmSync(profile, { recursive: true, force: true });
    },
  };
}

// Serve the game folder on an ephemeral localhost port (ES modules do
// not load from file://; the grader serves game/ over static HTTP too).
export async function serveGame(gameDir) {
  const { createServer } = await import('node:http');
  const { readFile } = await import('node:fs/promises');
  const { extname, join, normalize } = await import('node:path');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer(async (req, res) => {
    const rel = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html');
    if (rel.startsWith('..')) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(join(gameDir, rel));
      res.writeHead(200, { 'content-type': types[extname(rel)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/index.html`,
           close: () => server.close() };
}

// Steer the player to (tx,ty) in logical canvas coords using held keys,
// re-reading the snapshot as it goes. Real input events only.
export async function steerTo(browser, tx, ty, opts = {}) {
  const { sneak = false, timeoutMs = 16000, tolerance = 16, snap } = opts;
  const held = new Set();
  const setKey = async (code, want) => {
    if (want && !held.has(code)) { held.add(code); await browser.key(code, true); }
    if (!want && held.has(code)) { held.delete(code); await browser.key(code, false); }
  };
  if (sneak) await setKey('ShiftLeft', true);
  const deadline = Date.now() + timeoutMs;
  let last = null, stuckSince = Date.now(), lastPos = null;
  try {
    while (Date.now() < deadline) {
      last = await snap();
      if (last.state !== 'play') break;
      const dx = tx - last.player.x, dy = ty - last.player.y;
      if (Math.hypot(dx, dy) <= tolerance) break;
      if (lastPos && Math.hypot(last.player.x - lastPos.x, last.player.y - lastPos.y) < 2) {
        if (Date.now() - stuckSince > 2600) break; // truly wedged: report where we are
        if (Date.now() - stuckSince > 700) {
          // corner recovery: sidestep perpendicular to the target direction
          const side = Math.floor((Date.now() - stuckSince) / 700) % 2 ? 1 : -1;
          const px = -dy, py = dx, plen = Math.hypot(px, py) || 1;
          await setKey('KeyD', (px / plen) * side > 0.3);
          await setKey('KeyA', (px / plen) * side < -0.3);
          await setKey('KeyS', (py / plen) * side > 0.3);
          await setKey('KeyW', (py / plen) * side < -0.3);
          await browser.sleep(160);
          continue;
        }
      } else { stuckSince = Date.now(); lastPos = { ...last.player }; }
      await setKey('KeyD', dx > 10);
      await setKey('KeyA', dx < -10);
      await setKey('KeyS', dy > 10);
      await setKey('KeyW', dy < -10);
      await browser.sleep(70);
    }
  } finally {
    for (const code of [...held]) await browser.key(code, false);
  }
  return last;
}
