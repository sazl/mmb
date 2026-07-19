// Headless smoke test: boots the game in Chromium, exercises the core systems
// (production, deploy via gate, waves, combat), captures console/page errors, and saves
// screenshots. Exits non-zero on any error so it can gate CI / autonomous builds.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.VERIFY_PORT || 8099);
const OUT = process.env.SHOT_DIR || path.join(ROOT, 'scratch-shots');
fs.mkdirSync(OUT, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The pre-installed Chromium revision may differ from what this Playwright build expects,
// so locate the actual chrome binary under PLAYWRIGHT_BROWSERS_PATH.
function findChrome() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try {
    const dirs = fs.readdirSync(base).filter((d) => d.startsWith('chromium-'));
    for (const d of dirs) {
      for (const cand of ['chrome-linux/chrome', 'chrome-linux64/chrome']) {
        const p = path.join(base, d, cand);
        if (fs.existsSync(p)) return p;
      }
    }
  } catch (e) {}
  return undefined; // fall back to Playwright's default
}

async function main() {
  // 1. start the static server
  const server = spawn('node', [path.join(ROOT, 'serve.js'), String(PORT)], { stdio: 'ignore' });
  await wait(700);

  const errors = [];
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: findChrome(), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swapchain'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
    page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
    await wait(500);
    await page.screenshot({ path: path.join(OUT, '1-menu.png') });

    // 2. start a game (exact button match — "DEPLOY" also appears in menu prose)
    await page.getByRole('button', { name: 'DEPLOY', exact: true }).click();
    await wait(1500);
    const booted = await page.evaluate(() => !!(window.GAME && window.GAME.state));
    if (!booted) throw new Error('Game did not boot after DEPLOY');
    await page.screenshot({ path: path.join(OUT, '2-start.png') });

    // 3. exercise PRODUCTION: stock ore, place a smelter, set recipe, expect plates
    const prodResult = await page.evaluate(() => {
      const g = window.GAME, s = g.state;
      s.addStock('ferron_ore', 200);
      // find a buildable tile near the core
      let placed = null;
      for (let r = 4; r < 20 && !placed; r++) {
        for (let dy = -r; dy <= r && !placed; dy++) {
          for (let dx = 0; dx <= r && !placed; dx++) {
            const x = s.core.x + 6 + dx, y = s.core.y + dy;
            if (s.world.canPlace(x, y, 2, 2, {})) { placed = { x, y }; }
          }
        }
      }
      if (!placed) return { ok: false, why: 'no smelter spot' };
      const b = s.addBuilding('smelter', placed.x, placed.y, 1, { skipCheck: true });
      if (!b) return { ok: false, why: 'smelter not created' };
      b.recipe = 'smelt_ferron';
      return { ok: true, before: s.stockOf('ferron_plate') };
    });
    if (!prodResult.ok) throw new Error('Production setup failed: ' + prodResult.why);

    // 4. exercise DEPLOY: place a gate, queue pods, expect player units to hatch
    await page.evaluate(() => {
      const g = window.GAME, s = g.state;
      const gx = s.world.frontierX - 3, gy = s.core.y;
      const gate = s.addBuilding('deploy_gate', gx, gy, 1, { skipCheck: true });
      if (gate) { gate.pods = ['pod_crawler', 'pod_crawler', 'pod_crawler', 'pod_fang']; }
      // trigger a wave soon
      s.wave.timer = 1.5;
    });

    await wait(4000); // let sim run at 60fps for a few seconds
    const stats = await page.evaluate(() => {
      const s = window.GAME.state;
      return {
        plates: s.stockOf('ferron_plate'),
        playerUnits: s.units.aliveCount(0),
        enemyUnits: s.units.aliveCount(1),
        waveState: s.wave.state,
        waveNum: s.wave.number,
        crafted: s.stats.itemsCrafted,
        fps: window.GAME.loop.fps,
      };
    });
    await page.screenshot({ path: path.join(OUT, '3-battle.png') });

    // 5. exercise the HUD panels (research, units, codex) and reward cards
    for (const sel of ['#btn-research', '#btn-units', '#btn-codex', '#btn-mute']) {
      const el = await page.$(sel);
      if (el) { await el.click().catch(() => {}); await wait(180); }
    }
    await page.screenshot({ path: path.join(OUT, '4-panels.png') });
    // trigger a reward-card flow via the wave-cleared event
    await page.evaluate(() => {
      const g = window.GAME;
      g.state.bus.emit('wave:cleared', { number: g.state.wave.number || 1, reward: 120 });
    });
    await wait(500);
    await page.screenshot({ path: path.join(OUT, '5-cards.png') });
    // close any panels
    for (const sel of ['#btn-research', '#btn-units']) {
      const el = await page.$(sel);
      if (el) await el.click().catch(() => {});
    }

    console.log('STATS:', JSON.stringify(stats, null, 2));

    // assertions
    const assert = (c, m) => { if (!c) errors.push('ASSERT: ' + m); };
    assert(stats.crafted > 0, 'smelter should have crafted items (power+production working)');
    assert(stats.playerUnits > 0, 'gate should have deployed player units');
    assert(stats.enemyUnits > 0, 'a wave should have spawned enemies');
    assert(stats.waveNum >= 1, 'a wave should have started');
    // NOTE: headless Chromium uses software WebGL (SwiftShader), ~10x slower than GPU; this only
    // confirms the render loop advances. Real hardware renders the 3D scene at 60fps.
    assert(stats.fps > 3, 'render loop should advance (got ' + stats.fps + ' fps in software WebGL)');

    await browser.close();
  } catch (e) {
    errors.push('EXCEPTION: ' + e.message + '\n' + (e.stack || ''));
    if (browser) await browser.close().catch(() => {});
  } finally {
    server.kill('SIGKILL');
  }

  if (errors.length) {
    console.error('\n❌ VERIFY FAILED:\n' + errors.join('\n'));
    process.exit(1);
  } else {
    console.log('\n✅ VERIFY PASSED — screenshots in ' + OUT);
    process.exit(0);
  }
}

main();
