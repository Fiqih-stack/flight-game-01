// Harbour Run screenshots: 4 scenes, 1280x720 JPEG, <=256 KiB each.
// Serves game/ on :8080, loads each ?shot= scene headless, waits for
// window.__shotReady, saves a JPEG. Run from the repo root.
import { chromium } from '/home/hatch/workspace/makefun/token-radar/shot/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const scenes = [
  ['cover', '1-cover.jpg'],
  ['rings', '2-rings.jpg'],
  ['landing', '3-landing.jpg'],
  ['title', '4-title.jpg'],
];

async function main() {
  const server = spawn('node', ['serve.ts', '--port', '8081'], { cwd: '/home/hatch/workspace/makefun/flight-game-01-v9', stdio: 'ignore', detached: true });
  server.unref();
  await sleep(1500);
  const browser = await chromium.launch({
    headless: true,
    executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    args: ['--no-sandbox', '--disable-gpu'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });
    page.on('pageerror', (e) => console.log('PAGE ERROR:', String(e)));
    for (const [scene, file] of scenes) {
      await page.goto(`http://localhost:8081/?shot=${scene}&seed=1`, { waitUntil: 'load', timeout: 30000 });
      await page.waitForFunction(() => window.__shotReady, null, { timeout: 15000 });
      await sleep(500);
      await page.screenshot({ path: `/home/hatch/workspace/makefun/flight-game-01-v9/screenshots/${file}`, type: 'jpeg', quality: 85 });
      const st = statSync(`/home/hatch/workspace/makefun/flight-game-01-v9/screenshots/${file}`);
      console.log(`${file}: ${st.size} bytes ${st.size <= 262144 ? 'OK' : 'TOO BIG'}`);
    }
  } finally {
    await browser.close();
    try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone */ }
  }
}
main().catch((e) => { console.error('SHOTS CRASH', e); process.exit(1); });
