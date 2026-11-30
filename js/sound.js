/* 网站本体的声音：连续点击把一小段古典旋律一格一格弹出来。
   旋律是《欢乐颂》（贝多芬，1824，公有领域），钢琴音色是现场合成的，
   不加载任何音频文件，所以没有版权问题，也不占体积。 */
(function () {
  'use strict';

  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  var KEY = 'wxi-sound';
  var ctx = null;
  var master = null;
  var wet = null;
  var ready = false;
  var melody = [];
  var step = 0;
  var lastAt = 0;
  var silent = false;

  try { silent = localStorage.getItem(KEY) === 'off'; } catch (e) {}

  /* 音名 → 频率 */
  var N = {
    G3: 196.00, A3: 220.00, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25
  };

  /* 欢乐颂，一句一拍，每点一下弹一个音；每小节第一个音带一个低八度的和声 */
  var TUNE = ('E4 E4 F4 G4 ' +
              'G4 F4 E4 D4 ' +
              'C4 C4 D4 E4 ' +
              'E4 D4 D4 ' +
              'E4 E4 F4 G4 ' +
              'G4 F4 E4 D4 ' +
              'C4 C4 D4 E4 ' +
              'D4 C4 C4').split(' ');

  function build() {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.0;

    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 2.4;

    /* 混响：一段指数衰减的噪声，短而干净 */
    var len = Math.floor(ctx.sampleRate * 1.6);
    var buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
      }
    }
    var conv = ctx.createConvolver();
    conv.buffer = buf;
    wet = ctx.createGain();
    wet.gain.value = 0.26;

    conv.connect(wet);
    wet.connect(master);
    master.connect(comp);
    comp.connect(ctx.destination);

    melody = TUNE.map(function (name, i) {
      return {
        f: N[name] || 440,
        bar: i % 4 === 0,
        idx: i
      };
    });
    ready = true;
  }

  function ensure() {
    if (!ready) build();
    if (ctx.state === 'suspended') ctx.resume();
    if (master.gain.value < 0.4) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.42, ctx.currentTime, 0.25);
    }
  }

  /* 一个钢琴音：基频 + 二三次谐波 + 极短的击槌噪声 */
  function voice(freq, when, dur, level, pan) {
    var t = when;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.006);
    g.gain.exponentialRampToValueAtTime(level * 0.28, t + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    var out = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (out) {
      out.pan.value = pan || 0;
      g.connect(out);
      out.connect(master);
      out.connect(wet);
    } else {
      g.connect(master);
      g.connect(wet);
    }

    [[1, 1], [2, 0.34], [3, 0.14], [4.02, 0.05]].forEach(function (part) {
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * part[0];
      var og = ctx.createGain();
      og.gain.value = part[1];
      o.connect(og);
      og.connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    });

    /* 击槌：5ms 噪声，经带通，很轻 */
    var n = ctx.createBufferSource();
    var nl = Math.floor(ctx.sampleRate * 0.02);
    var nb = ctx.createBuffer(1, nl, ctx.sampleRate);
    var nd = nb.getChannelData(0);
    for (var i = 0; i < nl; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nl) * 0.5;
    n.buffer = nb;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(6000, freq * 4);
    bp.Q.value = 1.1;
    var ng = ctx.createGain();
    ng.gain.value = level * 0.5;
    n.connect(bp);
    bp.connect(ng);
    ng.connect(g);
    n.start(t);
  }

  function play(name) {
    if (silent) return;
    ensure();
    var now = ctx.currentTime;
    var i = step % melody.length;
    var note = melody[i];
    voice(note.f, now, 1.9, 0.5, (Math.random() * 0.3) - 0.15);
    if (note.bar) {
      voice(note.f / 2, now, 2.6, 0.22, 0);
      voice(note.f * 0.75, now + 0.01, 2.2, 0.1, 0.1);
    }
    step = (i + 1) % melody.length;
    lastAt = performance.now();
  }

  /* 停一会儿再点，旋律从头开始 */
  function maybeReset() {
    if (performance.now() - lastAt > 2400) step = 0;
  }

  var skip = '.door-over, input, textarea, .wxi-sound-btn';

  function onClick(e) {
    if (silent) return;
    if (e.target && e.target.closest && e.target.closest(skip)) return;
    maybeReset();
    play();
  }

  /* ---------- 过场用的音效，先备好，等房间接上再调用 ---------- */
  var SFX = {
    whoosh: function (up) {
      if (silent) return;
      ensure();
      var t = ctx.currentTime;
      var n = ctx.createBufferSource();
      var len = Math.floor(ctx.sampleRate * 1.1);
      var b = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
      n.buffer = b;
      var f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 1.2;
      f.frequency.setValueAtTime(up ? 420 : 2600, t);
      f.frequency.exponentialRampToValueAtTime(up ? 2600 : 420, t + 0.9);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
      n.connect(f); f.connect(g); g.connect(master); g.connect(wet);
      n.start(t);
    },
    pixel: function () {
      if (silent) return;
      ensure();
      var t = ctx.currentTime;
      for (var k = 0; k < 9; k++) {
        voice(1100 + Math.random() * 2600, t + k * 0.045, 0.16, 0.05, (Math.random() - 0.5) * 0.8);
      }
    },
    boom: function () {
      if (silent) return;
      ensure();
      var t = ctx.currentTime;
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(34, t + 0.55);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.42, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
      o.connect(g); g.connect(master); g.connect(wet);
      o.start(t); o.stop(t + 1);
      SFX.whoosh(false);
    },
    chime: function () {
      if (silent) return;
      ensure();
      var t = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        voice(f, t + i * 0.09, 1.6, 0.2, (i - 1.5) * 0.25);
      });
    },
    knock: function () {
      if (silent) return;
      ensure();
      var t = ctx.currentTime;
      for (var k = 0; k < 3; k++) {
        var at = t + k * 0.3;
        var o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(196, at);
        o.frequency.exponentialRampToValueAtTime(96, at + 0.14);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.34, at + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0006, at + 0.22);
        o.connect(g); g.connect(master); g.connect(wet);
        o.start(at); o.stop(at + 0.25);
      }
    }
  };

  /* ---------- 开关 ---------- */
  function makeToggle() {
    var b = document.createElement('button');
    b.className = 'wxi-sound-btn';
    b.type = 'button';
    b.setAttribute('aria-label', silent ? '打开声音' : '关闭声音');
    b.setAttribute('aria-pressed', silent ? 'false' : 'true');
    b.title = '声音（M）';
    b.textContent = silent ? '♪̸' : '♪';
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      toggle();
    });
    document.body.appendChild(b);
    return b;
  }

  var btn = null;

  function paint() {
    if (!btn) return;
    btn.textContent = silent ? '♪̸' : '♪';
    btn.setAttribute('aria-pressed', silent ? 'false' : 'true');
    btn.setAttribute('aria-label', silent ? '打开声音' : '关闭声音');
    btn.classList.toggle('is-off', silent);
  }

  function toggle() {
    silent = !silent;
    try { localStorage.setItem(KEY, silent ? 'off' : 'on'); } catch (e) {}
    if (!silent) {
      ensure();
      SFX.chime();
    }
    paint();
  }

  function init() {
    btn = makeToggle();
    paint();
    if (silent) return;
    document.addEventListener('pointerdown', onClick, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'm' || e.key === 'M') {
        if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
        toggle();
      }
    });
  }

  window.WXISOUND = {
    play: play,
    toggle: toggle,
    sfx: SFX,
    get silent() { return silent; },
    debug: function () { return { ready: ready, step: step, state: ctx ? ctx.state : null }; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
