/* Scam Office - headless browser test (solo flow).
 * Run: node tests/e2e.js [baseUrl]
 * Default baseUrl is http://127.0.0.1:4173 (serve the folder with your own static server first).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE = (process.argv[2] || process.env.SCAM_BASE || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const SHOTS = path.join(__dirname, '..', 'test-results');
fs.mkdirSync(SHOTS, { recursive: true });

let passed = 0, failed = 0;
function check(cond, name, extra) {
  if (cond) { passed++; console.log('  ok  ' + name); }
  else { failed++; console.error('FAIL  ' + name + (extra != null ? '  -> ' + JSON.stringify(extra) : '')); }
}
function section(name) { console.log('\n' + name); }

async function shot(page, name) {
  try { await page.screenshot({ path: path.join(SHOTS, name), fullPage: false }); } catch (e) { console.log('  (no screenshot ' + name + ': ' + e.message + ')'); }
}

async function fastClick(page, selector) {
  const ok = await page.evaluate((sel) => {
    const n = document.querySelector(sel);
    if (!n) { return false; }
    n.click();
    return true;
  }, selector);
  if (!ok) { throw new Error('fastClick: missing ' + selector); }
}

async function waitFor(page, fn, label, timeout) {
  try {
    await page.waitForFunction(fn, null, { timeout: timeout || 18000, polling: 60 });
    return true;
  } catch (e) {
    console.log('  TIMEOUT waiting for: ' + label + ' | errors so far: ' + JSON.stringify(await page.evaluate(() => window.__lastErrors || [])));
    throw new Error('Timeout: ' + label);
  }
}

(async function main() {
  console.log('Scam Office browser test against ' + BASE);
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
  });
  const errors = [];
  const failedRequests = [];
  const context = await browser.newContext({ viewport: { width: 800, height: 500 } });
  await context.addInitScript(() => {
    try {
      // Clear and seed the profile only on the first load of this tab. Reload keeps the saved profile.
      if (!sessionStorage.getItem('scam_test_init')) {
        localStorage.clear();
        // Muted profile keeps the software-rendered test fast and quiet.
        localStorage.setItem('scamoffice.profile.v1', JSON.stringify({ name: 'Tester', mute: true, totalEarned: 0, bestShift: 0 }));
        sessionStorage.setItem('scam_test_init', '1');
      }
    } catch (e) {}
    window.__lastErrors = [];
    window.addEventListener('error', function (e) { window.__lastErrors.push(String(e.message || e.error)); });
    window.addEventListener('unhandledrejection', function (e) { window.__lastErrors.push('rejection: ' + String(e.reason)); });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('  [pageerror] ' + e.message); });
  page.on('console', (msg) => { if (msg.type() === 'error') { const t = msg.text(); errors.push('console: ' + t); console.log('  [console.error] ' + t); } });
  page.on('requestfailed', (req) => { const u = req.url(); const f = req.failure(); const line = u + ' ' + (f ? f.errorText : ''); failedRequests.push(line); console.log('  [requestfailed] ' + line); });
  page.on('response', (res) => { if (res.status() >= 400 && !/favicon\.ico$/.test(res.url())) { failedRequests.push(res.status() + ' ' + res.url()); console.log('  [http ' + res.status() + '] ' + res.url()); } });

  try {
    /* ---------- 1. Load menu ---------- */
    section('Menu and load');
    const resp = await page.goto(BASE + '/?debug=1', { waitUntil: 'load', timeout: 30000 });
    check(resp && resp.status() === 200, 'index page returns HTTP 200', resp && resp.status());
    await waitFor(page, () => !!(window.__scamDebug && window.__scamDebug.app && window.__scamDebug.app.mode === 'menu'), 'debug hook and menu', 30000);
    await page.waitForTimeout(500);
    check(await page.locator('#menuOverlay').isVisible(), 'menu overlay is visible');
    check((await page.locator('h1.logo').innerText()).replace(/\s+/g, '') === 'SCAMOFFICE', 'logo says SCAM OFFICE');
    check(await page.locator('#btnSolo').isEnabled(), 'Play Solo button is enabled');
    check(await page.locator('#btnHost').isEnabled(), 'Host a Room button is enabled');
    const webgl = await page.evaluate(() => {
      const c = document.getElementById('game-canvas');
      const gl = c && (c.getContext('webgl2') || c.getContext('webgl'));
      const w = window.__scamDebug.world;
      return { gl: !!gl, canvasW: c ? c.width : 0, canvasH: c ? c.height : 0, hasWorld: !!w, keys: Object.keys(w.targets || {}) };
    });
    check(webgl.canvasW > 100 && webgl.canvasH > 100, '3D canvas is sized (' + webgl.canvasW + 'x' + webgl.canvasH + ')');
    check(webgl.hasWorld, '3D world exists');
    console.log('        chaos targets: ' + webgl.keys.join(', '));
    await page.fill('#nameInput', 'Tester');
    await shot(page, '01-menu.png');

    /* ---------- 2. Start solo shift ---------- */
    section('Solo shift start and walking');
    await page.click('#btnSolo');
    await waitFor(page, () => { const d = window.__scamDebug; return d && d.app.mode === 'playing' && d.engine() && d.engine().phase === 'active'; }, 'solo shift starts');
    await page.waitForTimeout(500);
    const start = await page.evaluate(() => {
      const d = window.__scamDebug, e = d.engine(), a = d.app;
      return {
        shift: document.getElementById('hudShift').textContent, timer: document.getElementById('hudTimer').textContent,
        quota: document.getElementById('hudQuota').textContent, money: document.getElementById('hudMoney').textContent,
        boss: document.getElementById('hudBoss').textContent, heat: document.getElementById('hudHeat').textContent,
        players: e.players.length, name: e.players[0].name, phase: e.phase, quotaVal: e.quota, seconds: e.timeLeft,
        hudVisible: !document.getElementById('hud').classList.contains('hidden'),
        x: a.local.x, z: a.local.z, bodies: d.world.avatars ? Object.keys(d.world.avatars).length : -1,
        banner: !document.getElementById('startBanner').classList.contains('hidden'),
        startTitle: document.getElementById('startTitle').textContent, startText: document.getElementById('startText').textContent,
        menuHidden: document.getElementById('menuOverlay').classList.contains('hidden'),
        pointerHint: document.getElementById('pointerHint').textContent
      };
    });
    check(start.hudVisible && start.menuHidden, 'HUD shows and menu hides');
    check(start.shift === 'SHIFT 1', 'HUD says SHIFT 1', start.shift);
    check(start.quotaVal === 1500 && start.quota === '$1,500', 'solo shift 1 quota is $1,500', start.quota);
    check(start.money === '$0', 'money starts at $0', start.money);
    check(start.players === 1 && start.name === 'Tester', 'one player with the typed name', { players: start.players, name: start.name });
    check(start.seconds <= 360 && start.seconds > 355, 'shift timer starts near 06:00', start.seconds);
    check(start.timer === '06:00' || start.timer === '05:59', 'HUD timer shows 06:00', start.timer);
    check(/Boss:/.test(start.boss) && /Heat 0%/.test(start.heat), 'HUD shows boss mood and heat 0%', [start.boss, start.heat]);
    check(start.banner && start.startTitle === 'SHIFT 1', 'start banner shows SHIFT 1', start.startTitle);
    await shot(page, '02-shift-start.png');

    // Walk forward with W. Software WebGL can be slow, so hold the key and poll until the player moves.
    await page.evaluate(() => { try { document.exitPointerLock(); } catch (e) {} });
    await page.keyboard.down('w');
    let moved = { x: start.x, z: start.z }, walkMs = 0;
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(120);
      walkMs += 120;
      moved = await page.evaluate(() => { const a = window.__scamDebug.app; return { x: a.local.x, z: a.local.z, keyW: !!a.keys.KeyW }; });
      if (Math.hypot(moved.x - start.x, moved.z - start.z) > 0.4) { break; }
    }
    await page.keyboard.up('w');
    await page.waitForTimeout(120);
    const dist = Math.hypot(moved.x - start.x, moved.z - start.z);
    check(dist > 0.35, 'W key walks the player (' + dist.toFixed(2) + ' m in ' + walkMs + ' ms)', { from: [start.x, start.z], to: [moved.x, moved.z], keyW: moved.keyW });

    /* ---------- 3. Answer a ringing phone by walking focus + E ---------- */
    section('Phone call through the real UI');
    await waitFor(page, () => window.__scamDebug.engine().phones.some((p) => p.ringing), 'a phone rings', 9000);
    await page.evaluate(() => {
      const d = window.__scamDebug, e = d.engine(), a = d.app;
      let idx = -1;
      for (let i = 0; i < e.phones.length; i++) { if (e.phones[i].ringing) { idx = i; break; } }
      const desk = d.world.desks[idx];
      const tp = desk.phonePoint;
      e.phones[idx].ringLeft = Math.max(e.phones[idx].ringLeft || 0, 40); // keep the slow headless test from losing the ring
      // Use the real standing spot in front of the desk, so the player is not inside the desk collider.
      a.local.x = desk.stand.x; a.local.z = desk.stand.z;
      const dx = tp.x - a.local.x, dy = tp.y - 1.62, dz = tp.z - a.local.z;
      a.local.yaw = Math.atan2(-dx, -dz);
      a.local.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      a.local.vx = 0; a.local.vz = 0; a.camPos.x = a.local.x; a.camPos.z = a.local.z;
      d.app._testSpot = { desk: idx, stand: desk.stand, local: { x: a.local.x, z: a.local.z } };
    });
    let focusOk = true;
    try { await waitFor(page, () => { const a = window.__scamDebug.app; return !!(a.focus && a.focus.type === 'answerDesk'); }, 'answer phone prompt', 12000); }
    catch (e) { focusOk = false; }
    const focus1 = await page.evaluate(() => { const a = window.__scamDebug.app; return a.focus ? { type: a.focus.type, label: a.focus.label, spot: a._testSpot, local: { x: a.local.x, z: a.local.z } } : { type: null, spot: a._testSpot, local: { x: a.local.x, z: a.local.z } }; });
    check(focusOk && !!focus1 && focus1.type === 'answerDesk', 'looking at the ringing phone shows the answer prompt', focus1);
    check(await page.locator('#prompt').isVisible(), 'interaction prompt is visible');
    await shot(page, '03-prompt.png');
    // Press E to answer. On a slow software renderer the focus can move between frames,
    // so allow a few tries (for example: sit first, then answer from the desk panel).
    let answered = false;
    const answerLog = [];
    for (let attempt = 0; attempt < 5 && !answered; attempt++) {
      const pre = await page.evaluate(() => {
        const d = window.__scamDebug, a = d.app, e = d.engine();
        return { focus: a.focus && a.focus.type, seated: e.players[0].seated, call: !!a.state.you.call, ringing: e.phones.filter((p) => p.ringing).length, chaos: e.chaos ? e.chaos.type : null, prompt: document.getElementById('promptText').textContent, active: document.activeElement && (document.activeElement.id || document.activeElement.tagName) };
      });
      if (pre.call) { answered = true; break; }
      await page.keyboard.press('e');
      try {
        await page.waitForFunction(() => { const a = window.__scamDebug.app; return !!(a.state && a.state.you && a.state.you.call && a.state.you.call.phase === 'active'); }, null, { timeout: 3500, polling: 60 });
        answered = true;
      } catch (e) {
        const post = await page.evaluate(() => {
          const d = window.__scamDebug, a = d.app, e = d.engine();
          return { focus: a.focus && a.focus.type, seated: e.players[0].seated, calls: Object.keys(e.calls).length, toast: document.getElementById('toast').textContent, chaos: e.chaos ? e.chaos.type : null, ringing: e.phones.filter((p) => p.ringing).length };
        });
        answerLog.push({ attempt: attempt + 1, pre: pre, post: post });
      }
    }
    if (answerLog.length) { console.log('        answer needed a retry: ' + JSON.stringify(answerLog)); }
    check(answered, 'E answers the ringing phone and starts a call');
    if (!answered) { throw new Error('Could not start a call with E after 5 tries'); }
    // Give the slow headless test room to take screenshots without the caller hanging up.
    await page.evaluate(() => { const d = window.__scamDebug, e = d.engine(); const raw = e._activeCall(e._player('p0')); if (raw) { raw.patience = 999; } });
    await page.waitForTimeout(350);
    await page.evaluate(() => { const d = window.__scamDebug, e = d.engine(); const raw = e._activeCall(e._player('p0')); if (raw) { raw.patience = 999; } });
    await page.waitForTimeout(350);
    const callView = await page.evaluate(() => {
      const c = window.__scamDebug.app.state.you.call;
      return {
        name: document.getElementById('callName').textContent, tag: document.getElementById('callTag').textContent,
        line: document.getElementById('callLine').textContent, round: document.getElementById('callRound').textContent,
        opts: document.querySelectorAll('#callOptions .opt-btn').length,
        uiVisible: !document.getElementById('callUI').classList.contains('hidden'),
        trust: c.trust, closeTrust: c.closeTrust, totalRounds: c.totalRounds, callerId: c.callerId, twist: c.twist,
        seated: window.__scamDebug.app.state.players[0].seated, bodyInCall: document.body.classList.contains('in-call')
      };
    });
    check(callView.uiVisible && callView.bodyInCall, 'call panel opens');
    check(callView.name.length > 1, 'caller has a name (' + callView.name + ')');
    check(/Fake caller\. Not a real person\./.test(callView.tag), 'caller tag says it is a fake caller');
    check(callView.opts >= 3 && callView.opts <= 4, 'visible reply buttons: ' + callView.opts);
    check(callView.line.length > 8, 'caller speech line is shown');
    check(/ROUND 1 OF \d/.test(callView.round), 'round counter shows round 1', callView.round);
    check(callView.seated, 'player is seated while on the call');
    await shot(page, '04-call.png');

    async function readCall() {
      return page.evaluate(() => {
        const c = window.__scamDebug.app.state.you && window.__scamDebug.app.state.you.call;
        if (!c) { return null; }
        return { phase: c.phase, closeReady: c.closeReady, round: c.round, trust: c.trust, opts: c.options.length, outcome: c.outcome || null, resultText: c.resultText || '', callerId: c.callerId };
      });
    }
    async function playCallUI() {
      // DOM clicks call the same button handlers as a real mouse click. They skip Playwright's
      // actionability polling, which is very slow under software WebGL rendering.
      for (let step = 0; step < 20; step++) {
        const c = await readCall();
        if (!c || c.phase !== 'active') { break; }
        await page.waitForTimeout(300); // let the 240-280 ms action lock expire
        const sig = c.round + '|' + c.phase + '|' + c.trust + '|' + (c.closeReady ? 1 : 0);
        if (c.closeReady) {
          await fastClick(page, '#btnCloseDeal');
        } else {
          let idx = await page.evaluate(() => window.__scamDebug.chooseBest());
          if (idx < 0) {
            // The engine may have moved on before the next drawn frame. Re-read once.
            await page.waitForTimeout(250);
            const c2 = await readCall();
            if (!c2 || c2.phase !== 'active') { break; }
            idx = await page.evaluate(() => window.__scamDebug.chooseBest());
            if (idx < 0) { throw new Error('chooseBest returned -1'); }
          }
          await fastClick(page, '#callOptions .opt-btn[data-index="' + idx + '"]');
        }
        await page.waitForFunction((before) => {
          const d = window.__scamDebug;
          const cc = d.app.state.you && d.app.state.you.call;
          if (!cc || cc.phase !== 'active') { return true; }
          return (cc.round + '|' + cc.phase + '|' + cc.trust + '|' + (cc.closeReady ? 1 : 0)) !== before;
        }, sig, { timeout: 8000, polling: 50 });
      }
      await waitFor(page, () => { const c = window.__scamDebug.app.state.you && window.__scamDebug.app.state.you.call; return c && c.phase === 'ended'; }, 'call ends', 12000);
    }
    async function dismissViaUI() {
      await page.evaluate(() => { try { document.exitPointerLock(); } catch (e) {} });
      const doneVisible = await page.evaluate(() => { const n = document.getElementById('btnCallDone'); return n && !n.classList.contains('hidden'); });
      if (doneVisible) { await fastClick(page, '#btnCallDone'); }
      else { await page.keyboard.press('e'); }
      await waitFor(page, () => !window.__scamDebug.app.state.you.call, 'call panel closes after dismiss');
      await page.evaluate(() => { try { document.exitPointerLock(); } catch (e) {} });
      await page.waitForTimeout(200);
    }

    let dealCall = null;
    let tried = 0;
    for (let attempt = 0; attempt < 7 && !dealCall; attempt++) {
      tried++;
      if (attempt > 0) {
        // Answer the next call from the desk panel button.
        await waitFor(page, () => !document.getElementById('deskPanel').classList.contains('hidden'), 'desk panel appears');
        const beforeCall = await readCall();
        if (!beforeCall) {
          await fastClick(page, '#btnAnswerNext');
          await waitFor(page, () => { const c = window.__scamDebug.app.state.you && window.__scamDebug.app.state.you.call; return c && c.phase === 'active'; }, 'next call answered from desk panel');
          await page.evaluate(() => { const d = window.__scamDebug, e = d.engine(); const raw = e._activeCall(e._player('p0')); if (raw) { raw.patience = 999; } });
          await page.waitForTimeout(250);
        }
      }
      const before = await readCall();
      const preMoney = await page.evaluate(() => window.__scamDebug.engine().money);
      await playCallUI();
      const ended = await readCall();
      const post = await page.evaluate(() => ({ money: window.__scamDebug.engine().money, stats: JSON.parse(JSON.stringify(window.__scamDebug.engine().stats)) }));
      const resultUi = await page.evaluate(() => ({ shown: !document.getElementById('callResult').classList.contains('hidden'), text: document.getElementById('callResultText').textContent, doneVisible: !document.getElementById('btnCallDone').classList.contains('hidden'), options: document.querySelectorAll('#callOptions .opt-btn').length }));
      if (attempt === 0) {
        check(ended && ended.phase === 'ended', 'call ends after UI replies / close button');
        check(resultUi.shown && resultUi.text.length > 5, 'call result box shows a message', resultUi);
        check(resultUi.doneVisible && resultUi.options === 0, 'ended call hides replies and shows "Back to work"');
        check(ended && ended.outcome && ['deal', 'bossPass', 'police', 'bossFail', 'fail'].indexOf(ended.outcome.kind) !== -1, 'call has a valid outcome kind', ended && ended.outcome);
      }
      const kind = ended && ended.outcome ? ended.outcome.kind : 'none';
      console.log('        call ' + tried + ': ' + (ended ? ended.callerId : '?') + ' -> ' + kind + (ended && ended.outcome && ended.outcome.amount ? ' $' + ended.outcome.amount : '') + ' (money ' + preMoney + ' -> ' + post.money + ')');
      if ((kind === 'deal' || kind === 'bossPass') && post.money > preMoney) {
        dealCall = { ended: ended, before: preMoney, after: post.money, stats: post.stats };
        check(ended.resultText.length > 5, 'successful call shows a result message (' + ended.resultText.slice(0, 40) + '...)');
        await shot(page, '06-call-ended.png');
      }
      await dismissViaUI();
    }
    check(!!dealCall, 'closed at least one paying deal through UI clicks', { tried });
    if (dealCall) {
      const hudMoney = await page.locator('#hudMoney').innerText();
      check(hudMoney === '$' + dealCall.after.toLocaleString('en-US'), 'HUD money matches engine after deal (' + hudMoney + ')', { after: dealCall.after });
    }

    /* ---------- 4. Chat, shout, wave, help ---------- */
    section('Chat, shout, wave and help');
    await page.keyboard.press('t');
    await page.waitForTimeout(200);
    const chatOpen = await page.evaluate(() => ({ open: window.__scamDebug.app.chatOpen, panel: document.getElementById('chatPanel').classList.contains('open') }));
    check(chatOpen.open && chatOpen.panel, 'T opens the chat panel');
    await page.fill('#chatInput', 'hello <b>office</b>');
    await page.press('#chatInput', 'Enter');
    await page.waitForTimeout(300);
    const chatAfter = await page.evaluate(() => {
      const log = document.getElementById('chatLog');
      return { text: log.textContent, html: log.innerHTML, open: window.__scamDebug.app.chatOpen, msgs: window.__scamDebug.app.chatMessages.length, hasBold: !!log.querySelector('b') };
    });
    check(chatAfter.msgs >= 1 && chatAfter.text.indexOf('hello') !== -1, 'chat message is added to the log', chatAfter.text.slice(0, 100));
    check(!chatAfter.hasBold && chatAfter.html.indexOf('<b>') === -1 && chatAfter.text.indexOf('<') === -1 && chatAfter.text.indexOf('>') === -1, 'chat text is not injected as HTML (angle brackets are removed)', chatAfter.text.slice(0, 100));
    check(!chatAfter.open, 'chat closes after sending');
    await page.evaluate(() => { try { document.exitPointerLock(); } catch (e) {} });
    await page.keyboard.press('q');
    await page.waitForTimeout(250);
    const toastQ = await page.locator('#toast').innerText();
    check(/You shouted:/.test(toastQ), 'Q shouts a silly line', toastQ);
    await page.keyboard.press('f');
    await page.waitForTimeout(250);
    const toastF = await page.locator('#toast').innerText();
    check(/You wave/.test(toastF), 'F waves at the room', toastF);
    await page.keyboard.press('h');
    await page.waitForTimeout(250);
    check(await page.locator('#helpOverlay').isVisible(), 'H opens the help panel');
    check(await page.locator('#btnLeaveGame').isHidden(), 'Leave game is hidden in solo play');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    check(await page.locator('#helpOverlay').isHidden(), 'Escape closes help');

    /* ---------- 5. Chaos event via keyboard E on the target ---------- */
    section('Chaos event');
    // Stand up from the desk like a real player (Esc), then trigger an event.
    await page.keyboard.press('Escape');
    await waitFor(page, () => { const d = window.__scamDebug; const p = d.engine().players[0]; return !p.seated && !d.app.local.seated && !d.app.state.you.call; }, 'player stands up from the desk', 8000);
    await page.evaluate(() => {
      const e = window.__scamDebug.engine();
      if (!e.chaos) { e.nextChaosIn = 0.06; }
    });
    await waitFor(page, () => !!window.__scamDebug.engine().chaos, 'a chaos event spawns', 8000);
    await page.evaluate(() => { const e = window.__scamDebug.engine(); if (e.chaos) { e.chaos.timeLeft = Math.max(e.chaos.timeLeft, 30); } });
    await page.waitForTimeout(350);
    const chaosInfo = await page.evaluate(() => {
      const e = window.__scamDebug.engine(), ch = e.chaos;
      return { type: ch.type, title: ch.title, target: ch.target, reward: ch.reward, penalty: ch.penalty, timeLeft: ch.timeLeft, banner: !document.getElementById('chaosBanner').classList.contains('hidden'), bannerTitle: document.getElementById('chaosTitle').textContent, bannerText: document.getElementById('chaosText').textContent, targetKnown: !!window.__scamDebug.world.targets[ch.target], hadChaos: e._hadChaos };
    });
    check(!!chaosInfo.type, 'chaos event is active (' + chaosInfo.type + ': ' + chaosInfo.title + ')');
    check(chaosInfo.banner && chaosInfo.bannerTitle === chaosInfo.title, 'chaos banner shows title "' + chaosInfo.title + '"', chaosInfo.bannerTitle);
    check(chaosInfo.targetKnown, 'chaos target exists in the 3D world: ' + chaosInfo.target);
    await shot(page, '07-chaos.png');
    // Walk up to the event target and press E for real.
    const preChaosMoney = await page.evaluate(() => window.__scamDebug.engine().money);
    const spotOk = await page.evaluate(() => {
      const d = window.__scamDebug, a = d.app, e = d.engine(), t = d.world.targets[e.chaos.target];
      function isFree(x, z) {
        if (x < -10.2 || x > 10.2 || z < -8.2 || z > 7.7) { return false; }
        const r = 0.5;
        for (const c of d.world.colliders) {
          const cx = Math.max(c.minX, Math.min(x, c.maxX));
          const cz = Math.max(c.minZ, Math.min(z, c.maxZ));
          const dx = x - cx, dz = z - cz;
          if (dx * dx + dz * dz < r * r) { return false; }
        }
        return true;
      }
      let best = null;
      for (const radius of [1.3, 1.6, 1.9, 2.2]) {
        for (let k = 0; k < 32 && !best; k++) {
          const ang = (k / 32) * Math.PI * 2;
          const x = t.x + Math.cos(ang) * radius, z = t.z + Math.sin(ang) * radius;
          if (isFree(x, z)) { best = { x: x, z: z }; }
        }
        if (best) { break; }
      }
      if (!best) { return false; }
      a.local.x = best.x; a.local.z = best.z;
      const dx = t.x - best.x, dy = t.y - 1.62, dz = t.z - best.z;
      a.local.yaw = Math.atan2(-dx, -dz);
      a.local.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      a.local.vx = 0; a.local.vz = 0; a.camPos.x = a.local.x; a.camPos.z = a.local.z;
      return true;
    });
    if (!spotOk) { console.log('        (no free spot found near the event target; using debug hook)'); }
    let focus2 = null;
    if (spotOk) {
      try { await waitFor(page, () => { const a = window.__scamDebug.app; return !!(a.focus && a.focus.type === 'resolveChaos'); }, 'fix event prompt', 12000); }
      catch (e) { console.log('        (event prompt did not appear in time)'); }
      focus2 = await page.evaluate(() => { const a = window.__scamDebug.app; return a.focus ? { type: a.focus.type, label: a.focus.label } : null; });
    }
    check(!!focus2 && focus2.type === 'resolveChaos', 'looking at the event target shows the fix prompt', focus2);
    if (focus2 && focus2.type === 'resolveChaos') {
      await page.keyboard.press('e');
      await page.waitForTimeout(450);
    } else {
      await page.evaluate(() => { const d = window.__scamDebug; d.engine().resolveChaos('p0'); });
      await page.waitForTimeout(350);
    }
    const chaosAfter = await page.evaluate(() => {
      const e = window.__scamDebug.engine();
      return { chaos: e.chaos, flash: e.chaosFlash ? { ok: e.chaosFlash.ok, title: e.chaosFlash.title, text: e.chaosFlash.text, seq: e.chaosFlash.seq } : null, money: e.money, stats: { done: e.stats.chaosDone, failed: e.stats.chaosFailed }, banner: !document.getElementById('chaosBanner').classList.contains('hidden'), bannerTitle: document.getElementById('chaosTitle').textContent };
    });
    check(!chaosAfter.chaos, 'chaos event is resolved');
    check(chaosAfter.flash && chaosAfter.flash.ok, 'chaos flash reports success', chaosAfter.flash);
    check(chaosAfter.money === preChaosMoney + chaosInfo.reward, 'event reward is added (' + preChaosMoney + ' + ' + chaosInfo.reward + ' = ' + chaosAfter.money + ')');
    if (focus2 && focus2.type === 'resolveChaos') {
      check(chaosAfter.banner && chaosAfter.bannerTitle === 'NICE WORK!', 'banner switches to NICE WORK', chaosAfter.bannerTitle);
      await shot(page, '08-chaos-fixed.png');
    } else {
      console.log('        (note: prompt focus was not resolveChaos, so the event was resolved with the debug hook)');
    }

    /* ---------- 6. End of shift, review, results, next shift ---------- */
    section('Boss review, results and next shift');
    await page.evaluate(() => window.__scamDebug.endShift());
    await waitFor(page, () => { const d = window.__scamDebug; return d.app.mode === 'results' && !document.getElementById('reviewStage').classList.contains('hidden'); }, 'review stage appears');
    await page.waitForTimeout(400);
    const review = await page.evaluate(() => {
      const d = window.__scamDebug, e = d.engine();
      return {
        title: document.getElementById('reviewTitle').textContent, line: document.getElementById('reviewLine').textContent,
        sub: document.getElementById('reviewSub').textContent, stamp: document.getElementById('reviewStamp').textContent,
        bossFace: document.getElementById('bossFace').textContent, overlay: !document.getElementById('resultsOverlay').classList.contains('hidden'),
        hudHidden: document.getElementById('hud').classList.contains('hidden'), results: JSON.parse(JSON.stringify(e.results)),
        best: document.getElementById('statBest').textContent, total: document.getElementById('statTotal').textContent,
        mode: d.app.mode, stored: localStorage.getItem('scamoffice.profile.v1')
      };
    });
    check(review.overlay && review.hudHidden && review.mode === 'results', 'results overlay shows and HUD hides');
    check(/PERFORMANCE REVIEW - SHIFT 1/.test(review.title), 'boss review title mentions shift 1', review.title);
    check(review.line.length > 10 && /^[\u201C"]/.test(review.line), 'boss review line is quoted', review.line);
    check(review.sub.indexOf('quota') !== -1 && review.sub.indexOf('Next shift quota') !== -1, 'boss review explains quota result', review.sub);
    check(review.stamp === (review.results.met ? 'QUOTA SMASHED!' : 'QUOTA MISSED!'), 'review stamp matches result', review.stamp);
    check(review.results.quota === 1500 && review.results.shiftNumber === 1, 'results data has shift 1 quota 1500');
    check(review.stored && JSON.parse(review.stored).totalEarned >= review.results.earned, 'localStorage profile saves total earned', review.stored);
    await shot(page, '09-review.png');

    await page.click('#btnSeeResults');
    await waitFor(page, () => !document.getElementById('resultsStage').classList.contains('hidden'), 'results stage appears');
    await page.waitForTimeout(350);
    const res = await page.evaluate(() => ({
      shift: document.getElementById('resShift').textContent, title: document.getElementById('resTitle').textContent,
      total: document.getElementById('resTotal').textContent, vs: document.getElementById('resVsQuota').textContent,
      earned: document.getElementById('resEarned').textContent, quota: document.getElementById('resQuota').textContent,
      bonus: document.getElementById('resBonus').textContent, next: document.getElementById('resNextQuota').textContent,
      stats: document.querySelectorAll('#resStats .rstat').length, rows: document.querySelectorAll('#resPlayers .res-player-row').length,
      playerName: (document.querySelector('#resPlayers .res-player-row .pname') || {}).textContent || '',
      nextBtn: document.getElementById('btnNextShift').textContent, nextDisabled: document.getElementById('btnNextShift').disabled,
      reviewHidden: document.getElementById('reviewStage').classList.contains('hidden'),
      engineResults: JSON.parse(JSON.stringify(window.__scamDebug.engine().results))
    }));
    const er = res.engineResults;
    check(res.reviewHidden, 'review card is replaced by results card');
    check(res.shift === 'SHIFT 1' && res.title.length > 5, 'results card shows shift and title', [res.shift, res.title]);
    check(res.earned === '$' + er.earned.toLocaleString('en-US'), 'results earned matches engine (' + res.earned + ')', er.earned);
    check(res.total === '$' + er.total.toLocaleString('en-US'), 'results total matches engine (' + res.total + ')', er.total);
    check(res.quota === '$1,500', 'results quota shows $1,500', res.quota);
    check(res.bonus === '+$' + er.bonus.toLocaleString('en-US'), 'results bonus matches engine (' + res.bonus + ')', er.bonus);
    check(res.next === '$1,900', 'next shift quota shows $1,900', res.next);
    check(res.stats === 5, 'five stat cells show', res.stats);
    check(res.rows === 2 && res.playerName.indexOf('Tester') !== -1, 'player table shows header + Tester', { rows: res.rows, name: res.playerName });
    check(!res.nextDisabled && /Play next shift/.test(res.nextBtn), 'solo next shift button is enabled', res.nextBtn);
    await shot(page, '10-results.png');

    await page.click('#btnNextShift');
    await waitFor(page, () => { const d = window.__scamDebug; return d.app.mode === 'playing' && d.engine() && d.engine().shiftNumber === 2 && d.engine().phase === 'active'; }, 'shift 2 starts');
    await page.waitForTimeout(500);
    const s2 = await page.evaluate(() => ({
      shift: document.getElementById('hudShift').textContent, quota: document.getElementById('hudQuota').textContent,
      money: document.getElementById('hudMoney').textContent, overlayHidden: document.getElementById('resultsOverlay').classList.contains('hidden'),
      quotaVal: window.__scamDebug.engine().quota, resultsOverlay: !document.getElementById('resultsOverlay').classList.contains('hidden'),
      banner: document.getElementById('startTitle').textContent
    }));
    check(s2.shift === 'SHIFT 2' && s2.quotaVal === 1900 && s2.quota === '$1,900', 'shift 2 starts with quota $1,900', s2);
    check(s2.money === '$0', 'shift 2 starts with $0', s2.money);
    check(s2.overlayHidden && !s2.resultsOverlay, 'results overlay closes for shift 2');
    check(s2.banner === 'SHIFT 2', 'start banner says SHIFT 2', s2.banner);
    await shot(page, '11-shift2.png');

    /* ---------- 7. Back to menu and profile persistence ---------- */
    section('Back to menu and profile');
    await page.evaluate(() => window.__scamDebug.endShift());
    await waitFor(page, () => !document.getElementById('reviewStage').classList.contains('hidden') && window.__scamDebug.app.mode === 'results', 'shift 2 review appears');
    await page.click('#btnSeeResults');
    await waitFor(page, () => !document.getElementById('resultsStage').classList.contains('hidden'), 'shift 2 results appear');
    const backVisible = await page.locator('#btnBackLobby').isVisible();
    check(backVisible, 'Back to lobby button is visible in solo');
    await page.click('#btnBackLobby');
    await waitFor(page, () => window.__scamDebug.app.mode === 'menu' && !document.getElementById('menuOverlay').classList.contains('hidden'), 'menu shows again');
    await page.waitForTimeout(300);
    const menuAfter = await page.evaluate(() => ({ name: document.getElementById('nameInput').value, total: document.getElementById('statTotal').textContent, best: document.getElementById('statBest').textContent, stored: localStorage.getItem('scamoffice.profile.v1') }));
    check(menuAfter.name === 'Tester', 'name is kept in the menu', menuAfter.name);
    check(/\$[1-9]/.test(menuAfter.total), 'menu total earned is saved (' + menuAfter.total + ')', menuAfter.total);
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(700);
    const reloaded = await page.evaluate(() => ({ mode: window.__scamDebug.app.mode, total: document.getElementById('statTotal').textContent, name: document.getElementById('nameInput').value }));
    check(reloaded.mode === 'menu' && reloaded.total === menuAfter.total && reloaded.name === 'Tester', 'profile survives a page reload', reloaded);
    await shot(page, '12-menu-after.png');

    /* ---------- 8. Mobile touch layout smoke test ---------- */
    // Close the desktop page first so software 3D rendering does not starve the mobile page.
    await context.close();
    section('Mobile touch controls');
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    await mctx.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('scamoffice.profile.v1', JSON.stringify({ name: 'Mobile', mute: true, totalEarned: 0, bestShift: 0 })); } catch (e) {} });
    const mp = await mctx.newPage();
    const merrors = [];
    mp.on('pageerror', (e) => { merrors.push(e.message); console.log('  [mobile pageerror] ' + e.message); });
    mp.on('console', (m) => { if (m.type() === 'error') { merrors.push(m.text()); console.log('  [mobile console.error] ' + m.text()); } });
    await mp.goto(BASE + '/?debug=1', { waitUntil: 'load', timeout: 30000 });
    await mp.waitForFunction(() => !!(window.__scamDebug && window.__scamDebug.app.mode === 'menu'), null, { timeout: 30000 });
    await mp.waitForTimeout(500);
    check(await mp.locator('#btnSolo').isVisible(), 'mobile: solo button is visible');
    await shot(mp, '13-mobile-menu.png');
    await fastClick(mp, '#btnSolo');
    await mp.waitForFunction(() => { const d = window.__scamDebug; return d && d.app.mode === 'playing' && d.engine(); }, null, { timeout: 20000 });
    await mp.waitForTimeout(800);
    const mob = await mp.evaluate(() => ({
      bodyTouch: document.body.classList.contains('touch'),
      zonesVisible: !document.getElementById('mobileZones').classList.contains('hidden'),
      interactVisible: !document.getElementById('btnInteract').classList.contains('hidden'),
      isTouch: window.__scamDebug.app.local ? true : false,
      canvasW: document.getElementById('game-canvas').width, canvasH: document.getElementById('game-canvas').height,
      scrollW: document.documentElement.scrollWidth, winW: window.innerWidth
    }));
    check(mob.bodyTouch && mob.zonesVisible && mob.interactVisible, 'mobile: touch joystick and use button show during a shift', mob);
    check(mob.scrollW <= mob.winW + 2, 'mobile: no horizontal page overflow (' + mob.scrollW + ' <= ' + mob.winW + ')');
    await shot(mp, '14-mobile-shift.png');
    check(merrors.length === 0, 'mobile: no page or console errors', merrors);
    await mctx.close();

    /* ---------- 9. Errors ---------- */
    section('Errors');
    check(errors.length === 0, 'no page errors or console errors during the whole run', errors);
    check(failedRequests.length === 0, 'no failed requests or HTTP errors', failedRequests);

  } catch (e) {
    failed++;
    console.error('\nTEST CRASHED: ' + (e && e.stack ? e.stack : e));
    try { await shot(page, '99-crash.png'); } catch (err) {}
    try {
      const dbg = await page.evaluate(() => ({ mode: window.__scamDebug && window.__scamDebug.app.mode, phase: window.__scamDebug && window.__scamDebug.engine() && window.__scamDebug.engine().phase, errs: window.__lastErrors, body: document.body.className }));
      console.log('  state at crash: ' + JSON.stringify(dbg));
    } catch (err) {}
  }

  console.log('\nBrowser test summary: ' + passed + ' passed, ' + failed + ' failed; page errors: ' + errors.length + '; failed requests: ' + failedRequests.length);
  await browser.close();
  process.exit(failed > 0 || errors.length > 0 || failedRequests.length > 0 ? 1 : 0);
})();
