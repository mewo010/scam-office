/* Scam Office - main app: menu, controls, calls, HUD, rooms and the game loop. */
(function () {
  'use strict';

  var D = window.GAME_DATA;
  var L = window.ScamLogic;
  var CONFIG = D.CONFIG;
  var PROFILE_KEY = 'scamoffice.profile.v1';
  var $ = function (id) { return document.getElementById(id); };
  var el = {};
  var world, audio, net, canvas;
  var body = document.body;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function nowSec() { return performance.now() / 1000; }
  function fmt$(n) { return '$' + Math.round(Number(n) || 0).toLocaleString('en-US'); }
  function fmtTime(sec) {
    var t = Math.max(0, Math.ceil(sec || 0));
    var m = Math.floor(t / 60), s = t % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function pick(arr, seed) { return arr[Math.abs(Math.floor(seed)) % arr.length]; }
  function shortAngle(a) { while (a > Math.PI) { a -= Math.PI * 2; } while (a < -Math.PI) { a += Math.PI * 2; } return a; }
  function mk(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (text != null) { n.textContent = text; }
    return n;
  }
  function cleanChat(raw) {
    return String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
  }
  function isTouchDevice() {
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) { return true; }
      if ('ontouchstart' in window && navigator.maxTouchPoints > 0 && window.matchMedia && !window.matchMedia('(pointer: fine)').matches) { return true; }
    } catch (e) {}
    return false;
  }
  var isTouch = isTouchDevice();

  function loadProfile() {
    var p = { name: '', mute: false, totalEarned: 0, bestShift: 0 };
    try {
      var raw = localStorage.getItem(PROFILE_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          p.name = typeof o.name === 'string' ? o.name.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 14) : '';
          p.mute = !!o.mute;
          p.totalEarned = Math.max(0, Number(o.totalEarned) || 0);
          p.bestShift = Math.max(0, Math.floor(Number(o.bestShift) || 0));
        }
      }
    } catch (e) {}
    if (!p.name) { p.name = pick(D.PLAYER_NAMES, Math.random() * 9973); }
    return p;
  }
  var profile = loadProfile();
  function saveProfile() { try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch (e) {} }

  var app = {
    mode: 'menu',
    netMode: null,
    engine: null,
    state: null,
    localId: 'p0',
    code: null,
    lobbyRoster: [],
    local: { x: 0, z: 3.0, yaw: 0, pitch: 0, vx: 0, vz: 0, bobPhase: 0, stepTimer: 0.25, seated: false, desk: null, boost: 0, moving: false, running: false, speedMul: 1 },
    camPos: { x: 0, y: 1.62, z: 3.0 },
    keys: Object.create(null),
    joy: { f: 0, s: 0, active: false },
    joyId: null, joyBaseX: 0, joyBaseY: 0, lookId: null, lookX: 0, lookY: 0,
    typing: {},
    remotePos: {},
    chatMessages: [],
    helpOpen: false,
    chatOpen: false,
    roomShift: 1,
    shiftToken: 0,
    recordedShift: -1,
    resultShown: true,
    lastPhase: null,
    lastShiftNumber: 0,
    focus: null,
    focusKey: '',
    shakeUntil: 0,
    shakeDur: 0.5,
    shakeAmp: 0,
    pointerLocked: false,
    dragging: false,
    dragMoved: 0,
    dragX: 0, dragY: 0,
    lastFrame: 0,
    ui: {
      callId: null, callSig: '', callTrust: null, callOutcomeDone: false, actionLock: 0,
      chaosId: null, flashSeq: 0, flashAt: 0, flashData: null, startBannerUntil: 0, toastUntil: 0,
      shoutIdx: -1, lastTypingPing: 0, resultsStage: 'review', resultsSig: '', lastMoveSent: 0, resultsReadySig: '',
      lobbyTypingPing: 0
    }
  };
  app.localId = 'p0';

  /* ============================================================
   *  Small UI helpers
   * ============================================================ */

  function updateProfileUI() {
    el.statBest.textContent = profile.bestShift > 0 ? ('SHIFT ' + profile.bestShift) : '-';
    el.statTotal.textContent = fmt$(profile.totalEarned);
    var label = profile.mute ? 'Sound: OFF' : 'Sound: ON';
    if (el.btnMute) { el.btnMute.textContent = label; }
    if (el.menuMute) { el.menuMute.textContent = label; }
  }
  function toggleMute() {
    profile.mute = !profile.mute;
    saveProfile();
    if (audio) { audio.ensure(); audio.setMuted(profile.mute); if (!profile.mute) { audio.click(); } }
    updateProfileUI();
  }
  function setLoading(on, text) {
    el.menuLoading.classList.toggle('hidden', !on);
    if (text) { el.menuLoadingText.textContent = text; }
    el.btnSolo.disabled = !!on;
    el.btnHost.disabled = !!on;
    el.btnJoin.disabled = !!on;
  }
  function showMenuMessage(text) {
    if (!text) { el.menuMessage.classList.add('hidden'); el.menuMessage.textContent = ''; return; }
    el.menuMessage.textContent = text;
    el.menuMessage.classList.remove('hidden');
  }
  function readMenuName() {
    var n = window.ScamNet.cleanName(el.nameInput.value || profile.name);
    el.nameInput.value = n;
    profile.name = n; saveProfile();
    return n;
  }
  function toast(text, ms) {
    if (!text) { return; }
    el.toast.textContent = text;
    el.toast.classList.remove('hidden');
    app.ui.toastUntil = nowSec() + (ms || 2400) / 1000;
  }
  function showStartBanner(title, text, seconds) {
    el.startTitle.textContent = title;
    el.startText.textContent = text;
    el.startBanner.classList.remove('hidden');
    app.ui.startBannerUntil = nowSec() + (seconds || 3.6);
  }
  function setOverlay(which) {
    el.menuOverlay.classList.toggle('hidden', which !== 'menu');
    el.lobbyOverlay.classList.toggle('hidden', which !== 'lobby');
    el.resultsOverlay.classList.toggle('hidden', which !== 'results');
  }
  function setMobileVisible(v) {
    var on = !!v && isTouch && app.mode === 'playing';
    el.mobileZones.classList.toggle('hidden', !on);
    el.btnInteract.classList.toggle('hidden', !on);
    if (!on) { resetJoy(); app.lookId = null; el.mobileReplies.classList.add('hidden'); }
  }
  function clearKeys() {
    app.keys = Object.create(null);
  }
  function resetJoy() {
    app.joy.f = 0; app.joy.s = 0; app.joy.active = false;
    if (app.joyId != null) {
      app.joyId = null;
      if (el.joyBase) { el.joyBase.style.display = 'none'; }
      if (el.joyKnob) { el.joyKnob.style.transform = 'translate(0px, 0px)'; }
    }
  }

  function requestPointerLock() {
    if (isTouch || app.mode !== 'playing' || app.helpOpen || app.chatOpen) { return; }
    var call = app.state && app.state.you ? app.state.you.call : null;
    if (call) { return; }
    try {
      var p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') { p.catch(function () {}); }
    } catch (e) {}
  }
  function exitPointerLock() {
    try { if (document.pointerLockElement) { document.exitPointerLock(); } } catch (e) {}
  }

  /* ============================================================
   *  FX
   * ============================================================ */

  function spawnCashFloat(text, opts) {
    opts = opts || {};
    var n = mk('div', 'cash-float', text);
    var vw = window.innerWidth, vh = window.innerHeight;
    n.style.left = ((opts.x != null ? opts.x : 0.5) * vw + (Math.random() - 0.5) * 90) + 'px';
    n.style.top = ((opts.y != null ? opts.y : 0.42) * vh) + 'px';
    if (opts.bad) { n.style.color = '#ff7a6b'; n.style.textShadow = '0 3px 0 #5b1810, 0 10px 24px rgba(0,0,0,0.55)'; }
    if (opts.good) { n.style.color = '#7be6dc'; n.style.textShadow = '0 3px 0 #0d5f5a, 0 10px 24px rgba(0,0,0,0.55)'; }
    el.fx.appendChild(n);
    setTimeout(function () { if (n.parentNode) { n.parentNode.removeChild(n); } }, 1900);
  }
  function spawnEmote(symbol, x, y) {
    var n = mk('div', 'float-emoji', symbol);
    n.style.left = (window.innerWidth * (x == null ? 0.5 : x) + (Math.random() - 0.5) * 100) + 'px';
    n.style.top = (window.innerHeight * (y == null ? 0.4 : y)) + 'px';
    n.style.animationName = 'floatEmoji';
    el.fx.appendChild(n);
    setTimeout(function () { if (n.parentNode) { n.parentNode.removeChild(n); } }, 1600);
  }
  function triggerConfetti(count) {
    var colors = ['#ffd166', '#ff6b4a', '#35d6c8', '#a78bfa', '#7be6dc', '#fff3d0', '#ff9f43'];
    for (var i = 0; i < count; i++) {
      var c = mk('div', 'confetti');
      c.style.left = (Math.random() * 100) + 'vw';
      c.style.background = colors[i % colors.length];
      c.style.width = (6 + Math.random() * 7) + 'px';
      c.style.height = (10 + Math.random() * 12) + 'px';
      c.style.animationDuration = (2.0 + Math.random() * 1.8) + 's';
      c.style.animationDelay = (Math.random() * 0.45) + 's';
      el.fx.appendChild(c);
      (function (node) { setTimeout(function () { if (node.parentNode) { node.parentNode.removeChild(node); } }, 4600); })(c);
    }
  }
  function flashAlarmUI() {
    el.alarmFlash.classList.remove('on');
    void el.alarmFlash.offsetWidth;
    el.alarmFlash.classList.add('on');
  }
  function triggerShake(dur, amp) {
    app.shakeDur = dur || 0.5;
    app.shakeAmp = amp || 0.05;
    app.shakeUntil = nowSec() + app.shakeDur;
  }

  /* ============================================================
   *  Menu, lobby, room entry
   * ============================================================ */

  function showMenu(message) {
    app.mode = 'menu';
    app.engine = null; app.state = null; app.remotePos = {}; app.typing = {}; app.lobbyRoster = [];
    app.resultShown = true; app.lastPhase = null; app.lastShiftNumber = 0; app.focus = null;
    app.helpOpen = false; app.chatOpen = false;
    if (app.netMode) { app.netMode = null; }
    exitPointerLock(); clearKeys(); resetJoy();
    setOverlay('menu');
    el.hud.classList.add('hidden');
    el.callUI.classList.add('hidden');
    el.helpOverlay.classList.add('hidden');
    el.startBanner.classList.add('hidden');
    el.chaosBanner.classList.add('hidden');
    el.chatPanel.classList.remove('open');
    el.mobileReplies.classList.add('hidden');
    body.classList.remove('playing', 'in-call');
    setMobileVisible(false);
    hideCallUI();
    showMenuMessage(message || '');
    setLoading(false);
    updateProfileUI();
  }
  function enterLobbyUI() {
    app.mode = 'lobby';
    app.resultShown = true; app.lastPhase = 'lobby'; app.lastShiftNumber = 0;
    exitPointerLock(); clearKeys(); resetJoy(); closeChat(false);
    setOverlay('lobby');
    el.hud.classList.add('hidden');
    el.callUI.classList.add('hidden');
    el.helpOverlay.classList.add('hidden');
    el.startBanner.classList.add('hidden');
    el.chaosBanner.classList.add('hidden');
    el.mobileReplies.classList.add('hidden');
    body.classList.remove('playing', 'in-call');
    setMobileVisible(false);
    renderLobby();
    renderChatLogs();
  }

  function startSolo() {
    if (!audio) { return; }
    audio.ensure();
    var name = readMenuName();
    net.leave(true);
    app.netMode = 'solo';
    app.code = null;
    app.localId = 'p0';
    app.roomShift = 1;
    app.chatMessages = [];
    app.typing = {};
    app.recordedShift = -1;
    createHostEngine(1, [{ id: 'p0', name: name, slot: 0, isHost: true }]);
  }

  function startHost() {
    audio.ensure();
    var name = readMenuName();
    showMenuMessage('');
    setLoading(true, 'Opening a room...');
    exitPointerLock();
    net.host(name).then(function (res) {
      if (!res) { return; }
      setLoading(false);
      app.netMode = 'host';
      app.code = res.code;
      app.localId = 'p0';
      app.roomShift = 1;
      app.chatMessages = [];
      app.typing = {};
      app.recordedShift = -1;
      app.lobbyRoster = net.roster.slice();
      addSystemChat('Room ' + res.code + ' is open. Waiting for friends.');
      enterLobbyUI();
    }).catch(function (err) {
      setLoading(false);
      app.netMode = null;
      showMenuMessage((err && err.message) || 'Could not open a room. Check your internet and try again.');
    });
  }

  function startJoin() {
    audio.ensure();
    var name = readMenuName();
    var code = window.ScamNet.cleanCode(el.codeInput.value);
    el.codeInput.value = code;
    if (code.length !== 5) {
      showMenuMessage('Type the 5-letter room code from the host.');
      el.codeInput.focus();
      return;
    }
    showMenuMessage('');
    setLoading(true, 'Looking for room ' + code + '...');
    exitPointerLock();
    net.join(code, name).then(function (res) {
      if (!res) { return; }
      setLoading(false);
      app.netMode = 'client';
      app.code = res.code;
      app.localId = res.you;
      app.roomShift = 1;
      app.chatMessages = [];
      app.typing = {};
      app.recordedShift = -1;
      app.lobbyRoster = net.roster.slice();
      addSystemChat('You joined room ' + res.code + '. Say hi!');
      enterLobbyUI();
    }).catch(function (err) {
      setLoading(false);
      app.netMode = null;
      showMenuMessage((err && err.message) || 'Could not find that room. Check the code and try again.');
    });
  }

  function renderLobby() {
    var roster = app.lobbyRoster || [];
    var me = app.localId;
    var isHost = app.netMode === 'host';
    el.roomCode.textContent = app.code || '-----';
    el.lobbyRolePill.textContent = isHost ? 'YOU ARE HOSTING' : 'YOU ARE A GUEST';
    el.lobbyCount.textContent = roster.length + '/6';
    el.lobbyBroker.textContent = (net && net.broker) || 'PeerJS cloud';
    el.lobbyList.textContent = '';
    var hostName = '';
    for (var i = 0; i < roster.length; i++) {
      var pl = roster[i];
      if (pl.isHost) { hostName = pl.name; }
      var li = mk('li');
      var dot = mk('span', 'dot');
      dot.style.background = D.PLAYER_COLORS[(pl.slot == null ? i : pl.slot) % 6];
      li.appendChild(dot);
      li.appendChild(mk('span', 'lobby-name', pl.name));
      if (pl.isHost) { li.appendChild(mk('span', 'mini-tag', 'HOST')); }
      if (pl.id === me) { li.appendChild(mk('span', 'mini-tag you', 'YOU')); }
      el.lobbyList.appendChild(li);
    }
    if (isHost) {
      el.btnStartShift.classList.remove('hidden');
      el.btnStartShift.disabled = false;
      el.btnStartShift.textContent = 'Start Shift (' + roster.length + ' player' + (roster.length === 1 ? '' : 's') + ')';
      el.lobbyWait.classList.add('hidden');
      el.lobbyReadyHint.textContent = roster.length === 1 ? 'You can start solo, or wait for friends.' : 'Everyone ready? Start the shift!';
    } else {
      el.btnStartShift.classList.add('hidden');
      el.lobbyWait.classList.remove('hidden');
      el.lobbyWait.textContent = 'Waiting for ' + (hostName || 'the host') + ' to start...';
      el.lobbyReadyHint.textContent = 'You are connected. The host starts the shift for everyone.';
    }
    el.lobbyTyping.textContent = '';
  }

  function addSystemChat(text) {
    app.chatMessages.push({ sys: true, text: text });
    if (app.chatMessages.length > 60) { app.chatMessages.shift(); }
    renderChatLogs();
  }

  function copyRoomCode() {
    var code = app.code || '';
    if (!code) { return; }
    function done() { toast('Room code copied: ' + code); el.btnCopyCode.textContent = 'Copied!'; setTimeout(function () { el.btnCopyCode.textContent = 'Copy code'; }, 1500); }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = code; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) { done(); } else { toast('Room code: ' + code + '. Select it and copy by hand.'); }
      } catch (e) { toast('Room code: ' + code + '. Select it and copy by hand.'); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done).catch(fallback);
    } else { fallback(); }
  }

  function createHostEngine(shiftNumber, rosterPlayers) {
    var players = rosterPlayers.map(function (p, i) {
      return { id: p.id, name: p.name, slot: p.slot == null ? i : p.slot, isHost: !!p.isHost };
    });
    app.engine = new L.ShiftEngine({
      players: players,
      shiftNumber: shiftNumber,
      seed: ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0
    });
    app.roomShift = shiftNumber;
    app.remotePos = {};
    app.typing = {};
    app.lastPhase = 'lobby';
    app.lastShiftNumber = 0;
    app.resultShown = true;
    initRemoteSpawn(app.engine);
    if (app.netMode === 'host' && net.isOnline()) {
      net.joinOpen = false;
    }
  }

  function spawnForHomeSlot(homeSlot) {
    var desk = world.desks[clamp(homeSlot == null ? 0 : homeSlot, 0, 5)];
    return { x: desk.x, z: desk.z + 2.85, yaw: 0 };
  }
  function initRemoteSpawn(engine) {
    for (var i = 0; i < engine.players.length; i++) {
      var p = engine.players[i];
      if (p.id === app.localId) { continue; }
      if (!app.remotePos[p.id]) {
        var sp = spawnForHomeSlot(p.homeSlot);
        app.remotePos[p.id] = { x: sp.x, z: sp.z, yaw: 0, moving: false, speed: 1 };
      }
    }
  }

  function hostStartShift() {
    if (app.netMode !== 'host' || app.mode !== 'lobby') { return; }
    audio.ensure(); audio.click();
    createHostEngine(app.roomShift || 1, net.roster.slice());
  }

  function leaveRoomClick() {
    if (app.mode !== 'lobby') { return; }
    audio.click();
    var wasHost = app.netMode === 'host';
    net.leave(false);
    app.netMode = null; app.code = null; app.lobbyRoster = []; app.chatMessages = []; app.typing = {};
    showMenu(wasHost ? 'You closed the room.' : 'You left the room.');
  }

  /* ============================================================
   *  Net glue (host and client)
   * ============================================================ */

  function nameForPlayer(id) {
    if (app.engine) {
      var p = app.engine._player(id);
      if (p) { return p.name; }
    }
    if (net && net.roster) {
      for (var i = 0; i < net.roster.length; i++) { if (net.roster[i].id === id) { return net.roster[i].name; } }
    }
    return 'Player';
  }

  function reasonText(reason) {
    switch (reason) {
      case 'occupied': return 'Someone is already sitting at that desk.';
      case 'on-call': return 'Finish this call first.';
      case 'not-ringing': return 'That phone stopped ringing.';
      case 'stand-up-first': return 'Stand up from your desk first.';
      case 'trust-too-low': return 'Trust is not high enough yet. Keep talking.';
      case 'busy-on-call': return 'Finish or hang up your call first.';
      case 'busy-seated': return 'Stand up from your desk first.';
      case 'no-active-call': return 'That call already ended.';
      case 'bad-option': return 'That reply is not available.';
      case 'not-active': return 'The shift is not running.';
      default: return 'You cannot do that right now.';
    }
  }
  function hostReject(playerId, reason) {
    var text = reasonText(reason);
    if (playerId === app.localId) { toast(text, 1900); }
    else if (app.netMode === 'host') { net.sendTo(playerId, { type: 'toast', text: text }); }
  }

  function relayChat(playerId, rawText) {
    var text = cleanChat(rawText);
    if (!text) { return; }
    var name = nameForPlayer(playerId);
    var msg = { type: 'chat', id: playerId, name: name, text: text };
    if (app.netMode === 'host' && net.isOnline()) { net.broadcast(msg); }
    if (playerId !== app.localId && app.mode === 'playing') {
      world.showBubble(playerId, text, 'chat', nowSec(), 5.2);
    }
    deliverChat(playerId, name, text);
  }
  function deliverChat(fromId, name, text) {
    var safe = cleanChat(text);
    if (!safe) { return; }
    app.chatMessages.push({ id: fromId, name: String(name || 'Player').replace(/[<>\u0000-\u001f]/g, '').slice(0, 16), text: safe });
    if (app.chatMessages.length > 60) { app.chatMessages.shift(); }
    renderChatLogs();
    if (app.mode === 'playing' && !app.chatOpen && fromId !== app.localId) {
      el.chatUnread.textContent = 'NEW';
    }
    if (app.mode === 'playing' && app.chatOpen) { el.chatUnread.textContent = ''; }
  }
  function relayTyping(playerId, on) {
    var name = nameForPlayer(playerId);
    var msg = { type: 'typing', id: playerId, name: name, on: !!on };
    if (app.netMode === 'host' && net.isOnline()) { net.broadcast(msg); }
    if (playerId !== app.localId) {
      if (on) { app.typing[playerId] = { name: name, until: nowSec() + 2.9 }; }
      else { delete app.typing[playerId]; }
    }
  }
  function relayShout(playerId, rawText) {
    var text = String(rawText || '');
    if (D.QUICK_SHOUTS.indexOf(text) === -1) { text = D.QUICK_SHOUTS[0]; }
    var msg = { type: 'shout', id: playerId, name: nameForPlayer(playerId), text: text };
    if (app.netMode === 'host' && net.isOnline()) { net.broadcast(msg); }
    if (playerId !== app.localId && app.mode === 'playing') {
      world.showBubble(playerId, text, 'shout', nowSec(), 3.2);
    }
  }
  function relayWave(playerId) {
    var msg = { type: 'wave', id: playerId };
    if (app.netMode === 'host' && net.isOnline()) { net.broadcast(msg); }
    if (playerId !== app.localId && app.mode === 'playing') { world.showWave(playerId, nowSec()); }
  }

  function handleHostMessage(playerId, msg) {
    if (!msg || typeof msg !== 'object') { return; }
    var engine = app.engine;
    var res;
    if (msg.type === 'move') {
      var x = Number(msg.x), z = Number(msg.z), yaw = Number(msg.yaw);
      if (isFinite(x) && isFinite(z) && isFinite(yaw)) {
        app.remotePos[playerId] = {
          x: clamp(x, -10.4, 10.4), z: clamp(z, -8.4, 8.0), yaw: yaw,
          moving: !!msg.moving, speed: clamp(Number(msg.speed) || 1, 0.8, 1.8)
        };
      }
      return;
    }
    if (msg.type === 'chat') { relayChat(playerId, msg.text); return; }
    if (msg.type === 'typing') { relayTyping(playerId, !!msg.on); return; }
    if (msg.type === 'shout') { relayShout(playerId, msg.text); return; }
    if (msg.type === 'wave') { relayWave(playerId); return; }
    if (msg.type === 'requestNext') {
      if (engine && engine.phase === 'results') {
        engine.setReady(playerId, true);
        broadcastStateNow();
      }
      return;
    }
    if (msg.type === 'requestLobby') {
      if (app.mode === 'results' && app.netMode === 'host') { hostBackToLobby(); }
      return;
    }
    if (msg.type === 'leave') { return; }
    if (!engine || engine.phase !== 'active') {
      if (msg.type === 'answerDesk' || msg.type === 'answerNext' || msg.type === 'sitDesk' || msg.type === 'resolveChaos' || msg.type === 'choose' || msg.type === 'closeDeal' || msg.type === 'hangUp' || msg.type === 'dismissCall' || msg.type === 'stand') {
        hostReject(playerId, 'not-active');
      }
      return;
    }
    switch (msg.type) {
      case 'answerDesk':
        res = engine.answerDesk(playerId, msg.desk | 0);
        if (!res.ok) { hostReject(playerId, res.reason); }
        break;
      case 'sitDesk':
        res = engine.sitDesk(playerId, msg.desk | 0);
        if (!res.ok) { hostReject(playerId, res.reason); }
        break;
      case 'answerNext':
        res = engine.answerNext(playerId);
        if (!res.ok) { hostReject(playerId, res.reason); }
        break;
      case 'choose':
        res = engine.choose(playerId, msg.index | 0);
        if (!res.ok) { hostReject(playerId, res.reason); }
        break;
      case 'closeDeal':
        res = engine.closeDeal(playerId);
        if (!res.ok) { hostReject(playerId, res.reason); }
        break;
      case 'hangUp':
        res = engine.hangUp(playerId);
        if (!res.ok) { hostReject(playerId, res.reason); }
        break;
      case 'dismissCall':
        res = engine.dismissCall(playerId);
        if (!res.ok) { hostReject(playerId, res.reason); }
        break;
      case 'stand':
        res = engine.standPlayer(playerId);
        if (!res.ok) { hostReject(playerId, res.reason); }
        break;
      case 'resolveChaos':
        if (!engine.chaos || !msg.chaosId || engine.chaos.id !== msg.chaosId) { hostReject(playerId, 'no-chaos'); break; }
        res = engine.resolveChaos(playerId);
        if (!res.ok) { hostReject(playerId, res.reason); }
        break;
      default: break;
    }
  }

  function bindNet() {
    net.on('roster', function (data) {
      app.lobbyRoster = (data && data.roster ? data.roster : net.roster).slice();
      if (app.mode === 'lobby') { renderLobby(); }
    });
    net.on('peerJoined', function (data) {
      audio.click();
      addSystemChat((data.name || 'A friend') + ' joined the office.');
    });
    net.on('peerLeft', function (data) {
      delete app.typing[data.id];
      delete app.remotePos[data.id];
      addSystemChat((data.name || 'A player') + ' left the office.');
      if (app.engine) {
        app.engine.removePlayer(data.id);
      }
      if (app.mode === 'lobby') { renderLobby(); }
      if (app.mode === 'results' && app.state) {
        // Engine roster changed. Refresh the ready hint on the next broadcast.
        broadcastStateNow();
      }
    });
    net.on('message', function (data) {
      if (app.netMode !== 'host') { return; }
      handleHostMessage(data.id, data.msg);
    });
    net.on('state', function (payload) {
      if (app.netMode !== 'client' || !payload || !payload.state) { return; }
      var positions = payload.positions || {};
      for (var id in positions) {
        if (id === app.localId) { continue; }
        var p = positions[id];
        if (p && isFinite(p.x) && isFinite(p.z)) {
          app.remotePos[id] = { x: Number(p.x), z: Number(p.z), yaw: Number(p.yaw) || 0, moving: !!p.moving, speed: Number(p.speed) || 1 };
        }
      }
      processViewState(payload.state, nowSec(), true);
    });
    net.on('chat', function (msg) {
      if (!msg || typeof msg.text !== 'string') { return; }
      if (msg.id !== app.localId && app.mode === 'playing') { world.showBubble(msg.id, msg.text, 'chat', nowSec(), 5.2); }
      deliverChat(msg.id, msg.name, msg.text);
    });
    net.on('typing', function (msg) {
      if (!msg || msg.id === app.localId) { return; }
      if (msg.on) { app.typing[msg.id] = { name: String(msg.name || 'Player').slice(0, 16), until: nowSec() + 2.9 }; }
      else { delete app.typing[msg.id]; }
    });
    net.on('shout', function (msg) {
      if (!msg || msg.id === app.localId) { return; }
      if (app.mode === 'playing') { world.showBubble(msg.id, msg.text, 'shout', nowSec(), 3.2); }
    });
    net.on('wave', function (msg) {
      if (!msg || msg.id === app.localId) { return; }
      if (app.mode === 'playing') { world.showWave(msg.id, nowSec()); }
    });
    net.on('toast', function (data) { toast(data && data.text, 2400); });
    net.on('lobby', function () { clientEnterLobby(); });
    net.on('hostLeft', function (data) { handleHostLeft((data && data.reason) || 'The host closed the room.'); });
    net.on('denied', function (data) { handleHostLeft((data && data.reason) || 'The host did not let you in.'); });
    net.on('error', function (data) { if (data && data.text) { toast(data.text, 3200); } });
  }

  function handleHostLeft(reason) {
    if (app.netMode !== 'client') { return; }
    var msg = reason || 'The host closed the room.';
    net.leave(true);
    app.netMode = null; app.code = null; app.lobbyRoster = []; app.chatMessages = []; app.typing = {};
    showMenu(msg);
  }
  function clientEnterLobby() {
    if (app.netMode !== 'client') { return; }
    closeChat(false);
    hideCallUI();
    app.engine = null; app.state = null; app.remotePos = {}; app.typing = {};
    app.roomShift = 1; app.resultShown = true; app.lastPhase = 'lobby'; app.lastShiftNumber = 0;
    app.lobbyRoster = net.roster.slice();
    enterLobbyUI();
  }
  function leaveCurrentGame() {
    if (app.netMode === 'solo') { audio.click(); showMenu(''); return; }
    if (app.netMode === 'host') {
      audio.click(); net.leave(false);
      app.netMode = null; app.code = null; app.lobbyRoster = []; app.chatMessages = []; app.typing = {};
      showMenu('You closed the room.');
    } else if (app.netMode === 'client') {
      audio.click(); net.leave(false);
      app.netMode = null; app.code = null; app.lobbyRoster = []; app.chatMessages = []; app.typing = {};
      showMenu('You left the room.');
    }
  }

  /* ============================================================
   *  State processing: shifts, calls, chaos, results
   * ============================================================ */

  function getSelf(st) {
    if (!st || !st.players) { return null; }
    for (var i = 0; i < st.players.length; i++) { if (st.players[i].id === app.localId) { return st.players[i]; } }
    return null;
  }

  function processViewState(st, now, fromNet) {
    if (!st) { return; }
    app.state = st;
    if (st.phase === 'active') {
      if (app.lastPhase !== 'active' || app.lastShiftNumber !== st.shiftNumber) {
        beginShift(st, now, fromNet);
      }
      if (app.mode === 'playing') {
        syncLocalSeat(st);
        updateHUD(st);
        renderCallUI(st, now);
        handleChaosDiff(st, now);
      }
    } else if (st.phase === 'results') {
      if (!app.resultShown) { showResults(st, now); }
      else { refreshResultsState(st); }
      syncLocalSeat(st);
    }
    app.lastPhase = st.phase;
    app.lastShiftNumber = st.shiftNumber;
  }

  function beginShift(st, now, fromNet) {
    app.resultShown = false;
    app.lastPhase = 'active';
    app.lastShiftNumber = st.shiftNumber;
    app.mode = 'playing';
    app.shiftToken++;
    app.focus = null; app.focusKey = '';
    app.helpOpen = false;
    exitPointerLock();
    clearKeys(); resetJoy(); closeChat(false);
    hideCallUI();
    app.ui.callId = null; app.ui.callSig = ''; app.ui.callTrust = null; app.ui.callOutcomeDone = false; app.ui.actionLock = 0;
    app.ui.chaosId = st.chaos ? st.chaos.id : null;
    app.ui.flashSeq = st.chaosFlash ? st.chaosFlash.seq : 0;
    app.ui.flashAt = 0; app.ui.flashData = null;
    app.ui.resultsStage = 'review'; app.ui.resultsSig = ''; app.ui.resultsReadySig = '';
    app.ui.shoutIdx = -1; app.ui.lastMoveSent = 0;
    setOverlay(null);
    el.helpOverlay.classList.add('hidden');
    el.hud.classList.remove('hidden');
    el.startBanner.classList.add('hidden');
    el.chaosBanner.classList.add('hidden');
    el.toast.classList.add('hidden');
    if (el.chatLog && el.lobbyChatLog) { renderChatLogs(); }
    body.classList.add('playing');
    body.classList.remove('in-call');
    setMobileVisible(true);

    var self = getSelf(st);
    var home = self ? self.homeSlot : 0;
    var sp = spawnForHomeSlot(home);
    app.local.x = sp.x; app.local.z = sp.z; app.local.yaw = 0; app.local.pitch = 0;
    app.local.vx = 0; app.local.vz = 0; app.local.moving = false; app.local.running = false;
    app.local.seated = false; app.local.desk = null; app.local.boost = 0;
    app.local.bobPhase = 0; app.local.stepTimer = 0.25; app.local.speedMul = 1;
    app.camPos.x = sp.x; app.camPos.y = 1.62; app.camPos.z = sp.z;
    if (world && world.camera) { world.camera.fov = 72; world.camera.updateProjectionMatrix(); }

    // Keep remote positions for current players, remove stale ones.
    var keep = {};
    for (var i = 0; i < st.players.length; i++) {
      var p = st.players[i];
      if (p.id === app.localId) { continue; }
      keep[p.id] = true;
      if (!app.remotePos[p.id]) {
        var rsp = spawnForHomeSlot(p.homeSlot);
        app.remotePos[p.id] = { x: rsp.x, z: rsp.z, yaw: 0, moving: false, speed: 1 };
      }
    }
    for (var id in app.remotePos) { if (!keep[id]) { delete app.remotePos[id]; } }

    var n = st.players.length;
    var sub = 'Team quota: ' + fmt$(st.quota) + ' - ' + n + ' player' + (n === 1 ? '' : 's') + ' - Grab the phones!';
    showStartBanner('SHIFT ' + st.shiftNumber, sub, 3.7);
    if (audio && audio.ctx) { audio.trustUp(); }
    updateHUD(st);
  }

  function syncLocalSeat(st) {
    var self = getSelf(st);
    if (!self) { return; }
    var seated = !!(self.seated && self.desk != null);
    if (seated !== app.local.seated) {
      if (seated) {
        app.local.seated = true; app.local.desk = self.desk;
        app.local.vx = 0; app.local.vz = 0; app.local.moving = false;
      } else {
        var d = app.local.desk != null ? app.local.desk : self.desk;
        app.local.seated = false;
        if (d != null && world.desks[d]) {
          app.local.x = world.desks[d].stand.x;
          app.local.z = world.desks[d].stand.z;
        }
        app.local.yaw = Math.PI; app.local.pitch = 0;
        app.local.vx = 0; app.local.vz = 0; app.local.moving = false;
        app.local.desk = null;
        resetJoy();
      }
    }
    app.local.seated = seated;
    app.local.desk = seated ? self.desk : null;
    app.local.boost = Number(self.boost) || 0;
  }

  function updateHUD(st) {
    el.hudShift.textContent = 'SHIFT ' + st.shiftNumber;
    el.hudTimer.textContent = fmtTime(st.timeLeft);
    el.hudTimerWrap.classList.toggle('warn', st.phase === 'active' && st.timeLeft <= 30);
    el.hudMoney.textContent = fmt$(st.money);
    el.hudQuota.textContent = fmt$(st.quota);
    var pct = st.quota > 0 ? clamp(st.money / st.quota, 0, 1) * 100 : 0;
    el.hudProgress.style.width = pct.toFixed(1) + '%';
    el.hudProgressWrap.classList.toggle('over', st.money >= st.quota);
    var n = st.players ? st.players.length : 1;
    el.hudPlayers.textContent = n + ' player' + (n === 1 ? '' : 's');
    var mood = Math.round(st.bossMood || 0);
    var face = mood >= 70 ? 'Happy' : (mood >= 45 ? 'Meh' : (mood >= 25 ? 'Angry' : 'Furious'));
    el.hudBoss.textContent = 'Boss: ' + face + ' (' + mood + ')';
    el.hudBoss.classList.toggle('hidden', false);
    el.hudHeat.textContent = 'Heat ' + Math.round(st.heat || 0) + '%';
    el.hudHeat.classList.toggle('hot', (st.heat || 0) > 0);
  }

  /* ---------- Chaos banner and alarms ---------- */

  function handleChaosDiff(st, now) {
    if (st.chaos) {
      if (st.chaos.id !== app.ui.chaosId) {
        app.ui.chaosId = st.chaos.id;
        if (audio) { audio.alarm(); }
        flashAlarmUI();
        triggerShake(0.6, 0.065);
      }
    } else {
      app.ui.chaosId = null;
    }
    if (st.chaosFlash && st.chaosFlash.seq !== app.ui.flashSeq) {
      app.ui.flashSeq = st.chaosFlash.seq;
      app.ui.flashAt = now;
      app.ui.flashData = st.chaosFlash;
      if (audio) { if (st.chaosFlash.ok) { audio.chaosDone(); } else { audio.fail(); } }
      if (st.chaosFlash.ok) { triggerConfetti(10); }
    }
  }

  function renderChaosBannerUI(now) {
    var st = app.state;
    if (!st || app.mode !== 'playing') { el.chaosBanner.classList.add('hidden'); return; }
    if (st.chaos) {
      var ch = st.chaos;
      el.chaosBanner.classList.remove('hidden', 'ok', 'bad');
      el.chaosIcon.textContent = ch.icon || '!';
      el.chaosTitle.textContent = ch.title || 'EVENT!';
      el.chaosText.textContent = ch.text || '';
      el.chaosInstruction.textContent = ch.instruction || '';
      var pct = ch.duration > 0 ? clamp(ch.timeLeft / ch.duration, 0, 1) : 0;
      el.chaosBar.style.width = (pct * 100).toFixed(1) + '%';
      el.chaosTime.textContent = String(Math.max(0, Math.ceil(ch.timeLeft)));
      return;
    }
    if (app.ui.flashAt && now - app.ui.flashAt < 3.6 && app.ui.flashData) {
      var f = app.ui.flashData;
      el.chaosBanner.classList.remove('hidden', 'ok', 'bad');
      el.chaosBanner.classList.add(f.ok ? 'ok' : 'bad');
      el.chaosIcon.textContent = f.ok ? 'OK' : 'X';
      el.chaosTitle.textContent = f.ok ? 'NICE WORK!' : 'OH NO!';
      el.chaosText.textContent = f.text || '';
      el.chaosInstruction.textContent = f.title || '';
      el.chaosBar.style.width = '0%';
      el.chaosTime.textContent = f.ok ? 'OK' : 'X';
      return;
    }
    el.chaosBanner.classList.add('hidden');
  }

  function updateBanners(now) {
    if (app.ui.startBannerUntil && now > app.ui.startBannerUntil) {
      el.startBanner.classList.add('hidden'); app.ui.startBannerUntil = 0;
    }
    if (app.ui.toastUntil && now > app.ui.toastUntil) {
      el.toast.classList.add('hidden'); app.ui.toastUntil = 0;
    }
    renderChaosBannerUI(now);
  }

  /* ---------- Call panel ---------- */

  function hideCallUI() {
    if (!el.callUI) { return; }
    el.callUI.classList.add('hidden');
    el.mobileReplies.classList.add('hidden');
    body.classList.remove('in-call');
    app.ui.callId = null; app.ui.callSig = ''; app.ui.callTrust = null; app.ui.callOutcomeDone = false; app.ui.actionLock = 0;
  }

  function callTone(call) {
    var kind = call.outcome ? call.outcome.kind : '';
    if (kind === 'deal' || kind === 'bossPass') { return 'good'; }
    if (kind === 'police' || kind === 'bossFail') { return 'bad'; }
    if (kind === 'fail' && call.outcome && call.outcome.amount > 0) { return 'warn'; }
    return 'bad';
  }
  function outcomeIcon(call) {
    var kind = call.outcome ? call.outcome.kind : '';
    if (kind === 'deal') { return '🤑'; }
    if (kind === 'bossPass') { return '🕵️'; }
    if (kind === 'police') { return '🚨'; }
    if (kind === 'bossFail') { return '😬'; }
    if (kind === 'fail' && call.outcome && call.outcome.amount > 0) { return '🪙'; }
    return '📞';
  }

  function handleCallOutcome(call) {
    if (!call.outcome) { return; }
    var o = call.outcome;
    if (o.kind === 'deal') {
      if (audio) { audio.cash(); }
      spawnCashFloat('+' + fmt$(o.amount), { x: 0.5, y: 0.38 });
      spawnEmote('🤑', 0.58, 0.34); spawnEmote('💰', 0.4, 0.3);
      triggerConfetti(18);
    } else if (o.kind === 'bossPass') {
      if (audio) { audio.cash(); }
      spawnCashFloat('BONUS +' + fmt$(o.amount), { x: 0.5, y: 0.38, good: true });
      spawnEmote('🎉', 0.5, 0.32);
      triggerConfetti(22);
    } else if (o.kind === 'police') {
      if (audio) { audio.hangup(); audio.bossYell(); }
      spawnCashFloat('-' + fmt$(o.fine), { x: 0.5, y: 0.4, bad: true });
      triggerShake(0.45, 0.05);
      flashAlarmUI();
      spawnEmote('🚨', 0.5, 0.32);
    } else if (o.kind === 'bossFail') {
      if (audio) { audio.hangup(); }
      spawnEmote('😬', 0.5, 0.34);
    } else {
      if (audio) { audio.hangup(); }
      if (o.amount > 0) { spawnCashFloat('+' + fmt$(o.amount), { x: 0.5, y: 0.42 }); spawnEmote('🪙', 0.55, 0.34); }
    }
  }

  function buildOptions(call) {
    el.callOptions.textContent = '';
    if (call.phase !== 'active') { return; }
    for (var i = 0; i < call.options.length; i++) {
      (function (idx, opt) {
        var b = mk('button', 'opt-btn');
        b.type = 'button';
        b.dataset.index = String(idx);
        b.appendChild(mk('span', 'opt-num', String(idx + 1)));
        var wrap = mk('span', 'opt-text');
        wrap.appendChild(document.createTextNode(opt.text));
        if (opt.tag) {
          var tag = mk('span', 'opt-tag' + (opt.tag === 'RISKY' ? ' risky' : ''), opt.tag);
          wrap.appendChild(tag);
        }
        b.appendChild(wrap);
        b.addEventListener('click', function () { chooseOption(idx); });
        el.callOptions.appendChild(b);
      })(i, call.options[i]);
    }
  }

  function updateMobileReplies(call) {
    var show = isTouch && app.mode === 'playing' && call && call.phase === 'active';
    el.mobileReplies.classList.toggle('hidden', !show);
    if (!show) { return; }
    var btns = el.mobileReplies.querySelectorAll('[data-opt]');
    for (var i = 0; i < btns.length; i++) {
      var has = i < call.options.length;
      btns[i].disabled = !has;
      btns[i].style.visibility = has ? 'visible' : 'hidden';
    }
    var closeBtn = el.mobileReplies.querySelector('[data-close]');
    if (closeBtn) { closeBtn.style.visibility = call.closeReady ? 'visible' : 'hidden'; closeBtn.disabled = !call.closeReady; }
  }

  function renderCallUI(st, now) {
    var call = st.you ? st.you.call : null;
    if (!call) {
      if (app.ui.callId !== null) {
        hideCallUI();
        el.callUI.classList.add('hidden');
      }
      return;
    }
    var prevId = app.ui.callId;
    var sig = [call.id, call.phase, call.round, call.trust, call.closeReady ? 1 : 0, call.closeQuote, call.line, call.resultText || '',
      call.lastExchange ? call.lastExchange.you : '', call.lastExchange ? call.lastExchange.caller : '',
      call.options.map(function (o) { return o.text + (o.tag || ''); }).join('|')].join('~');

    if (prevId !== call.id) {
      app.ui.callId = call.id;
      app.ui.callOutcomeDone = false;
      app.ui.callTrust = call.trust;
      app.ui.actionLock = 0;
      exitPointerLock();
      closeChat(false);
      el.startBanner.classList.add('hidden'); app.ui.startBannerUntil = 0;
      if (audio) { audio.pickup(); }
    }

    if (sig !== app.ui.callSig) {
      app.ui.callSig = sig;
      el.callUI.classList.remove('hidden');
      el.callPanel.classList.toggle('ended', call.phase !== 'active');
      el.callFace.textContent = call.face || '☎';
      el.callFace.style.setProperty('--caller-theme', call.theme || '#345');
      el.callPanel.style.setProperty('--caller-theme', call.theme || '#ffd166');
      el.callName.textContent = call.callerName || 'Caller';
      el.callTag.textContent = (call.tagline || '') + '  (Fake caller. Not a real person.)';
      if (call.phase === 'active') {
        el.callRound.textContent = 'ROUND ' + call.round + ' OF ' + call.totalRounds;
      } else {
        var kind = call.outcome ? call.outcome.kind : '';
        el.callRound.textContent = kind === 'deal' ? 'DEAL CLOSED' : (kind === 'bossPass' ? 'HONEST!' : (kind === 'bossFail' ? 'TEST OVER' : (kind === 'police' ? 'BUSTED' : 'CALL ENDED')));
      }
      el.callTrustFill.style.width = clamp(call.trust, 0, 100) + '%';
      el.callTrustValue.textContent = call.trust + '%';
      var hasMarker = call.closeTrust <= 100;
      el.callTrustMarker.style.display = hasMarker ? 'block' : 'none';
      if (hasMarker) { el.callTrustMarker.style.left = clamp(call.closeTrust, 0, 100) + '%'; }
      if (!hasMarker) { el.callTrustNeed.textContent = 'Just be honest'; }
      else if (call.closeReady) { el.callTrustNeed.textContent = 'Close is open!'; }
      else { el.callTrustNeed.textContent = 'Close at ' + call.closeTrust + '%'; }

      el.callSpeechWho.textContent = call.phase === 'active' ? ((call.callerName || 'CALLER').toUpperCase() + ' SAYS') : (call.outcome && call.outcome.kind === 'deal' ? 'CASH REGISTER' : 'CALLER');
      el.callLine.textContent = call.line || '';
      if (call.lastExchange) {
        el.callLast.classList.remove('hidden');
        el.callLast.textContent = '';
        el.callLast.appendChild(mk('b', null, 'You: '));
        el.callLast.appendChild(document.createTextNode('"' + call.lastExchange.you + '"  '));
        el.callLast.appendChild(mk('b', null, (call.callerName || 'Caller') + ': '));
        el.callLast.appendChild(document.createTextNode('"' + call.lastExchange.caller + '"'));
      } else {
        el.callLast.classList.add('hidden');
      }

      // Big golden close button.
      el.btnCloseDeal.textContent = '';
      if (call.phase === 'active' && call.closeReady) {
        el.btnCloseDeal.classList.remove('hidden');
        el.btnCloseDeal.appendChild(document.createTextNode('CLOSE THE DEAL'));
        el.btnCloseDeal.appendChild(mk('span', 'deal-amount', '+' + fmt$(call.closeQuote)));
        var k = mk('kbd', null, 'C'); el.btnCloseDeal.appendChild(k);
      } else {
        el.btnCloseDeal.classList.add('hidden');
      }

      buildOptions(call);

      if (call.phase === 'ended') {
        el.callResult.classList.remove('hidden');
        el.callResult.classList.remove('good', 'bad', 'warn');
        el.callResult.classList.add(callTone(call));
        el.callResultIcon.textContent = outcomeIcon(call);
        el.callResultText.textContent = call.resultText || 'The call ended.';
        el.btnHangUp.classList.add('hidden');
        el.callHint.textContent = '';
        el.btnCallDone.classList.remove('hidden');
      } else {
        el.callResult.classList.add('hidden');
        el.btnCallDone.classList.add('hidden');
        el.btnHangUp.classList.remove('hidden');
        el.callHint.textContent = 'Click a reply or press 1-4. Close with C when trust is high enough.';
      }
      updateMobileReplies(call);
      body.classList.toggle('in-call', call.phase === 'active');
    }

    // Trust blips when the number moves after a reply.
    if (call.phase === 'active' && prevId === call.id && app.ui.callTrust != null && call.trust !== app.ui.callTrust) {
      if (audio) { if (call.trust > app.ui.callTrust) { audio.trustUp(); } else { audio.trustDown(); } }
      app.ui.callTrust = call.trust;
    }
    if (prevId !== call.id) { app.ui.callTrust = call.trust; }

    if (call.phase === 'active') {
      var pct = call.patienceMax > 0 ? clamp(call.patience / call.patienceMax, 0, 1) : 0;
      el.callPatienceFill.style.width = (pct * 100).toFixed(1) + '%';
      el.callPatienceWrap.classList.toggle('low', call.patience <= 3.5);
      el.callPatienceLabel.textContent = 'PATIENCE ' + Math.max(0, Math.ceil(call.patience)) + 's';
    }

    if (call.phase === 'ended' && !app.ui.callOutcomeDone) {
      app.ui.callOutcomeDone = true;
      handleCallOutcome(call);
    }
  }

  function callReadyLock(ms) {
    var t = nowSec();
    if (t < app.ui.actionLock) { return false; }
    app.ui.actionLock = t + (ms || 260) / 1000;
    return true;
  }
  function callAction(msg, lockMs) {
    if (app.netMode === 'client') {
      net.send(msg);
    } else if (app.engine) {
      handleHostMessage(app.localId, msg);
    }
  }
  function chooseOption(index) {
    var call = app.state && app.state.you ? app.state.you.call : null;
    if (!call || call.phase !== 'active') { return; }
    if (index < 0 || index >= call.options.length) { return; }
    if (!callReadyLock(app.netMode === 'client' ? 520 : 240)) { return; }
    if (audio) { audio.click(); }
    callAction({ type: 'choose', index: index }, 0);
  }
  function closeDealAction() {
    var call = app.state && app.state.you ? app.state.you.call : null;
    if (!call || call.phase !== 'active' || !call.closeReady) { return; }
    if (!callReadyLock(app.netMode === 'client' ? 700 : 280)) { return; }
    if (audio) { audio.click(); }
    callAction({ type: 'closeDeal' }, 0);
  }
  function hangUpCall() {
    var call = app.state && app.state.you ? app.state.you.call : null;
    if (!call || call.phase !== 'active') { return; }
    if (!callReadyLock(app.netMode === 'client' ? 700 : 280)) { return; }
    if (audio) { audio.click(); }
    callAction({ type: 'hangUp' }, 0);
  }
  function dismissCall() {
    var call = app.state && app.state.you ? app.state.you.call : null;
    if (!call || call.phase !== 'ended') { return; }
    if (audio) { audio.click(); }
    callAction({ type: 'dismissCall' }, 0);
    requestPointerLock();
  }
  function doAnswerNext() {
    if (app.mode !== 'playing' || !app.state || app.state.phase !== 'active') { return; }
    var call = app.state.you ? app.state.you.call : null;
    if (call) { if (call.phase === 'ended') { dismissCall(); } return; }
    var self = getSelf(app.state);
    if (!self || !self.seated) { return; }
    audio.ensure(); audio.click();
    callAction({ type: 'answerNext' }, 0);
  }
  function standUp() {
    if (app.mode !== 'playing' || !app.state || app.state.phase !== 'active') { return; }
    var call = app.state.you ? app.state.you.call : null;
    if (call && call.phase === 'active') { return; }
    if (call && call.phase === 'ended') { dismissCall(); }
    var self = getSelf(app.state);
    if (!self || !self.seated) { return; }
    callAction({ type: 'stand' }, 0);
  }

  /* ---------- Results ---------- */

  function recordProgress(results) {
    var me = null;
    for (var i = 0; i < results.players.length; i++) { if (results.players[i].id === app.localId) { me = results.players[i]; break; } }
    var earned = me ? Number(me.earned) || 0 : 0;
    profile.totalEarned += earned;
    if (results.met && results.shiftNumber > profile.bestShift) { profile.bestShift = results.shiftNumber; }
    saveProfile();
    updateProfileUI();
  }

  function closeResultsOverlay() {
    el.resultsOverlay.classList.add('hidden');
    el.reviewStage.classList.remove('hidden');
    el.resultsStage.classList.add('hidden');
  }

  function showResults(st, now) {
    app.resultShown = true;
    app.mode = 'results';
    app.focus = null;
    exitPointerLock(); clearKeys(); resetJoy(); closeChat(false);
    el.hud.classList.add('hidden');
    el.callUI.classList.add('hidden');
    el.mobileReplies.classList.add('hidden');
    body.classList.remove('playing', 'in-call');
    setMobileVisible(false);
    el.helpOverlay.classList.add('hidden'); app.helpOpen = false;
    el.startBanner.classList.add('hidden'); el.chaosBanner.classList.add('hidden');
    setOverlay('results');
    el.reviewStage.classList.remove('hidden');
    el.resultsStage.classList.add('hidden');
    app.ui.resultsStage = 'review';
    app.ui.resultsReadySig = '';
    app.ui.resultsSig = '';
    renderReview(st.results);

    var key = app.shiftToken;
    if (app.recordedShift !== key) {
      app.recordedShift = key;
      recordProgress(st.results);
    }
    if (audio) {
      if (st.results.met) { audio.bossPraise(); } else { audio.bossYell(); }
    }
  }

  function renderReview(r) {
    if (!r) { return; }
    var met = !!r.met;
    var seed = r.shiftNumber * 7 + Math.floor(r.earned || 0);
    var line, face;
    if (met) {
      face = r.bossMood >= 60 ? '🤑' : (r.bossMood >= 40 ? '😅' : '😤');
      line = r.bossMood < 45 ? D.BOSS_REVIEW.winLowMood : pick(D.BOSS_REVIEW.win, seed);
    } else {
      face = '🤬';
      line = pick(D.BOSS_REVIEW.lose, seed);
    }
    el.bossFace.textContent = face;
    el.reviewTitle.textContent = 'PERFORMANCE REVIEW - SHIFT ' + r.shiftNumber;
    el.reviewLine.textContent = '\u201C' + line + '\u201D';
    var sub = 'You earned ' + fmt$(r.earned) + ' against a quota of ' + fmt$(r.quota) + '. ';
    if (met) { sub += 'Bonus: +' + fmt$(r.bonus) + ' (15% of quota) goes into the team total. '; }
    else { sub += 'No bonus this time. '; }
    sub += 'Next shift quota: ' + fmt$(r.nextQuota) + '.';
    if (r.heat > 0) { sub += ' ' + D.BOSS_REVIEW.heat + ' (Heat: ' + r.heat + '%)'; }
    el.reviewSub.textContent = sub;
    el.reviewStamp.textContent = met ? 'QUOTA SMASHED!' : 'QUOTA MISSED!';
    el.reviewStamp.classList.toggle('bad', !met);
    el.btnSeeResults.textContent = 'See the results';
  }

  function showResultsStage(st) {
    st = st || app.state;
    if (!st || !st.results) { return; }
    app.ui.resultsStage = 'results';
    el.reviewStage.classList.add('hidden');
    el.resultsStage.classList.remove('hidden');
    app.ui.resultsSig = '';
    renderResults(st);
    if (audio) { if (st.results.met) { audio.win(); } else { audio.fail(); } }
    if (st.results.met) { triggerConfetti(46); }
    sendTyping(false);
  }

  function readySig(st) {
    var s = st.shiftNumber + '|' + st.phase + '|';
    for (var i = 0; i < st.players.length; i++) { s += st.players[i].id + ':' + (st.players[i].ready ? 1 : 0) + ';'; }
    return s;
  }

  function refreshResultsState(st) {
    if (!st || !st.results) { return; }
    var sig = readySig(st);
    if (sig === app.ui.resultsReadySig) { return; }
    app.ui.resultsReadySig = sig;
    if (app.mode === 'results' && app.ui.resultsStage === 'results' && !el.resultsStage.classList.contains('hidden')) {
      renderResults(st);
    }
  }

  function updateNextButton(st) {
    if (!st || !st.results) { return; }
    var self = getSelf(st) || {};
    var guests = 0, ready = 0;
    for (var i = 0; i < st.players.length; i++) {
      if (!st.players[i].isHost) { guests++; if (st.players[i].ready) { ready++; } }
    }
    if (app.netMode === 'solo') {
      el.btnNextShift.disabled = false;
      el.btnNextShift.textContent = 'Play next shift (quota ' + fmt$(st.results.nextQuota) + ')';
      el.resWait.classList.add('hidden');
    } else if (app.netMode === 'host') {
      el.btnNextShift.disabled = false;
      el.btnNextShift.textContent = 'Play next shift';
      if (guests > 0) {
        el.resWait.classList.remove('hidden');
        el.resWait.textContent = 'Friends ready: ' + ready + ' of ' + guests + '. Start when you are ready.';
      } else {
        el.resWait.classList.add('hidden');
      }
    } else {
      if (self.ready) {
        el.btnNextShift.disabled = true;
        el.btnNextShift.textContent = 'Ready! Waiting for the host...';
      } else {
        el.btnNextShift.disabled = false;
        el.btnNextShift.textContent = 'Ready for next shift';
      }
      el.resWait.classList.remove('hidden');
      el.resWait.textContent = 'The host starts the next shift. Ready friends: ' + ready + ' of ' + guests + '.';
    }
  }

  function renderResults(st) {
    var r = st.results;
    if (!r) { return; }
    app.ui.resultsSig = readySig(st);
    el.resShift.textContent = 'SHIFT ' + r.shiftNumber;
    el.resStamp.textContent = r.met ? 'QUOTA SMASHED!' : 'QUOTA MISSED!';
    el.resTitle.textContent = r.met ? 'GREAT SHIFT, TEAM!' : 'SHIFT COMPLETE (OUCH)';
    el.resTotal.textContent = fmt$(r.total);
    el.resVsQuota.textContent = 'Quota ' + fmt$(r.quota) + (r.met ? ' - smashed!' : ' - missed');
    el.resEarned.textContent = fmt$(r.earned);
    el.resQuota.textContent = fmt$(r.quota);
    el.resBonus.textContent = '+' + fmt$(r.bonus);
    el.resBonus.style.color = r.met ? '#7be6dc' : '#ffb3a7';
    el.resNextQuota.textContent = fmt$(r.nextQuota);

    el.resStats.textContent = '';
    var stats = r.stats || {};
    var cells = [
      [String(stats.deals || 0), 'DEALS CLOSED'],
      [String(stats.calls || 0), 'CALLS ANSWERED'],
      [String(stats.failed || 0), 'HANG-UPS'],
      [String(stats.chaosDone || 0), 'EVENTS FIXED'],
      [fmt$(stats.bestDeal || 0), 'BEST DEAL']
    ];
    for (var i = 0; i < cells.length; i++) {
      var cell = mk('div', 'rstat');
      cell.appendChild(mk('strong', null, cells[i][0]));
      cell.appendChild(mk('span', null, cells[i][1]));
      el.resStats.appendChild(cell);
    }

    el.resPlayers.textContent = '';
    var head = mk('div', 'res-player-row head');
    head.appendChild(mk('span', null, ''));
    head.appendChild(mk('span', null, 'PLAYER'));
    head.appendChild(mk('span', 'num', 'EARNED'));
    head.appendChild(mk('span', 'num', 'DEALS'));
    head.appendChild(mk('span', 'num', 'CALLS'));
    el.resPlayers.appendChild(head);
    var players = r.players || [];
    for (var p = 0; p < players.length; p++) {
      var pl = players[p];
      var row = mk('div', 'res-player-row');
      var dot = mk('span', 'dot');
      dot.style.background = D.PLAYER_COLORS[(pl.slot == null ? p : pl.slot) % 6];
      row.appendChild(dot);
      row.appendChild(mk('span', 'pname', pl.name + (pl.id === app.localId ? ' (you)' : '') + (pl.isHost ? ' - host' : '')));
      row.appendChild(mk('span', 'num', fmt$(pl.earned)));
      row.appendChild(mk('span', 'num', String(pl.deals || 0)));
      row.appendChild(mk('span', 'num', String(pl.calls || 0)));
      el.resPlayers.appendChild(row);
    }
    updateNextButton(st);
  }

  function nextShiftClick() {
    if (!app.state || app.state.phase !== 'results') { return; }
    audio.ensure(); audio.click();
    if (app.netMode === 'client') {
      if (app.ui.actionLock > nowSec()) { return; }
      app.ui.actionLock = nowSec() + 0.6;
      el.btnNextShift.disabled = true;
      el.btnNextShift.textContent = 'Ready! Waiting for the host...';
      sendTyping(false);
      net.send({ type: 'requestNext' });
      return;
    }
    if (app.netMode === 'solo' || (app.netMode === 'host' && app.engine)) {
      var next = app.engine.shiftNumber + 1;
      var players = app.engine.players.map(function (p) { return { id: p.id, name: p.name, slot: p.slot, isHost: p.isHost }; });
      closeResultsOverlay();
      createHostEngine(next, players);
      broadcastStateNow();
    }
  }

  function hostBackToLobby() {
    if (app.netMode === 'solo') {
      audio.click();
      showMenu('');
      return;
    }
    if (app.netMode !== 'host') { return; }
    closeResultsOverlay();
    app.engine = null; app.state = null; app.remotePos = {}; app.typing = {};
    app.roomShift = 1; app.resultShown = true; app.lastPhase = 'lobby'; app.lastShiftNumber = 0;
    if (net.isOnline()) {
      net.joinOpen = true;
      net.broadcast({ type: 'lobby', code: app.code, roster: net.roster.slice() });
    }
    enterLobbyUI();
  }

  function backToLobbyClick() {
    if (!app.state || app.state.phase !== 'results') { return; }
    audio.click();
    if (app.netMode === 'client') {
      if (app.ui.actionLock > nowSec()) { return; }
      app.ui.actionLock = nowSec() + 0.6;
      sendTyping(false);
      net.send({ type: 'requestLobby' });
      return;
    }
    hostBackToLobby();
  }

  /* ============================================================
   *  Chat, shout, wave, typing
   * ============================================================ */

  function appendChatLine(logEl, m) {
    if (m.sys) {
      logEl.appendChild(mk('div', 'chat-line sys', m.text));
      return;
    }
    var line = mk('div', 'chat-line');
    line.appendChild(mk('span', 'chat-name', (m.name || 'Player') + ':'));
    line.appendChild(document.createTextNode(' ' + m.text));
    logEl.appendChild(line);
  }
  function renderChatLogs() {
    var logs = [el.chatLog, el.lobbyChatLog];
    for (var l = 0; l < logs.length; l++) {
      var log = logs[l];
      if (!log) { continue; }
      log.textContent = '';
      var msgs = app.chatMessages;
      if (!msgs.length) {
        log.appendChild(mk('div', 'chat-empty', app.mode === 'lobby' ? 'No messages yet. Say hi!' : 'No messages yet. Press T to chat.'));
      } else {
        for (var i = 0; i < msgs.length; i++) { appendChatLine(log, msgs[i]); }
      }
      log.scrollTop = log.scrollHeight;
    }
  }
  function openChat() {
    if (app.mode !== 'playing' || app.helpOpen) { return; }
    var call = app.state && app.state.you ? app.state.you.call : null;
    if (call) { return; }
    exitPointerLock();
    clearKeys(); resetJoy();
    app.chatOpen = true;
    el.chatPanel.classList.add('open');
    el.chatUnread.textContent = '';
    try { el.chatInput.focus(); } catch (e) {}
  }
  function closeChat(relock) {
    var was = app.chatOpen;
    app.chatOpen = false;
    el.chatPanel.classList.remove('open');
    if (document.activeElement === el.chatInput) { el.chatInput.blur(); }
    if (was) { sendTyping(false); }
    if (relock && was && !isTouch) { requestPointerLock(); }
  }
  function toggleChat() {
    if (app.chatOpen) { closeChat(true); } else { openChat(); }
  }
  function sendChat(raw) {
    var text = cleanChat(raw);
    if (!text) { return false; }
    if (app.netMode === 'client') {
      net.send({ type: 'chat', text: text });
    } else if (app.netMode === 'host' || app.netMode === 'solo') {
      relayChat(app.localId, text);
    }
    sendTyping(false);
    return true;
  }
  function gameChatSubmit(e) {
    e.preventDefault();
    var text = el.chatInput.value;
    if (!sendChat(text)) { return; }
    el.chatInput.value = '';
    if (!isTouch) { closeChat(false); requestPointerLock(); }
  }
  function lobbyChatSubmit(e) {
    e.preventDefault();
    var text = el.lobbyChatInput.value;
    if (!sendChat(text)) { return; }
    el.lobbyChatInput.value = '';
    try { el.lobbyChatInput.focus(); } catch (err) {}
  }
  function localTypingPing(which) {
    if (app.netMode !== 'host' && app.netMode !== 'client') { return; }
    var t = nowSec();
    if (which === 'game') {
      if (t - app.ui.lastTypingPing < 1.2) { return; }
      app.ui.lastTypingPing = t;
      sendTyping(el.chatInput.value.trim().length > 0);
    } else {
      if (t - app.ui.lobbyTypingPing < 1.2) { return; }
      app.ui.lobbyTypingPing = t;
      sendTyping(el.lobbyChatInput.value.trim().length > 0);
    }
  }
  function sendTyping(on) {
    if (app.netMode === 'client') {
      net.send({ type: 'typing', on: !!on });
    } else if (app.netMode === 'host') {
      relayTyping(app.localId, !!on);
    }
  }
  function updateTypingHints(now) {
    var names = [];
    for (var id in app.typing) {
      var info = app.typing[id];
      if (!info) { continue; }
      if (info.until <= now) { delete app.typing[id]; continue; }
      if (id !== app.localId) { names.push(info.name); }
    }
    var text = '';
    if (names.length === 1) { text = names[0] + ' is typing...'; }
    else if (names.length > 1) { text = names[0] + ' and ' + (names.length - 1) + ' more are typing...'; }
    if (el.lobbyTyping.textContent !== text) { el.lobbyTyping.textContent = text; }
    if (el.chatTyping.textContent !== text) { el.chatTyping.textContent = text; }
  }
  function doShout() {
    if (app.mode !== 'playing' || app.helpOpen || app.chatOpen || !app.state || app.state.phase !== 'active') { return; }
    if (app.state.you && app.state.you.call) { return; }
    app.ui.shoutIdx = (app.ui.shoutIdx + 1) % D.QUICK_SHOUTS.length;
    var text = D.QUICK_SHOUTS[app.ui.shoutIdx];
    if (audio) { audio.shout(); }
    toast('You shouted: "' + text + '"', 2400);
    if (app.netMode === 'client') { net.send({ type: 'shout', text: text }); }
    else if (app.netMode === 'host') { relayShout(app.localId, text); }
  }
  function doWave() {
    if (app.mode !== 'playing' || app.helpOpen || app.chatOpen || !app.state || app.state.phase !== 'active') { return; }
    if (app.state.you && app.state.you.call) { return; }
    if (audio) { audio.click(); }
    toast('You wave at the room.', 1600);
    if (app.netMode === 'client') { net.send({ type: 'wave' }); }
    else if (app.netMode === 'host') { relayWave(app.localId); }
  }

  /* ============================================================
   *  Help overlay
   * ============================================================ */

  function openHelp() {
    if (app.helpOpen || app.mode !== 'playing') { return; }
    app.helpOpen = true;
    exitPointerLock(); clearKeys(); resetJoy(); closeChat(false);
    el.helpOverlay.classList.remove('hidden');
    if (el.btnLeaveGame) { el.btnLeaveGame.classList.toggle('hidden', app.netMode === 'solo' || !app.netMode); }
  }
  function closeHelp() {
    if (!app.helpOpen) { return; }
    app.helpOpen = false;
    el.helpOverlay.classList.add('hidden');
    if (audio) { audio.click(); }
    requestPointerLock();
  }

  /* ============================================================
   *  Interaction focus and actions
   * ============================================================ */

  function collides(x, z) {
    var r = 0.34;
    if (x < -10.45 || x > 10.45 || z < -8.45 || z > 7.98) { return true; }
    var cols = world.colliders;
    for (var i = 0; i < cols.length; i++) {
      var c = cols[i];
      var cx = clamp(x, c.minX, c.maxX);
      var cz = clamp(z, c.minZ, c.maxZ);
      var dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) { return true; }
    }
    return false;
  }

  function computeFocus() {
    app.focus = null;
    var st = app.state;
    if (!st || st.phase !== 'active' || app.helpOpen || app.chatOpen) { return; }
    var call = st.you ? st.you.call : null;
    if (call) { return; }
    var self = getSelf(st);
    if (!self) { return; }
    if (self.seated && self.desk != null) {
      app.focus = { type: 'desk-idle', desk: self.desk };
      return;
    }
    var yaw = app.local.yaw, pitch = app.local.pitch;
    var fx = -Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = -Math.cos(yaw) * Math.cos(pitch);
    var cx = app.local.x, cy = 1.62, cz = app.local.z;
    var best = null, bestScore = 0;
    function consider(type, x, y, z, range, minDot, label, priority, extra) {
      var dx = x - cx, dy = y - cy, dz = z - cz;
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > range || dist < 0.001) { return; }
      var dot = (dx * fx + dy * fy + dz * fz) / dist;
      if (dot < minDot) { return; }
      var score = priority * 10 + dot;
      if (score > bestScore) {
        bestScore = score;
        best = { type: type, x: x, y: y, z: z, label: label };
        if (extra) { for (var k in extra) { best[k] = extra[k]; } }
      }
    }
    if (st.chaos && world.targets[st.chaos.target]) {
      var ct = world.targets[st.chaos.target];
      consider('resolveChaos', ct.x, ct.y, ct.z, 3.2, 0.5, ct.label, 10, { chaosId: st.chaos.id, target: st.chaos.target });
    }
    for (var i = 0; i < world.desks.length; i++) {
      var pd = st.phones && st.phones[i];
      if (pd && pd.ringing) {
        var tp = world.desks[i].phonePoint;
        consider('answerDesk', tp.x, tp.y, tp.z, 3.1, 0.48, 'Answer phone - Desk ' + (i + 1), 8, { desk: i });
      }
    }
    var branchTypes = [];
    var targets = ['bell', 'cooler'];
    for (var t = 0; t < targets.length; t++) {
      var ft = world.targets[targets[t]];
      consider('flavor', ft.x, ft.y, ft.z, 2.5, 0.62, ft.label, 4, { flavor: targets[t] });
    }
    for (var d = 0; d < world.desks.length; d++) {
      var occupied = false;
      for (var p = 0; p < st.players.length; p++) {
        if (st.players[p].id !== self.id && st.players[p].seated && st.players[p].desk === d) { occupied = true; break; }
      }
      if (occupied) { continue; }
      var desk = world.desks[d];
      var label = d === self.homeSlot ? 'Sit at your desk (Desk ' + (d + 1) + ')' : 'Sit at Desk ' + (d + 1);
      consider('sitDesk', desk.x, 1.05, desk.z + 0.2, 2.7, 0.42, label, 5, { desk: d });
    }
    app.focus = best;
  }

  function updatePromptUI() {
    var key = '';
    if (app.focus) { key = app.focus.type + '|' + (app.focus.label || ''); }
    var cross = el.crosshair;
    if (app.mode === 'playing' && app.focus && !app.helpOpen && !app.chatOpen) {
      if (app.focusKey !== key) {
        app.focusKey = key;
        el.promptText.textContent = app.focus.label || 'Use';
        el.promptKey.textContent = 'E';
        el.prompt.classList.remove('hidden');
      }
      cross.classList.add('has-target');
    } else {
      if (app.focusKey !== '') { app.focusKey = ''; }
      el.prompt.classList.add('hidden');
      cross.classList.remove('has-target');
    }
    // Seat panel shows when seated without a call dialog.
    var st = app.state;
    var self = getSelf(st);
    var call = st && st.you ? st.you.call : null;
    var showDesk = app.mode === 'playing' && st && st.phase === 'active' && self && self.seated && !call && !app.helpOpen;
    el.deskPanel.classList.toggle('hidden', !showDesk);
    if (showDesk) {
      el.deskPanelTitle.textContent = 'DESK ' + (self.desk + 1) + ' / ' + (self.name || 'YOU').toUpperCase();
    }
    var hint = app.mode === 'playing' && !isTouch && !app.pointerLocked && !app.helpOpen && !call && !app.chatOpen;
    el.pointerHint.classList.toggle('hidden', !hint);
  }

  function interact() {
    if (app.mode !== 'playing' || app.helpOpen || app.chatOpen) { return; }
    var st = app.state;
    if (!st || st.phase !== 'active') { return; }
    var call = st.you ? st.you.call : null;
    if (call) {
      if (call.phase === 'ended') { dismissCall(); }
      return;
    }
    audio.ensure();
    var f = app.focus;
    if (!f) { return; }
    if (f.type === 'desk-idle') { doAnswerNext(); return; }
    if (f.type === 'flavor') {
      if (f.flavor === 'bell') { audio.trustUp(); toast('Ding! Please take a seat. The manager is hiding.', 2200); }
      else { audio.pickup(); toast('You sip some water. Hydration: 100%. Promotion: unchanged.', 2400); }
      return;
    }
    audio.click();
    if (f.type === 'answerDesk') { callAction({ type: 'answerDesk', desk: f.desk }, 0); }
    else if (f.type === 'sitDesk') { callAction({ type: 'sitDesk', desk: f.desk }, 0); }
    else if (f.type === 'resolveChaos') { callAction({ type: 'resolveChaos', chaosId: f.chaosId }, 0); }
  }

  /* ============================================================
   *  Movement, camera, avatars
   * ============================================================ */

  function canLook() {
    if (app.mode !== 'playing' || app.helpOpen || app.chatOpen) { return false; }
    var call = app.state && app.state.you ? app.state.you.call : null;
    if (call) { return false; }
    if (app.local.seated) { return false; }
    return true;
  }

  function updateLocalMovement(dt, now) {
    var st = app.state;
    var self = getSelf(st);
    var call = st && st.you ? st.you.call : null;
    var blocked = !self || self.seated || app.local.seated || app.helpOpen || app.chatOpen || !!call || !st || st.phase !== 'active';
    var f = 0, s = 0, run = false;
    if (!blocked) {
      f = ((app.keys.KeyW || app.keys.ArrowUp) ? 1 : 0) - ((app.keys.KeyS || app.keys.ArrowDown) ? 1 : 0);
      s = ((app.keys.KeyD || app.keys.ArrowRight) ? 1 : 0) - ((app.keys.KeyA || app.keys.ArrowLeft) ? 1 : 0);
      f += app.joy.f; s += app.joy.s;
      var len = Math.hypot(f, s);
      if (len > 1) { f /= len; s /= len; }
      run = !!(app.keys.ShiftLeft || app.keys.ShiftRight) || (app.joy.active && Math.hypot(app.joy.f, app.joy.s) > 0.9);
    }
    var boost = self && self.boost > 0 ? 1.45 : 1;
    var speed = (run ? 6.3 : 4.25) * boost;
    var yaw = app.local.yaw;
    var tvx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) * speed;
    var tvz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) * speed;
    var accel = (f !== 0 || s !== 0) ? 14 : 17;
    var k = Math.min(1, dt * accel);
    app.local.vx += (tvx - app.local.vx) * k;
    app.local.vz += (tvz - app.local.vz) * k;
    var nx = app.local.x + app.local.vx * dt;
    var nz = app.local.z + app.local.vz * dt;
    if (!collides(nx, app.local.z)) { app.local.x = nx; } else { app.local.vx = 0; }
    if (!collides(app.local.x, nz)) { app.local.z = nz; } else { app.local.vz = 0; }
    // Keep the player out of a collider in case a seat stand-up spot is blocked.
    if (collides(app.local.x, app.local.z)) {
      var pushed = false;
      var dirs = [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]];
      for (var i = 0; i < dirs.length; i++) {
        if (!collides(app.local.x + dirs[i][0], app.local.z + dirs[i][1])) { app.local.x += dirs[i][0]; app.local.z += dirs[i][1]; pushed = true; break; }
      }
      void pushed;
    }
    var vmag = Math.hypot(app.local.vx, app.local.vz);
    app.local.moving = vmag > 0.45;
    app.local.running = run;
    app.local.speedMul = boost * (run ? 1.28 : 1);
    if (app.local.moving) {
      app.local.bobPhase += dt * (run ? 11.5 : 8.6) * Math.sqrt(boost);
      app.local.stepTimer -= dt * (run ? 1.35 : 1);
      if (app.local.stepTimer <= 0) {
        if (audio && audio.ctx) { audio.step(run); }
        app.local.stepTimer = 0.46;
      }
    } else {
      app.local.stepTimer = Math.min(app.local.stepTimer, 0.12);
    }
  }

  function updateCamera(dt, now) {
    var cam = world.camera;
    var self = getSelf(app.state);
    var seated = !!(self && self.seated && self.desk != null);
    var k = 1 - Math.exp(-dt * 7);
    var targetFov = 72;
    var shakeAmt = 0;
    if (now < app.shakeUntil) { shakeAmt = app.shakeAmp * ((app.shakeUntil - now) / Math.max(0.05, app.shakeDur)); }
    var sx = Math.sin(now * 73) * shakeAmt, sy = Math.sin(now * 91 + 1.2) * shakeAmt * 0.7, sz = Math.sin(now * 57 + 0.4) * shakeAmt * 0.5;
    var bobY = 0, roll = 0;
    if (seated) {
      var seat = world.desks[self.desk].seat;
      app.local.yaw += shortAngle(0 - app.local.yaw) * k;
      app.local.pitch += (-0.065 - app.local.pitch) * k;
      app.local.x = seat.x; app.local.z = seat.z; // so standing up and turning uses the right spot
      app.camPos.x += (seat.x - app.camPos.x) * k;
      app.camPos.y += (seat.y - app.camPos.y) * k;
      app.camPos.z += (seat.z - app.camPos.z) * k;
      targetFov = 68;
    } else {
      var k2 = 1 - Math.exp(-dt * 18);
      app.camPos.x += (app.local.x - app.camPos.x) * k2;
      app.camPos.z += (app.local.z - app.camPos.z) * k2;
      app.camPos.y += (1.62 - app.camPos.y) * k2;
      var bobStrength = app.local.moving ? clamp(Math.hypot(app.local.vx, app.local.vz) / 4.25, 0, 1.35) : 0;
      bobY = Math.sin(app.local.bobPhase * 2) * 0.033 * bobStrength;
      roll = Math.sin(app.local.bobPhase) * 0.0045 * bobStrength;
      targetFov = 72 + (app.local.running && app.local.moving ? 4 : 0);
    }
    cam.position.set(app.camPos.x + sx, app.camPos.y + bobY + sy, app.camPos.z + sz);
    cam.rotation.set(app.local.pitch + sy * 0.01, app.local.yaw + sx * 0.006, roll);
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 6);
    cam.updateProjectionMatrix();
  }

  function remoteAvatarList(now) {
    var st = app.state;
    var out = [];
    if (!st || !st.players) { return out; }
    for (var i = 0; i < st.players.length; i++) {
      var p = st.players[i];
      if (p.id === app.localId) { continue; }
      var rp = app.remotePos[p.id];
      if (!rp) {
        var sp = spawnForHomeSlot(p.homeSlot);
        rp = app.remotePos[p.id] = { x: sp.x, z: sp.z, yaw: 0, moving: false, speed: 1 };
      }
      var typing = app.typing[p.id] && app.typing[p.id].until > now;
      out.push({
        id: p.id, name: p.name, slot: p.slot, x: rp.x, z: rp.z, yaw: rp.yaw, moving: rp.moving,
        speed: rp.speed || (p.boost > 0 ? 1.4 : 1), seated: !!p.seated, desk: p.desk,
        onCall: !!p.onCall, callInfo: st.callsPublic ? st.callsPublic[p.id] : null, typing: !!typing
      });
    }
    return out;
  }

  /* ============================================================
   *  Host loops and broadcasting
   * ============================================================ */

  function collectPositions() {
    var obj = {};
    obj[app.localId] = { x: +app.local.x.toFixed(2), z: +app.local.z.toFixed(2), yaw: +app.local.yaw.toFixed(3), moving: !!app.local.moving, speed: +(app.local.speedMul || 1).toFixed(2) };
    if (app.engine) {
      for (var i = 0; i < app.engine.players.length; i++) {
        var p = app.engine.players[i];
        if (p.id === app.localId) { continue; }
        var rp = app.remotePos[p.id];
        if (rp) { obj[p.id] = { x: +Number(rp.x).toFixed(2), z: +Number(rp.z).toFixed(2), yaw: +Number(rp.yaw || 0).toFixed(3), moving: !!rp.moving, speed: Number(rp.speed) || 1 }; }
      }
    }
    return obj;
  }

  function broadcastStateNow() {
    if (app.netMode !== 'host' || !app.engine || !net.isOnline()) { return; }
    var positions = collectPositions();
    var roster = net.roster;
    for (var i = 0; i < roster.length; i++) {
      var pl = roster[i];
      if (pl.id === app.localId) { continue; }
      var exists = false;
      for (var j = 0; j < app.engine.players.length; j++) { if (app.engine.players[j].id === pl.id) { exists = true; break; } }
      if (!exists) { continue; }
      net.sendTo(pl.id, { type: 'state', state: app.engine.publicState(pl.id), positions: positions });
    }
  }

  function hostTickLoop() {
    if (app.netMode === 'client' || !app.engine) { return; }
    if (app.engine.phase === 'active') { app.engine.tick(0.05); }
  }
  function hostBroadcastLoop() {
    if (app.netMode !== 'host' || !app.engine || !net.isOnline()) { return; }
    broadcastStateNow();
  }

  /* ============================================================
   *  Main frame
   * ============================================================ */

  function frame() {
    requestAnimationFrame(frame);
    var now = nowSec();
    var dt = app.lastFrame ? Math.min(0.05, Math.max(0.0005, now - app.lastFrame)) : 0.016;
    app.lastFrame = now;

    // Host and solo: fresh state from the rules engine every frame.
    if (app.netMode !== 'client' && app.engine) {
      processViewState(app.engine.publicState(app.localId), now, false);
    }

    if (app.mode === 'playing' && app.state) {
      updateLocalMovement(dt, now);
      updateCamera(dt, now);
      computeFocus();
      updatePromptUI();
      world.syncAvatars(remoteAvatarList(now), dt, now);

      // Clients send their walking state about 15 times a second.
      if (app.netMode === 'client' && app.state.phase === 'active' && !app.state.you.call && !app.local.seated) {
        if (now - app.ui.lastMoveSent > 0.066) {
          app.ui.lastMoveSent = now;
          net.send({ type: 'move', x: +app.local.x.toFixed(2), z: +app.local.z.toFixed(2), yaw: +app.local.yaw.toFixed(3), moving: !!app.local.moving, speed: +app.local.speedMul.toFixed(2) });
        }
      }
    } else if (app.mode === 'results') {
      // Hold the HUD away while the boss shouts; pan the office behind the overlay.
      world.menuCamera(now);
      world.syncAvatars([], dt, now);
      el.prompt.classList.add('hidden');
      el.crosshair.classList.remove('has-target');
      el.deskPanel.classList.add('hidden');
      el.pointerHint.classList.add('hidden');
    } else {
      world.menuCamera(now);
      world.syncAvatars([], dt, now);
      el.prompt.classList.add('hidden');
      el.crosshair.classList.remove('has-target');
      el.deskPanel.classList.add('hidden');
      el.pointerHint.classList.add('hidden');
    }

    world.update(dt, app.state && (app.mode === 'playing' || app.mode === 'results') ? app.state : null, now);
    updateBanners(now);
    updateTypingHints(now);
    world.render();
  }

  /* ============================================================
   *  Input events
   * ============================================================ */

  function onKeyDown(e) {
    var t = e.target;
    var tag = t && t.tagName ? t.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (e.code === 'Escape') {
        if (t === el.chatInput) { closeChat(true); }
        else if (t === el.lobbyChatInput) { t.blur(); }
      }
      return;
    }
    if (app.helpOpen) {
      if (e.code === 'Escape' || e.code === 'KeyH') { e.preventDefault(); closeHelp(); }
      return;
    }
    if (app.mode !== 'playing' || !app.state) { return; }
    if (e.code === 'KeyH') { e.preventDefault(); openHelp(); return; }
    var call = app.state.you ? app.state.you.call : null;
    if (call) {
      if (call.phase === 'active') {
        if (/^Digit[1-4]$/.test(e.code)) { e.preventDefault(); chooseOption(parseInt(e.code.slice(5), 10) - 1); }
        else if (e.code === 'KeyC') { e.preventDefault(); closeDealAction(); }
        return;
      }
      if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); dismissCall(); }
      return;
    }
    if (app.chatOpen) { return; }
    if (e.code === 'KeyE') { if (!e.repeat) { e.preventDefault(); interact(); } return; }
    if (e.code === 'KeyQ') { if (!e.repeat) { e.preventDefault(); doShout(); } return; }
    if (e.code === 'KeyF') { if (!e.repeat) { e.preventDefault(); doWave(); } return; }
    if (e.code === 'KeyT') { e.preventDefault(); if (!e.repeat) { openChat(); } return; }
    if (e.code === 'Escape') { if (app.local.seated) { standUp(); } return; }
    if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      app.keys[e.code] = true;
      if (e.code.indexOf('Arrow') === 0) { e.preventDefault(); }
    }
  }
  function onKeyUp(e) {
    delete app.keys[e.code];
  }

  function onMouseDown(e) {
    if (e.button !== 0 || app.mode !== 'playing' || isTouch || app.helpOpen) { return; }
    if (document.pointerLockElement === canvas) {
      if (!app.chatOpen) { interact(); }
      return;
    }
    if (app.chatOpen) { return; }
    var call = app.state && app.state.you ? app.state.you.call : null;
    if (call) { return; }
    app.dragging = true; app.dragMoved = 0; app.dragX = e.clientX; app.dragY = e.clientY;
  }
  function onMouseMove(e) {
    if (app.mode !== 'playing' || app.helpOpen || isTouch) { return; }
    var locked = document.pointerLockElement === canvas;
    if (!locked && !app.dragging) { return; }
    if (app.chatOpen || !canLook()) { return; }
    var dx = locked ? (e.movementX || 0) : (e.clientX - app.dragX);
    var dy = locked ? (e.movementY || 0) : (e.clientY - app.dragY);
    if (!locked) {
      app.dragX = e.clientX; app.dragY = e.clientY;
      app.dragMoved += Math.abs(dx) + Math.abs(dy);
    }
    app.local.yaw -= dx * 0.0022;
    app.local.pitch = clamp(app.local.pitch - dy * 0.0022, -1.15, 1.15);
  }
  function onMouseUp(e) {
    if (!app.dragging) { return; }
    app.dragging = false;
    if (e.button !== 0 || app.mode !== 'playing' || isTouch || app.helpOpen || app.chatOpen) { return; }
    if (app.dragMoved >= 6) { return; }
    var f = app.focus;
    if (f && (f.type === 'answerDesk' || f.type === 'answerNext' || f.type === 'resolveChaos')) { interact(); return; }
    if (f) { interact(); }
    requestPointerLock();
  }
  function onPointerLockChange() {
    app.pointerLocked = document.pointerLockElement === canvas;
    if (app.pointerLocked) { app.dragging = false; }
  }

  /* ---------- Touch input ---------- */

  function touchBlocked() {
    if (app.mode !== 'playing' || app.helpOpen || app.chatOpen || !app.state || app.state.phase !== 'active') { return true; }
    var call = app.state.you ? app.state.you.call : null;
    return !!call;
  }
  function onTouchStart(e) {
    if (!isTouch || touchBlocked()) { return; }
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (app.joyId == null && app.lookId !== t.identifier && t.clientX < window.innerWidth * 0.5) {
        app.joyId = t.identifier; app.joyBaseX = t.clientX; app.joyBaseY = t.clientY;
        el.joyBase.style.display = 'block';
        el.joyBase.style.left = t.clientX + 'px'; el.joyBase.style.top = t.clientY + 'px';
        el.joyKnob.style.transform = 'translate(0px, 0px)';
      } else if (app.lookId == null) {
        app.lookId = t.identifier; app.lookX = t.clientX; app.lookY = t.clientY;
      }
    }
    e.preventDefault();
  }
  function onTouchMove(e) {
    if (!isTouch || app.mode !== 'playing') { return; }
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === app.joyId) {
        var dx = t.clientX - app.joyBaseX, dy = t.clientY - app.joyBaseY;
        var len = Math.hypot(dx, dy), max = 46;
        if (len > max) { dx *= max / len; dy *= max / len; }
        el.joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px)';
        app.joy.f = clamp(-dy / 42, -1, 1); app.joy.s = clamp(dx / 42, -1, 1); app.joy.active = true;
      } else if (t.identifier === app.lookId) {
        var lx = t.clientX - app.lookX, ly = t.clientY - app.lookY;
        app.lookX = t.clientX; app.lookY = t.clientY;
        if (canLook()) {
          app.local.yaw -= lx * 0.0048;
          app.local.pitch = clamp(app.local.pitch - ly * 0.0042, -1.1, 1.1);
        }
      }
    }
    e.preventDefault();
  }
  function onTouchEnd(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === app.joyId) { resetJoy(); }
      else if (t.identifier === app.lookId) { app.lookId = null; }
    }
  }

  /* ============================================================
   *  Initialization
   * ============================================================ */

  function cacheElements() {
    var ids = ['game-canvas', 'fx', 'alarmFlash', 'hud', 'hudShift', 'hudTimerWrap', 'hudTimer', 'hudMoney', 'hudQuota', 'hudBoss', 'hudHeat', 'hudProgressWrap', 'hudProgress', 'hudPlayers', 'btnChatTop', 'btnMute', 'btnHelp', 'crosshair', 'pointerHint', 'prompt', 'promptKey', 'promptText', 'deskPanel', 'deskPanelTitle', 'btnAnswerNext', 'btnStand', 'chaosBanner', 'chaosIcon', 'chaosTitle', 'chaosText', 'chaosInstruction', 'chaosBar', 'chaosTime', 'startBanner', 'startTitle', 'startText', 'toast', 'chatPanel', 'chatHead', 'chatUnread', 'chatLog', 'chatTyping', 'chatForm', 'chatInput', 'mobileReplies', 'mobileZones', 'joyBase', 'joyKnob', 'btnInteract', 'menuOverlay', 'btnSolo', 'btnHost', 'btnJoin', 'nameInput', 'codeInput', 'menuLoading', 'menuLoadingText', 'menuMessage', 'statBest', 'statTotal', 'menuMute', 'lobbyOverlay', 'lobbyRolePill', 'roomCode', 'lobbyList', 'lobbyCount', 'lobbyReadyHint', 'lobbyChatLog', 'lobbyTyping', 'lobbyChatForm', 'lobbyChatInput', 'btnStartShift', 'lobbyWait', 'btnLeaveRoom', 'lobbyBroker', 'btnCopyCode', 'resultsOverlay', 'reviewStage', 'bossFace', 'reviewTitle', 'reviewLine', 'reviewSub', 'reviewStamp', 'btnSeeResults', 'resultsStage', 'resShift', 'resStamp', 'resTitle', 'resTotal', 'resVsQuota', 'resEarned', 'resQuota', 'resBonus', 'resNextRow', 'resNextQuota', 'resStats', 'resPlayers', 'btnNextShift', 'btnBackLobby', 'resWait', 'helpOverlay', 'btnHelpClose', 'btnHelpOk', 'btnLeaveGame', 'callUI', 'callPanel', 'callFace', 'callName', 'callTag', 'callRound', 'callPatienceWrap', 'callPatienceLabel', 'callPatienceFill', 'callTrustFill', 'callTrustMarker', 'callTrustValue', 'callTrustNeed', 'callSpeechWho', 'callLine', 'callLast', 'btnCloseDeal', 'callOptions', 'callResult', 'callResultIcon', 'callResultText', 'callHint', 'btnHangUp', 'btnCallDone'];
    for (var i = 0; i < ids.length; i++) { el[ids[i].replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); })] = $(ids[i]); }
  }

  function bindUI() {
    el.btnSolo.addEventListener('click', startSolo);
    el.btnHost.addEventListener('click', startHost);
    el.btnJoin.addEventListener('click', startJoin);
    el.codeInput.addEventListener('input', function () { el.codeInput.value = window.ScamNet.cleanCode(el.codeInput.value); });
    el.codeInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); startJoin(); } });
    el.nameInput.addEventListener('change', function () { readMenuName(); });
    el.btnMute.addEventListener('click', toggleMute);
    el.menuMute.addEventListener('click', toggleMute);

    el.btnHelp.addEventListener('click', openHelp);
    el.btnHelpClose.addEventListener('click', closeHelp);
    el.btnHelpOk.addEventListener('click', closeHelp);
    if (el.btnLeaveGame) { el.btnLeaveGame.addEventListener('click', function () { el.helpOverlay.classList.add('hidden'); app.helpOpen = false; leaveCurrentGame(); }); }

    el.btnChatTop.addEventListener('click', openChat);
    el.chatHead.addEventListener('click', toggleChat);
    el.chatForm.addEventListener('submit', gameChatSubmit);
    el.chatInput.addEventListener('input', function () { localTypingPing('game'); });
    el.chatInput.addEventListener('keydown', function (e) {
      if (e.code === 'Escape') { e.preventDefault(); closeChat(true); }
    });
    el.lobbyChatForm.addEventListener('submit', lobbyChatSubmit);
    el.lobbyChatInput.addEventListener('input', function () { localTypingPing('lobby'); });

    el.btnAnswerNext.addEventListener('click', doAnswerNext);
    el.btnStand.addEventListener('click', standUp);
    el.btnHangUp.addEventListener('click', hangUpCall);
    el.btnCallDone.addEventListener('click', dismissCall);
    el.btnCloseDeal.addEventListener('click', closeDealAction);
    var optBtns = el.mobileReplies.querySelectorAll('[data-opt]');
    for (var i = 0; i < optBtns.length; i++) {
      (function (b) { b.addEventListener('click', function () { chooseOption(parseInt(b.dataset.opt, 10)); }); })(optBtns[i]);
    }
    var closeBtn = el.mobileReplies.querySelector('[data-close]');
    if (closeBtn) { closeBtn.addEventListener('click', closeDealAction); }
    el.btnInteract.addEventListener('click', function (e) {
      e.preventDefault();
      if (audio) { audio.ensure(); }
      interact();
    });

    el.btnStartShift.addEventListener('click', hostStartShift);
    el.btnLeaveRoom.addEventListener('click', leaveRoomClick);
    el.btnCopyCode.addEventListener('click', copyRoomCode);
    el.btnSeeResults.addEventListener('click', function () { showResultsStage(app.state); });
    el.btnNextShift.addEventListener('click', nextShiftClick);
    el.btnBackLobby.addEventListener('click', backToLobbyClick);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', function () { clearKeys(); resetJoy(); app.lookId = null; app.dragging = false; sendTyping(false); });
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('resize', function () {
      world.resize(window.innerWidth, window.innerHeight);
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { world.resize(window.innerWidth, window.innerHeight); }, 250);
    });

    el.mobileZones.addEventListener('touchstart', onTouchStart, { passive: false });
    el.mobileZones.addEventListener('touchmove', onTouchMove, { passive: false });
    el.mobileZones.addEventListener('touchend', onTouchEnd, { passive: false });
    el.mobileZones.addEventListener('touchcancel', onTouchEnd, { passive: false });
    el.btnInteract.addEventListener('touchstart', function (e) { e.preventDefault(); if (audio) { audio.ensure(); } interact(); }, { passive: false });
  }

  function init() {
    cacheElements();
    canvas = el.gameCanvas;
    if (isTouch) { body.classList.add('touch'); }
    world = window.ScamWorld.create(canvas);
    world.resize(window.innerWidth, window.innerHeight);
    audio = new window.GameAudio(profile.mute);
    audio.setMuted(profile.mute);
    document.addEventListener('pointerdown', function () { if (audio) { audio.ensure(); } }, true);
    net = new window.ScamNet();
    bindUI();
    bindNet();
    el.nameInput.value = profile.name;
    updateProfileUI();
    renderChatLogs();
    showMenu('');
    setInterval(hostTickLoop, 50);
    setInterval(hostBroadcastLoop, 75);

    var qs = '';
    try { qs = new URLSearchParams(window.location.search); } catch (e) {}
    if (qs && qs.has('debug')) {
      window.__scamDebug = {
        app: app, world: world, audio: audio, net: net,
        engine: function () { return app.engine; },
        chooseBest: function () {
          var call = app.state && app.state.you ? app.state.you.call : null;
          if (!call || call.phase !== 'active') { return -1; }
          var e = app.engine;
          if (!e) { return -1; }
          var raw = e._activeCall(e._player(app.localId));
          if (!raw) { return -1; }
          var best = 0, bestScore = -9999;
          for (var i = 0; i < raw.options.length; i++) {
            var o = raw.options[i];
            var score = (o.trust || 0);
            if (o.honest) { score += 50; }
            if (o.tag === 'RISKY') { score += 200; }
            if (score > bestScore) { bestScore = score; best = i; }
          }
          return best;
        },
        endShift: function () { if (app.engine && app.engine.phase === 'active') { app.engine.finishShift(); } },
        skipTime: function (sec) {
          if (!app.engine) { return; }
          var n = Math.floor((Number(sec) || 0) / 0.05);
          for (var i = 0; i < n; i++) { if (app.engine.phase !== 'active') { break; } app.engine.tick(0.05); }
        }
      };
    }

    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); }
  else { init(); }
})();
