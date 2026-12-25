// node tools/smoke.mjs : drive the built site like a visitor and check movement, boarding and errors.
import { createRequire } from 'node:module'; import { preview } from 'vite'; const { chromium } = createRequire(import.meta.url)('playwright');
const s = await preview({ base: '/', preview: { port: 4199, strictPort: true }, logLevel: 'error' }), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = [];
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); await p.goto('http://localhost:4199/?q=low&nolock&freeze'); await p.waitForFunction('window.atraniReady', null, { timeout: 45000 });
const out = await p.evaluate(() => { const A = window.atrani, r = {}, run = (keys, sec) => { keys.forEach((k) => dispatchEvent(new KeyboardEvent('keydown', { code: k, bubbles: true }))); for (let i = 0; i < sec * 50; i++) A.step(.02); keys.forEach((k) => dispatchEvent(new KeyboardEvent('keyup', { code: k }))); };
  const target = document.querySelector('#view'); const press = (k) => { target.dispatchEvent(new KeyboardEvent('keydown', { code: k, bubbles: true })); target.dispatchEvent(new KeyboardEvent('keyup', { code: k, bubbles: true })); };
  const hold = (k, sec) => { target.dispatchEvent(new KeyboardEvent('keydown', { code: k, bubbles: true })); for (let i = 0; i < sec * 50; i++) A.step(.02); target.dispatchEvent(new KeyboardEvent('keyup', { code: k, bubbles: true })); };
  const W = A.walker.p, d = (a) => +Math.hypot(W.x - a[0], W.z - a[2]).toFixed(1); document.querySelector('[data-start=walk]').click();
  // follow mapped lanes: how much of the network can actually be walked?
  let ok = 0, bad = []; const lanes = A.W.streets.filter((s) => !s.br && s.k !== 'primary' && s.p.every((q) => Math.abs(q[0]) < 125 && Math.abs(q[1]) < 160) && s.p.length > 2);
  for (const l of lanes) { A.walker.set(l.p[0][0], l.p[0][2] + .3, -l.p[0][1]); let stuck = false; for (const q of l.p.slice(1)) { let n = 0; while (Math.hypot(W.x - q[0], W.z + q[1]) > .6 && n++ < 200) { const dx = q[0] - W.x, dz = -q[1] - W.z, m = Math.hypot(dx, dz); A.walker.move(dx / m * 2.2, dz / m * 2.2, .03); } if (n >= 200) { stuck = true; break; } } const e = l.p.at(-1); if (!stuck && Math.abs(W.y - e[2]) < 1.2) ok++; else bad.push([l.k, l.n, l.p[0].map(Math.round).join(), stuck ? 'stuck' : 'height ' + (W.y - e[2]).toFixed(1)].join(' ')); }
  r.lanes = `${ok}/${lanes.length}`; r.bad = bad.slice(0, 14);
  A.goto(A.PLACES.find((q) => q.id === 'bay')); const bx = [A.boat.x, A.boat.z]; hold('KeyW', 6); r.boat = +Math.hypot(A.boat.x - bx[0], A.boat.z - bx[1]).toFixed(1); for (let i = 0; i < 8; i++) hold('KeyW', 4); press('KeyE'); r.afterBoard = A.S.mode; press('KeyE'); r.reboard = A.S.mode;
  const m = {}; A.renderer.info.memory && (r.mem = A.renderer.info.memory); return r; });
console.log(JSON.stringify(out, null, 1), 'errors:', errs);
await b.close(); process.exit(errs.length || out.boat < 3 ? 1 : 0);
