// Refresh screenshots/ from the deterministic states in shots.json.
// Each shot is a real render of the game in headless Chromium at 1280x800,
// saved as JPEG under the 256 KiB dossier cap.
import { browser } from './browser.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

mkdirSync('screenshots', { recursive: true });
const b = await browser();
try {
  await b.resize(1280, 800);
  for (const { name, query } of JSON.parse(readFileSync('shots.json'))) {
    await b.open(query);
    const info = await b.js(`(() => { const s = window.__rts.state;
      return { phase: s.phase, posture: s.panel.posture,
        player: [Math.round(s.player.x), Math.round(s.player.y)],
        suspicion: s.suspicion, seenBy: s.seenBy }; })()`);
    console.log(name, JSON.stringify(info));
    let saved = false;
    for (let quality = 92; quality >= 50; quality -= 3) {
      const bytes = Buffer.from(
        (await b.send('Page.captureScreenshot', { format: 'jpeg', quality })).data, 'base64');
      if (bytes.length <= 262144) {
        writeFileSync('screenshots/' + name, bytes);
        console.log('  bytes', bytes.length, 'quality', quality);
        saved = true;
        break;
      }
    }
    if (!saved) throw Error(name + ' exceeds 256 KiB at every quality');
  }
} finally {
  await b.close();
}
