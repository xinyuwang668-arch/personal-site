/* 关于那块插画里的门：可以推倒，也可以走进去
   门里是一条走廊：ROOM 01 拼字 → ROOM 02 把倒挂的门转正 → 像素炸开拼成数独 → ROOM 04 数独换密码
   （03 号故意空着，留给后面那层） */
(function () {
  'use strict';

  var frame = document.querySelector('.portrait__frame');
  var slab = document.getElementById('doorSlab');
  if (!frame || !slab) return;

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MAX = 86;
  var angle = 0;
  var raf = 0;
  var dragging = false;
  var startX = 0;
  var startAngle = 0;
  var moved = 0;
  var toppled = false;
  var overlay = null;
  var lastFocus = null;
  var used = false;

  function T(zh) {
    return (window.WXI18N && window.WXI18N.t) ? window.WXI18N.t(zh) : zh;
  }

  function sfx(name, arg) {
    if (window.WXISOUND && window.WXISOUND.sfx && window.WXISOUND.sfx[name]) {
      window.WXISOUND.sfx[name](arg);
    }
  }

  function syncText(root) {
    if (!root) return;
    root.querySelectorAll('[data-zh]').forEach(function (el) {
      el.textContent = T(el.dataset.zh);
    });
    root.querySelectorAll('[data-zh-aria]').forEach(function (el) {
      el.setAttribute('aria-label', T(el.dataset.zhAria));
    });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- 门上那块板：推倒 ---------- */
  function paint(a) {
    angle = a;
    var k = Math.min(1, Math.abs(a) / MAX);
    var sc = 1 - 0.55 * k;
    var lift = 54 * k;
    slab.style.transform =
      'translateY(' + (-lift).toFixed(1) + 'px) rotate(' + a.toFixed(2) + 'deg) ' +
      'scale(' + sc.toFixed(4) + ',' + (sc * (1 - 0.05 * k)).toFixed(4) + ')';
  }

  function stopRaf() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) {
    var c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  }

  function tween(from, to, ms, ease, done) {
    stopRaf();
    if (calm || ms === 0) { paint(to); if (done) done(); return; }
    var t0 = performance.now();
    (function step(now) {
      var p = Math.min(1, (now - t0) / ms);
      paint(from + (to - from) * ease(p));
      if (p < 1) raf = requestAnimationFrame(step);
      else { raf = 0; if (done) done(); }
    })(t0);
  }

  function settle() {
    if (Math.abs(angle) > 13) {
      toppled = true;
      tween(angle, angle < 0 ? -MAX : MAX, 540, easeOutBack, function () {
        frame.classList.add('is-toppled');
        frame.setAttribute('aria-label', T('门被推倒了，点一下把它扶起来'));
      });
    } else {
      tween(angle, 0, 420, easeOutCubic, function () {
        frame.classList.remove('is-toppled');
        toppled = false;
        frame.setAttribute('aria-label', T('拖动可以推倒这扇门，点一下走进去'));
      });
    }
  }

  function standUp() {
    toppled = false;
    frame.classList.remove('is-toppled');
    tween(angle, 0, 480, easeOutCubic, function () {
      frame.setAttribute('aria-label', T('拖动可以推倒这扇门，点一下走进去'));
    });
  }

  function markUsed() {
    if (used) return;
    used = true;
    frame.classList.add('is-used');
  }

  /* ---------- 拼字：ROOM 01 ---------- */
  var WORD1 = 'ALPADER';
  var HINTS1 = [
    '门背后刻着七个凹槽。字母在旁边飘着，点一下就落进槽里。',
    '字母有十四块，名字只有七个字母——先点飘着的，再点槽里的可以拿回来。',
    '这是这间屋子的名字。门牌上那块 SINCE 2026，就在它下面。'
  ];

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function buildRoom(host, cfg) {
    var wrap = el('div', 'room');

    var slots = el('div', 'room__slots');
    slots.setAttribute('role', 'group');
    slots.setAttribute('aria-label', T('七个凹槽'));
    slots.dataset.zhAria = '七个凹槽';

    var field = el('div', 'room__field');
    field.setAttribute('role', 'group');
    field.setAttribute('aria-label', T('漂浮的字母'));
    field.dataset.zhAria = '漂浮的字母';

    var hint = el('p', 'room__hint');
    hint.setAttribute('aria-live', 'polite');
    hint.dataset.zh = cfg.hints[0];
    hint.textContent = T(cfg.hints[0]);

    var slotEls = [];
    for (var s = 0; s < cfg.word.length; s++) {
      var slot = el('div', 'room__slot');
      slot.dataset.index = String(s);
      slots.appendChild(slot);
      slotEls.push(slot);
    }

    shuffle((cfg.word + cfg.word).split('')).forEach(function (ch) {
      var tile = el('button', 'room__tile', ch);
      tile.type = 'button';
      tile.dataset.ch = ch;
      tile.setAttribute('aria-label', ch);
      tile.style.setProperty('--dx', (Math.random() * 8 - 4).toFixed(1) + 'px');
      tile.style.setProperty('--dy', (-4 - Math.random() * 7).toFixed(1) + 'px');
      tile.style.setProperty('--r', (Math.random() * 8 - 4).toFixed(1) + 'deg');
      tile.style.setProperty('--dur', (2.6 + Math.random() * 2.4).toFixed(2) + 's');
      tile.style.setProperty('--delay', (-Math.random() * 3).toFixed(2) + 's');
      tile.addEventListener('click', function () { placeTile(tile, state); });
      field.appendChild(tile);
    });

    wrap.appendChild(slots);
    wrap.appendChild(field);
    wrap.appendChild(hint);
    host.appendChild(wrap);

    var state = {
      tries: 0, open: false, slotEls: slotEls, field: field,
      hint: hint, wrap: wrap, cfg: cfg, hintKey: cfg.hints[0]
    };

    slotEls.forEach(function (slot) {
      var i = Number(slot.dataset.index);
      slot.style.setProperty('--i', i);
      slot.addEventListener('click', function () {
        if (state.open) return;
        var tile = slot.querySelector('.room__tile');
        if (tile) takeBack(tile, state);
      });
    });

    return state;
  }

  function placeTile(tile, st) {
    if (!st || st.open) return;
    if (tile.parentElement !== st.field) return;
    var slot = null;
    for (var i = 0; i < st.slotEls.length; i++) {
      if (!st.slotEls[i].firstChild) { slot = st.slotEls[i]; break; }
    }
    if (!slot) return;
    slot.appendChild(tile);
    slot.classList.add('is-filled');
    tile.classList.add('is-placed');
    checkRoom(st);
  }

  function takeBack(tile, st) {
    var slot = tile.parentElement;
    if (slot && slot.classList.contains('room__slot')) slot.classList.remove('is-filled');
    tile.classList.remove('is-placed');
    st.field.appendChild(tile);
  }

  function readWord(st) {
    return st.slotEls.map(function (s) {
      var t = s.querySelector('.room__tile');
      return t ? t.dataset.ch : '';
    }).join('');
  }

  function setHint(st, zh) {
    st.hintKey = zh;
    st.hint.dataset.zh = zh;
    st.hint.textContent = T(zh);
  }

  function checkRoom(st) {
    var filled = st.slotEls.every(function (s) { return !!s.firstChild; });
    if (!filled) { document.documentElement.dataset.room = 'filling'; return; }
    if (readWord(st) === st.cfg.word) {
      st.open = true;
      st.wrap.classList.add('is-open');
      setHint(st, st.cfg.success);
      sfx('chime');
      document.documentElement.dataset.room = 'open';
      st.slotEls.forEach(function (s) {
        var t = s.querySelector('.room__tile');
        if (t) t.disabled = true;
      });
      setTimeout(function () { st.wrap.classList.add('is-closed'); }, 260);
      setTimeout(function () { st.cfg.next(); }, calm ? 420 : 760);
    } else {
      st.tries += 1;
      st.wrap.classList.add('is-wrong');
      setHint(st, st.cfg.hints[Math.min(st.tries, st.cfg.hints.length - 1)]);
      document.documentElement.dataset.room = 'wrong';
      setTimeout(function () {
        st.wrap.classList.remove('is-wrong');
        st.slotEls.forEach(function (s) {
          var t = s.querySelector('.room__tile');
          if (t) takeBack(t, st);
        });
      }, 760);
    }
  }

  /* ---------- 数独 ---------- */
  var SUD = { givens: null, solution: null, cells: null, solved: false, mask: null };

  function sudokuMake(emptyTarget) {
    var g = new Array(81).fill(0);
    var rows = new Array(9).fill(0), cols = new Array(9).fill(0), box = new Array(9).fill(0);

    function okAt(i, v) {
      var r = (i / 9) | 0, c = i % 9, b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
      return !(rows[r] & (1 << v) || cols[c] & (1 << v) || box[b] & (1 << v));
    }
    function put(i, v) {
      var r = (i / 9) | 0, c = i % 9, b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
      g[i] = v;
      rows[r] |= 1 << v; cols[c] |= 1 << v; box[b] |= 1 << v;
    }
    function clear(i) {
      var v = g[i], r = (i / 9) | 0, c = i % 9, b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
      g[i] = 0;
      rows[r] &= ~(1 << v); cols[c] &= ~(1 << v); box[b] &= ~(1 << v);
    }
    function fill(i) {
      if (i === 81) return true;
      var order = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      for (var k = 0; k < 9; k++) {
        var v = order[k];
        if (!okAt(i, v)) continue;
        put(i, v);
        if (fill(i + 1)) return true;
        clear(i);
      }
      return false;
    }
    fill(0);

    var solution = g.slice();

    /* 计数求解：找到两个解就停 */
    function countSolutions(grid, limit) {
      var work = grid.slice();
      var found = 0;

      function candidates(i) {
        var used = 0, r = (i / 9) | 0, c = i % 9;
        for (var k = 0; k < 9; k++) {
          if (work[r * 9 + k]) used |= 1 << work[r * 9 + k];
          if (work[k * 9 + c]) used |= 1 << work[k * 9 + c];
        }
        var br = ((r / 3) | 0) * 3, bc = ((c / 3) | 0) * 3;
        for (var a = 0; a < 3; a++) {
          for (var b = 0; b < 3; b++) {
            var v = work[(br + a) * 9 + bc + b];
            if (v) used |= 1 << v;
          }
        }
        return used;
      }

      function solve() {
        var best = -1, bestUsed = 0x3FE, bestCount = 10;
        for (var i = 0; i < 81; i++) {
          if (work[i]) continue;
          var used = candidates(i);
          var cnt = 0;
          for (var v = 1; v <= 9; v++) if (!(used & (1 << v))) cnt++;
          if (cnt < bestCount) { bestCount = cnt; best = i; bestUsed = used; if (cnt === 0) break; }
        }
        if (best === -1) { found++; return; }
        if (bestCount === 0) return;
        for (var val = 1; val <= 9; val++) {
          if (bestUsed & (1 << val)) continue;
          work[best] = val;
          solve();
          work[best] = 0;
          if (found >= limit) return;
        }
      }
      solve();
      return found;
    }

    /* 挖空，保持唯一解 */
    var cells = shuffle(Array.from({ length: 81 }, function (_, i) { return i; }));
    var givens = solution.slice();
    var removed = 0;
    var t0 = performance.now();
    for (var n = 0; n < cells.length; n++) {
      if (removed >= emptyTarget) break;
      if (performance.now() - t0 > 900) break;
      var i = cells[n];
      var keep = givens[i];
      givens[i] = 0;
      if (countSolutions(givens, 2) !== 1) givens[i] = keep;
      else removed++;
    }

    return { givens: givens, solution: solution, empties: removed };
  }

  /* 门被压成 9×9 时，哪些格子是「门」 */
  function doorMask() {
    var m = [];
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var x = (c + 0.5) / 9, y = (r + 0.5) / 9;
        var inside = false;
        if (y >= 0.44 && y <= 0.94 && x >= 0.22 && x <= 0.78) inside = true;
        if (y < 0.44) {
          var dx = (x - 0.5) / 0.28, dy = (0.42 - y) / 0.26;
          if (dx * dx + dy * dy <= 1 && dy >= 0) inside = true;
        }
        /* 门缝那一列始终亮着，保证有笔画 */
        if (c === 4 && y >= 0.3 && y <= 0.9) inside = true;
        m.push(inside);
      }
    }
    return m;
  }

  function bigProduct(digits) {
    try {
      var p = 1n;
      for (var i = 0; i < digits.length; i++) p *= BigInt(digits[i]);
      return p;
    } catch (e) {
      return null;
    }
  }

  function padStart(s, n, ch) {
    s = String(s);
    while (s.length < n) s = ch + s;
    return s;
  }

  /* ---------- 数独界面 ---------- */
  function buildSudoku(host, done) {
    var wrap = el('div', 'sud');

    var head = el('div', 'sud__head');
    var pad = el('div', 'sud__pad');
    for (var n = 1; n <= 9; n++) {
      (function (v) {
        var b = el('button', 'sud__num', String(v));
        b.type = 'button';
        b.addEventListener('click', function () { typeDigit(v); });
        pad.appendChild(b);
      })(n);
    }
    var erase = el('button', 'sud__num sud__num--erase', '⌫');
    erase.type = 'button';
    erase.addEventListener('click', function () { typeDigit(0); });
    pad.appendChild(erase);

    var board = el('div', 'sud__board');
    board.setAttribute('role', 'grid');

    var cells = [];
    for (var i = 0; i < 81; i++) {
      (function (idx) {
        var cell = el('button', 'sud__cell');
        cell.type = 'button';
        cell.dataset.i = String(idx);
        var rr = (idx / 9) | 0, cc = idx % 9;
        if (cc === 2 || cc === 5) cell.classList.add('is-br');
        if (rr === 2 || rr === 5) cell.classList.add('is-bb');
        cell.setAttribute('role', 'gridcell');
        cell.addEventListener('click', function () { select(idx); });
        board.appendChild(cell);
        cells.push(cell);
      })(i);
    }

    var foot = el('div', 'sud__foot');
    var hint = el('p', 'sud__hint');
    hint.dataset.zh = '把 1–9 填满。门被压成了 81 格，亮着的格子里有数字。';
    hint.textContent = T(hint.dataset.zh);
    foot.appendChild(hint);

    wrap.appendChild(head);
    wrap.appendChild(board);
    wrap.appendChild(pad);
    wrap.appendChild(foot);
    host.appendChild(wrap);

    var data = sudokuMake(44);
    var mask0 = doorMask();
    for (var q = 0; q < 81; q++) {
      if (mask0[q]) cells[q].classList.add('is-mask');
      if (data.givens[q]) {
        cells[q].textContent = String(data.givens[q]);
        cells[q].classList.add('is-given');
      }
    }
    var clues = data.givens.slice();   /* 题目自带的数字，单独留一份，后面会被玩家改写 */
    SUD.givens = data.givens.slice();
    SUD.solution = data.solution;
    SUD.cells = cells;
    SUD.mask = doorMask();
    SUD.solved = false;

    var sel = -1;

    function select(idx) {
      if (SUD.solved) return;
      sel = idx;
      cells.forEach(function (c) { c.classList.remove('is-sel'); });
      cells[idx].classList.add('is-sel');
      kick();
    }

    function typeDigit(v) {
      if (sel < 0 || SUD.solved) return;
      if (clues[sel]) return;   /* 题目自带的数字不能改 */
      SUD.givens[sel] = v;
      cells[sel].textContent = v ? String(v) : '';
      cells[sel].classList.toggle('is-filled', !!v);
      check();
      kick();
    }

    /* 键盘直接敲：1–9 填数，0/退格清空，方向键挪格子 */
    function onKey(e) {
      if (!overlay || overlay.dataset.stage !== 'room4') return;
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (SUD.solved || sel < 0) return;

      if (/^[1-9]$/.test(e.key)) { e.preventDefault(); typeDigit(+e.key); return; }
      if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault(); typeDigit(0); return;
      }
      var r = (sel / 9) | 0, c = sel % 9;
      if (e.key === 'ArrowLeft' && c > 0) { e.preventDefault(); select(sel - 1); cells[sel].focus(); }
      else if (e.key === 'ArrowRight' && c < 8) { e.preventDefault(); select(sel + 1); cells[sel].focus(); }
      else if (e.key === 'ArrowUp' && r > 0) { e.preventDefault(); select(sel - 9); cells[sel].focus(); }
      else if (e.key === 'ArrowDown' && r < 8) { e.preventDefault(); select(sel + 9); cells[sel].focus(); }
    }

    if (SUD.keyHandler) document.removeEventListener('keydown', SUD.keyHandler);
    SUD.keyHandler = onKey;
    document.addEventListener('keydown', onKey);

    function conflicts() {
      var bad = {};
      for (var i = 0; i < 81; i++) {
        var v = SUD.givens[i];
        if (!v) continue;
        var r = (i / 9) | 0, c = i % 9;
        for (var k = 0; k < 9; k++) {
          var j1 = r * 9 + k, j2 = k * 9 + c;
          if (j1 !== i && SUD.givens[j1] === v) { bad[i] = 1; bad[j1] = 1; }
          if (j2 !== i && SUD.givens[j2] === v) { bad[i] = 1; bad[j2] = 1; }
        }
        var br = ((r / 3) | 0) * 3, bc = ((c / 3) | 0) * 3;
        for (var a = 0; a < 3; a++) {
          for (var b = 0; b < 3; b++) {
            var j3 = (br + a) * 9 + bc + b;
            if (j3 !== i && SUD.givens[j3] === v) { bad[i] = 1; bad[j3] = 1; }
          }
        }
      }
      return bad;
    }

    function check() {
      var bad = conflicts();
      cells.forEach(function (c, i) {
        c.classList.toggle('is-bad', !!bad[i]);
        c.classList.toggle('is-given', !!data.givens[i]);
      });
      var full = SUD.givens.every(function (v) { return !!v; });
      if (full && Object.keys(bad).length === 0) finish();
    }

    function finish() {
      SUD.solved = true;
      document.documentElement.dataset.room = 'solved';
      sfx('chime');
      cells.forEach(function (c, i) {
        if (SUD.mask[i]) {
          c.classList.add('is-lit');
          c.textContent = String(SUD.solution[i]);
        } else if (!data.givens[i]) {
          c.textContent = String(SUD.givens[i]);
        }
      });
      var hint = wrap.querySelector('.sud__hint');
      if (hint) hint.style.display = 'none';
      askPassword();
    }

    function askPassword() {
      if (wrap.querySelector('.sud__pass')) return;
      var digits = [];
      SUD.mask.forEach(function (on, i) { if (on) digits.push(SUD.givens[i] || SUD.solution[i]); });
      var prod = bigProduct(digits);
      var expected = prod ? String(prod).slice(-5) : '';

      var box = el('div', 'sud__pass');
      var label = el('p', 'sud__passline');
      label.dataset.zh = '亮着的 {n} 格相乘，取后 5 位。';
      label.textContent = T(label.dataset.zh).replace('{n}', String(digits.length));

      var row = el('div', 'sud__passrow');
      var input = el('input', 'sud__input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.maxLength = 5;
      input.autocomplete = 'off';
      input.setAttribute('aria-label', T('密码'));
      var go = el('button', 'sud__go', T('开门'));
      go.type = 'button';
      row.appendChild(input);
      row.appendChild(go);

      var msg = el('p', 'sud__msg');

      function attempt() {
        var v = (input.value || '').trim();
        if (!v) return;
        if (v === expected) {
          msg.dataset.zh = '门开了。';
          msg.textContent = T('门开了。');
          msg.className = 'sud__msg is-ok';
          sfx('boom');
          go.disabled = true;
          input.disabled = true;
          setTimeout(function () { advanceTo('room5'); }, calm ? 300 : 900);
        } else {
          msg.dataset.zh = '不对。再乘一遍。';
          msg.textContent = T('不对。再乘一遍。');
          msg.className = 'sud__msg is-bad';
          box.classList.add('is-shake');
          setTimeout(function () { box.classList.remove('is-shake'); }, 420);
          sfx('pixel');
        }
      }
      go.addEventListener('click', attempt);
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') attempt();
      });

      box.appendChild(label);
      box.appendChild(row);
      box.appendChild(msg);
      wrap.appendChild(box);
      setTimeout(function () { input.focus(); }, 60);

      SUD.password = expected;
      kick();
    }

    check();

    /* 隐藏入口：连点门牌「ROOM 04 · 数独」三下，直接给密码框 */
    var taps = 0, tapAt = 0;
    function onTap(e) {
      if (!overlay || overlay.dataset.stage !== 'room4' || SUD.solved) return;
      var t = e.target;
      if (!t || !t.closest) return;
      if (!t.closest('.door-over__kicker')) return;
      var now = performance.now();
      taps = (now - tapAt < 1200) ? taps + 1 : 1;
      tapAt = now;
      if (taps < 3) return;
      taps = 0;
      SUD.solved = true;
      stopKnock();
      sfx('chime');
      askPassword();
      var m = wrap.querySelector('.sud__msg');
      if (m) {
        m.dataset.zh = '……你早就知道了。';
        m.textContent = T('……你早就知道了。');
        m.className = 'sud__msg';
      }
    }
    if (SUD.tapHandler) document.removeEventListener('click', SUD.tapHandler);
    SUD.tapHandler = onTap;
    document.addEventListener('click', onTap);

    if (location.search.indexOf('dev=1') > -1) {
      window.__DOOR_STATE = {
        solution: SUD.solution, mask: SUD.mask,
        get password() { return SUD.password; },
        get board() { return SUD.givens.slice(); },
        get picked() { return document.querySelectorAll('.sud__cell.is-sel').length; },
        knock: function (ms) { scheduleKnock(ms || 600, 1); },
        fill: function () {
          for (var i = 0; i < 81; i++) {
            if (SUD.givens[i]) continue;
            select(i);
            typeDigit(SUD.solution[i]);
          }
        }
      };
    }

    return {
      kick: kick,
      cellCount: 81,
      get solved() { return SUD.solved; }
    };

    function kick() {
      if (SUD.solved) return;
      hideKnock();
      if (knockStage) scheduleKnock(3 * 60 * 1000, 1);
    }
  }

  /* ---------- 过场：像素变粗 → 炸开 → 拼成 9×9 ---------- */
  function pixelTransition(svg, done) {
    if (calm) { done(); return; }
    var box = svg.getBoundingClientRect();
    var layer = el('div', 'pix-layer');
    document.body.appendChild(layer);

    var blocks = [];
    var cw = box.width / 9;
    var ch = box.height / 9;
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var b = el('div', 'pix');
        var on = SUD.mask ? SUD.mask[r * 9 + c] : false;
        b.style.width = cw + 'px';
        b.style.height = ch + 'px';
        b.style.left = (box.left + c * cw) + 'px';
        b.style.top = (box.top + r * ch) + 'px';
        b.style.opacity = on ? '1' : '0.06';
        b.style.setProperty('--dx', (Math.random() * 240 - 120).toFixed(0) + 'px');
        b.style.setProperty('--dy', (Math.random() * 170 - 85).toFixed(0) + 'px');
        b.style.setProperty('--rot', (Math.random() * 90 - 45).toFixed(0) + 'deg');
        b.style.transitionDelay = (Math.random() * 80).toFixed(0) + 'ms';
        layer.appendChild(b);
        blocks.push(b);
      }
    }

    sfx('pixel');
    layer.classList.add('is-thick');

    setTimeout(function () {
      layer.classList.add('is-burst');
      sfx('boom');
    }, 240);

    /* 换场：盘面出现，81 块正好各归各的格 */
    setTimeout(function () {
      done();
      var board = overlay.querySelector('.sud__board');
      if (!board) { layer.classList.add('is-gone'); return; }
      var bb = board.getBoundingClientRect();
      var w = bb.width / 9;
      var h = bb.height / 9;
      blocks.forEach(function (b, i) {
        var r2 = (i / 9) | 0;
        var c2 = i % 9;
        var b2 = b.getBoundingClientRect();
        var tx = bb.left + c2 * w + w / 2 - (b2.left + b2.width / 2);
        var ty = bb.top + r2 * h + h / 2 - (b2.top + b2.height / 2);
        b.style.transitionDelay = ((r2 + c2) * 12) + 'ms';
        b.style.setProperty('--jx', tx.toFixed(0) + 'px');
        b.style.setProperty('--jy', ty.toFixed(0) + 'px');
        b.style.setProperty('--js', '1');
        b.style.width = w + 'px';
        b.style.height = h + 'px';
      });
      layer.classList.add('is-join');
      sfx('whoosh', true);
    }, 700);

    setTimeout(function () {
      layer.classList.add('is-gone');
    }, 1420);
    setTimeout(function () {
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }, 1900);
  }

  /* ---------- 舞台 ---------- */
  function showStage(name) {
    overlay.querySelectorAll('.door-over__stage').forEach(function (s) {
      s.hidden = s.dataset.stage !== name;
    });
    overlay.dataset.stage = name;
    document.documentElement.dataset.room = name;
  }

  function zoomTo(rowEl, done, zoomIn) {
    var inner = overlay.querySelector('.door-over__inner');
    if (rowEl) {
      var a = rowEl.getBoundingClientRect();
      var b = inner.getBoundingClientRect();
      inner.style.setProperty('--zx', (a.left + a.width / 2 - b.left) + 'px');
      inner.style.setProperty('--zy', (a.top + a.height / 2 - b.top) + 'px');
    }
    if (calm) { done(); return; }
    overlay.classList.add('is-zooming');
    setTimeout(function () {
      inner.style.transition = 'none';
      overlay.classList.remove('is-zooming');
      done();
      void inner.offsetWidth;
      inner.style.transition = '';
      void inner.offsetWidth;
    }, 820);
  }

  var room1State = null;
  var sudState = null;
  var rightArch = null;

  function advanceTo(name) {
    showStage(name);
    document.documentElement.dataset.room = name;
    if (name === 'room2') initRightDoor();
    if (name === 'room4') initSudoku();
  }

  /* ---------- ROOM 02：把门转正 ---------- */
  function initRightDoor() {
    var stage = overlay.querySelector('[data-stage="room2"]');
    var svg = stage.querySelector('.right__arch');
    if (!svg || svg.dataset.ready) return;
    svg.dataset.ready = '1';

    var a = 180;
    var dragging2 = false;
    var sx = 0;
    var sa = 180;
    var done2 = false;

    function apply(v) {
      a = v;
      svg.style.setProperty('--a', v.toFixed(1) + 'deg');
      var near = Math.max(0, 1 - Math.abs(v) / 180);
      svg.style.setProperty('--glow', (0.12 + near * 0.75).toFixed(2));
      stage.classList.toggle('is-near', Math.abs(v) < 16);
    }

    function snapTo(target, ms, cb) {
      var from = a;
      var t0 = performance.now();
      (function step(now) {
        var p = Math.min(1, (now - t0) / ms);
        apply(from + (target - from) * easeOutCubic(p));
        if (p < 1) requestAnimationFrame(step);
        else if (cb) cb();
      })(t0);
    }

    function success() {
      if (done2) return;
      done2 = true;
      svg.classList.add('is-right');
      sfx('chime');
      document.documentElement.dataset.room = 'aligned';
      setTimeout(function () {
        pixelTransition(svg, function () { advanceTo('room4'); });
      }, 420);
    }

    function release() {
      dragging2 = false;
      svg.classList.remove('is-drag');
      var norm = ((a % 360) + 540) % 360 - 180;
      if (Math.abs(norm) <= 14) { snapTo(0, 260, success); return; }
      snapTo(180, 420);
      stage.classList.add('is-shake');
      setTimeout(function () { stage.classList.remove('is-shake'); }, 420);
      sfx('pixel');
    }

    svg.addEventListener('pointerdown', function (e) {
      if (done2) return;
      dragging2 = true;
      sx = e.clientX;
      sa = a;
      svg.classList.add('is-drag');
      if (svg.setPointerCapture) svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', function (e) {
      if (!dragging2) return;
      apply(sa + (e.clientX - sx) * 0.9);
    });
    svg.addEventListener('pointerup', function (e) {
      if (!dragging2) return;
      try { svg.releasePointerCapture(e.pointerId); } catch (err) {}
      release();
    });
    svg.addEventListener('pointercancel', function () { if (dragging2) release(); });

    stage.addEventListener('keydown', function (e) {
      if (done2) return;
      if (e.key === 'r' || e.key === 'R' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        var next = a + (e.key === 'ArrowRight' ? -45 : 45);
        apply(next);
        if (Math.abs(((next % 360) + 540) % 360 - 180) <= 14) snapTo(0, 220, success);
        else if (Math.abs(next) < 14) snapTo(0, 220, success);
      }
    });

    apply(180);
    sfx('whoosh', false);
  }

  /* ---------- ROOM 04：数独 ---------- */
  function initSudoku() {
    var stage = overlay.querySelector('[data-stage="room4"]');
    var host = stage.querySelector('[data-mount="sud"]');
    if (host.dataset.ready) return;
    host.dataset.ready = '1';
    sudState = buildSudoku(host, null);
    startKnock(stage);
  }

  /* ---------- 敲门 ---------- */
  var knockTimer = null;
  var knockBubble = null;
  var knockStage = null;

  function startKnock(stage) {
    knockStage = stage;
    clearTimeout(knockTimer);
    scheduleKnock(3 * 60 * 1000, 1);
  }

  function scheduleKnock(ms, round) {
    clearTimeout(knockTimer);
    knockTimer = setTimeout(function () {
      if (!overlay || overlay.dataset.stage !== 'room4') return;
      knockOnce(round);
      scheduleKnock(60 * 1000, round + 1);
    }, ms);
  }

  var KNOCKS = ['咚、咚、咚。', '咚——咚。', '咚咚，咚。'];

  function knockOnce(round) {
    if (!knockStage) return;
    sfx('knock');
    var line = KNOCKS[(round - 1) % KNOCKS.length];
    if (!knockBubble) {
      knockBubble = el('div', 'knock');
      knockBubble.setAttribute('role', 'status');
      var sud = knockStage.querySelector('.sud') || knockStage;
      sud.appendChild(knockBubble);
    }
    knockBubble.dataset.zh = line;
    knockBubble.textContent = T(line);
    knockBubble.classList.remove('is-on');
    void knockBubble.offsetWidth;
    knockBubble.classList.add('is-on');
    knockBubble.dataset.round = String(round);
  }

  function hideKnock() {
    if (knockBubble) knockBubble.classList.remove('is-on');
  }

  function stopKnock() {
    clearTimeout(knockTimer);
    if (knockBubble && knockBubble.parentNode) knockBubble.parentNode.removeChild(knockBubble);
    knockBubble = null;
  }

  /* ---------- 覆盖层 ---------- */
  function doorCenter() {
    var r = frame.getBoundingClientRect();
    return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.76 };
  }

  function buildOverlay() {
    var box = el('div', 'door-over');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', T('门里'));
    box.dataset.zhAria = '门里';
    box.innerHTML =
      '<div class="door-over__inner">' +
        '<div class="door-over__stage" data-stage="room1">' +
          '<p class="door-over__kicker" data-zh="ROOM 01 · 里面"></p>' +
          '<p class="door-over__line" data-zh="里面只有一间很小的房间。"></p>' +
          '<p class="door-over__sub">' +
            '<span data-zh="一张桌子，一盏灯，一台还在编译的机器。"></span><br>' +
            '<span data-zh="门背后有人用铅笔刻了七个凹槽。"></span>' +
          '</p>' +
          '<div class="room__mount" data-mount="room1"></div>' +
        '</div>' +
        '<div class="door-over__stage" data-stage="room2" hidden>' +
          '<svg class="right__arch" viewBox="0 0 400 640" tabindex="0" role="slider" aria-valuemin="-180" aria-valuemax="180" aria-label="把门转正">' +
            '<g class="right__flip">' +
              '<path class="third__outer" d="M48 616V232a152 152 0 0 1 304 0v384"/>' +
              '<path class="third__inner" d="M84 616V238a116 116 0 0 1 232 0v378"/>' +
              '<circle class="third__eye" cx="200" cy="330" r="46"/>' +
              '<path class="third__slit" d="M168 330h64"/>' +
            '</g>' +
            '<path class="right__floor" d="M20 632h360"/>' +
          '</svg>' +
          '<p class="door-over__kicker" data-zh="ROOM 02 · 倒挂的那扇"></p>' +
          '<p class="door-over__line" data-zh="这扇门是倒着装的。"></p>' +
          '<p class="door-over__sub">' +
            '<span data-zh="拖着它转，差不多正了就会自己卡住。"></span><br>' +
            '<span data-zh="不用精确到一百八十度——门不挑这个。"></span>' +
          '</p>' +
        '</div>' +
        '<div class="door-over__stage" data-stage="room4" hidden>' +
          '<p class="door-over__kicker" data-zh="ROOM 04 · 数独"></p>' +
          '<p class="door-over__line" data-zh="门摊平了，成了一盘数独。"></p>' +
          '<div class="room__mount" data-mount="sud"></div>' +
        '</div>' +
        '<div class="door-over__stage" data-stage="room5" hidden>' +
          '<p class="door-over__kicker" data-zh="ROOM 05 · 回廊尽头"></p>' +
          '<p class="door-over__line" data-zh="门开了，后面是一段没有灯的走廊。"></p>' +
          '<p class="door-over__sub">' +
            '<span data-zh="03 号房间不在这条走廊上。"></span><br>' +
            '<span data-zh="它被留空了——留给人自己去找。"></span>' +
          '</p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(box);

    var inner = box.querySelector('.door-over__inner');

    room1State = buildRoom(box.querySelector('[data-mount="room1"]'), {
      word: WORD1,
      hints: HINTS1,
      success: '门开了。灯亮了一点，桌子上那台机器终于编译完了一次。',
      next: function () {
        zoomTo(room1State.wrap.querySelector('.room__slots'), function () {
          showStage('room2');
          initRightDoor();
        });
      }
    });

    var back = el('button', 'door-over__back', T('退回去'));
    back.dataset.zh = '退回去';
    back.type = 'button';
    back.addEventListener('click', closeDoor);
    inner.appendChild(back);

    box.dataset.stage = 'room1';
    syncText(box);
    box.addEventListener('click', function (e) { if (e.target === box) closeDoor(); });
    return box;
  }

  function resetOverlay() {
    if (!overlay) return;
    stopKnock();
    overlay.classList.remove('is-zooming');
    ['room1', 'room4'].forEach(function (key) {
      var host = overlay.querySelector('[data-mount="' + key + '"]');
      if (host) {
        host.innerHTML = '';
        delete host.dataset.ready;
      }
    });
    var r2 = overlay.querySelector('.right__arch');
    if (r2) {
      delete r2.dataset.ready;
      r2.classList.remove('is-right');
      r2.style.removeProperty('--a');
    }
    showStage('room1');
    room1State = buildRoom(overlay.querySelector('[data-mount="room1"]'), {
      word: WORD1,
      hints: HINTS1,
      success: '门开了。灯亮了一点，桌子上那台机器终于编译完了一次。',
      next: function () {
        zoomTo(room1State.wrap.querySelector('.room__slots'), function () {
          showStage('room2');
          initRightDoor();
        });
      }
    });
    document.documentElement.dataset.room = 'idle';
  }

  function openDoor() {
    if (toppled) { standUp(); return; }
    markUsed();
    lastFocus = document.activeElement;
    if (!overlay) overlay = buildOverlay();
    else if (overlay.dataset.stage !== 'room1') resetOverlay();
    var c = doorCenter();
    overlay.style.setProperty('--ox', c.x + 'px');
    overlay.style.setProperty('--oy', c.y + 'px');
    overlay.hidden = false;
    document.documentElement.classList.add('door-open');
    sfx('whoosh', true);
    requestAnimationFrame(function () {
      overlay.classList.add('is-open');
      var back = overlay.querySelector('.door-over__back');
      if (back) back.focus();
    });
  }

  function closeDoor() {
    if (!overlay) return;
    sfx('whoosh', false);
    stopKnock();
    overlay.classList.remove('is-open');
    document.documentElement.classList.remove('door-open');
    var done = function () {
      overlay.hidden = true;
      overlay.removeEventListener('transitionend', done);
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    };
    if (calm) done();
    else overlay.addEventListener('transitionend', done, { once: true });
  }

  document.addEventListener('languagechange', function () {
    if (overlay) syncText(overlay);
    if (room1State && room1State.hint && room1State.hintKey) {
      room1State.hint.textContent = T(room1State.hintKey);
    }
    if (knockBubble) knockBubble.textContent = T(knockBubble.dataset.zh || KNOCKS[0]);
    frame.setAttribute('aria-label',
      T(toppled ? '门被推倒了，点一下把它扶起来' : '拖动可以推倒这扇门，点一下走进去'));
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && overlay && overlay.classList.contains('is-open')) closeDoor();
  });

  /* ---------- 指针 ---------- */
  frame.setAttribute('tabindex', '0');
  frame.setAttribute('role', 'button');
  frame.setAttribute('aria-label', T('拖动可以推倒这扇门，点一下走进去'));

  frame.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    if (overlay && overlay.classList.contains('is-open')) return;
    stopRaf();
    dragging = true;
    moved = 0;
    startX = e.clientX;
    startAngle = angle;
    frame.classList.add('is-dragging');
    if (frame.setPointerCapture) frame.setPointerCapture(e.pointerId);
  });

  frame.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - startX;
    moved = Math.max(moved, Math.abs(dx));
    if (moved < 5) return;
    markUsed();
    paint(Math.max(-MAX, Math.min(MAX, startAngle + dx * 0.44)));
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    frame.classList.remove('is-dragging');
    if (frame.releasePointerCapture && e && e.pointerId !== undefined) {
      try { frame.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    if (moved <= 5) {
      if (toppled) standUp();
      else openDoor();
    } else {
      settle();
    }
  }

  frame.addEventListener('pointerup', endDrag);
  frame.addEventListener('pointercancel', endDrag);

  frame.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (toppled) standUp();
      else openDoor();
    }
  });

  var style = document.createElement('style');
  style.textContent = 'html.door-open,html.door-open body{overflow:hidden}';
  document.head.appendChild(style);
})();
