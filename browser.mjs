// Minimal headless-Chromium driver over the DevTools pipe protocol, for
// screenshots and playtests. Network is emulated offline; any non-file
// request, console error or exception is collected in `issues`.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

export async function browser() {
  const profile = mkdtempSync(resolve('.chrome-'));
  const proc = spawn('/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    ['--headless', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu',
     '--disable-background-networking', '--no-first-run',
     '--remote-debugging-pipe', '--user-data-dir=' + profile, 'about:blank'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
      env: { ...process.env, HOME: profile } });
  let id = 0, buffer = '', sessionId, loaded;
  const pending = new Map(), issues = [];
  proc.stdio[4].setEncoding('utf8').on('data', (chunk) => {
    buffer += chunk;
    while (buffer.includes('\0')) {
      const pos = buffer.indexOf('\0');
      const m = JSON.parse(buffer.slice(0, pos));
      buffer = buffer.slice(pos + 1);
      if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); }
      if (m.method === 'Page.loadEventFired') loaded?.();
      if (m.method === 'Runtime.exceptionThrown'
        || (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
        || (m.method === 'Network.requestWillBeSent' && !m.params.request.url.startsWith('file:'))) {
        issues.push(m.params);
      }
    }
  });
  function send(method, params = {}) {
    return new Promise((ok, fail) => {
      pending.set(++id, (m) => m.error ? fail(Error(m.error.message)) : ok(m.result));
      proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  }
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
  for (const domain of ['Page', 'Runtime', 'Network']) await send(domain + '.enable');
  await send('Network.emulateNetworkConditions',
    { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  return {
    send, issues,
    resize: (width, height) => send('Emulation.setDeviceMetricsOverride',
      { width, height, deviceScaleFactor: 1, mobile: false }),
    async open(q = '') {
      const ready = new Promise((ok) => loaded = ok);
      await send('Page.navigate', { url: new URL('game/index.html' + q, import.meta.url).href });
      await ready;
      await new Promise((r) => setTimeout(r, 250));
      if (issues.length) throw Error(JSON.stringify(issues).slice(0, 1200));
    },
    async js(expression) {
      const r = await send('Runtime.evaluate',
        { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception.description);
      return r.result.value;
    },
    async close() {
      const done = new Promise((ok) => proc.once('exit', ok));
      proc.kill();
      await done;
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
