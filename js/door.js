/* 关于那块插画里的门：可以推倒，也可以走进去
   结构依赖 index.html 里的 .portrait__frame > svg > #doorSlab（拱门那一坨）
   门里有两道谜题：第一间房摆出 ALPADER，第三扇门要倒着摆。 */
(function () {
  'use strict';

  var frame = document.querySelector('.portrait__frame');
  var slab = document.getElementById('doorSlab');
  if (!frame || !slab) return;

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MAX = 86;                   // 完全躺平的角度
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

  /* 四语言：源码里写中文，其余走 WXI18N */
  function sfx(name, arg) {
    if (window.WXISOUND && window.WXISOUND.sfx && window.WXISOUND.sfx[name]) {
      window.WXISOUND.sfx[name](arg);
    }
  }

  function T(zh) {
    return (window.WXI18N && window.WXI18N.t) ? window.WXI18N.t(zh) : zh;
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

  /* ---------- 角度动画 ---------- */
  function paint(a) {
    angle = a;
    /* 往「房间里面」倒：倒下去的同时缩小，才不会被画框裁掉 */
    var k = Math.min(1, Math.abs(a) / MAX);
    var sc = 1 - 0.55 * k;
    /* 倒下时抬一点：门躺平后厚度是 300*sc，底边正好落在画框里的地面上 */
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

  /* ---------- 推倒 / 扶起来 ---------- */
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

  /* ---------- 纸牌谜题 ---------- */
  var WORD1 = 'ALPADER';
  var WORD2 = 'REDAPLA';          /* 倒过来的 ALPADER */

  var HINTS1 = [
    '门背后刻着七个凹槽。字母在旁边飘着，点一下就落进槽里。',
    '字母有十四块，名字只有七个字母——先点飘着的，再点槽里的可以拿回来。',
    '这是这间屋子的名字。门牌上那块 SINCE 2026，就在它下面。'
  ];

  var HINTS2 = [
    '这一边，时间是倒着走的。',
    '把那个词从右往左填。',
    '第一个格子里是 R。'
  ];

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function buildRoom(host, cfg) {
    var wrap = document.createElement('div');
    wrap.className = 'room';

    var slots = document.createElement('div');
    slots.className = 'room__slots';
    slots.setAttribute('role', 'group');
    slots.setAttribute('aria-label', T('七个凹槽'));
    slots.dataset.zhAria = '七个凹槽';

    var field = document.createElement('div');
    field.className = 'room__field';
    field.setAttribute('role', 'group');
    field.setAttribute('aria-label', T('漂浮的字母'));
    field.dataset.zhAria = '漂浮的字母';

    var hint = document.createElement('p');
    hint.className = 'room__hint';
    hint.setAttribute('aria-live', 'polite');
    hint.dataset.zh = cfg.hints[0];
    hint.textContent = T(cfg.hints[0]);

    var slotEls = [];
    for (var s = 0; s < cfg.word.length; s++) {
      var slot = document.createElement('div');
      slot.className = 'room__slot';
      slot.dataset.index = String(s);
      slots.appendChild(slot);
      slotEls.push(slot);
    }

    /* 两套字母，十四块 */
    var letters = shuffle((cfg.word + cfg.word).split(''));
    letters.forEach(function (ch) {
      var tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'room__tile';
      tile.dataset.ch = ch;
      tile.textContent = ch;
      tile.setAttribute('aria-label', ch);
      /* 每块飘的幅度、周期、倾斜都不一样，像浮在空气里 */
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
    if (tile.parentElement !== st.field) return;      // 已经在槽里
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
    if (slot && slot.classList.contains('room__slot')) {
      slot.classList.remove('is-filled');
    }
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
    if (!filled) {
      document.documentElement.dataset.room = 'filling';
      return;
    }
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
      /* 纸牌合拢 → 视角拉近 → 下一扇门 */
      setTimeout(function () { st.wrap.classList.add('is-closed'); }, 260);
      setTimeout(function () { advance(st, st.cfg.next, st.cfg.after); }, calm ? 380 : 700);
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

  var currentRoom = null;

  /* ---------- 走进去 ---------- */
  function doorCenter() {
    var r = frame.getBoundingClientRect();
    return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.76 };
  }

  function mountRoom(host, cfg) {
    var old = host.querySelector('.room');
    if (old) old.parentNode.removeChild(old);
    var st = buildRoom(host, cfg);
    currentRoom = st;
    return st;
  }

  function buildOverlay() {
    var box = document.createElement('div');
    box.className = 'door-over';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', T('门里'));
    box.dataset.zhAria = '门里';
    box.innerHTML =
      '<div class="door-over__inner">' +
        '<div class="door-over__stage" data-stage="room">' +
          '<p class="door-over__kicker" data-zh="ROOM 01 · 里面"></p>' +
          '<p class="door-over__line" data-zh="里面只有一间很小的房间。"></p>' +
          '<p class="door-over__sub">' +
            '<span data-zh="一张桌子，一盏灯，一台还在编译的机器。"></span><br>' +
            '<span data-zh="门背后有人用铅笔刻了七个凹槽。"></span>' +
          '</p>' +
          '<div class="room__mount" data-mount="room1"></div>' +
        '</div>' +
        '<div class="door-over__stage door-over__stage--arch" data-stage="third" hidden>' +
          '<svg class="third__arch" viewBox="0 0 400 640" aria-hidden="true">' +
            '<path class="third__outer" d="M48 616V232a152 152 0 0 1 304 0v384"/>' +
            '<path class="third__inner" d="M84 616V238a116 116 0 0 1 232 0v378"/>' +
            '<circle class="third__eye" cx="200" cy="330" r="46"/>' +
            '<path class="third__slit" d="M168 330h64"/>' +
            '<path class="third__floor" d="M20 616h360"/>' +
          '</svg>' +
          '<p class="door-over__kicker" data-zh="ROOM 03 · 第三扇门"></p>' +
          '<p class="door-over__line" data-zh="门后面还有门。"></p>' +
          '<p class="door-over__sub">' +
            '<span data-zh="这一扇没有锁，也没有把手。"></span><br>' +
            '<span data-zh="它只认你已经知道的那个词。"></span>' +
          '</p>' +
          '<div class="room__mount" data-mount="room3"></div>' +
        '</div>' +
        '<div class="door-over__stage" data-stage="fourth" hidden>' +
          '<svg class="fourth__arch" viewBox="0 0 400 640" aria-hidden="true">' +
            '<path class="fourth__ceiling" d="M16 22h368"/>' +
            '<g class="fourth__flip">' +
              '<path class="third__outer" d="M48 616V232a152 152 0 0 1 304 0v384"/>' +
              '<path class="third__inner" d="M84 616V238a116 116 0 0 1 232 0v378"/>' +
              '<circle class="third__eye" cx="200" cy="330" r="46"/>' +
              '<path class="third__slit" d="M168 330h64"/>' +
            '</g>' +
          '</svg>' +
          '<p class="door-over__kicker" data-zh="ROOM 04 · 倒着的那扇"></p>' +
          '<p class="door-over__line" data-zh="这扇门不在这边。"></p>' +
          '<p class="door-over__sub">' +
            '<span data-zh="它挂在天花板上，门框朝下。"></span><br>' +
            '<span data-zh="你还没找到站到它前面的办法。"></span>' +
          '</p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(box);

    var inner = box.querySelector('.door-over__inner');
    mountRoom(box.querySelector('[data-mount="room1"]'), cfgRoom1());

    var back = document.createElement('button');
    back.className = 'door-over__back';
    back.type = 'button';
    back.dataset.zh = '退回去';
    back.textContent = T('退回去');
    back.addEventListener('click', closeDoor);
    inner.appendChild(back);

    box.dataset.stage = 'room';
    syncText(box);
    box.addEventListener('click', function (e) { if (e.target === box) closeDoor(); });
    return box;
  }

  function cfgRoom1() {
    return {
      word: WORD1, hints: HINTS1,
      success: '门开了。灯亮了一点，桌子上那台机器终于编译完了一次。',
      next: 'third',
      after: function () {
        mountRoom(overlay.querySelector('[data-mount="room3"]'), cfgRoom3());
      }
    };
  }

  function cfgRoom3() {
    return {
      word: WORD2, hints: HINTS2,
      success: '门开了。它在另一边倒挂着。',
      next: 'fourth',
      after: null
    };
  }

  function showStage(name) {
    overlay.querySelectorAll('.door-over__stage').forEach(function (s) {
      s.hidden = s.dataset.stage !== name;
    });
    overlay.dataset.stage = name;
    document.documentElement.dataset.room = name;
  }

  /* 合拢的牌 → 镜头推近 → 换场 */
  function advance(st, name, after) {
    if (!overlay || !st) return;
    var inner = overlay.querySelector('.door-over__inner');
    var row = st.wrap.querySelector('.room__slots');

    if (row && inner) {
      var a = row.getBoundingClientRect();
      var b = inner.getBoundingClientRect();
      inner.style.setProperty('--zx', (a.left + a.width / 2 - b.left) + 'px');
      inner.style.setProperty('--zy', (a.top + a.height / 2 - b.top) + 'px');
    }

    if (!calm) overlay.classList.add('is-zooming');

    var swap = function () {
      inner.style.transition = 'none';
      overlay.classList.remove('is-zooming');
      showStage(name);
      if (after) after();
      /* 强制回流，再恢复过渡，否则新场景会继承上一帧的缩放 */
      void inner.offsetWidth;
      inner.style.transition = '';
      void inner.offsetWidth;
      var back = overlay.querySelector('.door-over__back');
      if (back) back.focus();
    };
    if (calm) swap();
    else setTimeout(swap, 820);
  }

  /* 再推门进来时，谜题要重新开始 */
  function resetOverlay() {
    if (!overlay) return;
    overlay.classList.remove('is-zooming');
    ['room3', 'room1'].forEach(function (key) {
      var host = overlay.querySelector('[data-mount="' + key + '"]');
      if (host) {
        var old = host.querySelector('.room');
        if (old) old.parentNode.removeChild(old);
      }
    });
    showStage('room');
    mountRoom(overlay.querySelector('[data-mount="room1"]'), cfgRoom1());
    document.documentElement.dataset.room = 'idle';
  }

  function openDoor() {
    if (toppled) { standUp(); return; }
    markUsed();
    lastFocus = document.activeElement;
    if (!overlay) overlay = buildOverlay();
    else if (overlay.dataset.stage !== 'room') resetOverlay();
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
    if (currentRoom && currentRoom.hint && currentRoom.hintKey) {
      currentRoom.hint.textContent = T(currentRoom.hintKey);
    }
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
    var next = startAngle + dx * 0.44;
    paint(Math.max(-MAX, Math.min(MAX, next)));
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

  /* 关掉时别让页面还能滚 */
  var style = document.createElement('style');
  style.textContent = 'html.door-open,html.door-open body{overflow:hidden}';
  document.head.appendChild(style);
})();
