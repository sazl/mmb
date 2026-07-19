// Perf probe: sustained combat, sampling fps over a stable window. NOTE headless Chromium uses
// software rendering (SwiftShader), so absolute fps is a floor — real GPU hardware is far higher.
// The goal is to check SCALING (does fps collapse superlinearly with unit count?).
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.VERIFY_PORT || 8399);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function findChrome() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  for (const d of fs.readdirSync(base).filter((x) => x.startsWith('chromium-')))
    for (const c of ['chrome-linux/chrome', 'chrome-linux64/chrome'])
      if (fs.existsSync(path.join(base, d, c))) return path.join(base, d, c);
}

const server = spawn('node', [path.join(ROOT, 'serve.js'), String(PORT)], { stdio: 'ignore' });
await wait(700);
const browser = await chromium.launch({ headless: true, executablePath: findChrome(), args: ['--no-sandbox', '--use-gl=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await wait(300);
await page.getByRole('button', { name: 'DEPLOY', exact: true }).click();
await wait(1000);

async function measure(nUnits) {
  await page.evaluate((N) => {
    const g = window.GAME, s = g.state, U = s.units;
    // clear existing
    U.reset && U.reset();
    const cy = s.core.y, fx = s.world.frontierX;
    // spawn N/2 player + N/2 enemy near the frontier for a sustained melee
    for (let i = 0; i < N / 2; i++) {
      U.spawn(['crawler', 'arclight', 'mustang', 'marksman'][i % 4], 0, fx + 4 + (i % 6), cy - 10 + (i % 20));
      U.spawn(['rift_crawler', 'rift_lancer', 'rift_stinger', 'rift_brute'][i % 4], 1, fx + 10 + (i % 6), cy - 10 + (i % 20));
    }
    // frame the melee with the 3D camera (the old 2D g.camera was removed in the 3D overhaul)
    if (g.renderer && g.renderer.camera) {
      g.renderer.controls.target.set(fx + 6, 0, cy);
      g.renderer.camera.position.set(fx + 6 - 20, 26, cy + 24);
      g.renderer.controls.update && g.renderer.controls.update();
    }
    g.loop.setSpeed(1); g.loop.setPaused(false);
  }, nUnits);
  await wait(1500); // let combat + effects saturate
  const samples = [];
  for (let k = 0; k < 6; k++) { await wait(400); samples.push(await page.evaluate(() => window.GAME.loop.fps)); }
  const counts = await page.evaluate(() => ({ p: window.GAME.state.units.aliveCount(0), e: window.GAME.state.units.aliveCount(1) }));
  const avg = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
  const min = Math.min(...samples);
  console.log(`~${nUnits} units → alive p${counts.p}/e${counts.e}  fps avg=${avg} min=${min}  [${samples.join(',')}]`);
}

await measure(40);
await measure(120);
await measure(300);
await browser.close();
server.kill('SIGKILL');
