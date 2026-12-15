/* Scam Office - rule tests. Run: node tests/logic.test.js */
'use strict';

var assert = require('assert');
var D = require('../js/data.js');
var L = require('../js/logic.js');
var ShiftEngine = L.ShiftEngine;
var CONFIG = D.CONFIG;

var passed = 0;
var failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok  ' + name);
  } catch (e) {
    failed++;
    console.error('FAIL  ' + name);
    console.error('      ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n      ') : e));
  }
}

function newEngine(players, shiftNumber, seed, extra) {
  return new ShiftEngine(Object.assign({
    players: players || [{ id: 'p0', name: 'Tester', slot: 0, isHost: true }],
    shiftNumber: shiftNumber || 1,
    seed: seed == null ? 12345 : seed
  }, extra || {}));
}

function waitForRing(engine, maxTicks) {
  for (var i = 0; i < (maxTicks || 200); i++) {
    if (engine.phones.some(function (p) { return p.ringing; })) { return true; }
    engine.tick(0.05);
  }
  return false;
}

function tickFor(engine, seconds) {
  var steps = Math.ceil((Number(seconds) || 0) / 0.05);
  for (var i = 0; i < steps; i++) { engine.tick(0.05); }
}

function firstRingingDesk(engine) {
  for (var i = 0; i < engine.phones.length; i++) { if (engine.phones[i].ringing) { return i; } }
  return -1;
}

function callerVisibleScore(opt) {
  var score = opt.trust || 0;
  if (opt.honest) { score += 50; }
  if (opt.tag === 'RISKY') { score += 200; }
  return score;
}

function bestOptionIndex(raw) {
  var best = 0, bestScore = -1e9;
  for (var i = 0; i < raw.options.length; i++) {
    var s = callerVisibleScore(raw.options[i]);
    if (s > bestScore) { bestScore = s; best = i; }
  }
  return best;
}

// One reply with the same helper the debug/test code uses to pick a good answer.
// A small "human slip" chance makes the bot pick a random reply instead.
function botChoose(engine, raw) {
  if (engine.rng() < 0.18 && raw.options.length > 1) {
    return Math.floor(engine.rng() * raw.options.length);
  }
  return bestOptionIndex(raw);
}

// A human-paced auto-player: takes 1.2-1.5 seconds per reply, reads results,
// walks to events (4.5 s), and sometimes picks a random reply. No instant magic.
function runBotShift(playerCount, shiftNumber, seed) {
  var players = [];
  for (var i = 0; i < playerCount; i++) { players.push({ id: 'p' + i, name: 'Bot ' + (i + 1), slot: i, isHost: i === 0 }); }
  var engine = newEngine(players, shiftNumber, seed);
  var bots = {};
  engine.players.forEach(function (p) { bots[p.id] = { nextAt: 0, fixingId: null, fixAt: 0 }; });
  var guard = 0;
  var replyGap = 1.5, serviceGap = 1.2, eventTravel = 4.5;

  while (engine.phase === 'active' && guard++ < 20000) {
    var now = engine.clock, i2, p, b;

    // Send one free player to fix a chaos event. Events only start when someone is free.
    if (engine.chaos) {
      var anyoneFixing = false;
      for (i2 = 0; i2 < engine.players.length; i2++) { if (bots[engine.players[i2].id].fixingId === engine.chaos.id) { anyoneFixing = true; } }
      if (!anyoneFixing) {
        for (i2 = 0; i2 < engine.players.length; i2++) {
          p = engine.players[i2];
          if (!engine._activeCall(p) && !bots[p.id].fixingId) {
            bots[p.id].fixingId = engine.chaos.id;
            bots[p.id].fixAt = now + eventTravel;
            break;
          }
        }
      }
    }

    for (i2 = 0; i2 < engine.players.length; i2++) {
      p = engine.players[i2]; b = bots[p.id];
      if (b.fixingId && (!engine.chaos || engine.chaos.id !== b.fixingId)) {
        b.fixingId = null;
        b.nextAt = Math.max(b.nextAt, now + serviceGap);
      }
      var raw = engine._activeCall(p);
      if (raw) {
        if (now >= b.nextAt) {
          var caller = L.callerById(raw.callerId);
          if (caller.twist !== 'boss' && raw.trust >= caller.closeTrust) { engine.closeDeal(p.id); }
          else { engine.choose(p.id, botChoose(engine, raw)); }
          b.nextAt = now + replyGap;
        }
        continue;
      }
      if (p.callId) {
        if (now >= b.nextAt) { engine.dismissCall(p.id); b.nextAt = now + serviceGap; }
        continue;
      }
      if (b.fixingId) {
        if (p.seated) { engine.standPlayer(p.id); }
        if (now >= b.fixAt) {
          if (engine.chaos && engine.chaos.id === b.fixingId) { engine.resolveChaos(p.id); }
          b.fixingId = null;
          b.nextAt = now + serviceGap;
        }
        continue;
      }
      if (now >= b.nextAt) {
        var res = engine.answerNext(p.id);
        if (res.ok) { b.nextAt = now + serviceGap; }
        else { b.nextAt = now + 0.5; }
      }
    }
    engine.tick(0.05);
  }
  return { engine: engine, results: engine.results };
}

/* ------------------------------------------------------------------ */

console.log('\nCaller scripts');

test('at least 10 distinct callers with unique ids and funny fake themes', function () {
  assert.ok(D.CALLERS.length >= 10, 'need at least 10 callers');
  var ids = {};
  D.CALLERS.forEach(function (c) {
    assert.ok(!ids[c.id], 'duplicate caller id ' + c.id);
    ids[c.id] = true;
    assert.ok(c.name && c.face && c.tagline && c.opening, 'missing fields on ' + c.id);
    assert.ok(c.patience >= 8, 'patience too short on ' + c.id);
  });
});

test('every caller has 3-5 rounds and 3-4 replies per round', function () {
  D.CALLERS.forEach(function (c) {
    assert.ok(c.rounds.length >= 3 && c.rounds.length <= 5, c.id + ' rounds=' + c.rounds.length);
    c.rounds.forEach(function (r, i) {
      assert.ok(r.line && r.line.length > 8, c.id + ' round ' + i + ' line');
      assert.ok(r.options.length >= 3 && r.options.length <= 4, c.id + ' round ' + i + ' options=' + r.options.length);
      r.options.forEach(function (o, j) {
        assert.ok(o.text && o.reply, c.id + ' option ' + i + '/' + j);
        assert.ok(typeof o.trust === 'number', c.id + ' option trust ' + i + '/' + j);
      });
    });
  });
});

test('every normal caller can be talked up to the close threshold', function () {
  D.CALLERS.forEach(function (c) {
    if (c.twist) { return; }
    var trust = c.startTrust == null ? 45 : c.startTrust;
    var best = trust;
    c.rounds.forEach(function (r) {
      trust = L.clamp(trust + Math.max.apply(null, r.options.map(function (o) { return o.trust || 0; })), 0, 100);
      best = Math.max(best, trust);
    });
    assert.ok(best >= c.closeTrust, c.id + ' max trust ' + best + ' < close ' + c.closeTrust);
    var low = L.quoteFor(c, c.closeTrust);
    var high = L.quoteFor(c, 100);
    assert.ok(low >= c.payout * 0.7 - 5 && low <= c.payout, c.id + ' low quote ' + low);
    assert.ok(high >= low && high <= c.payout + 0.01, c.id + ' high quote ' + high);
  });
});

test('twist callers exist: undercover police and the boss in disguise', function () {
  var police = D.CALLERS.filter(function (c) { return c.twist === 'police'; });
  var boss = D.CALLERS.filter(function (c) { return c.twist === 'boss'; });
  assert.ok(police.length >= 1, 'need a police caller');
  assert.ok(boss.length >= 1, 'need a boss test caller');
  assert.ok(police[0].payout > 0, 'police caller has a tempting payout');
  assert.ok(boss[0].bonus >= 100, 'boss test has a bonus');
  assert.ok(boss[0].closeTrust > 100, 'boss test has no close button');
});

test('payout bands differ across callers', function () {
  var bands = {};
  D.CALLERS.forEach(function (c) { if (c.payout > 0) { bands[c.payout] = true; } });
  assert.ok(Object.keys(bands).length >= 8, 'need a mix of payouts');
});

console.log('\nQuota rules');

test('quota scales with players and shifts', function () {
  assert.strictEqual(L.quotaFor(1, 1), 1500);
  assert.strictEqual(L.quotaFor(2, 1), 1900);
  assert.strictEqual(L.quotaFor(3, 1), 2300);
  assert.strictEqual(L.quotaFor(1, 2), 2700);
  assert.strictEqual(L.quotaFor(1, 6), 7500);
  assert.ok(L.quotaFor(2, 1) > L.quotaFor(1, 1), 'quota grows each shift');
  assert.ok(L.quotaFor(1, 3) > L.quotaFor(1, 2), 'quota grows with players');
  assert.strictEqual(CONFIG.SHIFT_SECONDS, 360);
});

test('engine starts with the right quota, timer, phones and boss mood', function () {
  var e = newEngine([{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B' }], 2, 7);
  assert.strictEqual(e.phase, 'active');
  assert.strictEqual(e.quota, L.quotaFor(2, 2));
  assert.strictEqual(e.timeLeft, 360);
  assert.strictEqual(e.phones.length, 6);
  assert.strictEqual(e.players[1].homeSlot, 1);
  assert.ok(e.bossMood > 0 && e.bossMood <= 100);
  assert.ok(e.players.every(function (p) { return !p.seated && !p.callId; }));
});

console.log('\nCalls');

test('a phone rings, can be answered, and seats the caller', function () {
  var e = newEngine(null, 1, 11);
  assert.ok(waitForRing(e), 'phone should ring');
  var desk = firstRingingDesk(e);
  var res = e.answerDesk('p0', desk);
  assert.ok(res.ok, 'answerDesk failed: ' + res.reason);
  assert.strictEqual(e.phones[desk].ringing, false);
  var p = e._player('p0');
  assert.ok(p.callId && p.seated && p.desk === desk);
  var call = e.publicState('p0').you.call;
  assert.ok(call && call.phase === 'active');
  assert.ok(call.options.length >= 3 && call.options.length <= 4);
  assert.ok(call.line.length > 0);
  assert.ok(call.closeTrust >= 50);
  // Other viewers do not get this player's private call panel.
  assert.strictEqual(e.publicState('someone-else').you.call, null);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(e.publicState('p0'))).you.call.id, call.id);
});

test('trust goes up and down with replies, and the round advances', function () {
  var e = newEngine(null, 1, 21);
  e._pickCaller = function () { return L.callerById('gertie'); };
  waitForRing(e);
  e.answerDesk('p0', firstRingingDesk(e));
  var call = e.publicState('p0').you.call;
  var before = call.trust;
  var r = e.choose('p0', 0);
  assert.ok(r.ok && r.delta > 0, 'good reply raises trust');
  call = e.publicState('p0').you.call;
  assert.strictEqual(call.trust, before + r.delta);
  assert.strictEqual(call.round, 2);
  r = e.choose('p0', 0); // round 2 best reply
  assert.ok(r.ok && r.delta > 0);
  r = e.choose('p0', 2); // round 3: "It only scratches bad curtains" (-8)
  assert.ok(r.ok && r.delta < 0, 'bad reply lowers trust');
  assert.strictEqual(e.publicState('p0').you.call.round, 4);
  assert.ok(e.publicState('p0').you.call.trust < 71);
});

test('close button appears when trust is high enough and pays the right amount', function () {
  var e = newEngine(null, 1, 31);
  e._pickCaller = function () { return L.callerById('gertie'); };
  waitForRing(e);
  e.answerDesk('p0', firstRingingDesk(e));
  assert.strictEqual(e.publicState('p0').you.call.closeReady, false);
  assert.strictEqual(e.closeDeal('p0').ok, false, 'cannot close with low trust');
  e.choose('p0', 0); // +14 -> 59
  assert.strictEqual(e.publicState('p0').you.call.closeReady, false);
  e.choose('p0', 0); // +12 -> 71
  var view = e.publicState('p0').you.call;
  assert.strictEqual(view.closeReady, true);
  assert.ok(view.closeQuote > 0);
  var expected = L.quoteFor(L.callerById('gertie'), 71);
  assert.strictEqual(view.closeQuote, expected);
  var res = e.closeDeal('p0');
  assert.ok(res.ok);
  assert.strictEqual(res.outcome.kind, 'deal');
  assert.strictEqual(res.outcome.amount, expected);
  assert.strictEqual(e.money, expected);
  assert.strictEqual(e.players[0].earned, expected);
  assert.strictEqual(e.stats.deals, 1);
  view = e.publicState('p0').you.call;
  assert.strictEqual(view.phase, 'ended');
  assert.ok(view.resultText.indexOf('Deal closed') === 0);
  assert.ok(e.bossMood > 75, 'boss mood rises a little on a deal');
  // Dismiss leaves the player seated at the desk, ready for the next call.
  assert.ok(e.dismissCall('p0').ok);
  assert.strictEqual(e.publicState('p0').you.call, null);
  assert.strictEqual(e.players[0].seated, true);
  assert.ok(e.answerNext('p0').ok, 'can answer another call from the desk');
});

test('patience runs out and gives only a small pity tip', function () {
  var e = newEngine(null, 1, 41);
  e._pickCaller = function () { return L.callerById('chad'); };
  waitForRing(e);
  e.answerDesk('p0', firstRingingDesk(e));
  tickFor(e, 20);
  var call = e.publicState('p0').you.call;
  assert.strictEqual(call.phase, 'ended');
  assert.strictEqual(call.outcome.kind, 'fail');
  assert.strictEqual(call.outcome.reason, 'patience');
  assert.strictEqual(call.outcome.amount, 15);
  assert.strictEqual(e.money, 15);
  assert.ok(e.bossMood < 75, 'boss mood drops a little');
  assert.ok(call.resultText.indexOf('pity tip') !== -1);
});

test('running out of rounds without closing ends the call with no money', function () {
  var e = newEngine(null, 1, 51);
  e._pickCaller = function () { return L.callerById('doug'); };
  waitForRing(e);
  e.answerDesk('p0', firstRingingDesk(e));
  e.choose('p0', 2); // bad reply
  e.choose('p0', 2);
  e.choose('p0', 2);
  var call = e.publicState('p0').you.call;
  assert.strictEqual(call.phase, 'ended');
  assert.strictEqual(call.outcome.reason, 'rounds');
  assert.strictEqual(e.money, 0);
});

test('voluntary hang-up ends the call and counts as a hang-up', function () {
  var e = newEngine(null, 1, 61);
  waitForRing(e);
  e.answerDesk('p0', firstRingingDesk(e));
  var mood = e.bossMood;
  var res = e.hangUp('p0');
  assert.ok(res.ok && res.outcome.kind === 'fail' && res.outcome.reason === 'voluntary');
  assert.strictEqual(e.money, 0);
  assert.strictEqual(e.stats.hangups, 1);
  assert.ok(e.bossMood < mood);
  assert.strictEqual(e.players[0].seated, true, 'hang-up leaves you at the desk');
});

test('answering from the desk takes the oldest ringing line or opens a new one', function () {
  var e = newEngine(null, 1, 71);
  waitForRing(e);
  assert.ok(e.sitDesk('p0', 0).ok);
  var res = e.answerNext('p0');
  assert.ok(res.ok);
  var call = e.publicState('p0').you.call;
  assert.strictEqual(call.desk, 0, 'call is taken at the player desk');
  assert.ok(e.calls[res.callId]);
  assert.ok(e.calls[res.callId].line.length > 0);
  e.dismissCall('p0');
  e.standPlayer('p0');
  e.phoneRinging = null;
  // After desks are seated by others, answerNext picks a free desk.
  var e2 = newEngine([{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B' }, { id: 'p2', name: 'C' }], 1, 72);
  e2.sitDesk('p1', 1); e2.sitDesk('p2', 2);
  var r2 = e2.answerNext('p0'); // p0 is standing, home desk 0 is free
  assert.ok(r2.ok);
  assert.strictEqual(e2.publicState('p0').you.call.desk, 0);
  assert.ok(e2.players[0].seated);
});

console.log('\nTwists');

test('undercover police: closing costs a fine and heat, with no payout', function () {
  var e = newEngine(null, 1, 81, { shiftSeconds: 999 });
  e._pickCaller = function () { return L.callerById('dibble'); };
  waitForRing(e);
  e.answerDesk('p0', firstRingingDesk(e));
  for (var i = 0; i < 8; i++) {
    var p = e._player('p0');
    var raw = e._activeCall(p);
    if (!raw) { break; }
    if (raw.trust >= L.callerById('dibble').closeTrust) { break; }
    // Pick the best normal (non-RISKY) reply.
    var idx = 0, bs = -999;
    raw.options.forEach(function (o, j) { if (o.tag !== 'RISKY' && o.trust > bs) { bs = o.trust; idx = j; } });
    e.choose('p0', idx);
  }
  var view = e.publicState('p0').you.call;
  assert.strictEqual(view.closeReady, true);
  assert.strictEqual(e.money, 0);
  var res = e.closeDeal('p0');
  assert.ok(res.ok);
  assert.strictEqual(res.outcome.kind, 'police');
  assert.strictEqual(res.outcome.fine, CONFIG.POLICE_FINE);
  assert.strictEqual(e.money, 0, 'fine is not paid out as income');
  assert.strictEqual(e.heat, CONFIG.POLICE_HEAT);
  assert.strictEqual(e.stats.copBusted, 1);
  assert.ok(e.bossMood < 75);
  var view2 = e.publicState('p0').you.call;
  assert.ok(view2.resultText.indexOf('BUSTED') === 0 && view2.resultText.indexOf('Fine') !== -1);
});

test('undercover police: asking for the badge makes him hang up, avoiding the fine', function () {
  var e = newEngine(null, 1, 82, { shiftSeconds: 999 });
  e._pickCaller = function () { return L.callerById('dibble'); };
  waitForRing(e);
  e.answerDesk('p0', firstRingingDesk(e));
  // Make it to round 4, then pick the RISKY badge option.
  e.choose('p0', 0); e.choose('p0', 0); e.choose('p0', 0);
  var raw = e._activeCall(e._player('p0'));
  var badge = -1;
  raw.options.forEach(function (o, i) { if (o.tag === 'RISKY') { badge = i; } });
  assert.ok(badge >= 0, 'badge option exists');
  var res = e.choose('p0', badge);
  assert.ok(res.ok && res.ended);
  assert.strictEqual(e._activeCall(e._player('p0')), null);
  assert.strictEqual(e.heat, 0, 'no heat when he hangs up');
  assert.strictEqual(e.money, 0);
  assert.strictEqual(e.publicState('p0').you.call.outcome.reason, 'trust');
  e.dismissCall('p0');
  assert.strictEqual(e.closeDeal('p0').ok, false);
});

test('boss in disguise: honesty gives a bonus and no close button is shown', function () {
  var e = newEngine(null, 2, 91, { shiftSeconds: 999 });
  e._pickCaller = function () { return L.callerById('barry'); };
  waitForRing(e);
  e.answerDesk('p0', firstRingingDesk(e));
  var guard = 0;
  while (e._activeCall(e._player('p0')) && guard++ < 10) {
    var raw = e._activeCall(e._player('p0'));
    assert.strictEqual(e.publicState('p0').you.call.closeReady, false, 'no close button on boss test');
    var honest = -1;
    raw.options.forEach(function (o, i) { if (o.honest) { honest = i; } });
    assert.ok(honest >= 0, 'an honest answer exists in every round');
    e.choose('p0', honest);
  }
  var call = e.publicState('p0').you.call;
  assert.strictEqual(call.phase, 'ended');
  assert.strictEqual(call.outcome.kind, 'bossPass');
  assert.strictEqual(call.outcome.amount, CONFIG.BOSS_BONUS);
  assert.strictEqual(e.money, CONFIG.BOSS_BONUS);
  assert.strictEqual(e.stats.bossPassed, 1);
  assert.ok(call.resultText.indexOf('Honesty bonus') !== -1);
  assert.ok(e.bossMood > 75);
});

test('boss in disguise: too many lies means no bonus', function () {
  var e = newEngine(null, 2, 92, { shiftSeconds: 999 });
  e._pickCaller = function () { return L.callerById('barry'); };
  waitForRing(e);
  e.answerDesk('p0', firstRingingDesk(e));
  for (var r = 0; r < 4; r++) {
    var raw = e._activeCall(e._player('p0'));
    var pick = -1;
    raw.options.forEach(function (o, i) { if (!o.honest && (pick === -1 || o.trust > raw.options[pick].trust)) { pick = i; } });
    e.choose('p0', pick);
  }
  var call = e.publicState('p0').you.call;
  assert.strictEqual(call.outcome.kind, 'bossFail');
  assert.strictEqual(e.money, 0);
  assert.strictEqual(e.stats.bossFailed, 1);
  assert.ok(e.bossMood < 75);
});

test('boss caller is not picked during shift 1', function () {
  for (var seed = 1; seed <= 30; seed++) {
    var e = newEngine(null, 1, seed, { shiftSeconds: 999 });
    for (var n = 0; n < 25; n++) {
      var c = e._pickCaller();
      assert.notStrictEqual(c.twist, 'boss', 'boss caller appeared on shift 1 (seed ' + seed + ')');
    }
  }
});

console.log('\nChaos events');

test('chaos events spawn during a shift and can be fixed with a team reward', function () {
  var e = newEngine(null, 1, 101, { shiftSeconds: 999 });
  for (var i = 0; i < 2000 && !e.chaos; i++) { e.tick(0.05); }
  assert.ok(e.chaos, 'an event should spawn');
  var ch = e.chaos;
  assert.ok(['virus', 'inspector', 'coffee', 'power'].indexOf(ch.type) !== -1);
  assert.ok(ch.timeLeft > 0 && ch.timeLeft <= ch.duration);
  var money = e.money;
  var r = e.resolveChaos('p0');
  assert.ok(r.ok, 'free player can fix the event');
  assert.strictEqual(e.chaos, null);
  assert.strictEqual(e.money, money + ch.reward, 'team gets the event reward');
  assert.ok(e.chaosFlash && e.chaosFlash.ok && e.chaosFlash.seq === 1);
  assert.strictEqual(e.stats.chaosDone, 1);
});

test('all four event types work: virus, inspector, coffee speed boost, power flicker', function () {
  D.CHAOS.forEach(function (def) {
    var e = newEngine(null, 1, 102, { shiftSeconds: 999 });
    e.chaos = {
      id: 'ev-test', type: def.type, title: def.title, text: def.text, instruction: def.instruction, target: def.target, icon: def.icon,
      marker: def.marker.slice(), duration: def.duration, timeLeft: def.duration, age: 0, reward: def.reward, penalty: def.penalty
    };
    if (def.type === 'power') { e.powerBlipLeft = 10; }
    e.tick(0.05);
    if (def.type === 'power') { assert.ok(e.powerBlipLeft > 9, 'power blip timer runs'); }
    var r = e.resolveChaos('p0');
    assert.ok(r.ok);
    assert.strictEqual(e.money, def.reward, def.type + ' reward');
    if (def.type === 'coffee') {
      assert.ok(e._player('p0').boostUntil > e.clock + 19, 'coffee gives about 20 seconds of speed');
      var st = e.publicState('p0');
      assert.ok(st.players[0].boost > 19 && st.players[0].boost <= 20);
      tickFor(e, 21);
      assert.strictEqual(e.publicState('p0').players[0].boost, 0, 'boost wears off');
    }
  });
});

test('a missed event costs money and boss mood, and a second player can fix it', function () {
  var e = newEngine([{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B' }], 1, 103, { shiftSeconds: 999 });
  for (var i = 0; i < 2000 && !e.chaos; i++) { e.tick(0.05); }
  assert.ok(e.chaos);
  var ch = e.chaos;
  ch.type = 'virus'; ch.title = 'VIRUS!'; ch.target = 'it'; ch.marker = [-9.55, 1.35, -2.2]; ch.reward = 60; ch.penalty = 40;
  e.money = 100;
  var mood = e.bossMood;
  ch.timeLeft = 0.02;
  e.tick(0.05);
  assert.strictEqual(e.chaos, null);
  assert.strictEqual(e.money, 60);
  assert.strictEqual(e.bossMood, mood - 5);
  assert.strictEqual(e.chaosFlash.ok, false);
  assert.strictEqual(e.stats.chaosFailed, 1);
  // Now a busy player cannot fix an event, but a free teammate can.
  e.chaos = { id: 'ev-2', type: 'coffee', title: 'COFFEE RUSH!', text: '', instruction: '', target: 'coffee', icon: 'C', marker: [9.55, 1.35, 4.9], duration: 16, timeLeft: 16, age: 0, reward: 20, penalty: 0 };
  e.answerNext('p0');
  assert.strictEqual(e.resolveChaos('p0').ok, false, 'busy player cannot fix');
  assert.ok(e.resolveChaos('p1').ok, 'free teammate can fix');
});

test('solo events wait for the player to finish their call', function () {
  var e = newEngine(null, 1, 104, { shiftSeconds: 999 });
  waitForRing(e);
  e.answerDesk('p0', firstRingingDesk(e));
  e.nextChaosIn = 0.1;
  tickFor(e, 1.0);
  assert.strictEqual(e.chaos, null, 'no event while the solo player is on a call');
  e._activeCall(e._player('p0')).patience = 99;
  assert.strictEqual(e.dismissCall('p0').ok, false, 'cannot dismiss an active call');
  assert.strictEqual(e.chaos, null);
  e.hangUp('p0'); e.dismissCall('p0');
  tickFor(e, 0.2);
  assert.ok(e.chaos, 'event starts once the solo player is free');
});

test('phone ring expires after its timer and slightly lowers boss mood', function () {
  var e = newEngine(null, 1, 105);
  waitForRing(e);
  var desk = firstRingingDesk(e);
  var mood = e.bossMood;
  e.ringTimer = 1e9; // stop new rings so we watch just this one expire
  tickFor(e, 21);
  assert.strictEqual(e.phones[desk].ringing, false, 'the old ring expires');
  assert.strictEqual(e.bossMood, mood - 1, 'boss mood drops by 1');
});

console.log('\nEnd of shift, bonus, next shift');

test('met quota: bonus of 15%, results totals and next quota', function () {
  var e = newEngine(null, 1, 111, { shiftSeconds: 5 });
  e.money = 1800;
  tickFor(e, 6);
  assert.strictEqual(e.phase, 'results');
  var r = e.results;
  assert.strictEqual(r.met, true);
  assert.strictEqual(r.earned, 1800);
  assert.strictEqual(r.bonus, Math.round((e.quota * 0.15) / 10) * 10);
  assert.strictEqual(r.bonus, 230);
  assert.strictEqual(r.total, 2030);
  assert.strictEqual(r.nextQuota, 1900);
  assert.ok(r.bossMood > 75);
  assert.ok(e.publicState('p0').results && e.publicState('p0').results.met === true);
  assert.strictEqual(e.tick(5), undefined);
  assert.strictEqual(e.phase, 'results');
});

test('missed quota: no bonus, boss mood drops, try again later', function () {
  var e = newEngine(null, 1, 112, { shiftSeconds: 3 });
  e.money = 1499;
  tickFor(e, 3.5);
  var r = e.results;
  assert.strictEqual(r.met, false);
  assert.strictEqual(r.bonus, 0);
  assert.strictEqual(r.total, 1499);
  assert.ok(r.bossMood < 75);
});

test('active calls are dropped cleanly when time runs out', function () {
  var e = newEngine(null, 1, 113, { shiftSeconds: 1 });
  e._pickCaller = function () { return L.callerById('gertie'); };
  waitForRing(e, 30);
  e.answerDesk('p0', firstRingingDesk(e));
  e.choose('p0', 0);
  tickFor(e, 2);
  assert.strictEqual(e.phase, 'results');
  assert.strictEqual(e.money, 0, 'unfinished call pays nothing');
  assert.strictEqual(Object.keys(e.calls).length, 0);
  assert.strictEqual(e.players[0].seated, false);
  assert.strictEqual(e.publicState('p0').you.call, null);
});

test('a player can be removed mid-shift and quota rebalances for the rest', function () {
  var e = newEngine([{ id: 'p0', name: 'A', slot: 0 }, { id: 'p1', name: 'B', slot: 1 }, { id: 'p2', name: 'C', slot: 2 }], 1, 121);
  assert.strictEqual(e.quota, L.quotaFor(1, 3));
  e.sitDesk('p0', 0); e.sitDesk('p2', 2);
  e.answerNext('p2');
  assert.ok(e.removePlayer('p2'));
  assert.strictEqual(e.players.length, 2);
  assert.strictEqual(e.quota, L.quotaFor(1, 2), 'quota uses remaining players');
  assert.strictEqual(e.players[1].homeSlot, 1);
  assert.strictEqual(Object.keys(e.calls).length, 0, 'the removed player call is gone');
  assert.strictEqual(e.removePlayer('nope'), false);
});

console.log('\nBalance: automatic full shifts');

[1, 2, 3].forEach(function (shiftNumber) {
  test('solo bot can clear shift ' + shiftNumber + ' on 5 different random seeds', function () {
    var seeds = [11, 22, 33, 44, 55];
    var report = [];
    seeds.forEach(function (seed) {
      var out = runBotShift(1, shiftNumber, seed);
      assert.ok(out.results, 'shift ended');
      report.push(out.results.earned + '/' + out.results.quota + ' deals=' + out.results.stats.deals + ' ev=' + out.results.stats.chaosDone + '/' + out.results.stats.chaosFailed);
      assert.ok(out.results.met, 'shift ' + shiftNumber + ' seed ' + seed + ' missed: ' + out.results.earned + '/' + out.results.quota);
      assert.ok(out.results.bonus > 0, 'bonus paid');
    });
    console.log('        ' + report.join(' | '));
  });
});

test('solo bot quota margin is healthy on shift 1 (no lucky seed needed)', function () {
  var ratios = [];
  for (var seed = 100; seed < 120; seed++) {
    var out = runBotShift(1, 1, seed);
    ratios.push(out.results.earned / out.results.quota);
    assert.ok(out.results.met, 'seed ' + seed + ' earned ' + out.results.earned + ' < ' + out.results.quota);
  }
  var avg = ratios.reduce(function (a, b) { return a + b; }, 0) / ratios.length;
  var min = Math.min.apply(null, ratios);
  console.log('        shift 1 bot average = ' + (avg * 100).toFixed(0) + '% of quota, worst = ' + (min * 100).toFixed(0) + '%');
  assert.ok(avg > 1.25, 'solo shift 1 should be comfortable, not pixel-perfect');
});

test('2 and 6 player bot teams can clear shift 1', function () {
  [2, 6].forEach(function (n) {
    var out = runBotShift(n, 1, 777 + n);
    console.log('        ' + n + ' players: ' + out.results.earned + '/' + out.results.quota + ' deals=' + out.results.stats.deals);
    assert.ok(out.results.met, n + ' players missed: ' + out.results.earned + '/' + out.results.quota);
  });
});

console.log('\nSummary: ' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) { process.exitCode = 1; }
