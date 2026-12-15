/* Scam Office - pure game rules. No DOM, no network. Runs in the browser and in Node tests. */
(function (root, factory) {
  var data = root.GAME_DATA;
  if (!data && typeof require === 'function') { data = require('./data.js'); }
  var exported = factory(data);
  if (typeof module !== 'undefined' && module.exports) { module.exports = exported; }
  root.ScamLogic = exported;
})(typeof self !== 'undefined' ? self : this, function (DATA) {
  'use strict';

  var CONFIG = DATA.CONFIG;
  var CALLERS = DATA.CALLERS;
  var CHAOS = DATA.CHAOS;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function quotaFor(shiftNumber, playerCount) {
    var n = Math.max(1, playerCount | 0);
    var s = Math.max(1, shiftNumber | 0);
    return CONFIG.BASE_QUOTA + CONFIG.EXTRA_PLAYER_QUOTA * (n - 1) + (s - 1) * (CONFIG.QUOTA_STEP + CONFIG.EXTRA_PLAYER_STEP * (n - 1));
  }

  function callerById(id) {
    for (var i = 0; i < CALLERS.length; i++) { if (CALLERS[i].id === id) { return CALLERS[i]; } }
    return null;
  }

  function quoteFor(caller, trust) {
    if (!caller || !caller.payout) { return 0; }
    var span = Math.max(1, 100 - caller.closeTrust);
    var t = clamp((trust - caller.closeTrust) / span, 0, 1);
    return Math.round((caller.payout * (0.7 + 0.3 * t)) / 5) * 5;
  }

  /* ------------------------------------------------------------------ */

  function ShiftEngine(opts) {
    opts = opts || {};
    var self = this;
    this.rng = typeof opts.rng === 'function' ? opts.rng : mulberry32(opts.seed == null ? (Date.now() >>> 0) : opts.seed);
    this.shiftNumber = Math.max(1, opts.shiftNumber | 0 || 1);
    this.shiftSeconds = opts.shiftSeconds || CONFIG.SHIFT_SECONDS;
    this.timeLeft = this.shiftSeconds;
    this.clock = 0;
    this.phase = 'active';
    this.money = 0;
    this.heat = 0;
    this.bossMood = 75;
    this.results = null;
    this.calls = {};
    this.nextCallId = 1;
    this.chaos = null;
    this.chaosFlash = null;
    this.flashSeq = 0;
    this.nextChaosId = 1;
    this.powerBlipLeft = 0;
    this.stats = { deals: 0, calls: 0, hangups: 0, failed: 0, copBusted: 0, bossPassed: 0, bossFailed: 0, chaosDone: 0, chaosFailed: 0, bestDeal: 0 };
    this.recentCallers = [];

    this.players = (opts.players && opts.players.length ? opts.players : [{ id: 'p0', name: 'Intern', isHost: true }]).map(function (p, i) {
      return {
        id: p.id || ('p' + i),
        name: String(p.name || ('Intern ' + (i + 1))).slice(0, 16),
        slot: p.slot == null ? i : p.slot,
        homeSlot: i,
        isHost: !!p.isHost,
        earned: 0, deals: 0, calls: 0,
        boostUntil: 0,
        seated: false,
        desk: null,
        callId: null,
        ready: false
      };
    });
    this.quota = quotaFor(this.shiftNumber, this.players.length);

    // Six desk phones. "ringing" means the phone is lit up and waiting to be picked up.
    this.phones = [];
    for (var d = 0; d < CONFIG.DESKS; d++) {
      this.phones.push({ desk: d, ringing: false, ringLeft: 0, ringAge: 0 });
    }

    this.ringTimer = 0.9;
    this.nextChaosIn = 24 + this.rng() * 5;
    this._ringingSeen = [];
    this._updateRingingSeen();
  }

  ShiftEngine.prototype._player = function (id) {
    for (var i = 0; i < this.players.length; i++) { if (this.players[i].id === id) { return this.players[i]; } }
    return null;
  };

  ShiftEngine.prototype._occupiedDesk = function (desk, exceptId) {
    for (var i = 0; i < this.players.length; i++) {
      var p = this.players[i];
      if (p.id !== exceptId && p.seated && p.desk === desk) { return true; }
    }
    return false;
  };

  ShiftEngine.prototype._freeDesk = function (prefer) {
    if (prefer != null && !this._occupiedDesk(prefer, null)) { return prefer; }
    var start = (prefer == null ? 0 : prefer + 1) % CONFIG.DESKS;
    for (var i = 0; i < CONFIG.DESKS; i++) {
      var d = (start + i) % CONFIG.DESKS;
      if (!this._occupiedDesk(d, null)) { return d; }
    }
    return null;
  };

  ShiftEngine.prototype._pickCaller = function () {
    var pool = CALLERS.filter(function (c) {
      if (c.minShift && this.shiftNumber < c.minShift) { return false; }
      return true;
    }, this);
    var fresh = pool.filter(function (c) { return this.recentCallers.indexOf(c.id) === -1; }, this);
    var use = fresh.length ? fresh : pool;
    var total = 0;
    var i;
    for (i = 0; i < use.length; i++) { total += (use[i].weight || 8); }
    var roll = this.rng() * total;
    for (i = 0; i < use.length; i++) {
      roll -= (use[i].weight || 8);
      if (roll <= 0) { return use[i]; }
    }
    return use[use.length - 1];
  };

  ShiftEngine.prototype._createCall = function (p, desk, caller) {
    var rounds = caller.rounds;
    var call = {
      id: 'c' + (this.nextCallId++),
      callerId: caller.id,
      playerId: p.id,
      desk: desk,
      round: 0,
      trust: caller.startTrust == null ? 45 : caller.startTrust,
      patience: caller.patience,
      patienceMax: caller.patience,
      phase: 'active',
      line: caller.opening,
      options: rounds[0].options,
      lastExchange: null,
      transcript: [{ speaker: 'caller', text: caller.opening }],
      honestCount: 0,
      startedAt: this.clock,
      endedReason: null,
      resultText: '',
      outcome: null
    };
    this.calls[call.id] = call;
    p.callId = call.id;
    p.seated = true;
    p.desk = desk;
    this.stats.calls++;
    p.calls++;
    this.recentCallers.push(caller.id);
    if (this.recentCallers.length > 4) { this.recentCallers.shift(); }
    return call;
  };

  ShiftEngine.prototype._activeCall = function (p) {
    if (!p || !p.callId) { return null; }
    var c = this.calls[p.callId];
    return c && c.phase === 'active' ? c : null;
  };

  /* ---------- Desk and phone actions ---------- */

  ShiftEngine.prototype.sitDesk = function (playerId, desk) {
    if (this.phase !== 'active') { return { ok: false, reason: 'not-active' }; }
    var p = this._player(playerId);
    if (!p) { return { ok: false, reason: 'no-player' }; }
    desk = desk == null ? -1 : desk | 0;
    if (desk < 0 || desk >= CONFIG.DESKS) { return { ok: false, reason: 'bad-desk' }; }
    if (this._activeCall(p)) { return { ok: false, reason: 'on-call' }; }
    if (p.callId) { this.dismissCall(playerId); }
    if (this._occupiedDesk(desk, playerId)) { return { ok: false, reason: 'occupied' }; }
    p.seated = true;
    p.desk = desk;
    return { ok: true, desk: desk };
  };

  ShiftEngine.prototype.standPlayer = function (playerId) {
    var p = this._player(playerId);
    if (!p) { return { ok: false, reason: 'no-player' }; }
    if (!p.seated && !p.callId) { return { ok: false, reason: 'not-seated' }; }
    var call = p.callId ? this.calls[p.callId] : null;
    if (call && call.phase === 'active') {
      this._endFail(call, 'voluntary');
    } else if (call) {
      delete this.calls[call.id];
      p.callId = null;
    }
    p.seated = false;
    p.desk = null;
    return { ok: true };
  };

  ShiftEngine.prototype._phoneForDesk = function (desk) {
    return this.phones[desk] || null;
  };

  ShiftEngine.prototype.answerDesk = function (playerId, desk) {
    if (this.phase !== 'active') { return { ok: false, reason: 'not-active' }; }
    var p = this._player(playerId);
    if (!p) { return { ok: false, reason: 'no-player' }; }
    if (p.callId) {
      if (this._activeCall(p)) { return { ok: false, reason: 'on-call' }; }
      this.dismissCall(playerId);
    }
    desk = desk == null ? -1 : desk | 0;
    var phone = this._phoneForDesk(desk);
    if (!phone || desk < 0 || desk >= CONFIG.DESKS) { return { ok: false, reason: 'bad-desk' }; }
    if (!phone.ringing) { return { ok: false, reason: 'not-ringing' }; }
    if (p.seated && p.desk !== desk) { return { ok: false, reason: 'stand-up-first' }; }
    if (this._occupiedDesk(desk, playerId)) { return { ok: false, reason: 'occupied' }; }
    phone.ringing = false;
    phone.ringLeft = 0;
    phone.ringAge = 0;
    var caller = this._pickCaller();
    var call = this._createCall(p, desk, caller);
    this._updateRingingSeen();
    return { ok: true, callId: call.id, callerId: caller.id };
  };

  // Pick up from your own computer: take the oldest ringing line if one exists,
  // otherwise open a fresh call at your desk. You stay seated where you are.
  ShiftEngine.prototype.answerNext = function (playerId) {
    if (this.phase !== 'active') { return { ok: false, reason: 'not-active' }; }
    var p = this._player(playerId);
    if (!p) { return { ok: false, reason: 'no-player' }; }
    if (p.callId) {
      if (this._activeCall(p)) { return { ok: false, reason: 'on-call' }; }
      this.dismissCall(playerId);
    }
    if (p.seated && p.desk != null && this._occupiedDesk(p.desk, playerId)) {
      p.seated = false;
      p.desk = null;
    }
    // Silence the oldest ringing phone, if there is one.
    var oldest = null;
    for (var i = 0; i < this.phones.length; i++) {
      var ph = this.phones[i];
      if (ph.ringing && (!oldest || ph.ringAge > oldest.ringAge)) { oldest = ph; }
    }
    if (oldest) { oldest.ringing = false; oldest.ringLeft = 0; oldest.ringAge = 0; }

    var target = p.seated && p.desk != null ? p.desk : p.homeSlot;
    if (target == null || target < 0 || target >= CONFIG.DESKS || this._occupiedDesk(target, playerId)) {
      target = this._freeDesk(target == null ? 0 : target);
    }
    if (target == null) { return { ok: false, reason: 'no-desk' }; }
    var caller = this._pickCaller();
    var call = this._createCall(p, target, caller);
    this._updateRingingSeen();
    return { ok: true, callId: call.id, callerId: caller.id };
  };

  /* ---------- Call actions ---------- */

  ShiftEngine.prototype.choose = function (playerId, optionIndex) {
    var p = this._player(playerId);
    var call = this._activeCall(p);
    if (!call) { return { ok: false, reason: 'no-active-call' }; }
    var idx = optionIndex | 0;
    if (idx < 0 || idx >= call.options.length) { return { ok: false, reason: 'bad-option' }; }
    var caller = callerById(call.callerId);
    if (!caller) { return { ok: false, reason: 'no-caller' }; }
    var opt = call.options[idx];
    var before = call.trust;
    call.trust = clamp(call.trust + (opt.trust || 0), 0, 100);
    if (opt.honest) { call.honestCount++; }
    call.lastExchange = { you: opt.text, caller: opt.reply };
    call.transcript.push({ speaker: 'you', text: opt.text });
    call.transcript.push({ speaker: 'caller', text: opt.reply });
    if (call.transcript.length > 16) { call.transcript = call.transcript.slice(-16); }
    call.line = opt.reply;
    call.options = [];

    var result = { ok: true, trustBefore: before, trustAfter: call.trust, delta: call.trust - before, ended: false, outcome: null };

    if (call.trust <= 0) {
      this._endFail(call, 'trust', { preserveLine: true });
      result.ended = true;
      result.outcome = call.outcome;
      return result;
    }

    call.round++;
    if (call.round < caller.rounds.length) {
      var r = caller.rounds[call.round];
      call.line = r.line;
      call.options = r.options;
      call.patience = call.patienceMax;
      return result;
    }

    // No more rounds: either the boss test resolves, or the caller gets bored.
    if (caller.twist === 'boss') {
      this._endBoss(call);
    } else {
      this._endFail(call, 'rounds', { preserveLine: false });
    }
    result.ended = true;
    result.outcome = call.outcome;
    return result;
  };

  ShiftEngine.prototype.closeDeal = function (playerId) {
    var p = this._player(playerId);
    var call = this._activeCall(p);
    if (!call) { return { ok: false, reason: 'no-active-call' }; }
    var caller = callerById(call.callerId);
    if (!caller) { return { ok: false, reason: 'no-caller' }; }
    if (caller.twist === 'boss' || call.trust < caller.closeTrust) { return { ok: false, reason: 'trust-too-low' }; }

    call.phase = 'ended';
    call.endedReason = 'closed';
    call.options = [];
    call.line = caller.closeLine || 'Deal!';
    var outcome;

    if (caller.twist === 'police') {
      var fine = CONFIG.POLICE_FINE;
      this.money = Math.max(0, this.money - fine);
      this.heat = Math.min(CONFIG.MAX_HEAT, this.heat + CONFIG.POLICE_HEAT);
      this.bossMood = clamp(this.bossMood - 6, 0, 100);
      this.stats.copBusted++;
      call.resultText = 'BUSTED! "Sal" is undercover police. Fine: -$' + fine + '. Heat +' + CONFIG.POLICE_HEAT + '.';
      outcome = { kind: 'police', reason: 'police', amount: 0, fine: fine, heatAdded: CONFIG.POLICE_HEAT };
    } else {
      var amount = quoteFor(caller, call.trust);
      this.money += amount;
      p.earned += amount;
      p.deals++;
      this.stats.deals++;
      if (amount > this.stats.bestDeal) { this.stats.bestDeal = amount; }
      this.bossMood = clamp(this.bossMood + 2, 0, 100);
      call.resultText = 'Deal closed! +$' + amount + '. ' + (caller.id === 'gertie' ? 'The cat was never there. That is the point.' : 'Another happy imaginary customer.');
      outcome = { kind: 'deal', reason: 'closed', amount: amount };
    }
    call.outcome = outcome;
    return { ok: true, outcome: outcome };
  };

  ShiftEngine.prototype.hangUp = function (playerId) {
    var p = this._player(playerId);
    var call = this._activeCall(p);
    if (!call) { return { ok: false, reason: 'no-active-call' }; }
    this._endFail(call, 'voluntary');
    return { ok: true, outcome: call.outcome };
  };

  ShiftEngine.prototype.dismissCall = function (playerId) {
    var p = this._player(playerId);
    if (!p || !p.callId) { return { ok: false, reason: 'no-call' }; }
    var call = this.calls[p.callId];
    if (call && call.phase === 'active') { return { ok: false, reason: 'call-still-active' }; }
    delete this.calls[p.callId];
    p.callId = null;
    return { ok: true };
  };

  ShiftEngine.prototype._endFail = function (call, reason, opts) {
    opts = opts || {};
    var p = this._player(call.playerId);
    var caller = callerById(call.callerId);
    call.phase = 'ended';
    call.endedReason = reason;
    call.options = [];
    call.patience = Math.max(0, call.patience);
    var outcome = { kind: 'fail', reason: reason, amount: 0 };
    var line = caller ? caller.hangupLine : 'Click.';

    if (reason === 'patience') {
      this.stats.failed++;
      if (call.trust >= 40 && p) {
        var gift = 15;
        this.money += gift;
        p.earned += gift;
        this.bossMood = clamp(this.bossMood - 2, 0, 100);
        call.resultText = 'Patience ran out. The caller left a $15 pity tip.';
        outcome.amount = gift;
      } else {
        this.bossMood = clamp(this.bossMood - 4, 0, 100);
        call.resultText = 'Patience ran out. The caller hung up. No deal.';
      }
    } else if (reason === 'trust') {
      this.stats.failed++;
      this.bossMood = clamp(this.bossMood - 4, 0, 100);
      call.resultText = 'Trust hit zero. The caller hung up. No deal.';
      if (opts.preserveLine) { line = call.line; }
    } else if (reason === 'rounds') {
      this.stats.failed++;
      this.bossMood = clamp(this.bossMood - 3, 0, 100);
      call.resultText = 'The caller got bored and hung up. No deal.';
      line = caller ? caller.hangupLine : 'Click.';
    } else if (reason === 'voluntary') {
      this.stats.failed++;
      this.stats.hangups++;
      this.bossMood = clamp(this.bossMood - 3, 0, 100);
      call.resultText = 'You hung up. No deal.';
      line = 'Click.';
    } else if (reason === 'shiftOver') {
      call.resultText = 'Shift over. The call dropped.';
      line = caller ? caller.hangupLine : 'Click.';
    }
    if (!opts.preserveLine && reason !== 'voluntary') { call.line = line; }
    call.outcome = outcome;
    return outcome;
  };

  ShiftEngine.prototype._endBoss = function (call) {
    var p = this._player(call.playerId);
    var caller = callerById(call.callerId);
    call.phase = 'ended';
    call.endedReason = 'boss';
    call.options = [];
    var needed = caller.honestNeeded || 2;
    var pass = call.honestCount >= needed;
    if (pass) {
      var bonus = caller.bonus || CONFIG.BOSS_BONUS;
      this.money += bonus;
      if (p) { p.earned += bonus; }
      this.stats.bossPassed++;
      this.bossMood = clamp(this.bossMood + 8, 0, 100);
      call.line = caller.bossPassLine;
      call.resultText = 'Barry was testing you! Honesty bonus: +$' + bonus + '.';
      call.outcome = { kind: 'bossPass', reason: 'boss', amount: bonus };
    } else {
      this.stats.bossFailed++;
      this.bossMood = clamp(this.bossMood - 4, 0, 100);
      call.line = caller.bossFailLine;
      call.resultText = 'Barry was testing you. You were not honest enough. No bonus.';
      call.outcome = { kind: 'bossFail', reason: 'boss', amount: 0 };
    }
  };

  /* ---------- Chaos events ---------- */

  ShiftEngine.prototype._chaosInterval = function () {
    var n = Math.max(1, this.players.length);
    return n === 1 ? (34 + this.rng() * 10) : (28 + this.rng() * 8);
  };

  ShiftEngine.prototype._startChaos = function () {
    var typeRoll = Math.floor(this.rng() * CHAOS.length);
    // Avoid repeating the last event type if we can.
    if (this._lastChaosType && CHAOS[typeRoll].type === this._lastChaosType) { typeRoll = (typeRoll + 1) % CHAOS.length; }
    var def = CHAOS[typeRoll];
    this._lastChaosType = def.type;
    this.chaos = {
      id: 'ev' + (this.nextChaosId++),
      type: def.type,
      title: def.title,
      text: def.text,
      instruction: def.instruction,
      target: def.target,
      icon: def.icon,
      marker: def.marker.slice(),
      duration: def.duration,
      timeLeft: def.duration,
      age: 0,
      reward: def.reward,
      penalty: def.penalty
    };
    if (def.type === 'power') { this.powerBlipLeft = 10; }
    return this.chaos;
  };

  ShiftEngine.prototype._resolveChaos = function (success, playerId) {
    if (!this.chaos) { return null; }
    var ev = this.chaos;
    var p = playerId ? this._player(playerId) : null;
    var text;
    if (success) {
      this.money += ev.reward;
      this.bossMood = clamp(this.bossMood + 2, 0, 100);
      this.stats.chaosDone++;
      if (p) { p.earned += ev.reward; }
      if (ev.type === 'coffee') {
        if (p) { p.boostUntil = this.clock + 20; }
        text = 'Coffee acquired! ' + (p ? p.name + ' is ' : '') + 'faster for 20 seconds. Team +$' + ev.reward + '.';
      } else {
        text = ev.title.replace('!', '') + ' handled! Team +$' + ev.reward + '.';
      }
      if (ev.type === 'power') { this.powerBlipLeft = Math.min(this.powerBlipLeft, 1.5); }
    } else {
      this.money = Math.max(0, this.money - ev.penalty);
      this.bossMood = clamp(this.bossMood - 5, 0, 100);
      this.stats.chaosFailed++;
      text = ev.penalty > 0 ? (ev.title.replace('!', '') + ' not handled in time. Team -$' + ev.penalty + '.') : (ev.title.replace('!', '') + ' missed. No coffee, no boost.');
      if (ev.type === 'power') { this.powerBlipLeft = Math.min(this.powerBlipLeft, 1.5); }
    }
    this.chaosFlash = { seq: ++this.flashSeq, ok: !!success, title: ev.title, text: text };
    this.chaos = null;
    this.nextChaosIn = this.clock + this._chaosInterval();
    return this.chaosFlash;
  };

  ShiftEngine.prototype.resolveChaos = function (playerId) {
    if (this.phase !== 'active' || !this.chaos) { return { ok: false, reason: 'no-chaos' }; }
    var p = this._player(playerId);
    if (!p) { return { ok: false, reason: 'no-player' }; }
    if (p.callId) { return { ok: false, reason: 'busy-on-call' }; }
    if (!p.seated) {
      // standing next to the target is checked by the client/world interaction layer
      var flash = this._resolveChaos(true, playerId);
      return { ok: true, flash: flash };
    }
    return { ok: false, reason: 'busy-seated' };
  };

  /* ---------- Shift timer, phones, main tick ---------- */

  ShiftEngine.prototype._updateRingingSeen = function () {
    var seen = [];
    for (var i = 0; i < this.phones.length; i++) {
      if (this.phones[i].ringing) { seen.push(i); }
    }
    this._ringingSeen = seen;
  };

  ShiftEngine.prototype._spawnPhoneRing = function () {
    var n = Math.max(1, this.players.length);
    var maxRinging = n <= 2 ? 2 : (n <= 4 ? 3 : 4);
    var ringingNow = 0;
    var free = [];
    for (var i = 0; i < this.phones.length; i++) {
      if (this.phones[i].ringing) { ringingNow++; }
      if (!this._occupiedDesk(i, null)) { free.push(i); }
    }
    if (ringingNow >= maxRinging || !free.length) { return false; }
    var desk = free[Math.floor(this.rng() * free.length)];
    var ph = this.phones[desk];
    ph.ringing = true;
    ph.ringLeft = 16 + n * 2;
    ph.ringAge = 0;
    return true;
  };

  ShiftEngine.prototype.tick = function (dt) {
    if (this.phase !== 'active') { return; }
    dt = Math.max(0, Math.min(dt || 0, 0.5));
    if (!dt) { return; }
    this.clock += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.powerBlipLeft > 0) { this.powerBlipLeft = Math.max(0, this.powerBlipLeft - dt); }

    // Call patience.
    var ids = Object.keys(this.calls);
    for (var i = 0; i < ids.length; i++) {
      var call = this.calls[ids[i]];
      if (call.phase !== 'active') { continue; }
      call.patience = Math.max(0, call.patience - dt);
      if (call.patience <= 0) { this._endFail(call, 'patience'); }
    }

    // Ringing phones.
    for (var d = 0; d < this.phones.length; d++) {
      var ph = this.phones[d];
      if (!ph.ringing) { continue; }
      ph.ringLeft -= dt;
      ph.ringAge += dt;
      if (ph.ringLeft <= 0) {
        ph.ringing = false;
        ph.ringLeft = 0;
        ph.ringAge = 0;
        this.bossMood = clamp(this.bossMood - 1, 0, 100);
      }
    }
    this.ringTimer -= dt;
    if (this.ringTimer <= 0) {
      this._spawnPhoneRing();
      var n = Math.max(1, this.players.length);
      var base = clamp(5.0 - 0.4 * (n - 1), 2.8, 5.0);
      this.ringTimer = base + this.rng() * 1.2 - 0.4;
    }

    // Chaos events.
    if (this.chaos) {
      this.chaos.timeLeft -= dt;
      this.chaos.age += dt;
      if (this.chaos.timeLeft <= 0) {
        this.chaos.timeLeft = 0;
        this._resolveChaos(false, null);
      }
    } else if (this.clock >= this.nextChaosIn && this.timeLeft > 22) {
      // In solo play, wait until the player is not in the middle of a call.
      var anyoneFree = this.players.some(function (p) { return !p.callId; });
      if (anyoneFree) { this._startChaos(); }
    }

    this._updateRingingSeen();

    if (this.timeLeft <= 0) { this.finishShift(); }
  };

  ShiftEngine.prototype.finishShift = function () {
    if (this.phase !== 'active') { return this.results; }
    var ids = Object.keys(this.calls);
    for (var i = 0; i < ids.length; i++) {
      var call = this.calls[ids[i]];
      if (call.phase === 'active') { this._endFail(call, 'shiftOver'); }
    }
    this.calls = {};
    for (var j = 0; j < this.players.length; j++) {
      var p = this.players[j];
      p.callId = null;
      p.seated = false;
      p.desk = null;
    }
    for (var d = 0; d < this.phones.length; d++) { this.phones[d].ringing = false; this.phones[d].ringLeft = 0; }
    this.chaos = null;
    this.powerBlipLeft = 0;
    this.timeLeft = 0;

    var met = this.money >= this.quota;
    var bonus = met ? Math.round((this.quota * CONFIG.BONUS_RATE) / 10) * 10 : 0;
    this.bossMood = clamp(this.bossMood + (met ? 10 : -6), 0, 100);
    var total = this.money + bonus;
    this.phase = 'results';
    this.results = {
      shiftNumber: this.shiftNumber,
      quota: this.quota,
      earned: this.money,
      bonus: bonus,
      total: total,
      met: met,
      bossMood: this.bossMood,
      heat: this.heat,
      stats: JSON.parse(JSON.stringify(this.stats)),
      nextQuota: quotaFor(this.shiftNumber + 1, Math.max(1, this.players.length)),
      bonusRate: CONFIG.BONUS_RATE,
      players: this.players.map(function (pl) {
        return { id: pl.id, name: pl.name, slot: pl.slot, earned: pl.earned, deals: pl.deals, calls: pl.calls, isHost: pl.isHost };
      })
    };
    return this.results;
  };

  ShiftEngine.prototype.removePlayer = function (playerId) {
    var idx = -1;
    for (var i = 0; i < this.players.length; i++) { if (this.players[i].id === playerId) { idx = i; break; } }
    if (idx === -1) { return false; }
    var p = this.players[idx];
    if (p.callId) { delete this.calls[p.callId]; p.callId = null; }
    this.players.splice(idx, 1);
    // Rebalance desk homes and quota for the players who stayed.
    for (var j = 0; j < this.players.length; j++) { this.players[j].homeSlot = j; }
    if (this.phase === 'active') {
      this.quota = quotaFor(this.shiftNumber, Math.max(1, this.players.length));
    }
    return true;
  };

  ShiftEngine.prototype.setReady = function (playerId, ready) {
    var p = this._player(playerId);
    if (!p) { return false; }
    p.ready = !!ready;
    return true;
  };

  /* ---------- Views for the UI and the network ---------- */

  ShiftEngine.prototype.serializeCall = function (call) {
    if (!call) { return null; }
    var caller = callerById(call.callerId);
    if (!caller) { return null; }
    var rounds = caller.rounds;
    var active = call.phase === 'active';
    return {
      id: call.id,
      callerId: caller.id,
      callerName: caller.name,
      face: caller.face,
      theme: caller.theme,
      tagline: caller.tagline,
      payout: caller.payout,
      round: Math.min(call.round + 1, rounds.length),
      totalRounds: rounds.length,
      trust: call.trust,
      closeTrust: caller.closeTrust,
      closeReady: active && caller.twist !== 'boss' && call.trust >= caller.closeTrust,
      closeQuote: active && caller.twist !== 'boss' ? quoteFor(caller, Math.max(call.trust, caller.closeTrust)) : 0,
      patience: active ? call.patience : 0,
      patienceMax: call.patienceMax,
      phase: call.phase,
      line: call.line,
      options: active ? call.options.map(function (o) { return { text: o.text, tag: o.tag || null }; }) : [],
      lastExchange: call.lastExchange,
      resultText: call.resultText,
      outcome: call.outcome,
      desk: call.desk,
      justTalk: caller.twist === 'boss'
    };
  };

  ShiftEngine.prototype.publicState = function (viewerId) {
    var self = this;
    var callsPublic = {};
    var players = this.players.map(function (p) {
      var c = p.callId ? self.calls[p.callId] : null;
      if (c) {
        var caller = callerById(c.callerId);
        callsPublic[p.id] = {
          callerName: caller ? caller.name : 'Caller',
          callerFace: caller ? caller.face : '☎',
          phase: c.phase,
          trust: c.trust,
          closeTrust: caller ? caller.closeTrust : 60,
          round: Math.min(c.round + 1, caller ? caller.rounds.length : 1),
          totalRounds: caller ? caller.rounds.length : 1
        };
      }
      return {
        id: p.id, name: p.name, slot: p.slot, homeSlot: p.homeSlot, isHost: p.isHost,
        earned: p.earned, deals: p.deals, calls: p.calls,
        seated: p.seated, desk: p.desk, onCall: !!c,
        boost: Math.max(0, +(p.boostUntil - self.clock).toFixed(2)),
        ready: !!p.ready
      };
    });
    var viewer = viewerId ? this._player(viewerId) : null;
    var myCall = viewer && viewer.callId ? this.calls[viewer.callId] : null;
    return {
      phase: this.phase,
      shiftNumber: this.shiftNumber,
      timeLeft: this.timeLeft,
      shiftSeconds: this.shiftSeconds,
      quota: this.quota,
      money: this.money,
      bossMood: this.bossMood,
      heat: this.heat,
      clock: this.clock,
      players: players,
      phones: this.phones.map(function (ph) { return { desk: ph.desk, ringing: ph.ringing, ringLeft: ph.ringLeft, ringAge: ph.ringAge }; }),
      callsPublic: callsPublic,
      chaos: this.chaos ? JSON.parse(JSON.stringify(this.chaos)) : null,
      chaosFlash: this.chaosFlash ? JSON.parse(JSON.stringify(this.chaosFlash)) : null,
      powerBlip: this.powerBlipLeft,
      you: { call: this.serializeCall(myCall) },
      results: this.results ? JSON.parse(JSON.stringify(this.results)) : null
    };
  };

  return {
    ShiftEngine: ShiftEngine,
    quotaFor: quotaFor,
    quoteFor: quoteFor,
    callerById: callerById,
    clamp: clamp,
    mulberry32: mulberry32
  };
});
