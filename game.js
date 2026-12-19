/* Saffron Ripples - original HTML5 arcade game. All art drawn in code, all sound made with WebAudio. */
(function () {
  "use strict";

  // ---------------------------------------------------------------- setup
  var W = 1600, H = 900;
  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var DPR = 1, FIT = 1;

  function resize() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var s = Math.min(vw / W, vh / H);
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.style.width = Math.round(W * s) + "px";
    canvas.style.height = Math.round(H * s) + "px";
    canvas.width = Math.round(W * s * DPR);
    canvas.height = Math.round(H * s * DPR);
    FIT = s * DPR;
  }
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", resize);
  resize();

  var FONT = '"Fredoka", "Trebuchet MS", sans-serif';
  var TITLE = '"Lilita One", "Fredoka", sans-serif';

  // pond (play area) and banks
  var P = { x0: 40, y0: 118, x1: 1560, y1: 866 };
  var PW = P.x1 - P.x0, PH = P.y1 - P.y0;

  // ---------------------------------------------------------------- storage
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var highScore = parseInt(store.get("saffronripples_high", "0"), 10) || 0;
  var muted = store.get("saffronripples_muted", "0") === "1";

  // ---------------------------------------------------------------- audio
  var AC = null, master = null, musicGain = null, sfxGain = null, noiseBuf = null, delay = null;
  function audioInit() {
    if (AC) { if (AC.state !== "running") { try { AC.resume(); } catch (e) {} } return; }
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      AC = new C();
      master = AC.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(AC.destination);
      sfxGain = AC.createGain(); sfxGain.gain.value = 0.6; sfxGain.connect(master);
      musicGain = AC.createGain(); musicGain.gain.value = 0.2; musicGain.connect(master);
      // soft echo for bells and drops
      delay = AC.createDelay(1.0); delay.delayTime.value = 0.27;
      var fb = AC.createGain(); fb.gain.value = 0.32;
      var wet = AC.createGain(); wet.gain.value = 0.35;
      var lp = AC.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400;
      delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(wet); wet.connect(master);
      sfxGain.delaySend = delay;
      var len = AC.sampleRate * 1;
      noiseBuf = AC.createBuffer(1, len, AC.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (AC.state !== "running") AC.resume();
    } catch (e) { AC = null; }
  }
  function setMuted(m) {
    muted = m; store.set("saffronripples_muted", m ? "1" : "0");
    if (master) master.gain.setTargetAtTime(m ? 0 : 1, AC.currentTime, 0.02);
  }
  function tone(freq, dur, type, vol, slideTo, delayT, dest, echo) {
    if (!AC) return;
    var t = AC.currentTime + (delayT || 0);
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxGain);
    if (echo && delay) g.connect(delay);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, freq, delayT, type) {
    if (!AC) return;
    var t = AC.currentTime + (delayT || 0);
    var s = AC.createBufferSource(); s.buffer = noiseBuf;
    var f = AC.createBiquadFilter(); f.type = type || "lowpass"; f.frequency.setValueAtTime(freq || 1200, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, (freq || 1200) * 0.15), t + dur);
    var g = AC.createGain();
    g.gain.setValueAtTime(vol || 0.4, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxGain);
    s.start(t); s.stop(t + dur + 0.05);
  }
  // bell: fundamental + slightly detuned partial
  function bell(freq, vol, delayT, dur) {
    dur = dur || 0.9;
    tone(freq, dur, "sine", vol, null, delayT, sfxGain, true);
    tone(freq * 2.01, dur * 0.5, "sine", vol * 0.25, null, delayT, sfxGain, true);
    tone(freq * 3.0, dur * 0.25, "sine", vol * 0.08, null, delayT);
  }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];
  var SFX = {
    click: function () { tone(660, 0.08, "triangle", 0.22, 880); },
    drop: function () { tone(900, 0.16, "sine", 0.28, 380, 0, sfxGain, true); noise(0.08, 0.08, 3000); },
    bloom: function (chain, golden) {
      var idx = Math.min(PENTA.length - 1, Math.max(0, chain - 1));
      bell(PENTA[idx], 0.32);
      if (golden) { bell(PENTA[Math.min(PENTA.length - 1, idx + 2)], 0.2, 0.08); bell(PENTA[Math.min(PENTA.length - 1, idx + 4)], 0.16, 0.16); }
    },
    echo: function () { bell(2637, 0.08, 0, 0.4); },
    rock: function () { noise(0.35, 0.5, 700); tone(140, 0.35, "sine", 0.35, 55); tone(90, 0.4, "triangle", 0.2, 40); },
    wilt: function () { tone(420, 0.35, "sine", 0.22, 180, 0, sfxGain, true); },
    bounce: function () { noise(0.12, 0.05, 1800, 0, "bandpass"); },
    heart: function () { tone(440, 0.12, "sine", 0.3, 660); tone(660, 0.2, "sine", 0.3, 880, 0.1); },
    level: function () { [523, 659, 784, 1047].forEach(function (f, i) { bell(f, 0.16, i * 0.08, 0.6); }); },
    over: function () { [659.25, 587.33, 523.25, 392].forEach(function (f, i) { bell(f, 0.26, i * 0.24, 1.0); }); },
    start: function () { [392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { bell(f, 0.2, i * 0.07, 0.8); }); }
  };

  // gentle background: plucked pentatonic over a soft drone
  var music = { on: false, next: 0, step: 0, timer: null };
  var MSCALE = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
  var MELODY = [0, 2, 4, 5, 4, 2, 3, 1, 0, 3, 5, 4, 2, 1, 2, 4, 1, 3, 2, 0, 4, 3, 1, 2];
  function musicTick() {
    if (!AC || !music.on) return;
    var now = AC.currentTime;
    if (music.next < now) music.next = now + 0.05;
    var tempo = state === "play" ? 0.34 : 0.42;
    while (music.next < now + 0.3) {
      var dl = music.next - now;
      var n = MELODY[music.step % MELODY.length];
      if (music.step % 2 === 0 || Math.random() < 0.45) tone(MSCALE[n], 1.1, "sine", 0.28, null, dl, musicGain);
      if (music.step % 8 === 0) {
        tone(98, 2.6, "sine", 0.35, null, dl, musicGain);
        tone(146.83, 2.6, "triangle", 0.08, null, dl, musicGain);
      }
      music.step++;
      music.next += tempo;
    }
  }
  function musicStart() {
    if (music.on) return;
    music.on = true; music.next = 0;
    music.timer = setInterval(musicTick, 100);
  }

  // ---------------------------------------------------------------- helpers
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function text(c, str, x, y, size, fill, font, align, stroke, sw) {
    c.font = (font === TITLE ? "" : "600 ") + size + "px " + (font || FONT);
    c.textAlign = align || "center"; c.textBaseline = "middle";
    if (stroke) { c.lineJoin = "round"; c.lineWidth = sw || size * 0.16; c.strokeStyle = stroke; c.strokeText(str, x, y); }
    c.fillStyle = fill; c.fillText(str, x, y);
  }

  // ---------------------------------------------------------------- state
  var state = "menu"; // menu | play | paused | over
  var time = 0, menuT = 0;
  var score = 0, hearts = 3, level = 1, blooms = 0, bestChain = 0, newBest = false;
  var buds = [], rocks = [], pads = [], ripples = [], parts = [], floats = [], ambient = [];
  var shake = 0, flashRed = 0, rippleId = 1, lastDrop = -10, overTimer = 0, hintT = 0;
  var buttons = [];
  var pressedBtn = null, activePointer = null;
  var mouse = { x: -100, y: -100 };
  var kbCursor = { on: false, x: 800, y: 490 };
  var keys = {};

  var SPEED = 470;      // ripple speed px/s
  var BAND = 16;        // half thickness for hit detection
  var DROP_CD = 0.16;
  var RANGE = 340;      // how far a ripple (incl. bank echoes) travels before it fades

  function levelParams() {
    return {
      budTarget: Math.min(11, 5 + Math.floor((level - 1) / 2)),
      rockTarget: Math.min(8, Math.floor(level / 2) + (level >= 6 ? 1 : 0)),
      budLife: Math.max(4.8, 13.5 - level * 0.55),
      drift: 10 + level * 2.6
    };
  }

  // ---------------------------------------------------------------- entities
  function freeSpot(r, tries) {
    for (var t = 0; t < (tries || 40); t++) {
      var x = rand(P.x0 + r + 20, P.x1 - r - 20), y = rand(P.y0 + r + 20, P.y1 - r - 20);
      var ok = true, i;
      for (i = 0; i < buds.length; i++) if (dist(x, y, buds[i].x, buds[i].y) < r + buds[i].r + 60) ok = false;
      for (i = 0; i < rocks.length; i++) if (dist(x, y, rocks[i].x, rocks[i].y) < r + rocks[i].r + (r > 60 ? 80 : 230)) ok = false;
      if (ok) return { x: x, y: y };
    }
    return { x: rand(P.x0 + 100, P.x1 - 100), y: rand(P.y0 + 100, P.y1 - 100) };
  }
  function spawnBud(golden) {
    var lp = levelParams();
    var s = freeSpot(golden ? 40 : 40);
    var a = rand(0, Math.PI * 2), sp = lp.drift * rand(0.5, 1);
    buds.push({
      x: s.x, y: s.y, r: golden ? 40 : 36, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: lp.budLife * (golden ? 0.75 : 1), maxLife: lp.budLife * (golden ? 0.75 : 1),
      golden: !!golden, born: 0.0, phase: rand(0, 6.28), rot: rand(0, 6.28), hue: pick(["pink", "pink", "rose", "white"]),
      bloomT: -1
    });
  }
  function rippleWillReach(x, y, pad) {
    for (var i = 0; i < ripples.length; i++) {
      var rp = ripples[i]; if (rp.demo) continue;
      for (var w = 0; w < rp.waves.length; w++) {
        var wv = rp.waves[w];
        var d = dist(x, y, wv.cx, wv.cy);
        if (d <= RANGE + pad && d >= rp.r - pad - 30 && reflValid(wv, x, y)) return true;
      }
    }
    return false;
  }
  function spawnRock() {
    var s = freeSpot(250);
    for (var t = 0; t < 30 && rippleWillReach(s.x, s.y, 60); t++) s = freeSpot(250);
    if (rippleWillReach(s.x, s.y, 60)) { rockTimer = 0.4; return; }
    var a = rand(0, 6.28), sp = rand(4, 12);
    rocks.push({ x: s.x, y: s.y, r: rand(34, 46), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, seed: rand(0, 100), born: 0, hit: 0, wob: rand(0, 6) });
  }
  function makePads() {
    pads = [];
    for (var i = 0; i < 9; i++) {
      pads.push({ x: rand(P.x0 + 60, P.x1 - 60), y: rand(P.y0 + 60, P.y1 - 60), r: rand(40, 78), rot: rand(0, 6.28), ph: rand(0, 6.28), vx: rand(-4, 4), vy: rand(-3, 3) });
    }
  }
  function makeAmbient() {
    ambient = [];
    for (var i = 0; i < 26; i++) ambient.push({ x: rand(0, W), y: rand(0, H), r: rand(1.5, 3.5), ph: rand(0, 6.28), vx: rand(-8, 8), vy: rand(-14, -4) });
  }

  function startGame() {
    state = "play";
    score = 0; hearts = 3; level = 1; blooms = 0; bestChain = 0; newBest = false;
    buds = []; rocks = []; ripples = []; parts = []; floats = [];
    shake = 0; flashRed = 0; hintT = 5; overTimer = 0;
    makePads();
    var lp = levelParams();
    for (var i = 0; i < lp.budTarget; i++) spawnBud(false);
    for (i = 0; i < lp.rockTarget; i++) spawnRock();
    SFX.start();
  }

  function addRipple(x, y) {
    if (time - lastDrop < DROP_CD) return;
    lastDrop = time;
    x = clamp(x, P.x0 + 2, P.x1 - 2); y = clamp(y, P.y0 + 2, P.y1 - 2);
    var wv = [
      { kind: 0, cx: x, cy: y },
      { kind: 1, cx: 2 * P.x0 - x, cy: y, wall: P.x0, axis: "x" },
      { kind: 2, cx: 2 * P.x1 - x, cy: y, wall: P.x1, axis: "x" },
      { kind: 3, cx: x, cy: 2 * P.y0 - y, wall: P.y0, axis: "y" },
      { kind: 4, cx: x, cy: 2 * P.y1 - y, wall: P.y1, axis: "y" }
    ];
    ripples.push({ id: rippleId++, x: x, y: y, r: 0, prev: 0, age: 0, waves: wv, chain: 0, bounced: [false, false, false, false, false], rockHit: false, alpha: 1 });
    // splash droplets
    for (var i = 0; i < 9; i++) {
      var a = rand(0, 6.28), s = rand(60, 200);
      parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, g: 380, life: rand(0.35, 0.6), max: 0.6, r: rand(2.5, 5), col: "#ffe9a8", type: "drop" });
    }
    parts.push({ x: x, y: y, life: 0.35, max: 0.35, r: 8, col: "#fff6d6", type: "ring" });
    SFX.drop();
  }

  // is the straight reflection path from wave centre to point crossing the wall segment?
  function reflValid(wv, px, py) {
    if (wv.kind === 0) return true;
    if (wv.axis === "x") {
      var dx = px - wv.cx; if (Math.abs(dx) < 1e-6) return false;
      var t = (wv.wall - wv.cx) / dx;
      if (t <= 0 || t >= 1) return false;
      var yy = wv.cy + t * (py - wv.cy);
      return yy >= P.y0 && yy <= P.y1;
    } else {
      var dy = py - wv.cy; if (Math.abs(dy) < 1e-6) return false;
      var t2 = (wv.wall - wv.cy) / dy;
      if (t2 <= 0 || t2 >= 1) return false;
      var xx = wv.cx + t2 * (px - wv.cx);
      return xx >= P.x0 && xx <= P.x1;
    }
  }

  function burst(x, y, n, cols, spd, type) {
    for (var i = 0; i < n; i++) {
      var a = rand(0, 6.28), s = rand(spd * 0.3, spd);
      parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, g: type === "petal" ? 60 : 200, life: rand(0.6, 1.2), max: 1.2, r: rand(4, 9), col: pick(cols), type: type || "spark", rot: rand(0, 6.28), vr: rand(-6, 6) });
    }
  }
  function floatText(x, y, str, col, size) { floats.push({ x: x, y: y, str: str, col: col, size: size || 40, life: 1.1, max: 1.1 }); }

  function loseHeart(x, y, why) {
    hearts--;
    shake = 16; flashRed = 0.5;
    floatText(x, y - 50, why, "#ff8a8a", 38);
    if (hearts <= 0) { hearts = 0; gameOver(); }
  }
  function gameOver() {
    state = "over"; overTimer = 0;
    if (score > highScore) { highScore = score; newBest = true; store.set("saffronripples_high", String(highScore)); }
    SFX.over();
  }

  function bloomBud(b, rp, viaEcho) {
    var idx = buds.indexOf(b); if (idx < 0) return;
    buds.splice(idx, 1);
    rp.chain++;
    blooms++;
    var mult = rp.chain;
    var pts = (b.golden ? 30 : 10) * mult;
    score += pts;
    if (rp.chain > bestChain) bestChain = rp.chain;
    var cols = b.golden ? ["#ffe066", "#fff3b0", "#ffc93c", "#ffffff"] : ["#ff9ec4", "#ffc2da", "#ff7fb0", "#fff0f6", "#ffd166"];
    burst(b.x, b.y, b.golden ? 26 : 16, cols, 260, "petal");
    burst(b.x, b.y, 8, ["#fff6c8", "#ffe08a"], 160, "spark");
    parts.push({ x: b.x, y: b.y, life: 0.6, max: 0.6, r: 20, col: b.golden ? "#ffe066" : "#ffd1e3", type: "ring" });
    floatText(b.x, b.y - 40, "+" + pts, b.golden ? "#ffe066" : "#ffffff", 42);
    if (rp.chain >= 2) floatText(b.x, b.y - 90, "CHAIN x" + rp.chain, "#ffd166", 36);
    SFX.bloom(rp.chain, b.golden);
    if (viaEcho) SFX.echo();
    var newLevel = 1 + Math.floor(blooms / 8);
    if (newLevel > level) {
      level = newLevel;
      floatText(800, 300, "LEVEL " + level, "#ffe9a8", 70);
      SFX.level();
      if (level % 4 === 0 && hearts < 3) { hearts++; floatText(800, 380, "+1 HEART", "#ff8fb1", 44); SFX.heart(); }
    }
  }

  // ---------------------------------------------------------------- update
  var budTimer = 0, rockTimer = 0, goldenTimer = 14;
  function update(dt) {
    time += dt; menuT += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 40);
    if (flashRed > 0) flashRed = Math.max(0, flashRed - dt);
    // ambient fireflies
    for (var i = 0; i < ambient.length; i++) {
      var f = ambient[i]; f.x += f.vx * dt; f.y += f.vy * dt; f.ph += dt * 2;
      if (f.y < -10) { f.y = H + 10; f.x = rand(0, W); }
      if (f.x < -10) f.x = W + 10; if (f.x > W + 10) f.x = -10;
    }
    for (i = pads.length - 1; i >= 0; i--) {
      var pd = pads[i]; pd.x += pd.vx * dt; pd.y += pd.vy * dt; pd.ph += dt;
      if (pd.x < P.x0 + 40 || pd.x > P.x1 - 40) pd.vx *= -1;
      if (pd.y < P.y0 + 40 || pd.y > P.y1 - 40) pd.vy *= -1;
    }
    // particles & floats
    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i]; p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      if (p.type !== "ring") { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; if (p.rot !== undefined) p.rot += p.vr * dt; }
    }
    for (i = floats.length - 1; i >= 0; i--) { var fl = floats[i]; fl.life -= dt; fl.y -= 50 * dt; if (fl.life <= 0) floats.splice(i, 1); }

    if (state === "menu") {
      // idle demo ripples
      if (Math.random() < dt * 0.7) {
        var dx = rand(P.x0 + 100, P.x1 - 100), dy = rand(P.y0 + 100, P.y1 - 100);
        ripples.push({ id: rippleId++, x: dx, y: dy, r: 0, prev: 0, age: 0, demo: true, waves: [
          { kind: 0, cx: dx, cy: dy },
          { kind: 1, cx: 2 * P.x0 - dx, cy: dy }, { kind: 2, cx: 2 * P.x1 - dx, cy: dy },
          { kind: 3, cx: dx, cy: 2 * P.y0 - dy }, { kind: 4, cx: dx, cy: 2 * P.y1 - dy }], chain: 0, bounced: [1, 1, 1, 1, 1] });
      }
      updateRipples(dt, false);
      for (i = 0; i < buds.length; i++) { driftObj(buds[i], dt); buds[i].born += dt; }
      for (i = 0; i < rocks.length; i++) { driftObj(rocks[i], dt); rocks[i].born += dt; }
      return;
    }
    if (state === "over") { overTimer += dt; updateRipples(dt, false); for (i = 0; i < buds.length; i++) driftObj(buds[i], dt); for (i = 0; i < rocks.length; i++) driftObj(rocks[i], dt); return; }
    if (state !== "play") return;

    if (hintT > 0) hintT -= dt;
    var lp = levelParams();

    // keyboard cursor
    if (kbCursor.on) {
      var sp = 620 * dt;
      if (keys.left) kbCursor.x -= sp; if (keys.right) kbCursor.x += sp;
      if (keys.up) kbCursor.y -= sp; if (keys.down) kbCursor.y += sp;
      kbCursor.x = clamp(kbCursor.x, P.x0, P.x1); kbCursor.y = clamp(kbCursor.y, P.y0, P.y1);
    }

    for (i = 0; i < buds.length; i++) { driftObj(buds[i], dt); buds[i].born += dt; }
    for (i = 0; i < rocks.length; i++) { driftObj(rocks[i], dt); rocks[i].born += dt; if (rocks[i].hit > 0) rocks[i].hit -= dt; }

    updateRipples(dt, true);

    // bud lifetimes
    for (i = buds.length - 1; i >= 0; i--) {
      var b = buds[i];
      b.life -= dt;
      if (b.life <= 0) {
        buds.splice(i, 1);
        burst(b.x, b.y, 10, ["#7d8fa3", "#9fb3c6", "#5d6f82"], 120, "spark");
        SFX.wilt();
        loseHeart(b.x, b.y, "A lotus fell asleep!");
        if (state !== "play") return;
      }
    }

    // spawning
    var nb = 0, ng = 0;
    for (i = 0; i < buds.length; i++) { if (buds[i].golden) ng++; else nb++; }
    budTimer -= dt;
    if (nb < lp.budTarget && budTimer <= 0) { spawnBud(false); budTimer = 0.7; }
    rockTimer -= dt;
    if (rocks.length < lp.rockTarget && rockTimer <= 0) { spawnRock(); rockTimer = 1.5; }
    goldenTimer -= dt;
    if (goldenTimer <= 0 && ng === 0 && level >= 2) { spawnBud(true); goldenTimer = rand(13, 19); }
  }

  function driftObj(o, dt) {
    o.x += o.vx * dt; o.y += o.vy * dt;
    var m = o.r + 8;
    if (o.x < P.x0 + m) { o.x = P.x0 + m; o.vx = Math.abs(o.vx); }
    if (o.x > P.x1 - m) { o.x = P.x1 - m; o.vx = -Math.abs(o.vx); }
    if (o.y < P.y0 + m) { o.y = P.y0 + m; o.vy = Math.abs(o.vy); }
    if (o.y > P.y1 - m) { o.y = P.y1 - m; o.vy = -Math.abs(o.vy); }
    o.phase = (o.phase || 0) + dt;
  }

  function updateRipples(dt, collide) {
    var maxR = RANGE + 40;
    for (var i = ripples.length - 1; i >= 0; i--) {
      var rp = ripples[i];
      rp.prev = rp.r;
      rp.r += SPEED * dt;
      rp.age += dt;
      if (collide && !rp.demo) {
        for (var w = 0; w < rp.waves.length && rp.prev < RANGE; w++) {
          var wv = rp.waves[w];
          var j, o;
          for (j = buds.length - 1; j >= 0; j--) {
            o = buds[j];
            if (o.born < 0.35) continue;
            var d = dist(o.x, o.y, wv.cx, wv.cy);
            if (rp.prev - BAND < d + o.r * 0.55 && d - o.r * 0.55 <= Math.min(rp.r, RANGE) + BAND && reflValid(wv, o.x, o.y)) {
              bloomBud(o, rp, wv.kind !== 0);
              if (state !== "play") break;
            }
          }
          for (j = rocks.length - 1; j >= 0; j--) {
            o = rocks[j];
            if (o.born < 1.8) continue;
            var d2 = dist(o.x, o.y, wv.cx, wv.cy);
            if (rp.prev - BAND < d2 + o.r * 0.6 && d2 - o.r * 0.6 <= Math.min(rp.r, RANGE) + BAND && reflValid(wv, o.x, o.y)) {
              rocks.splice(j, 1);
              o.hit = 1;
              burst(o.x, o.y, 18, ["#6b7280", "#9ca3af", "#4b5563", "#d1d5db"], 300, "rock");
              burst(o.x, o.y, 10, ["#bfe9ff", "#ffffff"], 220, "drop");
              parts.push({ x: o.x, y: o.y, life: 0.5, max: 0.5, r: 20, col: "#cfefff", type: "ring" });
              SFX.rock();
              rp.rockHit = true;
              loseHeart(o.x, o.y, "Ripple hit a rock!");
              rockTimer = 2.2;
              if (state !== "play") break;
            }
          }
        }
      }
      if (rp.r > maxR) ripples.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- drawing
  function drawBackground(c) {
    // banks
    var bank = c.createLinearGradient(0, 0, 0, H);
    bank.addColorStop(0, "#1f4d3a"); bank.addColorStop(1, "#143527");
    c.fillStyle = bank; c.fillRect(0, 0, W, H);
    // grass tufts pattern on banks
    c.fillStyle = "rgba(120,190,110,0.10)";
    for (var i = 0; i < 120; i++) {
      var gx = (i * 137) % W, gy = (i * 71) % H;
      c.beginPath(); c.ellipse(gx, gy, 16, 6, (i % 5) * 0.6, 0, 6.28); c.fill();
    }
    // pond water
    c.save();
    rr(c, P.x0, P.y0, PW, PH, 46); c.clip();
    var wg = c.createRadialGradient(800, 480, 80, 800, 480, 950);
    wg.addColorStop(0, "#1d6f8c"); wg.addColorStop(0.55, "#13526f"); wg.addColorStop(1, "#0a3148");
    c.fillStyle = wg; c.fillRect(P.x0, P.y0, PW, PH);
    // caustic shimmer
    c.globalAlpha = 0.07; c.strokeStyle = "#bff3ff"; c.lineWidth = 3;
    for (i = 0; i < 22; i++) {
      c.beginPath();
      var yy = P.y0 + 20 + i * 36;
      for (var x = P.x0; x <= P.x1; x += 24) {
        var y2 = yy + Math.sin(x * 0.012 + time * 0.8 + i) * 9 + Math.sin(x * 0.03 - time * 0.5) * 4;
        if (x === P.x0) c.moveTo(x, y2); else c.lineTo(x, y2);
      }
      c.stroke();
    }
    c.globalAlpha = 1;
    // moon reflection
    var mg = c.createRadialGradient(1240, 250, 10, 1240, 250, 260);
    mg.addColorStop(0, "rgba(255,248,220,0.20)"); mg.addColorStop(1, "rgba(255,248,220,0)");
    c.fillStyle = mg; c.fillRect(P.x0, P.y0, PW, PH);
    c.restore();
    // stone rim
    c.save();
    rr(c, P.x0 - 6, P.y0 - 6, PW + 12, PH + 12, 52);
    c.lineWidth = 16; c.strokeStyle = "#8d8378"; c.stroke();
    c.lineWidth = 5; c.strokeStyle = "#b8ada0"; c.stroke();
    c.restore();
  }

  function drawPad(c, pd) {
    c.save(); c.translate(pd.x, pd.y + Math.sin(pd.ph) * 2); c.rotate(pd.rot);
    c.fillStyle = "rgba(0,20,30,0.18)"; c.beginPath(); c.ellipse(4, 6, pd.r, pd.r * 0.82, 0, 0, 6.28); c.fill();
    c.fillStyle = "#2f8a55"; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, pd.r, 0.35, 6.0); c.closePath(); c.fill();
    c.fillStyle = "#3aa866"; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, pd.r * 0.82, 0.4, 5.9); c.closePath(); c.fill();
    c.strokeStyle = "rgba(200,255,210,0.25)"; c.lineWidth = 2;
    for (var k = 1; k < 6; k++) { var a = 0.35 + k * 0.94; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * pd.r * 0.8, Math.sin(a) * pd.r * 0.8); c.stroke(); }
    c.restore();
  }

  var BUD_COLS = {
    pink: ["#ff8fba", "#ffb3d1", "#ffd6e6"],
    rose: ["#f26d9b", "#ff9cbf", "#ffc9dc"],
    white: ["#f4f0ff", "#ffffff", "#ffffff"]
  };
  function drawLotusBud(c, b) {
    var bob = Math.sin(b.phase * 2 + b.rot) * 3;
    var grow = clamp(b.born / 0.35, 0, 1);
    var s = (0.3 + 0.7 * grow) * (1 + Math.sin(b.phase * 3) * 0.02);
    var urgent = b.life < 3 ? (Math.sin(time * 14) * 0.5 + 0.5) : 0;
    c.save(); c.translate(b.x, b.y + bob); c.scale(s, s);
    // shadow
    c.fillStyle = "rgba(0,15,25,0.25)"; c.beginPath(); c.ellipse(3, 12, 40, 16, 0, 0, 6.28); c.fill();
    // little pad under bud
    c.fillStyle = "#2c7f4f"; c.beginPath(); c.ellipse(0, 12, 46, 17, 0, 0, 6.28); c.fill();
    // glow
    var gl = c.createRadialGradient(0, -6, 4, 0, -6, 70);
    var gcol = b.golden ? "255,214,80" : "255,170,210";
    gl.addColorStop(0, "rgba(" + gcol + "," + (0.35 + urgent * 0.3) + ")"); gl.addColorStop(1, "rgba(" + gcol + ",0)");
    c.fillStyle = gl; c.beginPath(); c.arc(0, -6, 70, 0, 6.28); c.fill();
    var cols = b.golden ? ["#f2b705", "#ffd23f", "#fff0a6"] : BUD_COLS[b.hue];
    // outer petals
    for (var k = -2; k <= 2; k++) {
      c.save(); c.rotate(k * 0.42);
      c.fillStyle = cols[0];
      c.beginPath(); c.moveTo(0, 14); c.quadraticCurveTo(-20, -10, 0, -44 + Math.abs(k) * 8); c.quadraticCurveTo(20, -10, 0, 14); c.fill();
      c.restore();
    }
    for (k = -1; k <= 1; k++) {
      c.save(); c.rotate(k * 0.34);
      c.fillStyle = cols[1];
      c.beginPath(); c.moveTo(0, 12); c.quadraticCurveTo(-14, -8, 0, -40 + Math.abs(k) * 6); c.quadraticCurveTo(14, -8, 0, 12); c.fill();
      c.restore();
    }
    c.fillStyle = cols[2];
    c.beginPath(); c.moveTo(0, 12); c.quadraticCurveTo(-9, -8, 0, -34); c.quadraticCurveTo(9, -8, 0, 12); c.fill();
    if (b.golden) { c.fillStyle = "#fffbe0"; for (k = 0; k < 3; k++) { var a = b.phase * 2 + k * 2.1; c.beginPath(); c.arc(Math.cos(a) * 34, -10 + Math.sin(a) * 26, 3, 0, 6.28); c.fill(); } }
    c.restore();

    // patience ring (not on the menu)
  if (state === "menu") { return; }
    var frac = clamp(b.life / b.maxLife, 0, 1);
    c.save();
    c.lineWidth = 6; c.lineCap = "round";
    c.strokeStyle = "rgba(255,255,255,0.14)";
    c.beginPath(); c.arc(b.x, b.y + bob, 56, 0, 6.28); c.stroke();
    c.strokeStyle = frac > 0.5 ? "#9bf6c8" : frac > 0.25 ? "#ffd166" : "#ff6b6b";
    if (urgent) c.globalAlpha = 0.6 + urgent * 0.4;
    c.beginPath(); c.arc(b.x, b.y + bob, 56, -Math.PI / 2, -Math.PI / 2 + frac * 6.283); c.stroke();
    c.restore();
  }

  function drawRock(c, o) {
    var grow = clamp(o.born / 1.6, 0, 1);
    c.save(); c.translate(o.x, o.y + Math.sin(o.phase * 1.5 + o.wob) * 2); c.scale(0.3 + 0.7 * grow, 0.3 + 0.7 * grow);
    c.fillStyle = "rgba(0,10,20,0.3)"; c.beginPath(); c.ellipse(5, 12, o.r * 1.1, o.r * 0.55, 0, 0, 6.28); c.fill();
    var r = o.r, sd = o.seed;
    c.beginPath();
    for (var k = 0; k < 9; k++) {
      var a = k / 9 * 6.283, rad = r * (0.86 + 0.14 * Math.sin(sd + k * 2.3));
      var x = Math.cos(a) * rad, y = Math.sin(a) * rad * 0.82;
      if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
    var g = c.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, "#8b8f99"); g.addColorStop(1, "#4b4f59");
    c.fillStyle = g; c.fill();
    c.lineWidth = 4; c.strokeStyle = "#2f323a"; c.stroke();
    c.fillStyle = "rgba(255,255,255,0.18)"; c.beginPath(); c.ellipse(-r * 0.3, -r * 0.35, r * 0.32, r * 0.16, -0.5, 0, 6.28); c.fill();
    // moss
    c.fillStyle = "#5f8f4a"; c.beginPath(); c.ellipse(r * 0.25, -r * 0.45, r * 0.36, r * 0.14, 0.2, 0, 6.28); c.fill();
    // warning mark: small red cracks
    c.strokeStyle = "rgba(255,110,110,0.75)"; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-r * 0.2, -r * 0.05); c.lineTo(0, r * 0.1); c.lineTo(-r * 0.1, r * 0.35); c.moveTo(0, r * 0.1); c.lineTo(r * 0.25, r * 0.05); c.stroke();
    // water line foam
    c.strokeStyle = "rgba(210,240,255,0.35)"; c.lineWidth = 3;
    c.beginPath(); c.ellipse(0, r * 0.55, r * 1.25, r * 0.3, 0, 0.1, 3.0); c.stroke();
    c.restore();
  }

  function clipPond(c) { rr(c, P.x0, P.y0, PW, PH, 46); c.clip(); }

  function drawRipples(c) {
    c.save(); clipPond(c);
    for (var i = 0; i < ripples.length; i++) {
      var rp = ripples[i];
      var fade = clamp(1 - Math.max(0, rp.r - RANGE * 0.6) / (RANGE * 0.4), 0, 1) * (rp.demo ? 0.5 : 1) + 0.0;
      fade = Math.max(fade, 0);
      for (var w = 0; w < rp.waves.length; w++) {
        var wv = rp.waves[w];
        var echo = wv.kind !== 0;
        if (echo) {
          // reflection only exists once the wave has reached that bank
          var reach = wv.kind === 1 ? rp.x - P.x0 : wv.kind === 2 ? P.x1 - rp.x : wv.kind === 3 ? rp.y - P.y0 : P.y1 - rp.y;
          if (rp.r < reach) continue;
        }
        var a = fade * (echo ? 0.55 : 0.95) * 1;
        for (var ring = 0; ring < 3; ring++) {
          var rad = rp.r - ring * 22;
          if (rad <= 0) continue;
          var aa = a * (1 - ring * 0.3);
          c.beginPath(); c.arc(wv.cx, wv.cy, rad, 0, 6.283);
          c.lineWidth = (echo ? 5 : 8) - ring * 1.5;
          c.strokeStyle = echo ? "rgba(150,235,255," + aa + ")" : "rgba(255,214,110," + aa + ")";
          c.shadowColor = echo ? "rgba(120,220,255,0.8)" : "rgba(255,190,70,0.9)";
          c.shadowBlur = ring === 0 ? 18 : 6;
          c.stroke();
        }
        // inner crest highlight
        if (!echo && rp.r > 6) {
          c.shadowBlur = 0;
          c.beginPath(); c.arc(wv.cx, wv.cy, rp.r, 0, 6.283);
          c.lineWidth = 2.5; c.strokeStyle = "rgba(255,250,225," + a + ")"; c.stroke();
        }
        c.shadowBlur = 0;
      }
    }
    c.restore();
  }

  function drawParts(c) {
    c.save(); clipPond(c);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i], k = clamp(p.life / p.max, 0, 1);
      c.globalAlpha = k;
      if (p.type === "ring") {
        c.beginPath(); c.arc(p.x, p.y, p.r + (1 - k) * 70, 0, 6.283);
        c.lineWidth = 6 * k + 1; c.strokeStyle = p.col; c.stroke();
      } else if (p.type === "petal") {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = p.col; c.beginPath(); c.ellipse(0, 0, p.r * 1.3, p.r * 0.6, 0, 0, 6.283); c.fill();
        c.restore();
      } else if (p.type === "rock") {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = p.col; c.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.8);
        c.restore();
      } else {
        c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.r * (0.5 + k * 0.5), 0, 6.283); c.fill();
      }
    }
    c.globalAlpha = 1;
    c.restore();
  }

  function drawFloats(c) {
    for (var i = 0; i < floats.length; i++) {
      var f = floats[i], k = f.life / f.max;
      c.globalAlpha = clamp(k * 1.6, 0, 1);
      var sc = 1 + (1 - k) * 0.15;
      c.save(); c.translate(f.x, f.y); c.scale(sc, sc);
      text(c, f.str, 0, 0, f.size, f.col, TITLE, "center", "rgba(10,30,45,0.85)", f.size * 0.18);
      c.restore();
    }
    c.globalAlpha = 1;
  }

  function drawAmbient(c) {
    for (var i = 0; i < ambient.length; i++) {
      var f = ambient[i], a = 0.35 + 0.35 * Math.sin(f.ph);
      c.fillStyle = "rgba(255,236,160," + a + ")";
      c.beginPath(); c.arc(f.x, f.y, f.r, 0, 6.283); c.fill();
      c.fillStyle = "rgba(255,236,160," + a * 0.2 + ")";
      c.beginPath(); c.arc(f.x, f.y, f.r * 3, 0, 6.283); c.fill();
    }
  }

  // ---------------------------------------------------------------- UI
  function panel(c, x, y, w, h, r) {
    c.save();
    c.fillStyle = "rgba(0,0,0,0.25)"; rr(c, x + 4, y + 8, w, h, r); c.fill();
    var g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "rgba(16,52,74,0.94)"); g.addColorStop(1, "rgba(8,30,46,0.94)");
    c.fillStyle = g; rr(c, x, y, w, h, r); c.fill();
    c.lineWidth = 5; c.strokeStyle = "#e9b949"; rr(c, x, y, w, h, r); c.stroke();
    c.restore();
  }
  function button(c, id, label, x, y, w, h, col1, col2) {
    var hov = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    var pr = pressedBtn === id;
    c.save();
    c.translate(x + w / 2, y + h / 2 + (pr ? 4 : 0));
    var s = hov && !pr ? 1.04 : 1; c.scale(s, s);
    c.fillStyle = "rgba(0,0,0,0.3)"; rr(c, -w / 2, -h / 2 + 8, w, h, h / 2); c.fill();
    var g = c.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, col1); g.addColorStop(1, col2);
    c.fillStyle = g; rr(c, -w / 2, -h / 2, w, h, h / 2); c.fill();
    c.lineWidth = 4; c.strokeStyle = "rgba(255,255,255,0.55)"; rr(c, -w / 2, -h / 2, w, h, h / 2); c.stroke();
    text(c, label, 0, 2, h * 0.46, "#ffffff", TITLE, "center", "rgba(90,40,0,0.55)", 6);
    c.restore();
    buttons.push({ id: id, x: x, y: y, w: w, h: h });
  }
  function iconButton(c, id, cx, cy, r) {
    c.save();
    c.fillStyle = "rgba(8,30,46,0.8)"; c.beginPath(); c.arc(cx, cy, r, 0, 6.283); c.fill();
    c.lineWidth = 3; c.strokeStyle = "#e9b949"; c.stroke();
    c.fillStyle = "#ffe9a8";
    if (id === "pause") {
      if (state === "paused") { c.beginPath(); c.moveTo(cx - 9, cy - 14); c.lineTo(cx + 15, cy); c.lineTo(cx - 9, cy + 14); c.closePath(); c.fill(); }
      else { rr(c, cx - 13, cy - 14, 9, 28, 3); c.fill(); rr(c, cx + 4, cy - 14, 9, 28, 3); c.fill(); }
    } else {
      c.beginPath(); c.moveTo(cx - 16, cy - 7); c.lineTo(cx - 8, cy - 7); c.lineTo(cx + 2, cy - 16); c.lineTo(cx + 2, cy + 16); c.lineTo(cx - 8, cy + 7); c.lineTo(cx - 16, cy + 7); c.closePath(); c.fill();
      c.strokeStyle = "#ffe9a8"; c.lineWidth = 3.5; c.lineCap = "round";
      if (muted) { c.strokeStyle = "#ff8a8a"; c.beginPath(); c.moveTo(cx + 9, cy - 8); c.lineTo(cx + 21, cy + 8); c.moveTo(cx + 21, cy - 8); c.lineTo(cx + 9, cy + 8); c.stroke(); }
      else { c.beginPath(); c.arc(cx + 4, cy, 10, -0.9, 0.9); c.stroke(); c.beginPath(); c.arc(cx + 4, cy, 17, -0.8, 0.8); c.stroke(); }
    }
    c.restore();
    buttons.push({ id: id, x: cx - r, y: cy - r, w: r * 2, h: r * 2 });
  }
  function drawHeart(c, x, y, s, full) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.beginPath();
    c.moveTo(0, 10); c.bezierCurveTo(-22, -6, -12, -24, 0, -10); c.bezierCurveTo(12, -24, 22, -6, 0, 10);
    c.fillStyle = full ? "#ff5d8f" : "rgba(255,255,255,0.18)"; c.fill();
    c.lineWidth = 3; c.strokeStyle = full ? "#a3234d" : "rgba(255,255,255,0.3)"; c.stroke();
    if (full) { c.fillStyle = "rgba(255,255,255,0.5)"; c.beginPath(); c.ellipse(-7, -9, 4, 2.5, -0.6, 0, 6.28); c.fill(); }
    c.restore();
  }

  function drawHUD(c) {
    // top bank bar
    panel(c, 40, 16, 300, 86, 26);
    text(c, "SCORE", 70, 42, 24, "#9fd3e6", FONT, "left");
    text(c, String(score), 70, 74, 44, "#ffffff", TITLE, "left");
    panel(c, 1110, 16, 290, 86, 26);
    text(c, "BEST", 1140, 42, 24, "#9fd3e6", FONT, "left");
    text(c, String(Math.max(highScore, score)), 1140, 74, 44, "#ffd166", TITLE, "left");
    // hearts
    panel(c, 640, 16, 320, 86, 26);
    for (var i = 0; i < 3; i++) drawHeart(c, 720 + i * 80, 62, 1.35, i < hearts);
    // level tag
    text(c, "LEVEL " + level, 372, 60, 34, "#ffe9a8", TITLE, "left", "rgba(5,20,30,0.8)", 6);

    iconButton(c, "sound", 1520, 60, 30);
    iconButton(c, "pause", 1450, 60, 30);
  }

  function drawKbCursor(c) {
    if (!kbCursor.on || state !== "play") return;
    c.save();
    c.strokeStyle = "rgba(255,240,190,0.9)"; c.lineWidth = 4;
    c.beginPath(); c.arc(kbCursor.x, kbCursor.y, 22 + Math.sin(time * 6) * 3, 0, 6.283); c.stroke();
    c.beginPath(); c.moveTo(kbCursor.x - 32, kbCursor.y); c.lineTo(kbCursor.x - 12, kbCursor.y); c.moveTo(kbCursor.x + 12, kbCursor.y); c.lineTo(kbCursor.x + 32, kbCursor.y);
    c.moveTo(kbCursor.x, kbCursor.y - 32); c.lineTo(kbCursor.x, kbCursor.y - 12); c.moveTo(kbCursor.x, kbCursor.y + 12); c.lineTo(kbCursor.x, kbCursor.y + 32); c.stroke();
    c.restore();
  }

  // small illustrative icons for the menu
  function drawMenuLotus(c, x, y, s, open) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = "#2c7f4f"; c.beginPath(); c.ellipse(0, 30, 90, 26, 0, 0, 6.28); c.fill();
    if (!open) {
      var fake = { x: 0, y: 10, r: 36, born: 1, phase: menuT, rot: 0, life: 10, maxLife: 10, golden: false, hue: "pink" };
      c.scale(1.8, 1.8); drawLotusBud(c, fake);
    } else {
      var cols = ["#ff7fb0", "#ff9ec4", "#ffc2da", "#ffe1ee"];
      for (var layer = 0; layer < 3; layer++) {
        var n = 7 - layer * 2, len = 95 - layer * 24;
        c.fillStyle = cols[layer];
        for (var k = 0; k < n; k++) {
          var a = -Math.PI / 2 + (k - (n - 1) / 2) * (0.42 + layer * 0.1);
          c.save(); c.rotate(a + Math.PI / 2);
          c.beginPath(); c.moveTo(0, 20); c.quadraticCurveTo(-len * 0.32, -len * 0.4, 0, -len); c.quadraticCurveTo(len * 0.32, -len * 0.4, 0, 20); c.fill();
          c.restore();
        }
      }
      c.fillStyle = "#ffd23f"; c.beginPath(); c.arc(0, 8, 16, 0, 6.28); c.fill();
    }
    c.restore();
  }

  function drawMenu(c) {
    c.fillStyle = "rgba(4,16,26,0.42)"; c.fillRect(0, 0, W, H);
    buttons = [];
    // decorative ripples behind title
    drawMenuLotus(c, 330, 560, 1.5, (Math.sin(menuT * 0.8) > 0));
    drawMenuLotus(c, 1270, 560, 1.5, (Math.sin(menuT * 0.8 + 1.5) > 0));
    c.save();
    c.translate(800, 230 + Math.sin(menuT * 1.5) * 6);
    text(c, "SAFFRON", 0, -62, 150, "#ffcf4a", TITLE, "center", "#5a2a08", 22);
    text(c, "RIPPLES", 0, 78, 150, "#fff4d6", TITLE, "center", "#0b3146", 22);
    c.restore();

    panel(c, 470, 372, 660, 226, 34);
    // how to play, three icons
    var ix = [580, 800, 1020];
    // 1 tap
    c.strokeStyle = "#ffd66e"; c.lineWidth = 5;
    c.beginPath(); c.arc(ix[0], 455, 34, 0, 6.28); c.stroke();
    c.beginPath(); c.arc(ix[0], 455, 18, 0, 6.28); c.stroke();
    c.fillStyle = "#fff4d6"; c.beginPath(); c.arc(ix[0], 455, 7, 0, 6.28); c.fill();
    text(c, "Tap the water", ix[0], 530, 30, "#ffffff", FONT);
    text(c, "to make ripples", ix[0], 566, 26, "#bfe3f0", FONT);
    // 2 lotus
    drawMenuLotus(c, ix[1], 450, 0.55, true);
    text(c, "Wake the lotus", ix[1], 530, 30, "#ffffff", FONT);
    text(c, "buds to bloom", ix[1], 566, 26, "#bfe3f0", FONT);
    // 3 rock
    drawRock(c, { x: ix[2], y: 455, r: 38, seed: 3, born: 1, phase: 0, wob: 0 });
    text(c, "Keep ripples off", ix[2], 530, 30, "#ffffff", FONT);
    text(c, "the rocks", ix[2], 566, 26, "#bfe3f0", FONT);

    button(c, "play", "PLAY", 650, 640, 300, 104, "#ffb13b", "#f07d12");
    text(c, "BEST  " + highScore, 800, 830, 38, "#ffe9a8", TITLE, "center", "rgba(5,20,30,0.8)", 6);
    iconButton(c, "sound", 1520, 60, 32);
  }

  function drawPause(c) {
    c.fillStyle = "rgba(4,16,26,0.6)"; c.fillRect(0, 0, W, H);
    buttons = [];
    panel(c, 520, 230, 560, 440, 40);
    text(c, "PAUSED", 800, 320, 90, "#ffcf4a", TITLE, "center", "#5a2a08", 14);
    button(c, "resume", "RESUME", 640, 400, 320, 100, "#ffb13b", "#f07d12");
    button(c, "menu", "MENU", 640, 530, 320, 90, "#3b8fb1", "#22627f");
    iconButton(c, "sound", 1520, 60, 32);
  }

  function drawOver(c) {
    var k = clamp(overTimer / 0.5, 0, 1);
    c.fillStyle = "rgba(4,16,26," + 0.62 * k + ")"; c.fillRect(0, 0, W, H);
    buttons = [];
    c.save();
    var s = 0.8 + 0.2 * k; c.translate(800, 450); c.scale(s, s); c.translate(-800, -450);
    panel(c, 490, 170, 620, 580, 40);
    text(c, "POND ASLEEP", 800, 260, 84, "#ffcf4a", TITLE, "center", "#5a2a08", 14);
    drawMenuLotus(c, 800, 338, 0.5, false);
    text(c, "SCORE", 800, 440, 30, "#9fd3e6", FONT);
    text(c, String(score), 800, 492, 80, "#ffffff", TITLE);
    text(c, "BEST  " + highScore, 800, 560, 40, "#ffd166", TITLE);
    if (newBest) {
      c.save(); c.translate(1010, 470); c.rotate(-0.2 + Math.sin(time * 5) * 0.05);
      c.fillStyle = "#ff5d8f"; rr(c, -80, -26, 160, 52, 14); c.fill();
      text(c, "NEW BEST!", 0, 2, 30, "#fff", TITLE);
      c.restore();
    }
    text(c, "Lotus blooms: " + blooms + "    Best chain: x" + Math.max(1, bestChain), 800, 610, 28, "#bfe3f0", FONT);
    if (overTimer > 0.6) button(c, "restart", "PLAY AGAIN", 620, 640, 360, 90, "#ffb13b", "#f07d12");
    c.restore();
    iconButton(c, "sound", 1520, 60, 32);
  }

  function render() {
    buttons = [];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0b2233"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(FIT, 0, 0, FIT, 0, 0);
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
    drawBackground(ctx);
    for (var i = 0; i < pads.length; i++) drawPad(ctx, pads[i]);
    drawRipples(ctx);
    for (i = 0; i < rocks.length; i++) drawRock(ctx, rocks[i]);
    for (i = 0; i < buds.length; i++) drawLotusBud(ctx, buds[i]);
    drawParts(ctx);
    drawFloats(ctx);
    drawAmbient(ctx);
    ctx.restore();

    if (flashRed > 0) { ctx.fillStyle = "rgba(255,40,60," + flashRed * 0.35 + ")"; ctx.fillRect(0, 0, W, H); }

    if (state === "menu") { drawMenu(ctx); return; }
    drawHUD(ctx);
    drawKbCursor(ctx);
    if (state === "play" && hintT > 0) {
      ctx.globalAlpha = clamp(hintT, 0, 1);
      text(ctx, "Tap the water to send ripples. Wake the lotus buds before their rings run out!", 800, 826, 34, "#fff6d6", FONT, "center", "rgba(5,20,30,0.85)", 7);
      ctx.globalAlpha = 1;
    }
    if (state === "paused") drawPause(ctx);
    if (state === "over") drawOver(ctx);
  }

  // ---------------------------------------------------------------- input
  function toGame(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width * W, y: (e.clientY - rect.top) / rect.height * H };
  }
  function hitButton(p) {
    for (var i = buttons.length - 1; i >= 0; i--) {
      var b = buttons[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return b.id;
    }
    return null;
  }
  function pauseGame() { if (state === "play") state = "paused"; }
  function resumeGame() { if (state === "paused") state = "play"; }
  function doAction(id) {
    audioInit(); musicStart();
    if (id === "sound") { setMuted(!muted); SFX.click(); return; }
    SFX.click();
    if (id === "play" || id === "restart") startGame();
    else if (id === "pause") { if (state === "play") pauseGame(); else if (state === "paused") resumeGame(); }
    else if (id === "resume") resumeGame();
    else if (id === "menu") { state = "menu"; setupMenu(); }
  }
  function setupMenu() {
    buds = []; rocks = []; ripples = []; parts = []; floats = [];
    makePads();
    for (var i = 0; i < 5; i++) { spawnBud(i === 2); buds[i].life = 1e9; buds[i].maxLife = 1e9; }
    for (i = 0; i < 3; i++) spawnRock();
  }

  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    audioInit(); musicStart();
    var p = toGame(e);
    mouse.x = p.x; mouse.y = p.y;
    if (e.pointerType === "mouse") kbCursor.on = false;
    var id = hitButton(p);
    if (id) { pressedBtn = id; activePointer = e.pointerId; return; }
    if (state === "play" && p.x >= P.x0 && p.x <= P.x1 && p.y >= P.y0 && p.y <= P.y1) addRipple(p.x, p.y);
  });
  canvas.addEventListener("pointermove", function (e) {
    var p = toGame(e); mouse.x = p.x; mouse.y = p.y;
  });
  function pointerUp(e) {
    var p = toGame(e);
    if (pressedBtn) {
      var id = hitButton(p);
      if (id === pressedBtn) doAction(id);
      pressedBtn = null;
    }
    if (activePointer === e.pointerId) activePointer = null;
  }
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", function () { pressedBtn = null; activePointer = null; });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  canvas.addEventListener("pointerleave", function () { mouse.x = -100; mouse.y = -100; });

  window.addEventListener("keydown", function (e) {
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") { keys.left = true; kbCursor.on = true; e.preventDefault(); }
    else if (k === "ArrowRight" || k === "d" || k === "D") { keys.right = true; kbCursor.on = true; e.preventDefault(); }
    else if (k === "ArrowUp" || k === "w" || k === "W") { keys.up = true; kbCursor.on = true; e.preventDefault(); }
    else if (k === "ArrowDown" || k === "s" || k === "S") { keys.down = true; kbCursor.on = true; e.preventDefault(); }
    else if (k === "p" || k === "P" || k === "Escape") { if (state === "play") pauseGame(); else if (state === "paused") resumeGame(); }
    else if (k === "m" || k === "M") { audioInit(); setMuted(!muted); }
    else if (k === " " || k === "Enter") {
      e.preventDefault();
      audioInit(); musicStart();
      if (state === "menu") doAction("play");
      else if (state === "paused") resumeGame();
      else if (state === "over" && overTimer > 0.6) doAction("restart");
      else if (state === "play" && kbCursor.on) addRipple(kbCursor.x, kbCursor.y);
    }
  });
  window.addEventListener("keyup", function (e) {
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") keys.left = false;
    else if (k === "ArrowRight" || k === "d" || k === "D") keys.right = false;
    else if (k === "ArrowUp" || k === "w" || k === "W") keys.up = false;
    else if (k === "ArrowDown" || k === "s" || k === "S") keys.down = false;
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { pauseGame(); if (AC && AC.state === "running") AC.suspend(); }
    else if (AC && AC.state === "suspended") AC.resume();
  });
  window.addEventListener("blur", function () { pauseGame(); });
  ["touchend", "pointerup", "click"].forEach(function (ev) {
    document.addEventListener(ev, function () { if (AC && AC.state !== "running") { try { AC.resume(); } catch (e) {} } }, { passive: true });
  });
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); });

  // ---------------------------------------------------------------- loop
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  makeAmbient();
  setupMenu();
  var started = false;
  function begin() { if (started) return; started = true; last = performance.now(); requestAnimationFrame(frame); }
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('40px "Fredoka"'), document.fonts.load('40px "Lilita One"')]).then(begin, begin);
    setTimeout(begin, 1500);
  } else begin();

  // debug/testing hook (read-only snapshot)
  window.SaffronRipples = {
    snapshot: function () {
      return {
        state: state, score: score, hearts: hearts, level: level, blooms: blooms, bestChain: bestChain, highScore: highScore, muted: muted, floats: floats.map(function (f) { return f.str; }),
        pond: { x0: P.x0, y0: P.y0, x1: P.x1, y1: P.y1 }, speed: SPEED,
        buds: buds.map(function (b) { return { x: b.x, y: b.y, r: b.r, life: b.life, golden: b.golden, born: b.born }; }),
        rocks: rocks.map(function (o) { return { x: o.x, y: o.y, r: o.r, born: o.born }; }),
        ripples: ripples.map(function (r) { return { x: r.x, y: r.y, r: r.r, chain: r.chain }; }),
        buttons: buttons.map(function (b) { return { id: b.id, x: b.x, y: b.y, w: b.w, h: b.h }; })
      };
    }
  };
})();
