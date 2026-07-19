// Visual capture: boots the game, builds a forward base via the API, deploys an army, triggers
// a wave, pans the camera to the frontier, and screenshots the live battle (with effects).
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.VERIFY_PORT || 8299);
const OUT = process.env.SHOT_DIR || path.join(ROOT, 'scratch-shots');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function findChrome() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  for (const d of fs.readdirSync(base).filter((x) => x.startsWith('chromium-')))
    for (const c of ['chrome-linux/chrome', 'chrome-linux64/chrome'])
      if (fs.existsSync(path.join(base, d, c))) return path.join(base, d, c);
}

const server = spawn('node', [path.join(ROOT, 'serve.js'), String(PORT)], { stdio: 'ignore' });
await wait(700);
const browser = await chromium.launch({ headless: true, executablePath: findChrome(), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swapchain'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await wait(400);
await page.getByRole('button', { name: 'DEPLOY', exact: true }).click();
await wait(1200);

// Build a forward base and stage two armies at the frontier for a live battle (speed 1).
await page.evaluate(() => {
  const g = window.GAME, s = g.state, U = s.units;
  s.credits = 5000; s.research = 500;
  for (const t of ['steel', 'logistics', 'munitions', 'chemistry']) s.tech.unlocked.add(t);
  const cy = s.core.y, fx = s.world.frontierX;
  const add = (k, x, y, dir, recipe) => { const b = s.addBuilding(k, x, y, dir, { skipCheck: true }); if (b && recipe) b.recipe = recipe; return b; };
  // a little forward factory for scenery
  for (let i = 0; i < 6; i++) add('generator', fx - 20 + (i % 3) * 3, cy - 10 + Math.floor(i / 3) * 3);
  const rows = [[cy - 12, 'pod_crawler'], [cy - 4, 'pod_arclight'], [cy + 4, 'pod_mustang'], [cy + 12, 'pod_marksman']];
  for (const [ry, rec] of rows) {
    add('foundry', fx - 12, ry - 1, 1, rec);
    add('deploy_gate', fx - 4, ry - 1, 1);
    for (let x = fx - 9; x < fx - 4; x++) add('belt', x, ry, 1);
  }
  for (let i = 0; i < 5; i++) add('turret', fx - 2, cy - 16 + i * 8);
  // stage a big clash just past the frontier
  const P = ['crawler', 'arclight', 'mustang', 'marksman', 'steelball', 'stormcaller'];
  const E = ['rift_crawler', 'rift_lancer', 'rift_stinger', 'rift_brute', 'rift_spewer'];
  for (let i = 0; i < 90; i++) {
    U.spawn(P[i % P.length], 0, fx + 2 + (i % 8), cy - 14 + (i % 28));
    U.spawn(E[i % E.length], 1, fx + 16 + (i % 8), cy - 14 + (i % 28));
  }
  g.renderer.controls.target.set(fx + 6, 0, cy);
  g.renderer.camera.position.set(fx + 6 - 22, 30, cy + 26);
  g.renderer.controls.update();
  g.loop.setSpeed(1); g.loop.setPaused(false);
});
await wait(3500); // let the battle rage at real speed
await page.screenshot({ path: path.join(OUT, 'battle-wide.png') });
await page.evaluate(() => {
  const g = window.GAME, fx = g.state.world.frontierX, cy = g.state.core.y;
  g.renderer.controls.target.set(fx + 8, 0, cy);
  g.renderer.camera.position.set(fx - 2, 14, cy + 12);
  g.renderer.controls.update();
});
await wait(1200);
await page.screenshot({ path: path.join(OUT, 'battle-close.png') });

const stats = await page.evaluate(() => ({ players: window.GAME.state.units.aliveCount(0), enemies: window.GAME.state.units.aliveCount(1), fps: window.GAME.loop.fps, wave: window.GAME.state.wave.number }));
console.log('BATTLE STATS:', JSON.stringify(stats), 'errors:', errors.length, errors.slice(0, 3));
await browser.close();
server.kill('SIGKILL');
