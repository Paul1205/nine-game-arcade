// Smoke tests for the arcade: every game loads and survives input at phone and desktop sizes,
// start buttons are reachable on a phone held sideways, the launcher opens every game,
// the offline file list is complete, and Crater plays whole CPU matches without errors.
// Run: cd tests && npm install && npx playwright install chromium && node run.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const GAMES = ['artillery', 'chain-reaction', 'deckbuilder', 'gravity-well', 'hex-defense', 'lantern', 'merchants-ledger', 'sand', 'word-ladder'];
// the button that leaves each title screen (null: none, or drawn on a canvas; Crater is driven through its test hook)
const START = {
  'artillery': null, 'chain-reaction': 'Play', 'deckbuilder': 'Descend', 'gravity-well': /^(TAP|CLICK) TO LAUNCH/,
  'hex-defense': 'Start', 'lantern': null, 'merchants-ledger': 'Begin a new venture', 'sand': null, 'word-ladder': 'Sprint'
};
const SIZES = { phone: [390, 844], sideways: [844, 390], 'sideways-browser': [784, 241], desktop: [1280, 800] };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };

const failures = [];
let passed = 0;
function check(ok, name, detail) {
  if (ok) { passed++; return; }
  failures.push(name + (detail ? ': ' + detail : ''));
  console.log('FAIL ' + name + (detail ? ': ' + detail : ''));
}

function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

async function open(browser, url, [w, h], mobile) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForTimeout(700);
  return { ctx, page, errors };
}

// is the start button on screen, or inside a box the player can scroll?
// label: text the button starts with, or a regular expression; press: click it too
const reachable = (frame, label, press) => frame.evaluate(([src, press]) => {
  const re = new RegExp(src, 'i');
  const el = [...document.querySelectorAll('button,a,[role=button],div,span')].reverse()
    .find(e => re.test(e.textContent.trim()) && e.offsetParent !== null && e.children.length < 4);
  if (!el) return 'missing';
  if (press) { el.click(); return 'pressed'; }
  const r = el.getBoundingClientRect();
  if (r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1) return 'ok';
  for (let p = el.parentElement; p; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 1) return 'ok';
  }
  const se = document.scrollingElement, bs = getComputedStyle(document.body).overflowY;
  if (se.scrollHeight > innerHeight + 1 && bs !== 'hidden' && getComputedStyle(document.documentElement).overflowY !== 'hidden') return 'ok';
  return 'off screen and not scrollable (' + Math.round(r.top) + '..' + Math.round(r.bottom) + ' of ' + innerHeight + ')';
}, [label instanceof RegExp ? label.source : '^' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), !!press]);

async function gameTests(browser, base) {
  for (const g of GAMES) for (const [size, wh] of Object.entries(SIZES)) {
    if (size === 'sideways-browser') continue; // covered through the launcher below
    const mobile = size !== 'desktop';
    const { ctx, page, errors } = await open(browser, `${base}/games/${g}.html`, wh, mobile);
    const name = `${g} @ ${size}`;
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(wide <= 1, name + ' no sideways scroll', wide + 'px too wide');
    if (START[g]) check((await reachable(page.mainFrame(), START[g])) === 'ok', name + ' start button reachable', await reachable(page.mainFrame(), START[g]));
    // poke it: start, tap around, press the usual keys
    if (START[g]) check((await reachable(page.mainFrame(), START[g], true)) === 'pressed', name + ' start button pressed');
    await page.waitForTimeout(400);
    for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.6], [0.7, 0.4]]) {
      if (mobile) await page.touchscreen.tap(wh[0] * fx, wh[1] * fy); else await page.mouse.click(wh[0] * fx, wh[1] * fy);
      await page.waitForTimeout(150);
    }
    for (const k of ['Space', 'ArrowLeft', 'ArrowUp', 'Enter', 'KeyA', 'Digit1']) await page.keyboard.press(k);
    await page.waitForTimeout(800);
    check(errors.length === 0, name + ' no errors', errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}

async function launcherTests(browser, base) {
  // through the launcher, phone sideways in the browser: the tightest real layout
  for (const g of GAMES) {
    const { ctx, page, errors } = await open(browser, `${base}/#${g}`, SIZES['sideways-browser'], true);
    const frame = page.frames().find(f => f.url().includes(`games/${g}.html`));
    check(!!frame, `launcher opens ${g}`);
    if (frame && START[g]) {
      const r = await reachable(frame, START[g]);
      check(r === 'ok', `${g} @ sideways-browser start button reachable`, r);
    }
    check(errors.length === 0, `${g} @ sideways-browser no errors`, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  // home page: every card, and each one opens its game
  const { ctx, page, errors } = await open(browser, base + '/', SIZES.desktop, false);
  const cards = await page.locator('a.card').count();
  check(cards === GAMES.length, 'launcher lists every game', cards + ' cards');
  for (let i = 0; i < cards; i++) {
    await page.locator('a.card').nth(i).click();
    await page.waitForTimeout(500);
    const src = await page.locator('iframe').first().getAttribute('src');
    check(!!src && GAMES.some(g => src.includes(g + '.html')), `card ${i + 1} opens a game`, src);
    await page.goto(base + '/');
    await page.waitForTimeout(300);
  }
  check(errors.length === 0, 'launcher no errors', errors.slice(0, 3).join(' | '));
  await ctx.close();
}

function offlineListTest() {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const list = JSON.parse('[' + sw.match(/const FILES = \[([\s\S]*?)\];/)[1].replace(/'/g, '"') + ']');
  for (const f of list) if (f !== './') check(fs.existsSync(path.join(ROOT, f)), 'sw.js lists a real file', f);
  for (const g of GAMES) check(list.includes(`games/${g}.html`), 'sw.js caches ' + g);
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  for (const ic of man.icons) check(fs.existsSync(path.join(ROOT, ic.src)), 'manifest icon exists', ic.src);
}

async function craterTests(browser, base) {
  const { ctx, page, errors } = await open(browser, `${base}/games/artillery.html?test`, SIZES.desktop, false);
  const ok = await page.evaluate(() => !!window.__crater);
  check(ok, 'crater test hook present');
  if (!ok) { await ctx.close(); return; }
  await page.evaluate(() => window.__crater.hold(true));
  const matches = [
    { slots: ['cpu', 'cpu', 'off', 'off'], scene: 'dusk', weather: 'clear' },
    { slots: ['cpu', 'cpu', 'off', 'off'], scene: 'desert', weather: 'wind' },
    { slots: ['cpu', 'cpu', 'cpu', 'off'], scene: 'tundra', weather: 'snow' },
    { slots: ['cpu', 'cpu', 'cpu', 'cpu'], scene: 'volcano', weather: 'rain' },
    { slots: ['cpu', 'cpu', 'off', 'off'], scene: 'moon', weather: 'clear' }
  ];
  for (const m of matches) {
    const name = `crater ${m.slots.filter(s => s !== 'off').length} CPUs on ${m.scene}/${m.weather}`;
    await page.evaluate(m => { const c = window.__crater; c.menu(); c.setScene(m.scene); c.setWeather(m.weather); c.start(m.slots); }, m);
    let state = await page.evaluate(() => window.__crater.state), simSec = 0;
    while (state !== 'over' && simSec < 1500) { state = await page.evaluate(() => window.__crater.run(30)); simSec += 30; }
    check(state === 'over', name + ' finishes', `still "${state}" after ${simSec}s of play`);
    const tanks = await page.evaluate(() => window.__crater.tanks());
    check(tanks.filter(t => t.hp > 0).length <= 1, name + ' leaves at most one tank standing', JSON.stringify(tanks.map(t => t.hp)));
    check(tanks.every(t => Number.isFinite(t.x) && Number.isFinite(t.y)), name + ' tanks have sane positions', JSON.stringify(tanks));
    // the next round starts straight away when nobody human has to shop
    await page.evaluate(() => window.__crater.next());
    const next = await page.evaluate(() => window.__crater.state);
    check(next === 'aim', name + ' next round starts', next);
    await page.evaluate(() => window.__crater.run(20));
  }
  await page.evaluate(() => window.__crater.hold(false));
  await page.waitForTimeout(500); // a few real frames of rendering after all that
  check(errors.length === 0, 'crater matches no errors', errors.slice(0, 3).join(' | '));
  await ctx.close();
}

(async () => {
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  const t0 = Date.now();
  try {
    offlineListTest();
    await craterTests(browser, base);
    await launcherTests(browser, base);
    await gameTests(browser, base);
  } catch (e) {
    check(false, 'test run crashed', e.stack);
  }
  await browser.close();
  srv.close();
  console.log(`\n${passed} passed, ${failures.length} failed in ${Math.round((Date.now() - t0) / 1000)}s`);
  if (failures.length) { console.log('\nFailures:\n- ' + failures.join('\n- ')); process.exit(1); }
})();
