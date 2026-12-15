/* Scam Office - two-browser co-op test (host + one guest).
 * Run: node tests/multiplayer.test.js [baseUrl]
 * Default baseUrl is http://127.0.0.1:4173. Both browsers use the public PeerJS service by default.
 * Set SCAM_MOCK_PEER=1 (or add --mock) to replace WebRTC with a BroadcastChannel transport that
 * implements the same Peer API. Use this in sandboxes where WebRTC cannot gather ICE candidates.
 * Set SCAM_LOCAL_BROKER=1 to start the bundled `peer` server on port 9000.
 */
'use strict';

const path = require('path');
const { chromium } = require('playwright');

const BASE = (process.argv[2] || process.env.SCAM_BASE || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const SHOTS = path.join(__dirname, '..', 'test-results');
const USE_LOCAL = process.env.SCAM_LOCAL_BROKER === '1';
const MOCK = process.env.SCAM_MOCK_PEER === '1' || process.argv.includes('--mock');

async function installMockPeer(page) {
  await page.evaluate(() => {
    // A small peer-to-peer transport built on BroadcastChannel. It speaks the same
    // Peer / DataConnection API as PeerJS, so net.js and main.js run unchanged.
    if (window.__mockPeerInstalled) { return; }
    window.__mockPeerInstalled = true;
    let seq = 0;
    window.__mockHandlers = window.__mockHandlers || [];
    window.__mockDeliver = (m) => { (window.__mockHandlers || []).slice().forEach((h) => h({ data: m })); };
    function send(m) { window.__mockPeerSend(m); }
    function Emitter() {}
    Emitter.prototype.on = function (ev, fn) { (this._ev = this._ev || {})[ev] = (this._ev[ev] || []).concat(fn); return this; };
    Emitter.prototype.emit = function (ev, data) { const list = (this._ev || {})[ev] || []; for (let i = 0; i < list.length; i++) { try { list[i](data); } catch (e) { console.error(e); } } };
    function FakeConn(peer, remoteId, connectionId, metadata) {
      Emitter.call(this);
      this.peer = remoteId; this.connectionId = connectionId; this.open = false; this.closed = false; this.metadata = metadata || {}; this._owner = peer;
    }
    FakeConn.prototype = Object.create(Emitter.prototype);
    FakeConn.prototype.send = function (data) { if (!this.closed) { send({ kind: 'data', from: this._owner.id, to: this.peer, connectionId: this.connectionId, payload: data }); } };
    FakeConn.prototype.close = function () {
      if (this.closed) { return; }
      this.closed = true; this.open = false;
      send({ kind: 'close', from: this._owner.id, to: this.peer, connectionId: this.connectionId });
      const self = this; setTimeout(() => { self.emit('close'); }, 0);
    };
    function FakePeer(id, opts) {
      Emitter.call(this);
      this.id = id || ('mock-' + Math.random().toString(36).slice(2, 10) + (++seq));
      this.open = false; this.destroyed = false; this.disconnected = false; this._conns = {};
      const self = this;
      this._handler = (ev) => {
        const m = ev.data;
        if (!m || m.to !== self.id || self.destroyed) { return; }
        if (m.kind === 'offer') {
          const conn = new FakeConn(self, m.from, m.connectionId, m.metadata);
          self._conns[m.connectionId] = conn;
          self.emit('connection', conn);
          conn.open = true;
          send({ kind: 'answer', from: self.id, to: m.from, connectionId: m.connectionId });
          setTimeout(() => { if (!conn.closed) { conn.emit('open'); } }, 0);
        } else if (m.kind === 'answer') {
          const c = self._conns[m.connectionId];
          if (c && !c.closed) { c.open = true; setTimeout(() => { if (!c.closed) { c.emit('open'); } }, 0); }
        } else if (m.kind === 'data') {
          const d = self._conns[m.connectionId];
          if (d && !d.closed) { d.emit('data', m.payload); }
        } else if (m.kind === 'close') {
          const cc = self._conns[m.connectionId];
          if (cc && !cc.closed) { cc.closed = true; cc.open = false; cc.emit('close'); }
        }
      };
      window.__mockHandlers.push(this._handler);
      setTimeout(() => { if (!self.destroyed) { self.open = true; self.emit('open', self.id); } }, 30);
    }
    FakePeer.prototype = Object.create(Emitter.prototype);
    FakePeer.prototype.connect = function (remoteId, opts) {
      opts = opts || {};
      const cid = 'dc_' + Math.random().toString(36).slice(2, 10);
      const conn = new FakeConn(this, remoteId, cid, opts.metadata);
      this._conns[cid] = conn;
      send({ kind: 'offer', from: this.id, to: remoteId, connectionId: cid, metadata: opts.metadata || {}, label: cid });
      return conn;
    };
    FakePeer.prototype.destroy = function () {
      if (this.destroyed) { return; }
      this.destroyed = true; this.open = false;
      const self = this;
      Object.keys(this._conns).forEach((cid) => { const c = self._conns[cid]; if (!c.closed) { c.close(); } });
      const idx = window.__mockHandlers.indexOf(this._handler);
      if (idx !== -1) { window.__mockHandlers.splice(idx, 1); }
    };
    window.Peer = FakePeer;
  });
}

let passed = 0, failed = 0;
function check(cond, name, extra) {
  if (cond) { passed++; console.log('  ok  ' + name); }
  else { failed++; console.error('FAIL  ' + name + (extra != null ? '  -> ' + JSON.stringify(extra) : '')); }
}
function section(name) { console.log('\n' + name); }
async function fastClick(page, selector) {
  const ok = await page.evaluate((sel) => { const n = document.querySelector(sel); if (!n) { return false; } n.click(); return true; }, selector);
  if (!ok) { throw new Error('fastClick: missing ' + selector); }
}
async function waitFor(page, fn, label, timeout) {
  try { await page.waitForFunction(fn, null, { timeout: timeout || 18000, polling: 60 }); }
  catch (e) { throw new Error('Timeout waiting for: ' + label); }
}
async function shot(page, name) { try { await page.screenshot({ path: path.join(SHOTS, name) }); } catch (e) {} }

(async function main() {
  console.log('Scam Office multiplayer test against ' + BASE + (MOCK ? ' (mock peer transport: no WebRTC)' : USE_LOCAL ? ' (local peer broker)' : ' (public PeerJS broker)'));
  let peerServer = null;
  let brokerScript = null;
  if (USE_LOCAL) {
    const peerMod = require('peer');
    const PeerServer = peerMod.PeerServer || peerMod;
    peerServer = PeerServer({ port: 9000, path: '/peerjs' });
    brokerScript = [{ name: 'Local test broker', opts: { host: '127.0.0.1', port: 9000, secure: false, path: '/peerjs', debug: 0 } }];
    await new Promise((r) => setTimeout(r, 700));
    console.log('Local peer broker started on port 9000');
  }

  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
  });
  const errors = [];
  const mockPages = [];
  let relayChain = Promise.resolve();
  async function makePage(name) {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 500 } });
    if (MOCK) {
      // Relay mock peer messages between pages through the test runner (works across contexts).
      await ctx.exposeBinding('__mockPeerSend', (source, msg) => {
        relayChain = relayChain.then(async () => {
          for (const p of mockPages) {
            if (p !== source.page) {
              try { await p.evaluate((m) => { if (window.__mockDeliver) { window.__mockDeliver(m); } }, msg); } catch (e) {}
            }
          }
        });
        return relayChain;
      });
    }
    await ctx.addInitScript((opts) => {
      try {
        localStorage.clear();
        localStorage.setItem('scamoffice.profile.v1', JSON.stringify({ name: opts.name, mute: true, totalEarned: 0, bestShift: 0 }));
      } catch (e) {}
      if (opts.brokers) { window.SCAM_BROKERS = opts.brokers; }
      window.__lastErrors = [];
    }, { name: name, brokers: brokerScript });
    const page = await ctx.newPage();
    if (MOCK) { mockPages.push(page); }
    page.on('pageerror', (e) => { errors.push(name + ' pageerror: ' + e.message); console.log('  [' + name + ' pageerror] ' + e.message); });
    page.on('console', (m) => { if (m.type() === 'error') { errors.push(name + ' console: ' + m.text()); console.log('  [' + name + ' console.error] ' + m.text()); } });
    await page.goto(BASE + '/?debug=1', { waitUntil: 'load', timeout: 30000 });
    await waitFor(page, () => !!(window.__scamDebug && window.__scamDebug.app && window.__scamDebug.app.mode === 'menu'), name + ' menu', 30000);
    if (MOCK) { await installMockPeer(page); }
    return { ctx, page };
  }

  let host, guest;
  try {
    host = await makePage('Host');
    guest = await makePage('Guest');
    section('Host a room');
    await host.page.fill('#nameInput', 'Hostess');
    await fastClick(host.page, '#btnHost');
    let hostLobby = true;
    try { await waitFor(host.page, () => window.__scamDebug.app.mode === 'lobby' && (window.__scamDebug.app.code || '').length === 5, 'host lobby', USE_LOCAL ? 20000 : 35000); }
    catch (e) { hostLobby = false; }
    if (!hostLobby) {
      const state = await host.page.evaluate(() => ({ mode: window.__scamDebug.app.mode, role: window.__scamDebug.net.role, msg: document.getElementById('menuMessage').textContent, broker: window.__scamDebug.net.broker, loading: !document.getElementById('menuLoading').classList.contains('hidden') }));
      console.log('  host lobby did not open: ' + JSON.stringify(state));
      throw new Error('Host could not open a room on ' + (USE_LOCAL ? 'the local peer broker' : 'the public PeerJS broker'));
    }
    const code = await host.page.evaluate(() => window.__scamDebug.app.code);
    const hostBroker = await host.page.evaluate(() => window.__scamDebug.net.broker);
    check(/^[A-Z]{5}$/.test(code), 'host gets a 5-letter room code (' + code + ')');
    console.log('        broker used: ' + hostBroker);
    check((await host.page.locator('#roomCode').innerText()) === code, 'lobby shows the room code');
    check((await host.page.locator('#lobbyCount').innerText()) === '1/6', 'lobby starts with 1 of 6 players');
    check(/HOSTING/.test(await host.page.locator('#lobbyRolePill').innerText()), 'host sees the hosting label');

    section('Join with a second browser');
    await guest.page.fill('#nameInput', 'Guesty');
    await guest.page.fill('#codeInput', code);
    await fastClick(guest.page, '#btnJoin');
    await waitFor(guest.page, () => { const d = window.__scamDebug; return d.app.mode === 'lobby' && d.net.role === 'client' && d.net.you; }, 'guest connected', USE_LOCAL ? 20000 : 30000);
    await waitFor(host.page, () => window.__scamDebug.app.lobbyRoster.length === 2, 'host sees 2 players', 10000);
    const lobby = {
      hostCount: await host.page.locator('#lobbyCount').innerText(), guestCount: await guest.page.locator('#lobbyCount').innerText(),
      hostList: await host.page.locator('#lobbyList').innerText(), guestList: await guest.page.locator('#lobbyList').innerText(),
      guestId: await guest.page.evaluate(() => window.__scamDebug.app.localId), guestRole: await guest.page.locator('#lobbyRolePill').innerText(),
      guestStartHidden: await guest.page.locator('#btnStartShift').isHidden(), hostStartVisible: await host.page.locator('#btnStartShift').isVisible()
    };
    check(lobby.guestId === 'p1' && lobby.hostCount === '2/6' && lobby.guestCount === '2/6', 'both lobbies show 2 players', lobby);
    check(lobby.hostList.indexOf('Hostess') !== -1 && lobby.hostList.indexOf('Guesty') !== -1 && lobby.guestList.indexOf('Hostess') !== -1, 'both rosters list Hostess and Guesty', lobby.hostList);
    check(/GUEST/.test(lobby.guestRole) && lobby.guestStartHidden && lobby.hostStartVisible, 'only the host can start the shift');
    await shot(host.page, '20-lobby-host.png');
    await shot(guest.page, '21-lobby-guest.png');

    section('Lobby chat');
    await guest.page.fill('#lobbyChatInput', 'hi from guest');
    await guest.page.press('#lobbyChatInput', 'Enter');
    await waitFor(host.page, () => document.getElementById('lobbyChatLog').textContent.indexOf('hi from guest') !== -1, 'host sees guest lobby chat', 8000);
    await host.page.fill('#lobbyChatInput', 'hello guest');
    await host.page.press('#lobbyChatInput', 'Enter');
    await waitFor(guest.page, () => document.getElementById('lobbyChatLog').textContent.indexOf('hello guest') !== -1, 'guest sees host lobby chat', 8000);
    const gchat = await guest.page.locator('#lobbyChatLog').innerText();
    check(/Guesty: hi from guest/.test(gchat) && /Hostess: hello guest/.test(gchat), 'lobby chat shows both messages');
    await shot(guest.page, '22-lobby-chat.png');

    section('Shift start on both browsers');
    await fastClick(host.page, '#btnStartShift');
    await waitFor(host.page, () => { const d = window.__scamDebug; return d.app.mode === 'playing' && d.engine() && d.engine().phase === 'active'; }, 'host starts playing', 12000);
    await waitFor(guest.page, () => { const d = window.__scamDebug; return d.app.mode === 'playing' && d.app.state && d.app.state.phase === 'active'; }, 'guest receives active shift', 15000);
    await guest.page.waitForTimeout(300);
    const gs = await guest.page.evaluate(() => {
      const d = window.__scamDebug, s = d.app.state;
      return { shift: s.shiftNumber, quota: s.quota, players: s.players.map((p) => p.name), localId: d.app.localId, money: s.money, hudShift: document.getElementById('hudShift').textContent, hudQuota: document.getElementById('hudQuota').textContent, hudPlayers: document.getElementById('hudPlayers').textContent, hostTab: s.players[0].name, call: s.you.call, seated: s.players[1].seated, engineOnClient: !!d.app.engine };
    });
    const hs = await host.page.evaluate(() => { const e = window.__scamDebug.engine(); return { shift: e.shiftNumber, quota: e.quota, players: e.players.map((p) => p.name), money: e.money }; });
    check(gs.shift === 1 && gs.hudShift === 'SHIFT 1' && hs.shift === 1, 'both browsers are on SHIFT 1', { guest: gs.hudShift, host: hs.shift });
    check(gs.quota === 2700 && hs.quota === 2700 && gs.hudQuota === '$2,700', 'two-player quota is $2,700 on both browsers', { guest: gs.quota, host: hs.quota });
    check(gs.players.join(',') === 'Hostess,Guesty' && hs.players.join(',') === 'Hostess,Guesty', 'both sides know the two players', gs.players);
    check(gs.localId === 'p1' && !gs.engineOnClient, 'guest has id p1 and no rules engine (host is authoritative)');
    check(gs.hudPlayers === '2 players', 'guest HUD says 2 players', gs.hudPlayers);
    await shot(guest.page, '23-guest-shift.png');

    section('Walking sync');
    const g0 = await guest.page.evaluate(() => { const a = window.__scamDebug.app; return { x: a.local.x, z: a.local.z }; });
    await guest.page.keyboard.down('s');
    let g1 = g0, walkMs = 0;
    for (let i = 0; i < 45; i++) {
      await guest.page.waitForTimeout(120); walkMs += 120;
      g1 = await guest.page.evaluate(() => { const a = window.__scamDebug.app; return { x: a.local.x, z: a.local.z }; });
      if (Math.hypot(g1.x - g0.x, g1.z - g0.z) > 0.35) { break; }
    }
    await guest.page.keyboard.up('s');
    const gd = Math.hypot(g1.x - g0.x, g1.z - g0.z);
    check(gd > 0.3, 'guest walks with S (' + gd.toFixed(2) + ' m in ' + walkMs + ' ms)', { from: g0, to: g1 });
    let synced = null;
    for (let i = 0; i < 40; i++) {
      await guest.page.waitForTimeout(150);
      synced = await guest.page.evaluate(() => { const d = window.__scamDebug; const a = d.app; const rp = a.remotePos && a.remotePos.p1; const rp0 = a.remotePos && a.remotePos.p0; return { local: { x: a.local.x, z: a.local.z }, hostRemote: d.net.role === 'client' && a.remotePos && Object.keys(a.remotePos).length ? null : null }; });
      synced = await host.page.evaluate(() => { const d = window.__scamDebug, a = d.app, e = d.engine(); const rp = a.remotePos.p1; return { p1: rp ? { x: rp.x, z: rp.z } : null, localId: a.localId, roster: e.players.map((p) => p.id) }; });
      synced.guestNow = await guest.page.evaluate(() => { const a = window.__scamDebug.app; return { x: a.local.x, z: a.local.z }; });
      if (synced.p1 && Math.hypot(synced.p1.x - synced.guestNow.x, synced.p1.z - synced.guestNow.z) < 0.35) { break; }
    }
    check(!!synced.p1 && !!synced.guestNow && Math.hypot(synced.p1.x - synced.guestNow.x, synced.p1.z - synced.guestNow.z) < 0.5, 'host sees guest walking at the guest position', synced);

    section('Host-authoritative call played by the guest');
    let paid = false, attempts = 0, lastCall = null;
    for (let attempt = 0; attempt < 5 && !paid; attempt++) {
      attempts++;
      // The host starts a call for the guest's player id, as if the guest grabbed a phone.
      await waitFor(guest.page, () => !window.__scamDebug.app.state.you.call, 'guest is free before next call', 8000);
      const started = await host.page.evaluate(() => { const d = window.__scamDebug, e = d.engine(); const p = e._player('p1'); if (!p) { return { ok: false, reason: 'no-p1' }; } if (p.seated) { e.standPlayer('p1'); } const res = e.answerNext('p1'); if (res.ok) { const raw = e._activeCall(p); if (raw) { raw.patience = 999; } } return { ok: res.ok, reason: res.reason || '' }; });
      if (!started.ok) { console.log('        host could not start guest call: ' + started.reason); continue; }
      await waitFor(guest.page, () => { const c = window.__scamDebug.app.state.you.call; return !!(c && c.phase === 'active'); }, 'guest sees call panel', 10000);
      await guest.page.waitForTimeout(250);
      const preMoney = await host.page.evaluate(() => window.__scamDebug.engine().money);
      // Guest clicks replies and the close button using the real buttons.
      for (let step = 0; step < 24; step++) {
        const c = await guest.page.evaluate(() => { const cc = window.__scamDebug.app.state.you.call; return cc ? { phase: cc.phase, closeReady: cc.closeReady, round: cc.round, trust: cc.trust, options: cc.options } : null; });
        if (!c || c.phase !== 'active') { break; }
        await guest.page.waitForTimeout(560); // client action lock is 520-700 ms
        const sig = c.round + '|' + c.trust + '|' + (c.closeReady ? 1 : 0);
        if (c.closeReady) {
          await fastClick(guest.page, '#btnCloseDeal');
        } else {
          let best = 0, bestScore = -1e9;
          for (let i = 0; i < c.options.length; i++) {
            const o = c.options[i];
            const score = (o.trust || 0) + (o.honest ? 50 : 0) + (o.tag === 'RISKY' ? 200 : 0);
            if (score > bestScore) { bestScore = score; best = i; }
          }
          await fastClick(guest.page, '#callOptions .opt-btn[data-index="' + best + '"]');
        }
        await guest.page.waitForFunction((before) => {
          const cc = window.__scamDebug.app.state.you.call;
          if (!cc || cc.phase !== 'active') { return true; }
          return (cc.round + '|' + cc.trust + '|' + (cc.closeReady ? 1 : 0)) !== before;
        }, sig, { timeout: 10000, polling: 60 });
      }
      await waitFor(guest.page, () => { const c = window.__scamDebug.app.state.you.call; return !!(c && c.phase === 'ended'); }, 'guest sees call end', 10000);
      const after = await guest.page.evaluate(() => { const c = window.__scamDebug.app.state.you.call; return { phase: c.phase, kind: c.outcome ? c.outcome.kind : '', amount: c.outcome ? c.outcome.amount : 0, resultText: c.resultText || '', caller: c.callerName || c.callerId || '' }; });
      const hostAfter = await host.page.evaluate(() => { const e = window.__scamDebug.engine(); return { money: e.money, deals: e.stats.deals, calls: e.stats.calls }; });
      lastCall = { caller: after.caller, kind: after.kind, amount: after.amount, money: hostAfter.money, preMoney: preMoney, resultText: after.resultText.slice(0, 50) };
      console.log('        call ' + attempts + ': ' + lastCall.caller + ' -> ' + lastCall.kind + ' $' + lastCall.amount + ' (host money ' + preMoney + ' -> ' + hostAfter.money + ')');
      if ((after.kind === 'deal' || after.kind === 'bossPass') && hostAfter.money > preMoney) {
        paid = true;
        check(after.resultText.length > 5, 'guest sees the call result text (' + after.resultText.slice(0, 36) + '...)');
        await shot(guest.page, '24-guest-call-ended.png');
      }
      await fastClick(guest.page, '#btnCallDone');
      await waitFor(guest.page, () => !window.__scamDebug.app.state.you.call, 'guest dismisses the call', 8000);
      await guest.page.waitForTimeout(300);
    }
    check(paid, 'guest played a call to a paying outcome through host-authoritative state', { attempts, lastCall });
    if (paid) {
      const hudMoney = await guest.page.locator('#hudMoney').innerText();
      const hostMoney = await host.page.evaluate(() => window.__scamDebug.engine().money);
      check(hudMoney === '$' + hostMoney.toLocaleString('en-US'), 'guest HUD money matches the host engine (' + hudMoney + ')', { hostMoney });
    }

    section('In-shift chat and host leaving');
    await guest.page.keyboard.press('t');
    await guest.page.waitForTimeout(250);
    const chatOpen = await guest.page.evaluate(() => window.__scamDebug.app.chatOpen);
    check(chatOpen, 'guest opens in-shift chat with T');
    await guest.page.fill('#chatInput', 'office is wild');
    await guest.page.press('#chatInput', 'Enter');
    await waitFor(host.page, () => document.getElementById('chatLog').textContent.indexOf('office is wild') !== -1, 'host sees guest in-shift chat', 8000);
    const hostChat = await host.page.locator('#chatLog').innerText();
    check(/Guesty: office is wild/.test(hostChat), 'host chat log shows guest name and message');
    await guest.page.keyboard.press('f');
    await guest.page.keyboard.press('q');
    await guest.page.waitForTimeout(500);

    await host.page.keyboard.press('h');
    await host.page.waitForTimeout(300);
    const leaveVisible = await host.page.evaluate(() => { const b = document.getElementById('btnLeaveGame'); return !!b && !b.classList.contains('hidden'); });
    check(leaveVisible, 'Leave game is shown in the host help panel');
    await fastClick(host.page, '#btnLeaveGame');
    await waitFor(guest.page, () => { const d = window.__scamDebug; return d.app.mode === 'menu' && !document.getElementById('menuOverlay').classList.contains('hidden'); }, 'guest returns to menu when host leaves', 12000);
    const kicked = await guest.page.evaluate(() => ({ mode: window.__scamDebug.app.mode, msg: document.getElementById('menuMessage').textContent, role: window.__scamDebug.net.role }));
    check(kicked.mode === 'menu' && kicked.role === null && kicked.msg.length > 2, 'guest is sent back to the menu with a message (' + kicked.msg + ')', kicked);
    await shot(guest.page, '25-guest-host-left.png');
    await host.page.waitForTimeout(300);
    const hostMenu = await host.page.evaluate(() => ({ mode: window.__scamDebug.app.mode, msg: document.getElementById('menuMessage').textContent }));
    check(hostMenu.mode === 'menu', 'host also returns to the menu', hostMenu);

    section('Errors');
    check(errors.length === 0, 'no page errors or console errors in either browser', errors);
  } catch (e) {
    failed++;
    console.error('\nTEST CRASHED: ' + (e && e.stack ? e.stack : e));
    try { if (host) { console.log('host state: ' + JSON.stringify(await host.page.evaluate(() => ({ mode: window.__scamDebug.app.mode, role: window.__scamDebug.net.role, errs: window.__lastErrors, msg: document.getElementById('menuMessage').textContent })))); } } catch (err) {}
    try { if (guest) { console.log('guest state: ' + JSON.stringify(await guest.page.evaluate(() => ({ mode: window.__scamDebug.app.mode, role: window.__scamDebug.net.role, errs: window.__lastErrors, msg: document.getElementById('menuMessage').textContent })))); } } catch (err) {}
  }

  console.log('\nMultiplayer test summary: ' + passed + ' passed, ' + failed + ' failed; page errors: ' + errors.length);
  await browser.close();
  if (peerServer && peerServer.close) { try { peerServer.close(); } catch (e) {} }
  process.exit(failed > 0 || errors.length > 0 ? 1 : 0);
})();
