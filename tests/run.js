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

async function backupTest(browser, base) {
  // records survive a round trip through the backup code; other sites' keys on the same origin stay out
  const { ctx, page, errors } = await open(browser, base + '/', SIZES.phone, true);
  const recs = { 'crater_chal': '{"L1":2,"d2030-01-01":4}', 'hexDefenseBest': '17', 'wls:best': '9', 'gravityWell.best': '1234', 'emberHollow.best': '5', 'cr_stars': '[3,2]', 'merchantsLedger.best.v1': '9001', 'lantern_best': '{"floor":4}' };
  await page.evaluate(r => { for (const k in r) localStorage.setItem(k, r[k]); localStorage.setItem('someOtherSite', 'x'); }, recs);
  await page.reload(); await page.waitForTimeout(400);
  await page.locator('[data-bk]:visible').first().click();
  const code = await page.locator('#bkOut').inputValue();
  check(/^ARCADE1\./.test(code), 'backup makes a code', code.slice(0, 20));
  await page.evaluate(() => localStorage.clear());
  page.on('dialog', d => d.accept());
  await page.locator('#bkIn').fill('not a code');
  await page.locator('#bkLoad').click();
  check(/not an arcade backup/.test(await page.locator('#bkMsg').textContent()), 'backup rejects junk');
  await page.locator('#bkIn').fill(code);
  await page.locator('#bkLoad').click();
  await page.waitForTimeout(1500);
  const back = await page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
  check(Object.keys(recs).every(k => back[k] === recs[k]), 'backup restores every record', JSON.stringify(back));
  check(!('someOtherSite' in back), 'backup leaves other keys out');
  check(/Levels 1\/12/.test(await page.locator('#list').textContent()), 'launcher shows restored records');
  check(errors.length === 0, 'backup no errors', errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// a fake gamepad: window.__pad.press(i) / release(i) / stick(x, y)
const PAD = `(() => {
  const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [...Array(17)].map(() => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [pad, null, null, null];
  window.__pad = { press: i => { pad.buttons[i] = { pressed: true, value: 1 }; }, release: i => { pad.buttons[i] = { pressed: false, value: 0 }; }, stick: (x, y) => { pad.axes[0] = x; pad.axes[1] = y; } };
})();`;
async function gamepadTests(browser, base) {
  const go = async (g, q = '') => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(PAD);
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${base}/games/${g}.html${q}`); await page.waitForTimeout(500);
    const tap = async (i, ms = 120) => { await page.evaluate(i => window.__pad.press(i), i); await page.waitForTimeout(ms); await page.evaluate(i => window.__pad.release(i), i); await page.waitForTimeout(150); };
    return { ctx, page, errors, tap };
  };
  { // Crater: A starts a match from the menu, LB drives, X changes weapon, d-pad turns the barrel
    const { ctx, page, errors, tap } = await go('artillery', '?test');
    await page.evaluate(() => { localStorage.setItem('crater_slots', '["human","human","off","off"]'); }); await page.reload(); await page.waitForTimeout(500);
    await tap(0); await page.waitForTimeout(1800);
    check(await page.evaluate(() => window.__crater.state) === 'aim', 'gamepad A starts Crater', await page.evaluate(() => window.__crater.state));
    const x0 = await page.evaluate(() => window.__crater.tanks()[window.__crater.turn].x);
    await tap(4, 700);
    const x1 = await page.evaluate(() => window.__crater.tanks()[window.__crater.turn].x);
    check(x1 < x0 - 3, 'gamepad LB drives the tank', `${x0} -> ${x1}`);
    const a0 = await page.evaluate(() => document.getElementById('aV').textContent);
    await tap(14, 600);
    const a1 = await page.evaluate(() => document.getElementById('aV').textContent);
    check(a0 !== a1, 'gamepad d-pad turns the barrel', `${a0} -> ${a1}`);
    const w0 = await page.evaluate(() => document.getElementById('wpn').textContent);
    await tap(2);
    check(w0 !== await page.evaluate(() => document.getElementById('wpn').textContent), 'gamepad X changes weapon');
    await tap(0); await page.waitForTimeout(300);
    check(await page.evaluate(() => window.__crater.state) === 'fly', 'gamepad A fires');
    check(errors.length === 0, 'gamepad Crater no errors', errors.join(' | '));
    await ctx.close();
  }
  for (const g of ['gravity-well', 'chain-reaction']) { // A leaves the title screen: the picture changes
    const { ctx, page, errors, tap } = await go(g);
    const before = await page.screenshot();
    await tap(0); await page.waitForTimeout(800);
    const after = await page.screenshot();
    check(!before.equals(after), `gamepad A starts ${g}`);
    check(errors.length === 0, `gamepad ${g} no errors`, errors.join(' | '));
    await ctx.close();
  }
  { // Lantern: the stick walks
    const { ctx, page, errors, tap } = await go('lantern');
    await tap(0); await page.waitForTimeout(400);
    const a = await page.screenshot();
    await page.evaluate(() => window.__pad.stick(1, 0)); await page.waitForTimeout(700); await page.evaluate(() => window.__pad.stick(0, 0));
    await page.evaluate(() => window.__pad.stick(0, 1)); await page.waitForTimeout(700); await page.evaluate(() => window.__pad.stick(0, 0));
    await page.waitForTimeout(300);
    check(!a.equals(await page.screenshot()), 'gamepad stick moves in lantern');
    check(errors.length === 0, 'gamepad lantern no errors', errors.join(' | '));
    await ctx.close();
  }
}

function offlineListTest() {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const list = JSON.parse('[' + sw.match(/const FILES = \[([\s\S]*?)\];/)[1].replace(/'/g, '"') + ']');
  for (const f of list) if (f !== './') check(fs.existsSync(path.join(ROOT, f)), 'sw.js lists a real file', f);
  for (const g of GAMES) check(list.includes(`games/${g}.html`), 'sw.js caches ' + g);
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  for (const ic of man.icons) check(fs.existsSync(path.join(ROOT, ic.src)), 'manifest icon exists', ic.src);
}

async function craterPortraitTest(browser, base) { // portrait phone: sky above the field, HUD at the top
  const { ctx, page, errors } = await open(browser, `${base}/games/artillery.html?test`, SIZES.phone, true);
  await page.evaluate(() => { const c = window.__crater; c.setScene('dusk'); c.setWeather('rain'); c.start(['human', 'cpu', 'off', 'off']); });
  await page.waitForTimeout(400);
  const L = await page.evaluate(() => window.__crater.layout);
  check(L.skyUp > 600 && L.hud === 'top', 'crater portrait puts the HUD in the sky above the field', JSON.stringify(L));
  check(!L.names.some(n => /CPU/.test(n)) && L.names[0] === 'You', 'crater opponents are named bots, not CPU', L.names.join(', '));
  await page.evaluate(() => { const c = window.__crater; if (!c.tanks()[c.turn].cpu) c.shoot(85, 100); });
  await page.waitForTimeout(1500); // real frames: a shell climbing through the portrait sky
  check(errors.length === 0, 'crater portrait no errors', errors.slice(0, 3).join(' | '));
  await ctx.close();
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

  // challenges: the same id gives the same field and wind; every level can be played to an end
  const r = await page.evaluate(() => {
    const c = window.__crater, out = { levels: [] }; c.hold(true);
    const look = () => JSON.stringify([c.tanks(), c.wind(), c.weather]);
    c.challenge('2030-01-01'); const a = look(); c.challenge('2030-01-01'); out.sameDaily = a === look();
    c.challenge('2030-01-02'); out.otherDaily = a !== look();
    for (let n = 1; n <= 12; n++) {
      c.challenge(n);
      const miss = c.tanks().slice(1).map((_, i) => Math.round(c.miss(i + 1)));
      c.play(1);
      const s = c.chal.spec, me = c.tanks()[0];
      let shots = 0;
      while (c.state === 'aim' && shots < 40) { const tg = c.tanks().find((t, i) => i && t.hp > 0) || me; c.shoot(tg.x > me.x ? 40 + shots * 3 : 140 - shots * 3, 45 + (shots * 9) % 50); c.play(20); shots++; }
      out.levels.push({ n, miss, targets: c.tanks().length - 1, want: s.targets, state: c.state, done: c.chal.done, shots: c.chal.shots, max: s.max });
    }
    // replay of the last shot puts everything back as it was
    const before = JSON.stringify(c.tanks()), st = c.state;
    c.replay(); out.replaying = c.state === 'replay'; c.play(60);
    out.replayBack = c.state === st && JSON.stringify(c.tanks()) === before;
    // water: a tank in a pool takes half the blast; deep water stops the treads
    c.menu(); c.setWeather('clear'); c.start(['human', 'cpu', 'off', 'off']); c.play(2);
    let t = c.tanks()[0]; c.blast(t.x + 20, t.y - 12); out.dry = 100 - c.tanks()[0].hp;
    c.start(['human', 'cpu', 'off', 'off']); c.play(2); t = c.tanks()[0];
    c.pour(Math.round(t.x) - 30, Math.round(t.x) + 30, 8); c.blast(t.x + 20, t.y - 12); out.wet = 100 - c.tanks()[0].hp;
    c.start(['human', 'cpu', 'off', 'off']); c.play(2); t = c.tanks()[0];
    c.pour(Math.round(t.x) + 20, Math.round(t.x) + 60, 20); out.deep = c.drive(1, 0.5, 0); out.back = c.drive(-1, 0.5, 0);
    c.hold(false); return out;
  });
  check(r.sameDaily, 'crater daily challenge is the same every time');
  check(r.otherDaily, 'crater daily challenge changes with the date');
  for (const l of r.levels) {
    check(l.targets === l.want, `crater level ${l.n} has ${l.want} targets`, l.targets);
    check(l.miss.every(m => m < 18), `crater level ${l.n}: every target can be hit from the start`, 'closest misses ' + l.miss.join(', '));
    check(l.state === 'over' && ['won', 'out', 'lost'].includes(l.done) && l.shots <= l.max, `crater level ${l.n} plays to an end`, JSON.stringify(l));
  }
  check(r.replaying && r.replayBack, 'crater replay runs and restores the field', JSON.stringify(r));
  check(r.dry > 0 && r.wet > 0 && r.wet <= Math.ceil(r.dry / 2), 'crater water halves blast damage', `dry ${r.dry}, wet ${r.wet}`);
  check(r.deep < 6 && r.back < -10, 'crater deep water blocks driving', `forward ${r.deep}, back ${r.back}`);
  check(errors.length === 0, 'crater challenges no errors', errors.slice(0, 3).join(' | '));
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
    await craterPortraitTest(browser, base);
    await launcherTests(browser, base);
    await backupTest(browser, base);
    await gamepadTests(browser, base);
    await gameTests(browser, base);
  } catch (e) {
    check(false, 'test run crashed', e.stack);
  }
  await browser.close();
  srv.close();
  console.log(`\n${passed} passed, ${failures.length} failed in ${Math.round((Date.now() - t0) / 1000)}s`);
  if (failures.length) { console.log('\nFailures:\n- ' + failures.join('\n- ')); process.exit(1); }
})();
