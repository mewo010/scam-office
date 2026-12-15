/* Scam Office - WebRTC rooms with PeerJS. No backend of our own.
 * Default is the free public PeerJS broker (0.peerjs.com). A backup broker is tried if the first one fails.
 * A test can override window.SCAM_BROKERS before this file loads.
 */
(function (root) {
  'use strict';

  var PREFIX = 'scamoffice-';
  var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, so codes read aloud are easy
  var DEFAULT_BROKERS = [
    { name: 'PeerJS cloud', opts: { debug: 0 } },
    { name: 'PeerJS backup', opts: { debug: 0, host: 'peerjs.herokuapp.com', port: 443, secure: true, path: '/' } }
  ];
  var MAX_PLAYERS = 6;

  function brokers() {
    return (root.SCAM_BROKERS && root.SCAM_BROKERS.length) ? root.SCAM_BROKERS : DEFAULT_BROKERS;
  }

  function cleanName(name) {
    var s = String(name == null ? '' : name).replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
    return s || 'Intern';
  }

  function cleanCode(code) {
    return String(code == null ? '' : code).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
  }

  function newCode() {
    var s = '';
    for (var i = 0; i < 5; i++) { s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; }
    return s;
  }

  function friendly(err) {
    if (!err) { return 'Something went wrong. Please try again.'; }
    var t = err.type || '';
    if (t === 'unavailable-id') { return 'That room code is busy. Please try again.'; }
    if (t === 'peer-unavailable') { return 'No room found with that code. Check the code and try again.'; }
    if (t === 'network' || t === 'socket-error' || t === 'socket-closed' || t === 'server-error') { return 'Could not reach the room service. Check your internet and try again.'; }
    if (t === 'webrtc') { return 'Your browser could not make a direct connection. Try again, or use the same Wi-Fi.'; }
    if (t === 'browser-incompatible') { return 'This browser does not support WebRTC. Please use Chrome, Edge, Firefox or Safari.'; }
    return 'Could not connect. Check the code and your internet, then try again.';
  }

  function ScamNet() {
    this.role = null;        // 'host' | 'client' | null
    this.peer = null;
    this.conn = null;        // host: not used. client: connection to host
    this.conns = {};         // host: clientId -> { conn, id, name }
    this.roster = [];
    this.code = null;
    this.you = null;
    this.name = '';
    this.broker = '';
    this.joinOpen = true;
    this._gen = 0;
    this._handlers = {};
    this._nextClient = 1;
    this._hostResolve = null;
    this._hostReject = null;
    this._joinResolve = null;
    this._joinReject = null;
    this._joinTimer = null;
  }

  ScamNet.prototype.on = function (evt, fn) {
    if (!this._handlers[evt]) { this._handlers[evt] = []; }
    this._handlers[evt].push(fn);
    return this;
  };

  ScamNet.prototype.emit = function (evt, payload) {
    var list = this._handlers[evt];
    if (!list) { return; }
    for (var i = 0; i < list.length; i++) {
      try { list[i](payload); } catch (e) { if (root.console) { console.error(e); } }
    }
  };

  ScamNet.prototype.isHost = function () { return this.role === 'host'; };
  ScamNet.prototype.isClient = function () { return this.role === 'client'; };
  ScamNet.prototype.isOnline = function () { return this.role === 'host' || this.role === 'client'; };

  /* ---------- Hosting ---------- */

  ScamNet.prototype.host = function (rawName) {
    var self = this;
    this.leave(true);
    this.name = cleanName(rawName);
    this.role = 'host';
    this.joinOpen = true;
    var gen = this._gen;
    return new Promise(function (resolve, reject) {
      self._hostResolve = resolve;
      self._hostReject = reject;
      self._hostAttempt(0, 0, gen);
    });
  };

  ScamNet.prototype._hostAttempt = function (brokerIdx, codeTry, gen) {
    var self = this;
    var list = brokers();
    if (gen !== this._gen) { return; }
    if (typeof root.Peer === 'undefined') {
      this._hostFail(new Error('The room library did not load. Please reload the page.'), gen);
      return;
    }
    if (brokerIdx >= list.length) {
      this._hostFail(new Error('Could not open a room. Check your internet and try again.'), gen);
      return;
    }
    var code = newCode();
    var peerId = PREFIX + code;
    var opened = false;
    var done = false;
    var peer;
    try {
      peer = new root.Peer(peerId, Object.assign({}, list[brokerIdx].opts));
    } catch (e) {
      this._hostFail(new Error(friendly(e)), gen);
      return;
    }
    var timer = setTimeout(function () {
      if (done || opened || gen !== self._gen) { return; }
      done = true;
      try { peer.destroy(); } catch (e) {}
      self._hostAttempt(brokerIdx + 1, 0, gen);
    }, 9000);

    peer.on('open', function () {
      if (done || gen !== self._gen) { return; }
      opened = true; done = true;
      clearTimeout(timer);
      self.peer = peer;
      self.code = code;
      self.broker = list[brokerIdx].name;
      self.you = 'p0';
      self._nextClient = 1;
      self.roster = [{ id: 'p0', name: self.name, slot: 0, isHost: true }];
      peer.on('connection', function (conn) { self._acceptConn(conn, gen); });
      var resolve = self._hostResolve;
      self._hostResolve = null; self._hostReject = null;
      if (resolve) { resolve({ code: code, you: 'p0', broker: self.broker }); }
    });

    peer.on('error', function (err) {
      if (gen !== self._gen) { return; }
      if (!opened && !done) {
        done = true;
        clearTimeout(timer);
        try { peer.destroy(); } catch (e) {}
        if (err && err.type === 'unavailable-id' && codeTry < 3) {
          self._hostAttempt(brokerIdx, codeTry + 1, gen);
        } else {
          self._hostAttempt(brokerIdx + 1, 0, gen);
        }
      } else if (opened) {
        if (err && err.type === 'peer-unavailable') { return; }
        self.emit('error', { text: friendly(err), raw: err && err.type });
      }
    });
  };

  ScamNet.prototype._hostFail = function (err, gen) {
    if (gen !== this._gen) { return; }
    var reject = this._hostReject;
    this._hostResolve = null; this._hostReject = null;
    this.role = null; this.peer = null;
    if (reject) { reject(err); }
  };

  ScamNet.prototype._acceptConn = function (conn, gen) {
    var self = this;
    var accepted = false;
    var playerId = null;

    conn.on('data', function (msg) {
      if (gen !== self._gen || !msg || typeof msg !== 'object') { return; }
      if (!accepted) {
        if (msg.type !== 'hello') { return; }
        if (!self.joinOpen) {
          try { conn.send({ type: 'denied', reason: 'A shift is in progress. Wait for the next lobby.' }); } catch (e) {}
          setTimeout(function () { try { conn.close(); } catch (e) {} }, 250);
          return;
        }
        if (self.roster.length >= MAX_PLAYERS) {
          try { conn.send({ type: 'denied', reason: 'This room is full. Six players is the limit.' }); } catch (e) {}
          setTimeout(function () { try { conn.close(); } catch (e) {} }, 250);
          return;
        }
        var used = {};
        for (var i = 0; i < self.roster.length; i++) { used[self.roster[i].slot] = true; }
        var slot = 1;
        for (var s = 1; s < MAX_PLAYERS; s++) { if (!used[s]) { slot = s; break; } }
        var pid = 'p' + (self._nextClient++);
        while (self._findRoster(pid)) { pid = 'p' + (self._nextClient++); }
        accepted = true; playerId = pid;
        var player = { id: pid, name: cleanName(msg.name), slot: slot, isHost: false };
        self.roster.push(player);
        self.conns[pid] = { conn: conn, id: pid, name: player.name };
        try { conn.send({ type: 'welcome', you: pid, code: self.code, roster: self.roster.slice(), hostName: self.name }); } catch (e) {}
        self.broadcast({ type: 'roster', roster: self.roster.slice() });
        self.emit('roster', { roster: self.roster.slice() });
        self.emit('peerJoined', { id: pid, name: player.name, slot: slot });
        return;
      }
      self.emit('message', { id: playerId, msg: msg });
    });

    function gone() {
      if (!accepted || gen !== self._gen) { return; }
      var info = self.conns[playerId];
      if (!info) { return; }
      delete self.conns[playerId];
      var idx = -1;
      for (var i = 0; i < self.roster.length; i++) { if (self.roster[i].id === playerId) { idx = i; break; } }
      if (idx !== -1) { self.roster.splice(idx, 1); }
      self.broadcast({ type: 'roster', roster: self.roster.slice() });
      self.emit('roster', { roster: self.roster.slice() });
      self.emit('peerLeft', { id: playerId, name: info.name });
    }
    conn.on('close', gone);
    conn.on('error', gone);
  };

  ScamNet.prototype._findRoster = function (id) {
    for (var i = 0; i < this.roster.length; i++) { if (this.roster[i].id === id) { return this.roster[i]; } }
    return null;
  };

  /* ---------- Joining ---------- */

  ScamNet.prototype.join = function (rawCode, rawName) {
    var self = this;
    this.leave(true);
    this.role = 'client';
    this.name = cleanName(rawName);
    this.code = cleanCode(rawCode);
    var gen = this._gen;
    return new Promise(function (resolve, reject) {
      if (self.code.length !== 5) {
        self.role = null;
        reject(new Error('A room code is five letters. Ask the host to read it again.'));
        return;
      }
      self._joinResolve = resolve;
      self._joinReject = reject;
      self._joinAttempt(0, gen);
    });
  };

  ScamNet.prototype._joinAttempt = function (brokerIdx, gen) {
    var self = this;
    var list = brokers();
    if (gen !== this._gen) { return; }
    if (typeof root.Peer === 'undefined') {
      this._joinFail(new Error('The room library did not load. Please reload the page.'), gen);
      return;
    }
    if (brokerIdx >= list.length) {
      this._joinFail(new Error('Could not find that room. Check the code and your internet, then try again.'), gen);
      return;
    }
    var peer;
    try {
      peer = new root.Peer(undefined, Object.assign({}, list[brokerIdx].opts));
    } catch (e) {
      this._joinFail(new Error(friendly(e)), gen);
      return;
    }
    var settled = false;
    var lastReason = '';
    var conn = null;

    function cleanupPeer() {
      try { if (conn) { conn.close(); } } catch (e) {}
      try { peer.destroy(); } catch (e) {}
    }
    function next(reason) {
      if (settled || gen !== self._gen) { return; }
      settled = true;
      lastReason = reason || lastReason;
      clearTimeout(timer);
      cleanupPeer();
      self._joinAttempt(brokerIdx + 1, gen);
    }
    var timer = setTimeout(function () { next('timeout'); }, 10000);

    peer.on('open', function () {
      if (settled || gen !== self._gen) { return; }
      conn = peer.connect(PREFIX + self.code, { reliable: true, serialization: 'json', metadata: { name: self.name } });
      conn.on('open', function () {
        if (settled || gen !== self._gen) { return; }
        try { conn.send({ type: 'hello', name: self.name }); } catch (e) {}
      });
      conn.on('data', function (msg) {
        if (gen !== self._gen || !msg || typeof msg !== 'object') { return; }
        if (settled) { return; }
        if (msg.type === 'welcome') {
          settled = true;
          clearTimeout(timer);
          self.peer = peer;
          self.conn = conn;
          self.you = msg.you;
          self.roster = Array.isArray(msg.roster) ? msg.roster.slice() : [];
          self.code = msg.code || self.code;
          self.broker = list[brokerIdx].name;
          self._joinConn = null;
          self._wireClientConn(conn, gen);
          var resolve = self._joinResolve;
          self._joinResolve = null; self._joinReject = null;
          if (resolve) { resolve({ you: self.you, code: self.code, roster: self.roster.slice(), broker: self.broker }); }
        } else if (msg.type === 'denied') {
          settled = true;
          clearTimeout(timer);
          cleanupPeer();
          var err = new Error(msg.reason || 'The host did not let you in.');
          self._joinFail(err, gen, true);
        }
      });
      conn.on('error', function () { next('conn-error'); });
    });

    peer.on('error', function (err) {
      if (settled || gen !== self._gen) { return; }
      var t = err && err.type;
      // "peer-unavailable" means this broker has no such room. Try the next broker.
      if (!peer.open || t === 'peer-unavailable' || t === 'network' || t === 'socket-error' || t === 'socket-closed' || t === 'server-error' || t === 'webrtc') {
        next(t || 'peer-error');
      } else {
        settled = true;
        clearTimeout(timer);
        cleanupPeer();
        self._joinFail(new Error(friendly(err)), gen, true);
      }
    });
  };

  ScamNet.prototype._joinFail = function (err, gen, hard) {
    if (gen !== this._gen) { return; }
    var reject = this._joinReject;
    this._joinResolve = null; this._joinReject = null;
    this.role = null; this.peer = null; this.conn = null;
    if (reject) { reject(err); }
  };

  ScamNet.prototype._wireClientConn = function (conn, gen) {
    var self = this;
    function lost(reason) {
      if (gen !== self._gen) { return; }
      if (self.role !== 'client') { return; }
      self.role = null;
      self.emit('hostLeft', { reason: reason || 'The host closed the room.' });
    }
    conn.on('data', function (msg) {
      if (gen !== self._gen || !msg || typeof msg !== 'object') { return; }
      if (msg.type === 'state') { self.emit('state', { state: msg.state, positions: msg.positions || {} }); return; }
      if (msg.type === 'chat') { self.emit('chat', msg); return; }
      if (msg.type === 'typing') { self.emit('typing', msg); return; }
      if (msg.type === 'shout') { self.emit('shout', msg); return; }
      if (msg.type === 'roster') { self.roster = msg.roster || []; self.emit('roster', { roster: self.roster.slice() }); return; }
      if (msg.type === 'hostLeft') { self._hostLeftReason = msg.reason || 'The host closed the room.'; return; }
      if (msg.type === 'denied') { self.emit('denied', { reason: msg.reason || 'The host said no.' }); return; }
      if (msg.type === 'toast') { self.emit('toast', { text: msg.text || '' }); return; }
      if (msg.type === 'lobby') { self.emit('lobby', msg); return; }
      if (msg.type === 'ping') { return; }
    });
    conn.on('close', function () { lost(self._hostLeftReason || 'The host closed the room.'); });
    conn.on('error', function () { lost('The connection to the host was lost.'); });
  };

  /* ---------- Sending ---------- */

  ScamNet.prototype._rawSend = function (conn, msg) {
    if (!conn) { return false; }
    try {
      if (conn.open === false) { return false; }
      conn.send(msg);
      return true;
    } catch (e) { return false; }
  };

  ScamNet.prototype.sendTo = function (id, msg) {
    var info = this.conns[id];
    if (!info) { return false; }
    return this._rawSend(info.conn, msg);
  };

  ScamNet.prototype.send = function (msg) {
    // Client helper: send to the host.
    if (this.role !== 'client' || !this.conn) { return false; }
    return this._rawSend(this.conn, msg);
  };

  ScamNet.prototype.broadcast = function (msg, exceptId) {
    if (this.role !== 'host') { return 0; }
    var n = 0;
    for (var id in this.conns) {
      if (id === exceptId) { continue; }
      if (this._rawSend(this.conns[id].conn, msg)) { n++; }
    }
    return n;
  };

  /* ---------- Leaving ---------- */

  ScamNet.prototype.leave = function (silent) {
    var wasHost = this.role === 'host';
    var wasClient = this.role === 'client';
    var gen = this._gen;
    this._gen++; // anything still wired to the old session will now be ignored
    if (wasHost && this.peer) {
      if (!silent) {
        this.broadcast({ type: 'hostLeft', reason: 'The host closed the room.' });
      }
      var peer = this.peer;
      setTimeout(function () { try { peer.destroy(); } catch (e) {} }, silent ? 0 : 180);
    } else if (wasClient && this.conn) {
      var conn = this.conn;
      if (!silent) { try { conn.send({ type: 'leave' }); } catch (e) {} }
      setTimeout(function () { try { conn.close(); } catch (e) {} }, 60);
      // The host sees the close event and removes us. Keep the peer alive briefly so "leave" can go out.
      var p = this.peer;
      if (p) { setTimeout(function () { try { p.destroy(); } catch (e) {} }, 260); }
    } else if (this.peer) {
      try { this.peer.destroy(); } catch (e) {}
    }
    if (this._joinTimer) { clearTimeout(this._joinTimer); this._joinTimer = null; }
    this.peer = null;
    this.conn = null;
    this.conns = {};
    this.roster = [];
    this.code = null;
    this.you = null;
    this.role = null;
    this.joinOpen = true;
    this._hostLeftReason = '';
    this._hostResolve = null; this._hostReject = null;
    this._joinResolve = null; this._joinReject = null;
    // Keep wasHost/wasClient unused: silences old linters.
    void wasHost; void wasClient; void gen;
  };

  ScamNet.cleanName = cleanName;
  ScamNet.cleanCode = cleanCode;
  ScamNet.friendly = friendly;
  root.ScamNet = ScamNet;
})(typeof window !== 'undefined' ? window : globalThis);
