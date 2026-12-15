/* Scam Office - the 3D office. Three.js r128, all textures drawn on canvases at runtime. */
(function (root) {
  'use strict';

  var D = root.GAME_DATA;
  var COLORS = D.PLAYER_COLORS;

  function rrect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Canvas texture art ---------- */

  function floorTexture() {
    var c = makeCanvas(512, 512), g = c.getContext('2d');
    var rnd = seeded(11);
    g.fillStyle = '#6c5a48'; g.fillRect(0, 0, 512, 512);
    for (var ty = 0; ty < 4; ty++) {
      for (var tx = 0; tx < 4; tx++) {
        var shade = 165 + Math.floor(rnd() * 22);
        g.fillStyle = 'rgb(' + (shade + 12) + ',' + (shade - 18) + ',' + (shade - 52) + ')';
        g.fillRect(tx * 128 + 3, ty * 128 + 3, 122, 122);
        g.fillStyle = 'rgba(255,255,255,0.05)';
        g.fillRect(tx * 128 + 8, ty * 128 + 8, 112, 20);
        g.strokeStyle = 'rgba(70,45,25,0.16)'; g.lineWidth = 2;
        for (var k = 0; k < 3; k++) {
          var yy = ty * 128 + 22 + k * 36 + rnd() * 8;
          g.beginPath(); g.moveTo(tx * 128 + 10, yy);
          g.bezierCurveTo(tx * 128 + 45, yy - 6, tx * 128 + 85, yy + 6, tx * 128 + 118, yy); g.stroke();
        }
      }
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 5);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  function rugTexture(a, b, c3) {
    var c = makeCanvas(512, 512), g = c.getContext('2d');
    g.fillStyle = a; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = b; g.lineWidth = 18; g.strokeRect(16, 16, 480, 480);
    g.strokeStyle = c3; g.lineWidth = 5; g.strokeRect(36, 36, 440, 440);
    g.globalAlpha = 0.28; g.strokeStyle = b; g.lineWidth = 3;
    for (var i = 0; i < 8; i++) {
      g.beginPath(); g.moveTo(80, 100 + i * 44); g.lineTo(432, 100 + i * 44); g.stroke();
    }
    for (var j = 0; j < 10; j++) {
      g.beginPath(); g.moveTo(90 + j * 37, 90); g.lineTo(90 + j * 37, 422); g.stroke();
    }
    g.globalAlpha = 1;
    g.strokeStyle = c3; g.lineWidth = 4;
    g.beginPath(); g.moveTo(256, 150); g.lineTo(380, 256); g.lineTo(256, 362); g.lineTo(132, 256); g.closePath(); g.stroke();
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }

  function skyTexture() {
    var c = makeCanvas(1024, 512), g = c.getContext('2d');
    var sky = g.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#132241');
    sky.addColorStop(0.3, '#2e4a7b');
    sky.addColorStop(0.55, '#a5658a');
    sky.addColorStop(0.74, '#f18d6d');
    sky.addColorStop(0.9, '#ffd08e');
    sky.addColorStop(1, '#ffe6b0');
    g.fillStyle = sky; g.fillRect(0, 0, 1024, 512);
    // Sun low over the city.
    var glow = g.createRadialGradient(730, 388, 8, 730, 388, 210);
    glow.addColorStop(0, 'rgba(255,246,205,1)');
    glow.addColorStop(0.16, 'rgba(255,213,140,0.95)');
    glow.addColorStop(0.45, 'rgba(255,160,110,0.3)');
    glow.addColorStop(1, 'rgba(255,140,100,0)');
    g.fillStyle = glow; g.fillRect(480, 140, 500, 372);
    g.fillStyle = '#fff3cc'; g.beginPath(); g.arc(730, 388, 48, 0, Math.PI * 2); g.fill();
    // Long soft clouds.
    g.fillStyle = 'rgba(255,214,190,0.25)';
    for (var i = 0; i < 7; i++) {
      var y = 120 + i * 34;
      g.beginPath(); g.ellipse(150 + i * 125, y, 190, 11 + (i % 3) * 3, -0.05, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.5)';
    for (var s = 0; s < 26; s++) {
      var sx = (s * 197) % 1024, sy = 24 + (s * 71) % 170;
      g.fillRect(sx, sy, 2, 2);
    }
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  function buildingTexture(seed) {
    var c = makeCanvas(128, 256), g = c.getContext('2d');
    var rnd = seeded(seed);
    var bases = ['#1a2a45', '#22314e', '#1d2740', '#2a3552', '#25304a'];
    g.fillStyle = bases[seed % bases.length]; g.fillRect(0, 0, 128, 256);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 0, 10, 256);
    for (var y = 14; y < 246; y += 17) {
      for (var x = 10; x < 118; x += 15) {
        var lit = rnd();
        if (lit > 0.62) g.fillStyle = lit > 0.88 ? '#ffe8a8' : '#ffc978';
        else if (lit > 0.5) g.fillStyle = '#6f8fbf';
        else g.fillStyle = '#101a2f';
        g.fillRect(x, y, 8, 9);
      }
    }
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  function sloganTexture(s) {
    var c = makeCanvas(900, 560), g = c.getContext('2d');
    g.fillStyle = s.bg; g.fillRect(0, 0, 900, 560);
    g.fillStyle = s.accent;
    g.beginPath(); g.arc(760, 110, 145, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 0.16; g.beginPath(); g.arc(820, 470, 200, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = s.accent; g.lineWidth = 10; g.strokeRect(22, 22, 856, 516);
    g.fillStyle = s.ink;
    g.textBaseline = 'middle';
    var words = s.text.split(' ');
    var lines = [], cur = '';
    g.font = '900 78px Impact, "Arial Black", Arial, sans-serif';
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (g.measureText(test).width > 790 && cur) { lines.push(cur); cur = words[i]; } else { cur = test; }
    }
    if (cur) { lines.push(cur); }
    if (lines.length > 3) { g.font = '900 62px Impact, "Arial Black", Arial, sans-serif'; lines = lines.slice(0, 3); }
    var lh = lines.length >= 3 ? 82 : 96;
    var startY = 265 - ((lines.length - 1) * lh) / 2 - 22;
    for (var l = 0; l < lines.length; l++) {
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillText(lines[l], 66, startY + l * lh + 6);
      g.fillStyle = s.ink;
      g.fillText(lines[l], 60, startY + l * lh);
    }
    g.font = '700 30px Georgia, serif';
    g.fillStyle = s.accent;
    g.fillText(s.sub, 62, 486);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }

  function signTexture(text, opts) {
    opts = opts || {};
    var c = makeCanvas(opts.w || 900, opts.h || (opts.w ? 220 : 180)), g = c.getContext('2d');
    if (opts.bg !== false) {
      g.fillStyle = opts.bg || 'rgba(10,16,26,0.86)';
      rrect(g, 4, 4, c.width - 8, c.height - 8, opts.radius == null ? 28 : opts.radius); g.fill();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = (opts.weight || 900) + ' ' + (opts.size || 92) + 'px ' + (opts.font || 'Impact, "Arial Black", Arial, sans-serif');
    g.fillStyle = opts.accent || '#ffd166';
    g.fillText(text, c.width / 2 + (opts.shadow === false ? 0 : 5), c.height / 2 + (opts.shadow === false ? 0 : 6));
    g.fillStyle = opts.ink || '#fff6e0';
    g.fillText(text, c.width / 2, c.height / 2);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }

  function deskPlateTexture(index, color) {
    var c = makeCanvas(256, 72), g = c.getContext('2d');
    g.fillStyle = '#121b26'; g.fillRect(0, 0, 256, 72);
    g.strokeStyle = '#c9a45c'; g.lineWidth = 5; g.strokeRect(5, 5, 246, 62);
    g.fillStyle = color; g.beginPath(); g.arc(34, 36, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f7edd8'; g.font = '700 30px Arial, sans-serif'; g.textBaseline = 'middle';
    g.fillText('DESK ' + (index + 1), 58, 38);
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }

  function ringTexture() {
    var c = makeCanvas(320, 128), g = c.getContext('2d');
    g.clearRect(0, 0, 320, 128);
    rrect(g, 14, 18, 292, 92, 46); g.fillStyle = '#ffcf4a'; g.fill();
    g.strokeStyle = '#17343a'; g.lineWidth = 8; g.stroke();
    g.fillStyle = '#17343a'; g.font = '900 54px Impact, "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('RING!', 160, 66);
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }

  function bubbleTexture(text, kind) {
    var c = makeCanvas(768, 256), g = c.getContext('2d');
    g.clearRect(0, 0, 768, 256);
    g.font = (kind === 'shout' ? '900 54px' : '700 42px') + ' Arial, sans-serif';
    var words = String(text).split(/\s+/), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (g.measureText(test).width > 640 && cur) { lines.push(cur); cur = words[i]; } else { cur = test; }
    }
    if (cur) { lines.push(cur); }
    if (lines.length > 3) { lines = lines.slice(0, 3); lines[2] = lines[2].slice(0, 22) + '...'; }
    var lh = kind === 'shout' ? 62 : 52;
    var boxH = Math.max(104, 46 + lines.length * lh);
    var top = 220 - boxH;
    rrect(g, 24, top, 720, boxH, 42); g.fillStyle = kind === 'shout' ? '#ffd166' : '#f8f4ea'; g.fill();
    g.strokeStyle = '#1e2f3c'; g.lineWidth = 8; g.stroke();
    g.beginPath(); g.moveTo(330, top + boxH - 6); g.lineTo(384, 248); g.lineTo(430, top + boxH - 6); g.closePath();
    g.fillStyle = kind === 'shout' ? '#ffd166' : '#f8f4ea'; g.fill(); g.stroke();
    g.fillStyle = '#1e2f3c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = (kind === 'shout' ? '900 54px' : '700 42px') + ' Arial, sans-serif';
    for (var l = 0; l < lines.length; l++) {
      g.fillText(lines[l], 384, top + 28 + lh * (l + 0.5));
    }
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }

  function bannerTexture(text, sub, bg, accent) {
    var c = makeCanvas(1024, 320), g = c.getContext('2d');
    g.clearRect(0, 0, 1024, 320);
    g.fillStyle = bg; rrect(g, 6, 6, 1012, 308, 36); g.fill();
    g.strokeStyle = accent; g.lineWidth = 10; rrect(g, 14, 14, 996, 292, 30); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = accent; g.font = '900 108px Impact, "Arial Black", Arial, sans-serif';
    g.fillText(text, 512, 132);
    g.fillStyle = '#fff7e8'; g.font = '700 40px Arial, sans-serif';
    g.fillText(sub, 512, 242);
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }

  function makeNameTag(player, onCallText, extraText, accent) {
    var c = makeCanvas(640, 190), g = c.getContext('2d');
    g.clearRect(0, 0, 640, 190);
    rrect(g, 8, 8, 624, 174, 44);
    g.fillStyle = 'rgba(11,20,31,0.86)'; g.fill();
    g.strokeStyle = accent || '#ffd166'; g.lineWidth = 6; g.stroke();
    g.fillStyle = accent || '#ffd166'; g.beginPath(); g.arc(56, 62, 17, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff7e8'; g.font = '800 48px Arial, sans-serif'; g.textBaseline = 'middle';
    g.fillText(String(player.name).slice(0, 16), 88, 64);
    var sub = onCallText || extraText || '';
    if (sub) {
      g.fillStyle = onCallText ? '#ffd166' : '#9fe3db'; g.font = '700 34px Arial, sans-serif';
      g.fillText(String(sub).slice(0, 36), 34, 134);
    }
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }

  /* ---------- World factory ---------- */

  function createWorld(canvas) {
    var W = {};
    var scene = new THREE.Scene();
    W.scene = scene;
    scene.background = new THREE.Color(0x141b28);
    scene.fog = new THREE.Fog(0x1a2435, 34, 72);

    var camera = new THREE.PerspectiveCamera(58, 1, 0.07, 90);
    W.camera = camera;
    camera.rotation.order = 'YXZ';

    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    W.renderer = renderer;

    var maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
    function tuneTex(t, rep) {
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = Math.min(8, maxAniso);
      if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
      return t;
    }

    function std(color, o) {
      o = o || {};
      var m = new THREE.MeshStandardMaterial({
        color: color,
        roughness: o.r == null ? 0.82 : o.r,
        metalness: o.m == null ? 0.02 : o.m
      });
      if (o.e != null) { m.emissive = new THREE.Color(o.e); m.emissiveIntensity = o.ei == null ? 1 : o.ei; }
      if (o.map) { m.map = o.map; }
      if (o.transparent) { m.transparent = true; m.opacity = o.opacity == null ? 0.5 : o.opacity; m.depthWrite = false; }
      if (o.side) { m.side = o.side; }
      return m;
    }
    function basicMat(o) {
      return new THREE.MeshBasicMaterial({ color: o.color == null ? 0xffffff : o.color, map: o.map || null, transparent: !!o.transparent, opacity: o.opacity == null ? 1 : o.opacity, side: o.side || THREE.FrontSide, toneMapped: o.toneMapped === true, depthWrite: o.depthWrite !== false, fog: o.fog !== false });
    }
    function box(w, h, d, mat, x, y, z, o) {
      o = o || {};
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      if (o.rx) { m.rotation.x = o.rx; }
      if (o.ry) { m.rotation.y = o.ry; }
      if (o.rz) { m.rotation.z = o.rz; }
      m.castShadow = o.cast !== false;
      m.receiveShadow = o.receive !== false;
      (o.parent || scene).add(m);
      return m;
    }
    function cyl(rt, rb, h, mat, x, y, z, seg, o) {
      o = o || {};
      var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat);
      m.position.set(x, y, z);
      if (o.rx) { m.rotation.x = o.rx; }
      if (o.ry) { m.rotation.y = o.ry; }
      if (o.rz) { m.rotation.z = o.rz; }
      m.castShadow = o.cast !== false;
      m.receiveShadow = o.receive !== false;
      (o.parent || scene).add(m);
      return m;
    }
    function plane(w, h, mat, x, y, z, o) {
      o = o || {};
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(x, y, z);
      if (o.rx) { m.rotation.x = o.rx; }
      if (o.ry) { m.rotation.y = o.ry; }
      if (o.rz) { m.rotation.z = o.rz; }
      m.castShadow = false;
      m.receiveShadow = !!o.receive;
      (o.parent || scene).add(m);
      return m;
    }

    W.colliders = [];
    W.targets = {
      it: { x: -9.55, y: 1.35, z: -2.2, label: 'Reboot the IT computer' },
      trophies: { x: 9.72, y: 1.55, z: 1.8, label: 'Hide the fake trophies' },
      coffee: { x: 9.55, y: 1.35, z: 4.9, label: 'Grab a coffee' },
      fuse: { x: -10.1, y: 1.75, z: 0.05, label: 'Reset the fuse box' },
      cooler: { x: -9.75, y: 1.3, z: 5.0, label: 'Sip some water' },
      bell: { x: -7.2, y: 1.22, z: 6.99, label: 'Ring the desk bell' }
    };

    /* ---------- Lights ---------- */

    var hemi = new THREE.HemisphereLight(0xbfd5ff, 0x6d5743, 0.62);
    scene.add(hemi);
    scene.add(new THREE.AmbientLight(0xffffff, 0.15));
    var sun = new THREE.DirectionalLight(0xffc896, 1.2);
    sun.position.set(-9, 8.5, -12);
    sun.target.position.set(1.2, 0, 1.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -15; sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 15; sun.shadow.camera.bottom = -15;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 40;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    scene.add(sun); scene.add(sun.target);

    var ceilingLights = [];
    var ceilingPanelMats = [];

    /* ---------- Room shell ---------- */

    var wallMat = std(0x394c61, { r: 0.93 });
    var wallFrontMat = std(0x2f4952, { r: 0.93 });
    var wallBackMat = std(0x3a4d63, { r: 0.93 });
    var trimMat = std(0x17212c, { r: 0.55, m: 0.15 });
    var frameMat = std(0x1b2836, { r: 0.42, m: 0.45 });
    var ceilingMat = std(0xd8d2c6, { r: 0.96 });
    var woodLight = std(0xb98755, { r: 0.66 });
    var woodMid = std(0x8a5f3c, { r: 0.68 });
    var woodDark = std(0x4a3428, { r: 0.72 });
    var tealMat = std(0x1f6468, { r: 0.62 });
    var tealDark = std(0x15454a, { r: 0.7 });
    var brassMat = std(0xd8a94a, { r: 0.28, m: 0.85 });
    var blackMat = std(0x11161d, { r: 0.48, m: 0.25 });
    var whiteMat = std(0xf1ece2, { r: 0.8 });

    // Floor, rugs, ceiling.
    var floorMat = std(0xffffff, { map: tuneTex(floorTexture()), r: 0.72, m: 0.03 });
    var floorMesh = plane(22, 17.5, floorMat, 0, 0, -0.25, { rx: -Math.PI / 2, receive: true });
    floorMesh.receiveShadow = true;
    plane(8.8, 2.0, std(0xffffff, { map: tuneTex(rugTexture('#193a42', '#e2b15a', '#9fe3db')), r: 0.95 }), 0, 0.012, -1.95, { rx: -Math.PI / 2, receive: true });
    plane(6.6, 2.2, std(0xffffff, { map: tuneTex(rugTexture('#3a2430', '#e7c17a', '#f7e6c4')), r: 0.95 }), 0.0, 0.014, 5.55, { rx: -Math.PI / 2, receive: true });
    plane(3.7, 2.5, std(0xffffff, { map: tuneTex(rugTexture('#2b1f3d', '#f0b85a', '#ff9f7a')), r: 0.95 }), 8.85, 0.02, -7.3, { rx: -Math.PI / 2, receive: true });
    plane(22.4, 18.0, ceilingMat, 0, 4.22, -0.25, { rx: Math.PI / 2, receive: true });

    // Baseboards.
    box(22, 0.16, 0.08, trimMat, 0, 0.08, -8.86, { cast: false });
    box(0.08, 0.16, 17.5, trimMat, -10.86, 0.08, -0.25, { cast: false });
    box(0.08, 0.16, 17.5, trimMat, 10.86, 0.08, -0.25, { cast: false });
    box(22, 0.16, 0.08, trimMat, 0, 0.08, 8.36, { cast: false });

    // Front and right walls are solid.
    box(22, 4.2, 0.26, wallFrontMat, 0, 2.1, 8.52, { cast: false });
    box(0.26, 4.2, 17.5, wallMat, 11.02, 2.1, -0.25, { cast: false });

    // Ceiling beams.
    for (var bz = -6.2; bz <= 6.3; bz += 6.2) {
      box(22, 0.18, 0.26, trimMat, 0, 4.08, bz, { cast: false, receive: false });
    }

    // Windows: a helper that builds a wall with cut-out windows and frames.
    var glassMat = basicMat({ color: 0xa9dcf2, transparent: true, opacity: 0.07, depthWrite: false, fog: false });
    function windowFrameOnBack(x0, x1) {
      var w = x1 - x0, cx = (x0 + x1) / 2, z = -8.8, h = 2.3, cy = 2.2;
      box(w + 0.2, 0.09, 0.16, frameMat, cx, cy + h / 2, z, { cast: false });
      box(w + 0.2, 0.09, 0.16, frameMat, cx, cy - h / 2, z, { cast: false });
      box(0.09, h, 0.16, frameMat, x0, cy, z, { cast: false });
      box(0.09, h, 0.16, frameMat, x1, cy, z, { cast: false });
      box(0.07, h, 0.11, frameMat, cx, cy, z + 0.01, { cast: false });
      box(w, 0.07, 0.11, frameMat, cx, cy + 0.18, z + 0.01, { cast: false });
      box(w + 0.3, 0.07, 0.28, woodMid, cx, cy - h / 2 - 0.06, z + 0.1);
      plane(w, h, glassMat, cx, cy, -8.92, {});
    }
    function windowFrameOnLeft(z0, z1) {
      var w = z1 - z0, cz = (z0 + z1) / 2, x = -10.8, h = 2.3, cy = 2.2;
      box(0.16, 0.09, w + 0.2, frameMat, x, cy + h / 2, cz, { cast: false });
      box(0.16, 0.09, w + 0.2, frameMat, x, cy - h / 2, cz, { cast: false });
      box(0.16, h, 0.09, frameMat, x, cy, z0, { cast: false });
      box(0.16, h, 0.09, frameMat, x, cy, z1, { cast: false });
      box(0.11, h, 0.07, frameMat, x + 0.01, cy, cz, { cast: false });
      box(0.11, 0.07, w, frameMat, x + 0.01, cy + 0.18, cz, { cast: false });
      box(0.28, 0.07, w + 0.3, woodMid, x + 0.1, cy - h / 2 - 0.06, cz);
      box(0.02, h, w, glassMat, -10.93, cy, cz, { cast: false, receive: false });
    }

    // Back wall with window openings.
    (function buildBackWall() {
      var wins = [[-9.7, -6.2], [-5.6, -2.1], [-1.5, 2.0], [2.5, 5.8], [7.7, 10.5]];
      box(22, 1.05, 0.26, wallBackMat, 0, 0.525, -9.02, { cast: false });
      box(22, 0.85, 0.26, wallBackMat, 0, 3.775, -9.02, { cast: false });
      var prev = -11;
      for (var i = 0; i < wins.length; i++) {
        var gapW = wins[i][0] - prev;
        if (gapW > 0.02) { box(gapW, 2.3, 0.26, wallBackMat, prev + gapW / 2, 2.2, -9.02, { cast: false }); }
        windowFrameOnBack(wins[i][0], wins[i][1]);
        prev = wins[i][1];
      }
      if (11 - prev > 0.02) { box(11 - prev, 2.3, 0.26, wallBackMat, prev + (11 - prev) / 2, 2.2, -9.02, { cast: false }); }
    })();

    // Left wall with window openings and wall pillars between them.
    (function buildLeftWall() {
      var wins = [[-7.6, -4.8], [-3.5, -1.0], [1.2, 3.3], [4.3, 7.3]];
      box(0.26, 1.05, 17.5, wallMat, -11.02, 0.525, -0.25, { cast: false });
      box(0.26, 0.85, 17.5, wallMat, -11.02, 3.775, -0.25, { cast: false });
      var prev = -9;
      for (var i = 0; i < wins.length; i++) {
        var gapW = wins[i][0] - prev;
        if (gapW > 0.02) { box(0.26, 2.3, gapW, wallMat, -11.02, 2.2, prev + gapW / 2, { cast: false }); }
        windowFrameOnLeft(wins[i][0], wins[i][1]);
        prev = wins[i][1];
      }
      if (8.5 - prev > 0.02) { box(0.26, 2.3, 8.5 - prev, wallMat, -11.02, 2.2, prev + (8.5 - prev) / 2, { cast: false }); }
    })();

    // City view: dusk sky + skyline behind the windows.
    var skyTex = skyTexture();
    plane(48, 20, basicMat({ map: skyTex, fog: false }), 0, 4.0, -16.5, {});
    plane(48, 20, basicMat({ map: skyTex, fog: false }), -18.0, 4.0, -0.25, { ry: Math.PI / 2 });
    var bMats = [];
    for (var bi = 0; bi < 7; bi++) { bMats.push(basicMat({ map: tuneTex(buildingTexture(bi + 1)), fog: false })); }
    (function buildCity() {
      var rnd = seeded(2024);
      // Back city.
      for (var i = 0; i < 34; i++) {
        var w = 0.9 + rnd() * 1.2, h = 3.2 + rnd() * 5.6, d = 0.9 + rnd() * 1.0;
        var x = -23 + i * 1.38 + (rnd() - 0.5) * 0.8, z = -13.6 + rnd() * 2.2;
        var b = box(w, h, d, bMats[i % bMats.length], x, -1.6 + h / 2, z, { cast: false, receive: false });
        b.material = bMats[i % bMats.length];
      }
      // A few tall towers far back.
      for (var j = 0; j < 10; j++) {
        var tw = 1.5 + rnd() * 1.4, th = 8 + rnd() * 5;
        box(tw, th, 1.2, basicMat({ color: 0x18263f, fog: false }), -22 + j * 4.8 + rnd(), -1.2 + th / 2, -15.8 + rnd() * 0.8, { cast: false, receive: false });
      }
      // Left city.
      for (var k = 0; k < 22; k++) {
        var lw = 0.9 + rnd() * 1.2, lh = 3.2 + rnd() * 5.2, ld = 0.9 + rnd() * 1.1;
        var lz = -12 + k * 1.05 + (rnd() - 0.5) * 0.7, lx = -14.6 + rnd() * 1.6;
        box(lw, lh, ld, bMats[k % bMats.length], lx, -1.6 + lh / 2, lz, { cast: false, receive: false });
      }
    })();

    // Ceiling light fixtures.
    var fixturePositions = [[-5.5, -4.1], [5.5, -4.1], [-5.3, 2.9], [5.3, 2.9]];
    for (var fi = 0; fi < fixturePositions.length; fi++) {
      var fx = fixturePositions[fi][0], fz = fixturePositions[fi][1];
      box(2.7, 0.1, 1.05, trimMat, fx, 4.03, fz, { cast: false, receive: false });
      var pm = basicMat({ color: 0xfff0cf, fog: false });
      ceilingPanelMats.push(pm);
      var panel = plane(2.3, 0.7, pm, fx, 3.965, fz, { rx: Math.PI / 2 });
      panel.material.toneMapped = false;
      var pl = new THREE.PointLight(0xffd9a8, 0.62, 15, 2);
      pl.position.set(fx, 3.55, fz);
      scene.add(pl);
      ceilingLights.push({ light: pl, base: 0.62 });
    }

    /* ---------- Decor: posters, signs, whiteboard ---------- */

    // Poster helper.
    function addPoster(sloganIndex, w, h, x, y, z, ry) {
      var s = D.SLOGANS[sloganIndex % D.SLOGANS.length];
      var m = plane(w, h, basicMat({ map: sloganTexture(s), toneMapped: true }), x, y, z, { ry: ry });
      // Thin dark frame behind the poster.
      var back = plane(w + 0.1, h + 0.1, std(0x151c25, { r: 0.6 }), x, y, z - (Math.abs(ry) > 1 ? 0.0 : 0.02), { ry: ry });
      if (Math.abs(ry) > 1) {
        // For side walls the frame sits a little closer to the wall.
        back.position.x = x - Math.sign(x) * 0.02;
        m.position.x = x - Math.sign(x) * 0.035;
      } else {
        back.position.z = z - 0.025;
        m.position.z = z + 0.005;
      }
      return m;
    }
    addPoster(0, 2.9, 1.45, 10.82, 3.12, 1.8, -Math.PI / 2);
    addPoster(4, 2.45, 1.3, 10.82, 2.95, -2.5, -Math.PI / 2);
    addPoster(1, 2.55, 1.5, 4.95, 2.88, 8.35, Math.PI);
    addPoster(3, 2.45, 1.45, 8.05, 2.9, 8.35, Math.PI);
    addPoster(5, 2.5, 1.35, -10.82, 3.2, 4.9, Math.PI / 2);

    // Big reception sign above the counter (front wall).
    var recSign = plane(4.5, 1.08, basicMat({ map: signTexture('SCAM OFFICE', { w: 1100, h: 260, size: 150, ink: '#fff5df', accent: '#ffd166', bg: 'rgba(14,29,36,0.95)' }), transparent: true, toneMapped: true }), -6.25, 3.42, 8.35, { ry: Math.PI });
    var recLight = new THREE.PointLight(0xffcf7a, 0.45, 6, 2); recLight.position.set(-6.2, 3.2, 7.9); scene.add(recLight);

    // Hanging sign over the aisle.
    var hangGroup = new THREE.Group();
    hangGroup.position.set(0, 3.75, 3.6);
    plane(2.7, 0.6, basicMat({ map: signTexture('ALWAYS BE CLOSING', { w: 900, h: 190, size: 58, ink: '#fff5df', accent: '#ffcf4a', bg: 'rgba(16,43,44,0.94)', radius: 30 }), transparent: true, side: THREE.DoubleSide, toneMapped: true }), 0, 0, 0, { parent: hangGroup });
    cyl(0.012, 0.012, 0.3, trimMat, -1.0, 0.42, 0, 6, { parent: hangGroup, cast: false });
    cyl(0.012, 0.012, 0.3, trimMat, 1.0, 0.42, 0, 6, { parent: hangGroup, cast: false });
    scene.add(hangGroup);

    // Whiteboard (dynamic canvas).
    var wbCanvas = makeCanvas(1024, 560), wbCtx = wbCanvas.getContext('2d');
    var wbTex = new THREE.CanvasTexture(wbCanvas); wbTex.encoding = THREE.sRGBEncoding; wbTex.anisotropy = Math.min(8, maxAniso);
    box(3.78, 2.06, 0.06, std(0x9aa7b0, { r: 0.35, m: 0.6 }), 0.8, 2.72, 8.42, { cast: false });
    plane(3.62, 1.92, basicMat({ map: wbTex, toneMapped: true }), 0.8, 2.72, 8.38, { ry: Math.PI });
    // Marker tray + markers.
    box(2.2, 0.05, 0.12, trimMat, 0.8, 1.72, 8.35, { cast: false });
    box(0.16, 0.035, 0.035, std(0xe74c3c, { e: 0xe74c3c, ei: 0.2 }), 0.3, 1.77, 8.32, { cast: false });
    box(0.16, 0.035, 0.035, std(0x2e86de, { e: 0x2e86de, ei: 0.2 }), 0.5, 1.77, 8.32, { cast: false });
    box(0.16, 0.035, 0.035, std(0x27ae60, { e: 0x27ae60, ei: 0.2 }), 0.7, 1.77, 8.32, { cast: false });

    /* ---------- Reception ---------- */

    var counterX = -6.15, counterZ = 6.5;
    box(4.3, 1.02, 0.98, tealMat, counterX, 0.51, counterZ);
    box(4.34, 0.07, 1.04, woodLight, counterX, 1.045, counterZ);
    box(4.0, 0.09, 0.04, brassMat, counterX, 0.86, counterZ + 0.5, { cast: false });
    box(3.7, 0.6, 0.035, tealDark, counterX, 0.48, counterZ + 0.5, { cast: false });
    // "RECEPTION" plate on the front of the counter.
    plane(1.5, 0.34, basicMat({ map: signTexture('RECEPTION', { w: 600, h: 140, size: 70, ink: '#fff5df', accent: '#ffd166', bg: 'rgba(0,0,0,0)' , shadow: false }), transparent: true, toneMapped: true }), counterX, 0.5, counterZ + 0.525, {});
    plane(1.0, 0.5, basicMat({ map: signTexture('WELCOME', { w: 420, h: 210, size: 54, ink: '#1f2933', accent: '#ffd166', bg: '#f1e4c6', shadow: false }), toneMapped: true }), counterX + 1.35, 0.2, counterZ + 0.515, {});
    // A small monitor on the reception desk.
    box(0.52, 0.32, 0.05, blackMat, counterX - 0.7, 1.34, counterZ - 0.1);
    plane(0.46, 0.26, basicMat({ color: 0x2ad4b4 }), counterX - 0.7, 1.34, counterZ - 0.07, {});
    box(0.08, 0.2, 0.08, blackMat, counterX - 0.7, 1.1, counterZ - 0.13);
    // Bell.
    cyl(0.12, 0.15, 0.045, blackMat, -7.2, 1.1, 6.94, 18);
    var bellDome = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), brassMat);
    bellDome.position.set(-7.2, 1.12, 6.94); bellDome.castShadow = true; scene.add(bellDome);
    cyl(0.022, 0.022, 0.06, brassMat, -7.2, 1.27, 6.94, 10);
    // Paper stack + pen cup.
    box(0.32, 0.05, 0.42, whiteMat, -5.4, 1.105, 6.6, { ry: 0.2, cast: false });
    box(0.3, 0.04, 0.4, std(0xf7f2e5), -5.44, 1.145, 6.62, { ry: 0.06, cast: false });
    cyl(0.07, 0.06, 0.14, tealDark, -4.6, 1.155, 6.72, 12);
    cyl(0.012, 0.012, 0.22, std(0xffd166), -4.64, 1.29, 6.72, 6, { rz: 0.15, cast: false });
    cyl(0.012, 0.012, 0.22, std(0xff7a59), -4.58, 1.29, 6.7, 6, { rz: -0.12, cast: false });
    W.colliders.push({ name: 'reception', minX: counterX - 2.25, maxX: counterX + 2.25, minZ: 5.95, maxZ: 7.05 });

    /* ---------- Small props helper functions ---------- */

    function addPlant(x, z, scale, potColor, parent, baseY) {
      scale = scale || 1;
      var g = new THREE.Group();
      g.position.set(x, baseY == null ? 0 : baseY, z);
      g.scale.setScalar(scale);
      var potMat = std(potColor || 0x2d5d5a, { r: 0.7 });
      cyl(0.22, 0.16, 0.34, potMat, 0, 0.17, 0, 14, { parent: g });
      cyl(0.2, 0.2, 0.03, std(0x2b2018, { r: 0.95 }), 0, 0.34, 0, 14, { parent: g, cast: false });
      cyl(0.035, 0.045, 0.62, std(0x4c6b3b, { r: 0.85 }), 0, 0.62, 0, 8, { parent: g });
      var leafMats = [std(0x2f8f5c, { r: 0.8 }), std(0x3fa86a, { r: 0.82 }), std(0x236f4a, { r: 0.85 })];
      for (var i = 0; i < 9; i++) {
        var a = (i / 9) * Math.PI * 2 + (i % 2) * 0.3;
        var h = 0.72 + (i % 3) * 0.13;
        var leaf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), leafMats[i % 3]);
        leaf.scale.set(0.48, 1.65, 0.13);
        leaf.position.set(Math.cos(a) * 0.23, h + 0.36, Math.sin(a) * 0.23);
        leaf.rotation.order = 'YXZ';
        leaf.rotation.y = -a + Math.PI / 2;
        leaf.rotation.z = -0.42;
        leaf.castShadow = true;
        g.add(leaf);
      }
      (parent || scene).add(g);
      return g;
    }

    addPlant(-10.15, 7.95, 1.25, 0x8f5b3d);
    addPlant(10.15, 7.9, 1.35, 0x2d5d5a);
    addPlant(-10.1, -8.15, 1.45, 0x2d5d5a);
    addPlant(4.85, -8.2, 1.2, 0x8f5b3d);
    addPlant(7.35, -6.35, 1.3, 0x6f4a8f);
    W.colliders.push({ name: 'plantA', minX: -10.6, maxX: -9.75, minZ: 7.5, maxZ: 8.35 });
    W.colliders.push({ name: 'plantB', minX: 9.7, maxX: 10.55, minZ: 7.45, maxZ: 8.3 });
    W.colliders.push({ name: 'plantC', minX: -10.55, maxX: -9.7, minZ: -8.55, maxZ: -7.75 });
    W.colliders.push({ name: 'plantD', minX: 4.45, maxX: 5.25, minZ: -8.6, maxZ: -7.8 });

    /* ---------- Boss's glass office (back right) ---------- */

    (function buildBossOffice() {
      var glassMat2 = std(0x9fd4ee, { r: 0.08, m: 0.2, transparent: true, opacity: 0.2 });
      var x0 = 6.95, x1 = 10.82, zf = -5.8, zEdge = -5.8;
      // Glass front with frames.
      plane(x1 - x0, 3.2, glassMat2, (x0 + x1) / 2, 1.66, zf, {});
      box(0.09, 3.3, 0.11, frameMat, x0, 1.65, zf, { cast: false });
      box(0.09, 3.3, 0.11, frameMat, 8.05, 1.65, zf, { cast: false });
      box(0.09, 3.3, 0.11, frameMat, 9.35, 1.65, zf, { cast: false });
      box(0.09, 3.3, 0.11, frameMat, x1, 1.65, zf, { cast: false });
      box(x1 - x0 + 0.1, 0.1, 0.13, frameMat, (x0 + x1) / 2, 3.28, zf, { cast: false });
      box(x1 - x0 + 0.1, 0.1, 0.13, frameMat, (x0 + x1) / 2, 0.05, zf, { cast: false });
      // Door handle + door sign.
      box(0.035, 0.5, 0.06, brassMat, 9.48, 1.25, zf + 0.08, { cast: false });
      plane(1.05, 0.42, basicMat({ map: signTexture('BIG BARRY', { w: 520, h: 210, size: 78, ink: '#fff5df', accent: '#ffd166', bg: 'rgba(20,13,9,0.92)', shadow: false }), transparent: true, toneMapped: true }), 10.05, 1.72, zf + 0.025, {});
      // Header above glass.
      box(x1 - x0 + 0.2, 0.3, 0.16, trimMat, (x0 + x1) / 2, 3.46, zf, { cast: false });
      plane(3.4, 0.42, basicMat({ map: signTexture("BIG BARRY'S OFFICE", { w: 900, h: 150, size: 82, ink: '#ffe3a1', accent: '#5b3d16', bg: 'rgba(0,0,0,0)', shadow: false }), transparent: true, toneMapped: true }), (x0 + x1) / 2, 3.46, zf + 0.1, {});
      // Inside: desk, chair, laptop, nameplate, shelf, lamp.
      box(2.2, 0.1, 0.95, woodDark, 8.95, 0.86, -7.35);
      box(0.14, 0.8, 0.8, trimMat, 8.05, 0.4, -7.35);
      box(0.14, 0.8, 0.8, trimMat, 9.85, 0.4, -7.35);
      box(1.9, 0.05, 0.8, std(0x2b1c15, { r: 0.5 }), 8.95, 0.935, -7.35);
      // Chair back facing the door.
      box(0.78, 0.16, 0.74, blackMat, 8.95, 0.58, -6.85);
      box(0.82, 1.05, 0.16, std(0x241a19, { r: 0.55 }), 8.95, 1.25, -6.55);
      cyl(0.06, 0.07, 0.4, frameMat, 8.95, 0.32, -6.85, 12);
      // Laptop.
      box(0.72, 0.03, 0.48, std(0x20252d, { r: 0.4, m: 0.4 }), 8.95, 0.97, -7.22);
      var lap = box(0.72, 0.45, 0.025, std(0x20252d, { r: 0.4, m: 0.4 }), 8.95, 1.19, -7.48);
      lap.rotation.x = -0.18;
      plane(0.64, 0.37, basicMat({ color: 0xffb454 }), 8.95, 1.195, -7.455, { rx: -0.18 });
      // Nameplate.
      box(0.6, 0.18, 0.05, woodDark, 9.65, 1.05, -7.76, { ry: -0.15 });
      plane(0.5, 0.12, basicMat({ map: signTexture('THE BOSS', { w: 350, h: 85, size: 50, ink: '#ffe3a1', accent: '#3a250e', bg: 'rgba(0,0,0,0)', shadow: false }), transparent: true, toneMapped: true }), 9.62, 1.05, -7.725, { ry: -0.15 });
      // Shelf with binders on back wall inside.
      box(2.5, 0.08, 0.32, woodMid, 8.9, 2.55, -8.62);
      box(2.5, 0.08, 0.32, woodMid, 8.9, 1.95, -8.62);
      var binderCols = [0xa33b3b, 0x2c6e8f, 0xc9982f, 0x3c7a57, 0x6b4a8f, 0xbd5a35];
      for (var s = 0; s < 2; s++) {
        for (var k = 0; k < 9; k++) {
          box(0.15, 0.42, 0.24, std(binderCols[(k + s * 2) % binderCols.length], { r: 0.8 }), 7.82 + k * 0.22, (s === 0 ? 2.8 : 2.2), -8.6, { rz: k === 4 && s === 0 ? -0.12 : 0 });
        }
      }
      // Lamp glow inside.
      var bl = new THREE.PointLight(0xffb86b, 0.8, 7.5, 2); bl.position.set(8.8, 2.7, -7.1); scene.add(bl);
      plane(0.38, 0.56, basicMat({ map: signTexture('BOSS', { w: 320, h: 420, size: 108, ink: '#ffe3a1', accent: '#5b3d16', bg: '#3a170f', shadow: false }), toneMapped: true }), 8.05, 1.65, -7.6, {});
      W.colliders.push({ name: 'bossOffice', minX: 6.85, maxX: 10.95, minZ: -8.9, maxZ: -5.65 });
    })();

    /* ---------- IT cart (left wall, back) ---------- */

    (function buildIT() {
      var cx = -10.22, cz = -2.2;
      box(0.82, 0.07, 1.75, woodLight, cx, 0.82, cz);
      box(0.07, 0.8, 0.07, frameMat, cx - 0.32, 0.4, cz - 0.78);
      box(0.07, 0.8, 0.07, frameMat, cx - 0.32, 0.4, cz + 0.78);
      box(0.07, 0.8, 0.07, frameMat, cx + 0.32, 0.4, cz - 0.78);
      box(0.07, 0.8, 0.07, frameMat, cx + 0.32, 0.4, cz + 0.78);
      box(0.76, 0.42, 1.65, trimMat, cx - 0.03, 0.3, cz, { cast: false });
      // Old beige computer, screen facing into the room (+x).
      box(0.55, 0.48, 0.62, std(0xd6cfb8, { r: 0.72 }), cx - 0.05, 1.08, cz - 0.3);
      box(0.24, 0.08, 0.42, std(0xb8b09a, { r: 0.76 }), cx - 0.05, 0.89, cz - 0.3);
      var itScreenCanvas = makeCanvas(256, 192), itCtx = itScreenCanvas.getContext('2d');
      var itTex = new THREE.CanvasTexture(itScreenCanvas); itTex.encoding = THREE.sRGBEncoding;
      plane(0.48, 0.36, basicMat({ map: itTex, toneMapped: false }), cx + 0.232, 1.09, cz - 0.3, { ry: Math.PI / 2 });
      // Keyboard, cables, tower, pizza box.
      box(0.2, 0.035, 0.5, std(0xcfc7b1, { r: 0.72 }), cx + 0.05, 0.87, cz - 0.3, { ry: 0.08 });
      box(0.36, 0.5, 0.3, std(0x2d3138, { r: 0.55, m: 0.3 }), cx - 0.1, 1.1, cz + 0.45);
      box(0.03, 0.05, 0.2, std(0x39ff88, { e: 0x39ff88, ei: 0.8 }), cx + 0.085, 1.25, cz + 0.45, { cast: false });
      box(0.34, 0.06, 0.34, std(0xe9dcc0, { r: 0.9 }), cx + 0.0, 0.89, cz + 0.58, { ry: 0.25 });
      plane(1.1, 0.34, basicMat({ map: signTexture('IT SUPPORT', { w: 560, h: 160, size: 66, ink: '#e7fff4', accent: '#39d5c8', bg: 'rgba(11,24,27,0.94)', shadow: false }), transparent: true, toneMapped: true }), -10.82, 2.35, cz, { ry: Math.PI / 2 });
      W.itScreenCanvas = itScreenCanvas; W.itCtx = itCtx; W.itTexture = itTex;
      W.colliders.push({ name: 'itCart', minX: -10.95, maxX: -9.55, minZ: cz - 0.95, maxZ: cz + 0.95 });
    })();

    /* ---------- Trophy cabinet (right wall) ---------- */

    var trophiesGroup = new THREE.Group();
    (function buildTrophies() {
      var cx = 10.38, cz = 1.8;
      box(0.62, 2.0, 2.15, woodDark, cx, 1.0, cz);
      box(0.07, 1.7, 1.95, std(0x2a1d17, { r: 0.8 }), cx - 0.32, 1.02, cz, { cast: false });
      box(0.19, 0.06, 1.95, woodMid, cx - 0.25, 0.2, cz, { cast: false });
      box(0.19, 0.06, 1.95, woodMid, cx - 0.25, 0.82, cz, { cast: false });
      box(0.19, 0.06, 1.95, woodMid, cx - 0.25, 1.42, cz, { cast: false });
      box(0.19, 0.06, 1.95, woodMid, cx - 0.25, 1.96, cz, { cast: false });
      plane(2.1, 0.44, basicMat({ map: bannerTexture('FAKE TROPHIES', 'WORLD\'S OKAYEST CALL CENTER', '#143c42', '#ffd166'), transparent: true, toneMapped: true }), cx - 0.335, 2.34, cz, { ry: -Math.PI / 2 });

      function trophy(z, yBase, s) {
        var g = new THREE.Group();
        g.position.set(cx - 0.3, yBase, z);
        g.scale.setScalar(s || 1);
        cyl(0.13, 0.16, 0.07, trimMat, 0, 0.035, 0, 14, { parent: g });
        cyl(0.035, 0.045, 0.2, brassMat, 0, 0.17, 0, 10, { parent: g });
        var cup = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.09, 0.28, 16), brassMat);
        cup.position.y = 0.4; cup.castShadow = true; g.add(cup);
        var rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 18), brassMat);
        rim.position.y = 0.54; rim.rotation.x = Math.PI / 2; g.add(rim);
        var h1 = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 12, Math.PI * 1.3), brassMat);
        h1.position.set(-0.19, 0.42, 0); h1.rotation.z = -0.7; g.add(h1);
        var h2 = h1.clone(); h2.position.x = 0.19; h2.rotation.z = Math.PI + 0.7; g.add(h2);
        trophiesGroup.add(g);
      }
      trophy(cz - 0.65, 0.85, 0.92);
      trophy(cz, 0.85, 1.1);
      trophy(cz + 0.65, 0.85, 0.9);
      trophy(cz - 0.45, 1.45, 0.78);
      trophy(cz + 0.45, 1.45, 0.84);
      plane(0.62, 0.2, basicMat({ map: signTexture('#1 SIDE HUSTLE', { w: 600, h: 190, size: 64, ink: '#161616', accent: '#b8b8b8', bg: '#f4e6b8', shadow: false }), toneMapped: true }), cx - 0.315, 1.62, cz, { ry: -Math.PI / 2 });
      scene.add(trophiesGroup);
      // Two tiny spotlights for the trophies.
      var tl = new THREE.PointLight(0xffd88a, 0.5, 3.2, 2); tl.position.set(9.55, 2.1, 1.8); scene.add(tl);
      W.trophyLight = tl;
      W.colliders.push({ name: 'trophyCabinet', minX: 9.95, maxX: 10.95, minZ: 0.65, maxZ: 2.95 });
    })();

    /* ---------- Coffee corner (right wall, front) ---------- */

    var coffeeSteam = [];
    (function buildCoffee() {
      var cx = 10.4, cz = 4.9;
      box(0.9, 0.92, 2.2, tealMat, cx, 0.46, cz);
      box(0.98, 0.07, 2.3, woodLight, cx, 0.955, cz);
      box(0.04, 0.5, 1.8, tealDark, cx - 0.47, 0.52, cz, { cast: false });
      box(0.06, 0.06, 1.9, brassMat, cx - 0.5, 0.81, cz, { cast: false });
      // Machine body.
      box(0.56, 0.72, 0.62, std(0x2a2f36, { r: 0.38, m: 0.35 }), cx - 0.12, 1.36, cz - 0.25);
      box(0.5, 0.2, 0.58, std(0x8f2020, { r: 0.35, m: 0.3 }), cx - 0.14, 1.78, cz - 0.25);
      plane(0.34, 0.22, basicMat({ map: signTexture('COFFEE', { w: 340, h: 170, size: 68, ink: '#fff0cf', accent: '#7a1a1a', bg: '#1b1b1f', shadow: false }), toneMapped: true }), cx + 0.165, 1.6, cz - 0.25, { ry: Math.PI / 2 });
      plane(0.17, 0.22, basicMat({ color: 0x6fe6ff }), cx + 0.166, 1.34, cz - 0.25, { ry: Math.PI / 2 });
      // Spout + cup tray.
      cyl(0.035, 0.04, 0.12, std(0x9aa3ad, { m: 0.7, r: 0.25 }), cx + 0.12, 1.2, cz - 0.45, 10, { rz: Math.PI / 2 });
      box(0.24, 0.03, 0.42, std(0x9aa3ad, { m: 0.7, r: 0.25 }), cx + 0.03, 1.0, cz - 0.45);
      cyl(0.075, 0.06, 0.18, whiteMat, cx + 0.04, 1.1, cz - 0.45, 14);
      // Steam puffs.
      for (var s = 0; s < 4; s++) {
        var sp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), basicMat({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false, fog: false }));
        sp.position.set(cx + 0.04, 1.25 + s * 0.1, cz - 0.45);
        scene.add(sp); coffeeSteam.push(sp);
      }
      // Cups, sugar, sign.
      for (var k = 0; k < 3; k++) { cyl(0.05, 0.04, 0.16, whiteMat, cx - 0.05, 1.07, cz + 0.35 + k * 0.13, 12); }
      box(0.24, 0.18, 0.3, std(0xe8d8b5, { r: 0.8 }), cx + 0.02, 1.08, cz + 0.85);
      plane(1.7, 0.42, basicMat({ map: signTexture('BUT FIRST, COFFEE', { w: 820, h: 200, size: 72, ink: '#fff5df', accent: '#ffd166', bg: 'rgba(14,32,36,0.94)', shadow: false }), transparent: true, toneMapped: true }), 10.82, 2.75, cz, { ry: -Math.PI / 2 });
      var cl = new THREE.PointLight(0xffaa66, 0.35, 4, 2); cl.position.set(9.7, 1.7, 4.9); scene.add(cl);
      W.colliders.push({ name: 'coffeeCorner', minX: 9.9, maxX: 10.95, minZ: 3.72, maxZ: 6.08 });
    })();

    /* ---------- Water cooler (left wall, front) ---------- */

    (function buildCooler() {
      var cx = -10.3, cz = 5.0;
      box(0.58, 1.0, 0.58, whiteMat, cx, 0.5, cz);
      box(0.62, 0.08, 0.62, trimMat, cx, 0.04, cz, { cast: false });
      var bottleMat = std(0x62c7ef, { r: 0.12, m: 0.05, transparent: true, opacity: 0.7 });
      cyl(0.22, 0.25, 0.55, bottleMat, cx, 1.33, cz, 18, { cast: false });
      cyl(0.1, 0.16, 0.16, bottleMat, cx, 1.66, cz, 16, { cast: false });
      box(0.2, 0.14, 0.08, std(0x9fd8ff, { r: 0.3 }), cx + 0.31, 0.86, cz - 0.13, { cast: false });
      box(0.2, 0.14, 0.08, std(0xff9c8a, { r: 0.3 }), cx + 0.31, 0.86, cz + 0.13, { cast: false });
      cyl(0.06, 0.055, 0.3, whiteMat, cx + 0.02, 0.9, cz + 0.48, 10);
      box(0.34, 0.42, 0.03, trimMat, cx + 0.3, 0.34, cz, { cast: false });
      W.colliders.push({ name: 'waterCooler', minX: -10.95, maxX: -9.72, minZ: 4.35, maxZ: 5.65 });
    })();

    /* ---------- Fuse box (left wall pillar) ---------- */

    (function buildFuse() {
      box(0.16, 0.68, 0.56, std(0x5c6670, { r: 0.5, m: 0.35 }), -10.82, 1.75, 0.05);
      box(0.05, 0.52, 0.42, std(0x3c454d, { r: 0.45, m: 0.4 }), -10.73, 1.75, 0.05);
      plane(0.5, 0.5, basicMat({ map: signTexture('!', { w: 256, h: 256, size: 190, ink: '#1a1a1a', accent: '#7a5c00', bg: '#ffd23f', shadow: false }), toneMapped: true }), -10.695, 1.86, 0.05, { ry: Math.PI / 2 });
      var fl = plane(0.12, 0.06, basicMat({ color: 0xff4d4d, toneMapped: false }), -10.69, 1.52, 0.05, { ry: Math.PI / 2 });
      W.fuseLamp = fl;
    })();

    /* ---------- Desk building ---------- */

    W.desks = [];
    var deskDefs = [
      { x: 0, z: 0.2 }, { x: -6.6, z: 0.2 }, { x: 6.6, z: 0.2 },
      { x: -6.6, z: -4.5 }, { x: 0, z: -4.5 }, { x: 6.6, z: -4.5 }
    ];
    var ringTex = ringTexture();
    var monitorGeo = new THREE.PlaneGeometry(1.24, 0.69);
    var mugMats = [std(0xff7a59, { r: 0.4 }), std(0x39d5c8, { r: 0.4 }), std(0xffd166, { r: 0.4 }), std(0xa78bfa, { r: 0.4 }), std(0xf1ece2, { r: 0.4 }), std(0x60a5fa, { r: 0.4 })];

    for (var di = 0; di < deskDefs.length; di++) {
      (function (index, def) {
        var theme = D.DESK_THEMES[index];
        var dx = def.x, dz = def.z;
        var group = new THREE.Group();
        group.position.set(dx, 0, dz);
        scene.add(group);

        // Desk top and frame.
        var deskWood = std(index % 2 === 0 ? 0xb98a5c : 0xa87a50, { r: 0.62 });
        box(3.0, 0.085, 1.34, deskWood, 0, 0.78, 0, { parent: group });
        box(0.1, 0.74, 1.18, trimMat, -1.38, 0.37, 0, { parent: group });
        box(0.1, 0.74, 1.18, trimMat, 1.38, 0.37, 0, { parent: group });
        box(2.7, 0.5, 0.06, trimMat, 0, 0.5, -0.58, { parent: group });
        box(1.5, 0.035, 0.1, blackMat, 0, 0.825, 0.48, { parent: group, cast: false });
        // Drawer unit on the right.
        box(0.42, 0.62, 0.9, std(0x2b333d, { r: 0.6, m: 0.12 }), 1.12, 0.39, 0.12, { parent: group });
        box(0.02, 0.04, 0.3, brassMat, 0.9, 0.58, 0.12, { parent: group, cast: false });
        box(0.02, 0.04, 0.3, brassMat, 0.9, 0.4, 0.12, { parent: group, cast: false });

        // Monitor.
        box(0.46, 0.035, 0.3, blackMat, 0, 0.84, -0.38, { parent: group });
        box(0.09, 0.42, 0.08, blackMat, 0, 1.02, -0.45, { parent: group });
        box(1.4, 0.84, 0.075, std(0x0c1016, { r: 0.35, m: 0.25 }), 0, 1.32, -0.4, { parent: group });
        var sc = makeCanvas(512, 288), sctx = sc.getContext('2d');
        var stex = new THREE.CanvasTexture(sc); stex.encoding = THREE.sRGBEncoding; stex.anisotropy = Math.min(8, maxAniso);
        var smat = basicMat({ map: stex, toneMapped: false });
        var screen = new THREE.Mesh(monitorGeo, smat);
        screen.position.set(0, 1.32, -0.36);
        group.add(screen);
        // Tiny power LED.
        box(0.035, 0.035, 0.02, basicMat({ color: theme.glow, toneMapped: false }), 0.6, 0.94, -0.355, { parent: group, cast: false });
        // Keyboard, mouse, tower.
        box(0.86, 0.035, 0.28, std(0x1a2028, { r: 0.5, m: 0.2 }), -0.08, 0.842, 0.22, { parent: group });
        box(0.74, 0.012, 0.19, std(theme.glow, { r: 0.4, e: theme.glow, ei: 0.5 }), -0.08, 0.865, 0.22, { parent: group, cast: false });
        box(0.1, 0.035, 0.15, std(0x1a2028, { r: 0.45, m: 0.2 }), 0.62, 0.845, 0.25, { parent: group });
        box(0.3, 0.56, 0.5, std(0x1d252e, { r: 0.45, m: 0.35 }), -1.18, 0.3, -0.28, { parent: group });
        box(0.02, 0.38, 0.06, std(theme.glow, { r: 0.4, e: theme.glow, ei: 1.3 }), -1.025, 0.32, -0.3, { parent: group, cast: false });
        // Mug and tiny plant.
        cyl(0.065, 0.055, 0.15, mugMats[index], -0.5, 0.9, 0.38, 14, { parent: group });
        var mini = addPlant(-0.92, -0.34, 0.3, index % 2 ? 0x8f5b3d : 0x2d5d5a, group, 0.825);
        // Desk plate.
        plane(0.56, 0.16, basicMat({ map: deskPlateTexture(index, theme.fg), toneMapped: true }), 0, 0.78, 0.675, { parent: group });

        // Chair.
        var chairMat = std(0x1e2732, { r: 0.72 });
        box(0.64, 0.13, 0.6, chairMat, 0, 0.53, 1.2, { parent: group });
        var back = box(0.64, 0.72, 0.12, chairMat, 0, 1.02, 1.5, { parent: group });
        back.rotation.x = -0.12;
        box(0.5, 0.08, 0.115, std(index % 2 ? 0xffd166 : 0x39d5c8, { r: 0.7 }), 0, 1.31, 1.43, { parent: group, rx: -0.12 });
        box(0.07, 0.07, 0.44, chairMat, -0.36, 0.82, 1.2, { parent: group });
        box(0.07, 0.07, 0.44, chairMat, 0.36, 0.82, 1.2, { parent: group });
        box(0.07, 0.28, 0.07, chairMat, -0.36, 0.69, 1.2, { parent: group });
        box(0.07, 0.28, 0.07, chairMat, 0.36, 0.69, 1.2, { parent: group });
        cyl(0.055, 0.07, 0.42, frameMat, 0, 0.27, 1.2, 12, { parent: group });
        for (var ci = 0; ci < 5; ci++) {
          var ca = ci * Math.PI * 2 / 5;
          box(0.07, 0.055, 0.36, frameMat, Math.cos(ca) * 0.18, 0.06, 1.2 + Math.sin(ca) * 0.18, { parent: group, ry: -ca + Math.PI / 2 });
        }

        // Phone (with handset and glowing bits).
        var phoneGroup = new THREE.Group();
        phoneGroup.position.set(1.05, 0.825, 0.13);
        group.add(phoneGroup);
        var phoneBaseMat = std(0x1b2027, { r: 0.42, m: 0.2, e: 0xff9d2e, ei: 0 });
        box(0.27, 0.075, 0.34, phoneBaseMat, 0, 0.04, 0, { parent: phoneGroup });
        box(0.17, 0.012, 0.15, std(0xc7d0d8, { r: 0.55 }), 0.03, 0.08, 0.04, { parent: phoneGroup, cast: false });
        var handsetMat = std(0x2a3039, { r: 0.45, m: 0.15, e: 0xffa733, ei: 0 });
        var handset = new THREE.Group();
        box(0.24, 0.06, 0.08, handsetMat, 0, 0, 0, { parent: handset });
        box(0.075, 0.075, 0.13, handsetMat, -0.1, -0.005, 0, { parent: handset });
        box(0.075, 0.075, 0.13, handsetMat, 0.1, -0.005, 0, { parent: handset });
        handset.position.set(0, 0.12, -0.09);
        handset.rotation.x = 0.08;
        phoneGroup.add(handset);
        var ringSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, transparent: true, depthWrite: false, toneMapped: false }));
        ringSprite.scale.set(0.98, 0.39, 1);
        ringSprite.position.set(0, 0.67, 0);
        ringSprite.visible = false;
        phoneGroup.add(ringSprite);
        var phoneLight = new THREE.PointLight(0xffa733, 0, 3.4, 2);
        phoneLight.position.set(1.05, 1.15, 0.25);
        group.add(phoneLight);

        // A warm little desk light from the monitor glow (kept low to stay fast).
        var glow = new THREE.PointLight(theme.glow, 0.22, 2.6, 2);
        glow.position.set(0, 1.25, -0.05);
        group.add(glow);

        W.desks.push({
          index: index, x: dx, z: dz, theme: theme,
          screenCanvas: sc, screenCtx: sctx, screenTexture: stex,
          phoneGroup: phoneGroup, handset: handset, handsetMat: handsetMat, phoneBaseMat: phoneBaseMat,
          ringSprite: ringSprite, phoneLight: phoneLight,
          seat: { x: dx, y: 1.31, z: dz + 1.17, yaw: 0, pitch: -0.055 },
          stand: { x: dx, z: dz + 1.58 },
          phonePoint: { x: dx + 1.05, y: 1.0, z: dz + 0.13 }
        });
        W.colliders.push({ name: 'desk' + index, minX: dx - 1.62, maxX: dx + 1.62, minZ: dz - 0.72, maxZ: dz + 0.72 });
      })(di, deskDefs[di]);
    }

    /* ---------- Chaos marker ---------- */

    var markerGroup = new THREE.Group();
    markerGroup.visible = false;
    scene.add(markerGroup);
    var markerRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.64, 36), basicMat({ color: 0xffb43d, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    markerRing.rotation.x = -Math.PI / 2; markerRing.position.y = 0.035; markerGroup.add(markerRing);
    var markerBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.32, 2.2, 18, 1, true), basicMat({ color: 0xffb43d, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    markerBeam.position.y = 1.15; markerGroup.add(markerBeam);
    var markerCanvas = makeCanvas(192, 192), mg = markerCanvas.getContext('2d');
    mg.clearRect(0, 0, 192, 192); mg.beginPath(); mg.arc(96, 96, 80, 0, Math.PI * 2); mg.fillStyle = '#ffcf4a'; mg.fill(); mg.lineWidth = 12; mg.strokeStyle = '#1c2c36'; mg.stroke();
    mg.fillStyle = '#1c2c36'; mg.font = '900 120px Impact, "Arial Black", Arial, sans-serif'; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.fillText('!', 96, 102);
    var markerTex = new THREE.CanvasTexture(markerCanvas); markerTex.encoding = THREE.sRGBEncoding;
    var markerSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: markerTex, transparent: true, depthWrite: false, toneMapped: false }));
    markerSprite.scale.set(0.72, 0.72, 1); markerSprite.position.y = 2.05; markerGroup.add(markerSprite);

    /* ---------- Dust ---------- */

    var dustCount = 260;
    var dustGeo = new THREE.BufferGeometry();
    var dustPos = new Float32Array(dustCount * 3);
    var dustSeed = seeded(808);
    for (var pi = 0; pi < dustCount; pi++) {
      dustPos[pi * 3] = (dustSeed() - 0.5) * 21;
      dustPos[pi * 3 + 1] = 0.35 + dustSeed() * 3.65;
      dustPos[pi * 3 + 2] = (dustSeed() - 0.5) * 16.5;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    var dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe9c2, size: 0.037, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    scene.add(dust);

    /* ---------- Avatars for other players ---------- */

    W.avatars = {};
    var skinTones = [0xf2c9a0, 0xd9a074, 0xa86b48, 0x8d5524, 0xffd7b5, 0xe0ac69];
    var hairTones = [0x2a1c14, 0x4b2d18, 0xc8953c, 0x7b2f1f, 0x161616, 0x7a7a7a];
    var legGeo = new THREE.BoxGeometry(0.17, 0.52, 0.2);
    var shoeGeo = new THREE.BoxGeometry(0.2, 0.11, 0.32);
    var torsoGeo = new THREE.CylinderGeometry(0.27, 0.35, 0.72, 14);
    var headGeo = new THREE.SphereGeometry(0.24, 18, 14);
    var armGeo = new THREE.BoxGeometry(0.15, 0.54, 0.17);
    var handGeo = new THREE.SphereGeometry(0.085, 10, 8);
    var hairGeo = new THREE.SphereGeometry(0.252, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
    var eyeGeo = new THREE.SphereGeometry(0.034, 8, 6);
    var hipGeo = new THREE.BoxGeometry(0.46, 0.26, 0.3);

    function createAvatar(p) {
      var slot = (p.slot == null ? 0 : p.slot) % 6;
      var shirtCol = new THREE.Color(COLORS[slot]);
      var skinCol = skinTones[slot % skinTones.length];
      var hairCol = hairTones[(slot * 2 + 1) % hairTones.length];
      var g = new THREE.Group();
      var shirtMat = std(shirtCol.getHex(), { r: 0.74 });
      var skinMat = std(skinCol, { r: 0.78 });
      var hairMat = std(hairCol, { r: 0.86 });
      var pantsMat = std(0x243247, { r: 0.82 });
      var shoeMat = std(0x15191f, { r: 0.6 });
      var eyeMat = std(0x13181e, { r: 0.4 });
      function mesh(geo, mat, x, y, z, parent) {
        var m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false; (parent || g).add(m); return m;
      }
      mesh(hipGeo, pantsMat, 0, 0.62, 0);
      mesh(torsoGeo, shirtMat, 0, 1.04, 0);
      // Legs, pivoted at the hips so they can swing.
      var legL = new THREE.Group(); legL.position.set(-0.14, 0.55, 0); g.add(legL);
      mesh(legGeo, pantsMat, 0, -0.25, 0, legL);
      mesh(shoeGeo, shoeMat, 0, -0.52, -0.05, legL);
      var legR = new THREE.Group(); legR.position.set(0.14, 0.55, 0); g.add(legR);
      mesh(legGeo, pantsMat, 0, -0.25, 0, legR);
      mesh(shoeGeo, shoeMat, 0, -0.52, -0.05, legR);
      // Arms, pivoted at the shoulders.
      var armL = new THREE.Group(); armL.position.set(-0.38, 1.31, 0); g.add(armL);
      mesh(armGeo, shirtMat, 0, -0.25, 0, armL);
      mesh(handGeo, skinMat, 0, -0.54, 0, armL);
      var armR = new THREE.Group(); armR.position.set(0.38, 1.31, 0); g.add(armR);
      mesh(armGeo, shirtMat, 0, -0.25, 0, armR);
      mesh(handGeo, skinMat, 0, -0.54, 0, armR);
      // Head and face, facing local -z.
      var head = mesh(headGeo, skinMat, 0, 1.63, 0);
      head.scale.set(1, 1.04, 0.95);
      var hair = mesh(hairGeo, hairMat, 0, 1.665, 0.01);
      hair.scale.set(1.03, 1.02, 1.02);
      mesh(eyeGeo, eyeMat, -0.085, 1.655, -0.212);
      mesh(eyeGeo, eyeMat, 0.085, 1.655, -0.212);
      mesh(new THREE.SphereGeometry(0.032, 8, 6), skinMat, 0, 1.605, -0.242);
      var smile = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 6, 12, Math.PI), eyeMat);
      smile.position.set(0, 1.585, -0.224); smile.rotation.z = Math.PI; g.add(smile);

      var tagMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(makeCanvas(640, 190)), transparent: true, depthWrite: false, depthTest: true, toneMapped: false });
      var tag = new THREE.Sprite(tagMat);
      tag.scale.set(1.95, 0.58, 1); tag.position.set(0, 2.23, 0);
      g.add(tag);

      var bubbleMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(makeCanvas(768, 256)), transparent: true, depthWrite: false, depthTest: true, toneMapped: false });
      var bubble = new THREE.Sprite(bubbleMat);
      bubble.scale.set(2.9, 0.97, 1); bubble.position.set(0, 3.0, 0); bubble.visible = false;
      g.add(bubble);

      scene.add(g);
      return {
        id: p.id, name: p.name, slot: slot, group: g,
        legL: legL, legR: legR, armL: armL, armR: armR, torso: g.children[1],
        tag: tag, tagMat: tagMat, tagKey: '',
        bubble: bubble, bubbleMat: bubbleMat, bubbleUntil: 0, bubbleText: '', bubbleKind: '',
        waveUntil: 0,
        target: { x: p.x || 0, z: p.z || 4, yaw: p.yaw || 0, moving: !!p.moving, seated: !!p.seated, desk: p.desk, onCall: !!p.onCall, callInfo: p.callInfo || null, typing: !!p.typing, speed: p.speed || 1 },
        x: p.x || 0, z: p.z || 4, yaw: p.yaw || 0, walkPhase: Math.random() * 6, moving: false, seated: false, yOffset: 0, seatInit: false
      };
    }

    function tagFor(a, now) {
      var p = a.target;
      var sub = '';
      var accent = COLORS[a.slot % 6];
      if (p.onCall && p.callInfo) {
        sub = 'ON CALL: ' + String(p.callInfo.callerName || 'Caller').slice(0, 24);
        accent = '#ffd166';
      } else if (p.typing) {
        sub = 'typing...';
        accent = '#9fe3db';
      }
      var key = a.name + '|' + sub;
      if (a.tagKey !== key) {
        a.tagKey = key;
        var nt = makeNameTag(a, p.onCall && p.callInfo ? sub : '', p.typing ? sub : '', accent);
        a.tagMat.map.dispose();
        a.tagMat.map = nt;
        a.tagMat.needsUpdate = true;
      }
    }

    W.syncAvatars = function (list, dt, now) {
      var seen = {};
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        seen[p.id] = true;
        var a = W.avatars[p.id];
        if (!a) { a = W.avatars[p.id] = createAvatar(p); a.x = p.x; a.z = p.z; a.yaw = p.yaw || 0; }
        a.name = p.name;
        a.target = {
          x: p.x, z: p.z, yaw: p.yaw || 0, moving: !!p.moving, seated: !!p.seated, desk: p.desk,
          onCall: !!p.onCall, callInfo: p.callInfo || null, typing: !!p.typing, speed: p.speed || 1
        };
      }
      for (var id in W.avatars) {
        if (!seen[id]) { scene.remove(W.avatars[id].group); delete W.avatars[id]; }
      }
      dt = Math.min(dt || 0.016, 0.1);
      for (var key in W.avatars) {
        a = W.avatars[key];
        var t = a.target;
        // Smooth movement toward the newest network target.
        var k = 1 - Math.exp(-dt * 13);
        a.x += (t.x - a.x) * k;
        a.z += (t.z - a.z) * k;
        var dy = t.yaw - a.yaw;
        while (dy > Math.PI) { dy -= Math.PI * 2; }
        while (dy < -Math.PI) { dy += Math.PI * 2; }
        a.yaw += dy * (1 - Math.exp(-dt * 12));

        var desk = t.seated && t.desk != null ? W.desks[t.desk] : null;
        var tx, tz, tyaw;
        if (desk) { tx = desk.x; tz = desk.z + 1.17; tyaw = 0; } else { tx = a.x; tz = a.z; tyaw = a.yaw; }
        var seatY = desk ? -0.3 : 0;
        a.yOffset += (seatY - a.yOffset) * (1 - Math.exp(-dt * 10));
        a.group.position.set(tx, a.yOffset, tz);
        var targetYaw = desk ? 0 : a.yaw;
        if (!desk) { a.group.rotation.y = a.yaw; } else { a.group.rotation.y += (0 - a.group.rotation.y) * (1 - Math.exp(-dt * 10)); }
        // If the network says the player is walking, animate legs and body bob.
        a.moving = !desk && !!t.moving;
        if (a.moving) {
          a.walkPhase += dt * 9.2 * (t.speed || 1);
          var sw = Math.sin(a.walkPhase);
          a.legL.rotation.x = sw * 0.62; a.legR.rotation.x = -sw * 0.62;
          a.armL.rotation.x = -sw * 0.5; a.armR.rotation.x = sw * 0.5;
          a.group.position.y = a.yOffset + Math.abs(Math.sin(a.walkPhase)) * 0.045;
        } else {
          a.legL.rotation.x += (0 - a.legL.rotation.x) * (1 - Math.exp(-dt * 9));
          a.legR.rotation.x += (0 - a.legR.rotation.x) * (1 - Math.exp(-dt * 9));
          if (desk) {
            a.legL.rotation.x += (1.15 - a.legL.rotation.x) * (1 - Math.exp(-dt * 9));
            a.legR.rotation.x += (1.15 - a.legR.rotation.x) * (1 - Math.exp(-dt * 9));
            a.armL.rotation.x += (-0.62 - a.armL.rotation.x) * (1 - Math.exp(-dt * 9));
            a.armR.rotation.x += (-0.62 - a.armR.rotation.x) * (1 - Math.exp(-dt * 9));
          } else {
            a.armL.rotation.x += (0 - a.armL.rotation.x) * (1 - Math.exp(-dt * 9));
            a.armR.rotation.x += (0 - a.armR.rotation.x) * (1 - Math.exp(-dt * 9));
          }
        }
        // Waving arm overrides the normal arm pose.
        if (now < a.waveUntil) {
          a.armR.rotation.x = 0;
          a.armR.rotation.z = 2.25 + Math.sin(now * 15) * 0.38;
        } else {
          a.armR.rotation.z += (0 - a.armR.rotation.z) * (1 - Math.exp(-dt * 10));
        }
        a.armL.rotation.z += (0.08 - a.armL.rotation.z) * (1 - Math.exp(-dt * 10));
        tagFor(a, now);
        a.tag.position.y = desk ? 2.57 : 2.23;
        if (a.bubble.visible && now > a.bubbleUntil) { a.bubble.visible = false; }
        a.bubble.position.y = desk ? 3.22 : 2.93;
      }
    };

    W.showBubble = function (id, text, kind, now, seconds) {
      var a = W.avatars[id];
      if (!a) { return; }
      var clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!clean) { return; }
      var key = kind + '|' + clean;
      if (a.bubbleText !== key) {
        a.bubbleText = key;
        var bt = bubbleTexture(clean, kind);
        a.bubbleMat.map.dispose();
        a.bubbleMat.map = bt;
        a.bubbleMat.needsUpdate = true;
      }
      a.bubbleKind = kind;
      a.bubble.visible = true;
      a.bubbleUntil = now + (seconds || (kind === 'shout' ? 3.2 : 5.0));
    };

    W.showWave = function (id, now) {
      var a = W.avatars[id];
      if (a) { a.waveUntil = now + 1.7; }
    };

    /* ---------- State-driven details: screens, phones, whiteboard, markers ---------- */

    var ringCanvas = makeCanvas(64, 64), rc = ringCanvas.getContext('2d');
    rc.fillStyle = '#ffffff'; rc.beginPath(); rc.arc(32, 32, 30, 0, Math.PI * 2); rc.fill();

    W.screensAcc = 0;
    W.boardAcc = 0;
    W.lastBoardKey = '';
    W.lastFlashSeq = -1;
    W.hideTrophiesUntil = 0;
    W.lastChaosId = null;
    W._flickerOn = false;
    W._lastWbPhase = '';
    W._ringSeen = '';

    function boardKey(st) {
      if (!st) { return 'menu'; }
      var s = st.phase + '|' + st.shiftNumber + '|' + st.money + '|' + st.quota + '|' + Math.ceil(st.timeLeft) + '|' + st.bossMood + '|' + (st.chaos ? st.chaos.icon : '');
      var pl = st.players || [];
      for (var i = 0; i < pl.length; i++) { s += '|' + pl[i].id + ':' + pl[i].earned + ':' + pl[i].slot; }
      return s;
    }

    function drawWhiteboard(st) {
      var g = wbCtx, Wd = 1024, H = 560;
      g.clearRect(0, 0, Wd, H);
      g.fillStyle = '#f5f2e6'; g.fillRect(0, 0, Wd, H);
      g.fillStyle = 'rgba(35,90,100,0.07)';
      for (var gx = 24; gx < Wd; gx += 32) { for (var gy = 24; gy < H; gy += 32) { g.beginPath(); g.arc(gx, gy, 2, 0, Math.PI * 2); g.fill(); } }
      if (!st) {
        g.fillStyle = '#17343a'; g.font = '900 62px Impact, "Arial Black", Arial, sans-serif'; g.textBaseline = 'middle';
        g.fillText('WELCOME TO SCAM OFFICE', 60, 104);
        g.fillStyle = '#e05b45'; g.fillRect(60, 150, 400, 8);
        g.fillStyle = '#24343c'; g.font = '700 36px Arial, sans-serif';
        g.fillText('Team quota: a mystery until you clock in.', 60, 222);
        g.fillText('Grab a phone. Make a fake friend.', 60, 282);
        g.fillText('Take their imaginary money.', 60, 340);
        g.font = '700 30px "Comic Sans MS", "Segoe Print", cursive';
        g.fillStyle = '#1f7f8a'; g.fillText('Sell the dream!', 640, 448);
        g.fillStyle = '#d9644a'; g.fillText('(It is only a game.)', 640, 492);
        g.strokeStyle = '#d9644a'; g.lineWidth = 7; g.strokeRect(618, 420, 300, 90);
        wbTex.needsUpdate = true;
        return;
      }
      var time = Math.max(0, Math.ceil(st.timeLeft));
      var mm = Math.floor(time / 60), ss = time % 60;
      var pct = st.quota > 0 ? Math.min(1, st.money / st.quota) : 0;
      var pctText = Math.round((st.quota > 0 ? st.money / st.quota : 0) * 100) + '%';
      g.fillStyle = '#17343a'; g.font = '900 54px Impact, "Arial Black", Arial, sans-serif'; g.textBaseline = 'middle';
      g.fillText('TEAM QUOTA  -  SHIFT ' + st.shiftNumber, 46, 62);
      g.fillStyle = '#e05b45'; g.fillRect(46, 96, 560, 7);
      // Time badge.
      g.fillStyle = time <= 30 ? '#c0392b' : '#1f7f8a';
      rrect(g, 800, 30, 178, 68, 16); g.fill();
      g.fillStyle = '#fffaf0'; g.font = '800 42px Consolas, monospace'; g.textAlign = 'center';
      g.fillText((mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss, 889, 66);
      g.textAlign = 'left';
      // Money line.
      g.fillStyle = st.money >= st.quota ? '#1e8a5a' : '#1d2b32';
      g.font = '900 64px Impact, "Arial Black", Arial, sans-serif';
      g.fillText('$' + st.money + ' / $' + st.quota, 46, 160);
      // Progress bar.
      rrect(g, 46, 202, 690, 46, 23); g.fillStyle = '#d8d5ca'; g.fill();
      var grad = g.createLinearGradient(46, 0, 736, 0); grad.addColorStop(0, '#2aa198'); grad.addColorStop(0.7, '#f2b632'); grad.addColorStop(1, '#e0603c');
      rrect(g, 46, 202, Math.max(24, 690 * pct), 46, 23); g.fillStyle = grad; g.fill();
      g.strokeStyle = '#17343a'; g.lineWidth = 5; rrect(g, 46, 202, 690, 46, 23); g.stroke();
      g.fillStyle = '#17343a'; g.font = '800 28px Arial, sans-serif'; g.textAlign = 'center';
      g.fillText(pctText, 391, 226);
      g.textAlign = 'left';
      // Stamps.
      g.save(); g.translate(866, 160); g.rotate(-0.12);
      g.strokeStyle = st.phase === 'results' ? (st.results && st.results.met ? '#1e8a5a' : '#c0392b') : (pct >= 1 ? '#1e8a5a' : '#c0392b');
      g.lineWidth = 6; rrect(g, -112, -34, 224, 68, 10); g.stroke();
      g.fillStyle = g.strokeStyle; g.font = '900 30px Impact, "Arial Black", Arial, sans-serif'; g.textAlign = 'center';
      g.fillText(st.phase === 'results' ? (st.results && st.results.met ? 'QUOTA SMASHED' : 'QUOTA MISSED') : (pct >= 1 ? 'QUOTA HIT!' : 'KEEP SELLING'), 0, 3);
      g.restore(); g.textAlign = 'left';
      // Roster.
      g.fillStyle = '#17343a'; g.font = '800 26px Arial, sans-serif';
      g.fillText('THE TEAM', 46, 286);
      var pl = st.players || [];
      for (var i2 = 0; i2 < pl.length && i2 < 6; i2++) {
        var col = COLORS[(pl[i2].slot || i2) % 6];
        var colI = i2 % 3, rowI = Math.floor(i2 / 3);
        var lx = 46 + colI * 318, ly = 326 + rowI * 48;
        g.fillStyle = col; g.beginPath(); g.arc(lx + 10, ly, 11, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#22343c'; g.font = '700 25px Arial, sans-serif';
        var nm = String(pl[i2].name).slice(0, 10);
        g.fillText(nm + (nm.length < pl[i2].name.length ? '..' : '') + '  $' + pl[i2].earned, lx + 30, ly + 1);
      }
      // Boss mood bar.
      g.fillStyle = '#17343a'; g.font = '800 24px Arial, sans-serif'; g.fillText('BOSS MOOD', 46, 432);
      rrect(g, 190, 416, 250, 28, 14); g.fillStyle = '#d8d5ca'; g.fill();
      var moodPct = Math.max(0, Math.min(1, (st.bossMood || 0) / 100));
      rrect(g, 190, 416, Math.max(16, 250 * moodPct), 28, 14); g.fillStyle = moodPct > 0.55 ? '#2aa198' : (moodPct > 0.3 ? '#f2b632' : '#d9534f'); g.fill();
      rrect(g, 190, 416, 250, 28, 14); g.strokeStyle = '#17343a'; g.lineWidth = 4; g.stroke();
      // Doodles.
      g.font = '700 26px "Comic Sans MS", "Segoe Print", cursive'; g.fillStyle = '#1f7f8a';
      g.fillText(D.WHITEBOARD_DOODLES[(st.shiftNumber + st.players.length) % D.WHITEBOARD_DOODLES.length], 46, 500);
      g.strokeStyle = '#e05b45'; g.lineWidth = 4;
      g.beginPath(); g.arc(930, 468, 34, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(918, 460, 4, 0, Math.PI * 2); g.fillStyle = '#e05b45'; g.fill();
      g.beginPath(); g.arc(942, 460, 4, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(930, 472, 15, 0.15, Math.PI - 0.15); g.stroke();
      g.beginPath(); g.moveTo(882, 504); g.lineTo(978, 504); g.stroke();
      g.fillStyle = '#e05b45'; g.font = '700 22px "Comic Sans MS", "Segoe Print", cursive'; g.fillText('Barry', 885, 532);
      if (st.heat > 0) {
        g.fillStyle = '#c0392b'; g.font = '800 26px Arial, sans-serif'; g.fillText('HEAT: ' + st.heat + '%', 800, 540);
      }
      wbTex.needsUpdate = true;
    }

    function drawScreen(desk, st, now) {
      var g = desk.screenCtx, cw = 512, ch = 288, th = desk.theme;
      var idx = desk.index;
      var ringing = false, callHere = null, callPlayer = null;
      if (st) {
        if (st.phones && st.phones[idx]) { ringing = st.phones[idx].ringing; }
        var pls = st.players || [];
        for (var i = 0; i < pls.length; i++) {
          if (pls[i].seated && pls[i].desk === idx && st.callsPublic && st.callsPublic[pls[i].id]) {
            callHere = st.callsPublic[pls[i].id]; callPlayer = pls[i]; break;
          }
        }
      }
      g.fillStyle = th.bg; g.fillRect(0, 0, cw, ch);
      g.fillStyle = th.accent; g.fillRect(0, 0, cw, 38);
      g.fillStyle = th.fg; g.font = '700 20px Consolas, "DejaVu Sans Mono", monospace'; g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillText('SCAM OFFICE // DESK ' + (idx + 1), 16, 20);
      var blink = Math.floor(now * 2.4) % 2 === 0;
      if (callHere) {
        g.fillStyle = th.fg; g.font = '800 25px Consolas, monospace';
        g.fillText(callHere.phase === 'ended' ? 'WRAPPING UP' : 'ON CALL', 16, 76);
        g.fillStyle = '#fff5e0'; g.font = '700 31px Arial, sans-serif';
        var nm = String(callHere.callerName || 'Caller');
        if (nm.length > 22) { nm = nm.slice(0, 21) + '..'; }
        g.fillText(callHere.callerFace + ' ' + nm, 16, 120);
        g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(16, 150, 480, 22);
        g.fillStyle = th.fg; g.fillRect(16, 150, 480 * Math.max(0, Math.min(1, callHere.trust / 100)), 22);
        g.fillStyle = '#fff5e0'; g.font = '600 18px Consolas, monospace';
        g.fillText('TRUST ' + callHere.trust + '%', 16, 192);
        g.fillText('ROUND ' + callHere.round + '/' + callHere.totalRounds + '   (' + (callPlayer ? callPlayer.name : '') + ')', 16, 222);
        g.fillStyle = th.fg; g.fillText(callHere.phase === 'ended' ? '>> Nice work. Click "Back to work".' : '>> Trust is our #1 product.', 16, 258);
      } else if (ringing) {
        g.fillStyle = blink ? '#ffd23f' : '#ff7a3d'; g.font = '900 46px Impact, "Arial Black", Arial, sans-serif';
        g.fillText('INCOMING CALL', 42, 112);
        g.fillStyle = '#fff5e0'; g.font = '700 25px Consolas, monospace';
        g.fillText('Phone is ringing on this desk.', 42, 162);
        g.fillText('Walk over and press E.', 42, 196);
        g.fillStyle = 'rgba(255,255,255,0.13)';
        for (var r = 0; r < 4; r++) { g.fillRect(42, 224 + r * 10, 300 + Math.sin(now * 9 + r) * 90, 4); }
      } else if (st && st.phase === 'results') {
        g.fillStyle = th.fg; g.font = '900 42px Impact, "Arial Black", Arial, sans-serif';
        g.fillText(st.results && st.results.met ? 'QUOTA SMASHED!' : 'SHIFT OVER', 26, 106);
        g.fillStyle = '#fff5e0'; g.font = '700 27px Consolas, monospace';
        g.fillText('Team made $' + (st.results ? st.results.earned : 0), 26, 154);
        g.fillText('Quota was $' + st.quota, 26, 188);
        g.fillStyle = th.fg; g.fillText('>> Waiting for the boss...', 26, 238);
      } else if (st && st.chaos && st.chaos.type === 'virus' && idx === 4) {
        g.fillStyle = '#ff5a5a'; g.font = '900 40px Impact, "Arial Black", Arial, sans-serif';
        g.fillText('VIRUS DETECTED', 28, 100);
        g.fillStyle = '#fff5e0'; g.font = '700 24px Consolas, monospace';
        g.fillText('Error: too many fake emails.', 28, 148);
        g.fillText('Error: coffee in the keyboard.', 28, 180);
        g.fillStyle = blink ? '#ff5a5a' : '#ffd23f'; g.fillText('>> Please reboot IT!', 28, 226);
      } else {
        var money = st ? st.money : 0, quota = st ? st.quota : 0;
        g.fillStyle = th.fg; g.font = '800 24px Consolas, monospace';
        g.fillText('LINES OPEN: ' + (st ? (st.phase === 'active' ? 'YES' : 'NO') : 'WAITING'), 16, 72);
        g.fillStyle = '#fff5e0'; g.font = '800 38px Consolas, monospace';
        g.fillText('$' + money + ' / $' + quota, 16, 116);
        g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(16, 142, 480, 16);
        g.fillStyle = th.fg; g.fillRect(16, 142, 480 * (quota ? Math.min(1, money / quota) : 0), 16);
        // Live bar chart.
        g.fillStyle = th.fg; g.font = '600 17px Consolas, monospace';
        g.fillText('DESK PERFORMANCE (PROBABLY)', 16, 180);
        for (var b = 0; b < 14; b++) {
          var bh = 12 + Math.abs(Math.sin(now * 1.3 + b * 0.7 + idx)) * 48;
          g.fillStyle = b % 4 === 0 ? '#ffffff' : th.fg;
          g.globalAlpha = 0.55 + 0.35 * Math.abs(Math.sin(now + b));
          g.fillRect(18 + b * 34, 264 - bh, 22, bh);
        }
        g.globalAlpha = 1;
        g.fillStyle = th.fg; g.font = '600 16px Consolas, monospace';
        g.fillText(blink ? '>> ALWAYS BE CLOSING_' : '>> ALWAYS BE CLOSING ', 330, 186);
        g.fillStyle = '#fff5e0'; g.globalAlpha = 0.75;
        g.fillText('Tips: ' + ['Trust = product', 'Coffee = fuel', 'Do not sell the moon', 'Smile! Phones can hear you'][idx % 4], 330, 214);
        g.globalAlpha = 1;
      }
      // Little scanline overlay for a monitor look.
      g.fillStyle = 'rgba(0,0,0,0.10)';
      for (var sy = 0; sy < ch; sy += 4) { g.fillRect(0, sy, cw, 1); }
      g.fillStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(230, 0); g.lineTo(90, ch); g.lineTo(0, ch); g.closePath(); g.fill();
      desk.screenTexture.needsUpdate = true;
    }

    function drawITScreen(st, now) {
      var g = W.itCtx;
      g.fillStyle = '#03140d'; g.fillRect(0, 0, 256, 192);
      var virus = st && st.chaos && st.chaos.type === 'virus';
      var blink = Math.floor(now * 3) % 2 === 0;
      g.font = '700 17px Consolas, "DejaVu Sans Mono", monospace'; g.textBaseline = 'top';
      if (virus) {
        g.fillStyle = '#ff5a5a'; g.fillText('!!! VIRUS !!!', 14, 12);
        g.fillStyle = '#ffe066';
        g.fillText('> fake emails: 9999', 14, 48);
        g.fillText('> pop-up ads: too many', 14, 72);
        g.fillText('> spinning skulls: 3', 14, 96);
        g.fillStyle = blink ? '#ff5a5a' : '#58ffb0'; g.fillText('REBOOT NEEDED!', 14, 134);
      } else {
        g.fillStyle = '#58ffb0'; g.fillText('IT SUPPORT', 14, 12);
        g.fillStyle = '#9fe3db';
        g.fillText('have you tried', 14, 52);
        g.fillText('turning it off', 14, 74);
        g.fillText('and on again?', 14, 96);
        g.fillStyle = blink ? '#58ffb0' : '#2a7e5c'; g.fillText('> all calm_', 14, 136);
      }
      g.fillStyle = 'rgba(0,0,0,0.2)';
      for (var y = 0; y < 192; y += 4) { g.fillRect(0, y, 256, 1); }
      W.itTexture.needsUpdate = true;
    }

    W.update = function (dt, st, now) {
      // Phones + rings every frame for animation.
      var ringingAny = false;
      for (var i = 0; i < W.desks.length; i++) {
        var d = W.desks[i];
        var ring = !!(st && st.phones && st.phones[i] && st.phones[i].ringing);
        if (ring) { ringingAny = true; }
        d.ringSprite.visible = ring;
        if (ring) {
          var bounce = Math.abs(Math.sin(now * 17 + i * 0.7));
          d.handset.position.y = 0.12 + bounce * 0.055;
          d.handset.rotation.z = Math.sin(now * 27 + i) * 0.08;
          d.handsetMat.emissiveIntensity = 0.45 + bounce * 0.9;
          d.phoneBaseMat.emissiveIntensity = 0.25 + bounce * 0.45;
          d.phoneLight.intensity = 0.5 + bounce * 0.8;
          d.ringSprite.material.rotation = Math.sin(now * 9 + i * 1.7) * 0.09;
          var sc = 1 + Math.sin(now * 11 + i) * 0.035; d.ringSprite.scale.set(0.98 * sc, 0.39 * sc, 1);
        } else {
          d.handset.position.y += (0.12 - d.handset.position.y) * Math.min(1, dt * 10);
          d.handset.rotation.z += (0 - d.handset.rotation.z) * Math.min(1, dt * 10);
          d.handsetMat.emissiveIntensity += (0 - d.handsetMat.emissiveIntensity) * Math.min(1, dt * 8);
          d.phoneBaseMat.emissiveIntensity += (0 - d.phoneBaseMat.emissiveIntensity) * Math.min(1, dt * 8);
          d.phoneLight.intensity += (0 - d.phoneLight.intensity) * Math.min(1, dt * 8);
        }
      }

      // Nitro coffee steam animation.
      for (var cs = 0; cs < coffeeSteam.length; cs++) {
        var sp = coffeeSteam[cs];
        var cyc = ((now * 0.22 + cs / coffeeSteam.length) % 1);
        sp.position.y = 1.22 + cyc * 0.5;
        sp.material.opacity = 0.28 * (1 - cyc);
        sp.scale.setScalar(0.7 + cyc * 1.4);
      }

      // Power blip flicker.
      var blip = !!(st && st.powerBlip > 0);
      if (blip) {
        var fl = (Math.sin(now * 43) + Math.sin(now * 71 + 1.3) + Math.sin(now * 17)) > -0.2 ? 1 : 0.16;
        for (var lp = 0; lp < ceilingLights.length; lp++) { ceilingLights[lp].light.intensity = ceilingLights[lp].base * (0.2 + 0.8 * fl); }
        for (var pm2 = 0; pm2 < ceilingPanelMats.length; pm2++) { ceilingPanelMats[pm2].color.setRGB(0.35 + 0.65 * fl, 0.32 + 0.65 * fl, 0.26 + 0.65 * fl); }
        if (W.fuseLamp) { W.fuseLamp.material.color.setRGB(1, (Math.floor(now * 6) % 2) ? 0.2 : 0.9, 0.2); }
        W._flickerOn = true;
      } else if (W._flickerOn) {
        for (var lr = 0; lr < ceilingLights.length; lr++) { ceilingLights[lr].light.intensity = ceilingLights[lr].base; }
        for (var pr = 0; pr < ceilingPanelMats.length; pr++) { ceilingPanelMats[pr].color.setRGB(1, 0.94, 0.81); }
        if (W.fuseLamp) { W.fuseLamp.material.color.setRGB(1, 0.3, 0.3); }
        W._flickerOn = false;
      }

      // Chaos marker.
      if (st && st.chaos) {
        var ch = st.chaos;
        markerGroup.visible = true;
        markerGroup.position.set(ch.marker[0] * 0 + (W.targets[ch.target] ? W.targets[ch.target].x : ch.marker[0]), 0, W.targets[ch.target] ? W.targets[ch.target].z : ch.marker[2]);
        var my = W.targets[ch.target] ? W.targets[ch.target].y : ch.marker[1];
        markerSprite.position.y = my + 0.9 + Math.sin(now * 4) * 0.08;
        markerRing.scale.setScalar(1 + Math.sin(now * 5) * 0.1);
        markerRing.material.opacity = 0.65 + Math.sin(now * 5) * 0.2;
        markerBeam.material.opacity = 0.11 + Math.sin(now * 5) * 0.05;
      } else {
        markerGroup.visible = false;
      }

      // Trophies hide for a few seconds after a successful inspector visit.
      if (st && st.chaosFlash && st.chaosFlash.seq !== W.lastFlashSeq) {
        W.lastFlashSeq = st.chaosFlash.seq;
        if (st.chaosFlash.ok && st.chaosFlash.title && st.chaosFlash.title.indexOf('INSPECTOR') === 0) {
          W.hideTrophiesUntil = now + 6.5;
        }
      }
      trophiesGroup.visible = now > W.hideTrophiesUntil;

      // Whiteboard.
      W.boardAcc += dt;
      if (W.boardAcc > 0.2) {
        W.boardAcc = 0;
        var bk = boardKey(st);
        if (bk !== W.lastBoardKey) { W.lastBoardKey = bk; drawWhiteboard(st); }
      }

      // Screens and IT CRT.
      W.screensAcc += dt;
      if (W.screensAcc > 0.16) {
        W.screensAcc = 0;
        for (var ds = 0; ds < W.desks.length; ds++) { drawScreen(W.desks[ds], st, now); }
        drawITScreen(st, now);
      }

      // Dust drift.
      dust.rotation.y += dt * 0.012;
      dust.position.y = Math.sin(now * 0.22) * 0.06;

      // Hanging sign small sway.
      hangGroup.rotation.z = Math.sin(now * 0.7) * 0.012;

      // Trophies light soft pulse.
      if (W.trophyLight) { W.trophyLight.intensity = trophiesGroup.visible ? 0.45 + Math.sin(now * 2) * 0.08 : 0.05; }
    };

    /* ---------- Camera helpers ---------- */

    W.menuCamera = function (now) {
      camera.position.set(Math.sin(now * 0.075) * 6.1, 2.8 + Math.sin(now * 0.11) * 0.22, 4.9 + Math.cos(now * 0.085) * 1.55);
      camera.lookAt(0, 1.25, -1.6);
      if (Math.abs(camera.fov - 56) > 0.1) { camera.fov += (56 - camera.fov) * 0.08; camera.updateProjectionMatrix(); }
    };

    W.resize = function (w, h) {
      renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 1.75));
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };

    W.render = function () { renderer.render(scene, camera); };

    // Initial static art.
    drawWhiteboard(null);
    for (var k = 0; k < W.desks.length; k++) { drawScreen(W.desks[k], null, 0); }
    drawITScreen(null, 0);
    return W;
  }

  root.ScamWorld = { create: createWorld };
})(typeof window !== 'undefined' ? window : globalThis);
