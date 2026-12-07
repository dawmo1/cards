/* Klondike Solitaire */
(function () {
  'use strict';
  const CG = window.CG;

  let root, board, els = {}, slotEls = {}, S, history = [];
  let L = {};
  let drawCount = CG.store.get('sol.draw', 1);
  let vegas = CG.store.get('sol.vegas', false);
  const VEGAS_COST = 52, VEGAS_PER_CARD = 5;
  let vegasCredited = 0;
  let seconds = 0, timerId = null, started = false, won = false;
  let drag = null;
  let autoRunning = false;

  /* ---------- Setup ---------- */
  function init(section) {
    root = section;
    section.innerHTML = `
      <div class="game-bar">
        <div class="stats">
          <span>⏱ <b data-k="time">0:00</b></span>
          <span>Moves <b data-k="moves">0</b></span>
          <span><span data-k="scorelbl">Score</span> <b data-k="score">0</b></span>
        </div>
        <div class="actions">
          <div class="seg" role="group" aria-label="Game mode">
            <button data-mode="classic">Classic</button><button data-mode="vegas" title="Pay 52 chips, win 5 per card on the foundations">Vegas 💰</button>
          </div>
          <div class="seg" role="group" aria-label="Draw mode">
            <button data-draw="1">Draw 1</button><button data-draw="3">Draw 3</button>
          </div>
          <button class="btn ghost" data-a="undo" title="Undo (Ctrl+Z)">↶ Undo</button>
          <button class="btn ghost" data-a="hint" title="Hint (H)">💡 Hint</button>
          <button class="btn gold" data-a="auto" hidden>⚡ Auto-finish</button>
          <button class="btn" data-a="new" title="New game (N)">New Game</button>
        </div>
      </div>
      <div class="sol-wrap"><div class="sol-board felt"></div></div>`;
    board = section.querySelector('.sol-board');
    section.querySelectorAll('[data-draw]').forEach((b) =>
      b.addEventListener('click', () => {
        drawCount = +b.dataset.draw;
        CG.store.set('sol.draw', drawCount);
        syncDrawSeg();
        newGame();
      })
    );
    section.querySelectorAll('[data-mode]').forEach((b) =>
      b.addEventListener('click', () => {
        const v = b.dataset.mode === 'vegas';
        if (v === vegas) return;
        vegas = v;
        CG.store.set('sol.vegas', vegas);
        syncDrawSeg();
        newGame();
      })
    );
    syncDrawSeg();
    section.querySelector('[data-a=undo]').onclick = undo;
    section.querySelector('[data-a=hint]').onclick = hint;
    section.querySelector('[data-a=new]').onclick = newGame;
    section.querySelector('[data-a=auto]').onclick = autoFinish;

    // slots
    const mk = (cls, txt) => {
      const d = document.createElement('div');
      d.className = 'slot ' + cls;
      d.textContent = txt;
      board.appendChild(d);
      return d;
    };
    slotEls.stock = mk('stock', '↻');
    slotEls.waste = mk('waste', '');
    slotEls.found = CG.SUIT_ORDER.map((s) => mk('found', CG.SUITS[s].sym));
    slotEls.tab = Array.from({ length: 7 }, () => mk('tab', 'K'));
    slotEls.stock.addEventListener('click', () => draw());

    board.addEventListener('pointerdown', onDown);
    board.addEventListener('pointermove', onMove);
    board.addEventListener('pointerup', onUp);
    board.addEventListener('pointercancel', onUp);
    board.addEventListener('dblclick', (e) => e.preventDefault());

    let rz;
    window.addEventListener('resize', () => {
      clearTimeout(rz);
      rz = setTimeout(() => root.classList.contains('active') && render(true), 60);
    });
  }

  function syncDrawSeg() {
    root.querySelectorAll('[data-draw]').forEach((b) => b.classList.toggle('on', +b.dataset.draw === drawCount));
    root.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', (b.dataset.mode === 'vegas') === vegas));
  }

  function enter() {
    if (!S) newGame();
    else render(true);
    if (started && !won) startTimer();
  }
  function leave() {
    stopTimer();
  }

  function newGame() {
    stopTimer();
    seconds = 0;
    started = false;
    won = false;
    autoRunning = false;
    history = [];
    root.querySelector('.overlay')?.remove();
    board.querySelector('canvas.cascade')?.remove();
    Object.values(els).forEach((e) => e.remove());
    els = {};
    if (vegas) {
      if (!CG.wager('solitaire', VEGAS_COST)) {
        CG.toast('Vegas mode costs 52 chips — switching to Classic');
        vegas = false;
        CG.store.set('sol.vegas', false);
        syncDrawSeg();
      } else CG.toast('Vegas: paid 52 · earn 5 chips per card on the foundations');
    }
    vegasCredited = 0;
    const deck = CG.shuffle(CG.newDeck());
    S = { stock: [], waste: [], found: [[], [], [], []], tab: [[], [], [], [], [], [], []], moves: 0, score: 0 };
    for (let i = 0; i < 7; i++)
      for (let j = 0; j <= i; j++) {
        const c = deck.pop();
        c.up = false;
        S.tab[i].push(c);
      }
    deck.forEach((c) => (c.up = false));
    S.stock = deck;

    // create all elements stacked on the stock, then deal with staggered delays
    layout();
    const all = [...S.stock, ...S.tab.flat()];
    all.forEach((c) => {
      const el = CG.cardEl(c, false);
      el.style.transform = `translate(${L.x(0)}px, ${L.topY}px)`;
      board.appendChild(el);
      els[c.id] = el;
    });
    // deal order: row by row like a real deal
    let k = 0;
    for (let row = 0; row < 7; row++)
      for (let col = row; col < 7; col++) {
        const c = S.tab[col][row];
        els[c.id].style.transitionDelay = k++ * 28 + 'ms';
      }
    S.tab.forEach((p) => (p[p.length - 1].up = true));
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        render();
        CG.sfx.play('card');
        setTimeout(() => Object.values(els).forEach((e) => (e.style.transitionDelay = '')), k * 28 + 400);
      })
    );
    updateStats();
  }

  /* ---------- Layout & render ---------- */
  function layout() {
    const W = board.clientWidth;
    const H = board.clientHeight;
    const gap = Math.max(5, Math.min(18, W * 0.014));
    let cw = Math.min(120, (W - gap * 8) / 7);
    // keep enough vertical room for a long tableau column
    cw = Math.min(cw, (H - gap * 3) / (1.4 * 2 + 1.4 * 0.24 * 8));
    cw = Math.max(36, cw);
    const ch = cw * 1.4;
    const totalW = cw * 7 + gap * 6;
    const ox = (W - totalW) / 2;
    L = { W, H, gap, cw, ch, ox, x: (i) => ox + i * (cw + gap), topY: gap, tabY: gap * 2 + ch };
    board.style.setProperty('--cw', cw + 'px');
  }

  function tabOffsets(pile) {
    const downs = pile.filter((c) => !c.up).length;
    const ups = pile.length - downs;
    let dOff = L.ch * 0.1;
    let uOff = L.ch * 0.26;
    const avail = L.H - L.tabY - L.ch - L.gap;
    if (ups > 1 && downs * dOff + (ups - 1) * uOff > avail) {
      uOff = Math.max(L.ch * 0.11, (avail - downs * dOff) / (ups - 1));
    }
    return { dOff, uOff };
  }

  function positions() {
    // returns map id -> {x,y,z}
    const P = {};
    let z = 1;
    S.stock.forEach((c, i) => (P[c.id] = { x: L.x(0) + Math.min(i, 12) * 0.25, y: L.topY - Math.min(i, 12) * 0.25, z: z++ }));
    const wl = S.waste.length;
    const fan = L.cw * 0.24;
    S.waste.forEach((c, i) => {
      const f = drawCount === 3 ? Math.max(0, i - (wl - 3)) : 0;
      P[c.id] = { x: L.x(1) + f * fan, y: L.topY, z: z++ };
    });
    S.found.forEach((p, f) => p.forEach((c) => (P[c.id] = { x: L.x(3 + f), y: L.topY, z: z++ })));
    S.tab.forEach((p, t) => {
      const { dOff, uOff } = tabOffsets(p);
      let y = L.tabY;
      p.forEach((c) => {
        P[c.id] = { x: L.x(t), y, z: z++ };
        y += c.up ? uOff : dOff;
      });
    });
    return P;
  }

  function render(instant = false) {
    layout();
    // slots
    const place = (el, x, y) => (el.style.transform = `translate(${x}px, ${y}px)`);
    place(slotEls.stock, L.x(0), L.topY);
    place(slotEls.waste, L.x(1), L.topY);
    slotEls.found.forEach((el, f) => place(el, L.x(3 + f), L.topY));
    slotEls.tab.forEach((el, t) => place(el, L.x(t), L.tabY));
    slotEls.stock.textContent = S.stock.length ? '' : S.waste.length ? '↻' : '✕';

    const P = positions();
    for (const pile of allPiles()) {
      pile.cards.forEach((c, i) => {
        const el = els[c.id];
        const p = P[c.id];
        if (instant) el.style.transition = 'none';
        const t = `translate(${p.x}px, ${p.y}px)`;
        if (el._t !== t) {
          el._t = t;
          el.style.transform = t;
          // lift while travelling so it doesn't slide under other cards
          el.style.zIndex = 600 + p.z;
          clearTimeout(el._zt);
          el._zt = setTimeout(() => (el.style.zIndex = p.z), instant ? 0 : 300);
        } else el.style.zIndex = p.z;
        el._x = p.x;
        el._y = p.y;
        el.classList.toggle('down', !c.up);
        el.classList.toggle('stockcard', pile.name === 'stock');
        el.classList.toggle('movable', c.up && isMovable(pile, i));
      });
    }
    if (instant) {
      void board.offsetWidth;
      Object.values(els).forEach((e) => (e.style.transition = ''));
    }
    settleVegas();
    updateStats();
    root.querySelector('[data-a=auto]').hidden = !(canAutoFinish() && !won);
  }

  function allPiles() {
    return [
      { name: 'stock', i: 0, cards: S.stock },
      { name: 'waste', i: 0, cards: S.waste },
      ...S.found.map((cards, i) => ({ name: 'found', i, cards })),
      ...S.tab.map((cards, i) => ({ name: 'tab', i, cards })),
    ];
  }

  function locate(id) {
    for (const p of allPiles()) {
      const idx = p.cards.findIndex((c) => c.id === id);
      if (idx >= 0) return { name: p.name, i: p.i, idx, cards: p.cards };
    }
    return null;
  }

  function isMovable(pile, idx) {
    if (pile.name === 'stock') return false;
    if (pile.name === 'waste' || pile.name === 'found') return idx === pile.cards.length - 1;
    return pile.cards[idx].up;
  }

  /* ---------- Rules ---------- */
  const red = (c) => CG.isRed(c);
  function canFound(card, f) {
    const p = S.found[f];
    if (!p.length) return card.rank === 1;
    const top = p[p.length - 1];
    return top.suit === card.suit && card.rank === top.rank + 1;
  }
  function canTab(card, t) {
    const p = S.tab[t];
    if (!p.length) return card.rank === 13;
    const top = p[p.length - 1];
    return top.up && red(top) !== red(card) && card.rank === top.rank - 1;
  }

  /* ---------- Moves ---------- */
  function snapshot() {
    history.push(JSON.stringify(S));
    if (history.length > 300) history.shift();
  }

  function startIfNeeded() {
    if (!started) {
      started = true;
      startTimer();
    }
  }

  function draw() {
    if (won || autoRunning) return;
    if (!S.stock.length && !S.waste.length) return;
    snapshot();
    startIfNeeded();
    if (!S.stock.length) {
      S.stock = S.waste.reverse().map((c) => ((c.up = false), c));
      S.waste = [];
      if (drawCount === 1) S.score = Math.max(0, S.score - 100);
      CG.sfx.play('flip');
    } else {
      const n = Math.min(drawCount, S.stock.length);
      for (let k = 0; k < n; k++) {
        const c = S.stock.pop();
        c.up = true;
        S.waste.push(c);
      }
      CG.sfx.play('card');
    }
    S.moves++;
    render();
  }

  /** Move cards starting at loc.idx to target {name, i}. Returns true on success. */
  function doMove(loc, target, record = true) {
    const moving = loc.cards.slice(loc.idx);
    const first = moving[0];
    if (target.name === 'found') {
      if (moving.length !== 1 || !canFound(first, target.i)) return false;
    } else if (target.name === 'tab') {
      if (loc.name === 'tab' && loc.i === target.i) return false;
      if (!canTab(first, target.i)) return false;
    } else return false;

    if (record) snapshot();
    startIfNeeded();
    loc.cards.splice(loc.idx);
    const dest = target.name === 'found' ? S.found[target.i] : S.tab[target.i];
    dest.push(...moving);

    // scoring (Windows-style)
    if (target.name === 'found') S.score += loc.name === 'found' ? 0 : 10;
    else if (loc.name === 'waste') S.score += 5;
    else if (loc.name === 'found') S.score = Math.max(0, S.score - 15);

    if (loc.name === 'tab' && loc.cards.length && !loc.cards[loc.cards.length - 1].up) {
      loc.cards[loc.cards.length - 1].up = true;
      S.score += 5;
      setTimeout(() => CG.sfx.play('flip'), 120);
    }
    S.moves++;
    CG.sfx.play('card');
    render();
    checkWin();
    return true;
  }

  /** Smart click: send card where it's most useful. */
  function autoMove(loc) {
    const moving = loc.cards.slice(loc.idx);
    const first = moving[0];
    if (moving.length === 1 && loc.name !== 'found') {
      for (let f = 0; f < 4; f++) if (canFound(first, f)) return doMove(loc, { name: 'found', i: f });
    }
    // prefer non-empty tableau targets, then empty ones (but don't shuffle a king between empty columns)
    const order = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => (S.tab[a].length ? 0 : 1) - (S.tab[b].length ? 0 : 1));
    for (const t of order) {
      if (!S.tab[t].length && loc.name === 'tab' && loc.idx === 0) continue;
      if (canTab(first, t)) return doMove(loc, { name: 'tab', i: t });
    }
    // nothing found — wiggle
    moving.forEach((c) => {
      const el = els[c.id];
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
    });
    CG.sfx.play('bad');
    return false;
  }

  function undo() {
    if (!history.length || won || autoRunning) return;
    const prev = JSON.parse(history.pop());
    S = prev;
    // keep element map in sync (ids are stable)
    S.moves++;
    CG.sfx.play('flip');
    render();
  }

  /* ---------- Hints ---------- */
  function findMoves() {
    const moves = [];
    const sources = [];
    if (S.waste.length) sources.push({ name: 'waste', i: 0, idx: S.waste.length - 1, cards: S.waste });
    S.tab.forEach((p, t) => p.forEach((c, idx) => c.up && sources.push({ name: 'tab', i: t, idx, cards: p })));
    for (const s of sources) {
      const card = s.cards[s.idx];
      if (s.idx === s.cards.length - 1)
        for (let f = 0; f < 4; f++) if (canFound(card, f)) moves.push({ s, t: { name: 'found', i: f }, w: 100 });
      for (let t = 0; t < 7; t++) {
        if (s.name === 'tab' && s.i === t) continue;
        if (!canTab(card, t)) continue;
        if (!S.tab[t].length && s.name === 'tab' && s.idx === 0) continue; // pointless
        let w = 10;
        if (s.name === 'tab' && s.idx > 0 && !s.cards[s.idx - 1].up) w = 60; // reveals a card
        if (s.name === 'waste') w = 30;
        if (s.name === 'tab' && s.idx > 0 && s.cards[s.idx - 1].up) w = 2; // just shuffling
        moves.push({ s, t: { name: 'tab', i: t }, w });
      }
    }
    return moves.sort((a, b) => b.w - a.w);
  }

  function hint() {
    if (won) return;
    const m = findMoves().filter((m) => m.w > 2)[0];
    clearHints();
    if (m) {
      m.s.cards.slice(m.s.idx).forEach((c) => els[c.id].classList.add('hint'));
      const dest = m.t.name === 'found' ? S.found[m.t.i] : S.tab[m.t.i];
      if (dest.length) els[dest[dest.length - 1].id].classList.add('hint');
      else (m.t.name === 'found' ? slotEls.found[m.t.i] : slotEls.tab[m.t.i]).classList.add('hint');
    } else if (S.stock.length || S.waste.length) {
      if (S.stock.length) els[S.stock[S.stock.length - 1].id].classList.add('hint');
      else slotEls.stock.classList.add('hint');
      CG.toast('Try drawing from the stock');
    } else CG.toast('No moves left — try Undo or a new game');
    setTimeout(clearHints, 1400);
  }
  function clearHints() {
    board.querySelectorAll('.hint').forEach((e) => e.classList.remove('hint'));
  }

  /* ---------- Pointer / drag ---------- */
  function onDown(e) {
    if (won || autoRunning || e.button > 0) return;
    const cardEl = e.target.closest('.card');
    if (!cardEl) return;
    const loc = locate(cardEl.dataset.id);
    if (!loc) return;
    if (loc.name === 'stock') {
      draw();
      return;
    }
    const pile = { name: loc.name, cards: loc.cards };
    if (!loc.cards[loc.idx].up || !isMovable(pile, loc.idx)) return;
    e.preventDefault();
    const moving = loc.cards.slice(loc.idx);
    drag = {
      loc,
      ids: moving.map((c) => c.id),
      sx: e.clientX,
      sy: e.clientY,
      moved: false,
      pid: e.pointerId,
    };
    board.setPointerCapture(e.pointerId);
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      startIfNeeded();
      drag.ids.forEach((id, k) => {
        const el = els[id];
        el.classList.add('drag');
        clearTimeout(el._zt);
        el.style.zIndex = 2000 + k;
      });
    }
    drag.dx = dx;
    drag.dy = dy;
    drag.ids.forEach((id) => {
      const el = els[id];
      el.style.transform = `translate(${el._x + dx}px, ${el._y + dy}px)`;
    });
  }

  function onUp(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag;
    drag = null;
    try { board.releasePointerCapture(e.pointerId); } catch (_) {}
    d.ids.forEach((id) => els[id].classList.remove('drag'));
    if (!d.moved) {
      autoMove(d.loc);
      return;
    }
    const head = els[d.ids[0]];
    const rx = head._x + d.dx;
    const ry = head._y + d.dy;
    const rect = { x: rx, y: ry, w: L.cw, h: L.ch };
    const targets = [];
    for (let f = 0; f < 4; f++) targets.push({ name: 'found', i: f, r: { x: L.x(3 + f), y: L.topY, w: L.cw, h: L.ch } });
    for (let t = 0; t < 7; t++) {
      const p = S.tab[t];
      const lastY = p.length ? els[p[p.length - 1].id]._y : L.tabY;
      targets.push({ name: 'tab', i: t, r: { x: L.x(t), y: L.tabY, w: L.cw, h: lastY - L.tabY + L.ch } });
    }
    const overlap = (a, b) =>
      Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
      Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const ranked = targets.map((t) => ({ t, o: overlap(rect, t.r) })).filter((x) => x.o > 0).sort((a, b) => b.o - a.o);
    for (const { t } of ranked) {
      if (doMove(d.loc, t)) return;
    }
    // snap back
    d.ids.forEach((id) => (els[id]._t = null));
    render();
  }

  /* ---------- Auto finish & win ---------- */
  function canAutoFinish() {
    return S && !S.stock.length && !S.waste.length && S.tab.every((p) => p.every((c) => c.up)) && S.tab.some((p) => p.length);
  }

  async function autoFinish() {
    if (autoRunning) return;
    autoRunning = true;
    snapshot();
    while (!won) {
      let best = null;
      S.tab.forEach((p, t) => {
        if (!p.length) return;
        const c = p[p.length - 1];
        for (let f = 0; f < 4; f++)
          if (canFound(c, f) && (!best || c.rank < best.c.rank)) best = { c, t, f };
      });
      if (!best) break;
      const loc = { name: 'tab', i: best.t, idx: S.tab[best.t].length - 1, cards: S.tab[best.t] };
      doMove(loc, { name: 'found', i: best.f }, false);
      await CG.sleep(75);
    }
    autoRunning = false;
  }

  function checkWin() {
    if (S.found.every((p) => p.length === 13) && !won) {
      won = true;
      stopTimer();
      const bonus = seconds > 30 ? Math.round(700000 / seconds) : 0;
      S.score += bonus;
      updateStats();
      const best = CG.store.get('sol.best', null);
      const isBest = !best || seconds < best.time;
      if (isBest) CG.store.set('sol.best', { time: seconds, moves: S.moves, score: S.score });
      CG.store.set('sol.wins', CG.store.get('sol.wins', 0) + 1);
      CG.sfx.play('big');
      root.querySelector('[data-a=auto]').hidden = true;
      setTimeout(() => cascade(() => showWin(isBest, bonus)), 300);
    }
  }

  function showWin(isBest, bonus) {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="modal">
      <h2>You Won!</h2>
      <div class="sub">${vegas ? `💰 Vegas payout ${CG.fmt(vegasCredited)} chips (+${CG.fmt(vegasCredited - VEGAS_COST)})<br>` : ''}${isBest ? '🏆 New best time!' : 'Beautifully played.'}${bonus ? ` Time bonus +${CG.fmt(bonus)}` : ''}</div>
      <div class="grid3">
        <div><small>Time</small><b>${fmtTime(seconds)}</b></div>
        <div><small>Moves</small><b>${S.moves}</b></div>
        <div><small>Score</small><b>${CG.fmt(S.score)}</b></div>
      </div>
      <div class="row"><button class="btn gold big">Deal Again</button></div>
    </div>`;
    ov.querySelector('button').onclick = newGame;
    root.querySelector('.sol-wrap').style.position = 'relative';
    root.querySelector('.sol-wrap').appendChild(ov);
    CG.confetti();
  }

  /** The classic bouncing-cards celebration, drawn on a canvas. */
  function cascade(done) {
    const cv = document.createElement('canvas');
    cv.className = 'cascade';
    const dpr = window.devicePixelRatio || 1;
    cv.width = L.W * dpr;
    cv.height = L.H * dpr;
    board.appendChild(cv);
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    const queue = [];
    for (let r = 13; r >= 1; r--) for (let f = 0; f < 4; f++) queue.push({ c: S.found[f][r - 1], f });
    let active = null;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cv.style.transition = 'opacity .6s';
      cv.style.opacity = '0';
      setTimeout(() => cv.remove(), 650);
      done();
    };
    cv.addEventListener('pointerdown', finish);
    function launch() {
      const q = queue.shift();
      if (!q) return null;
      els[q.c.id].style.visibility = 'hidden';
      return {
        c: q.c,
        x: L.x(3 + q.f),
        y: L.topY,
        vx: (Math.random() * 4 + 2.5) * (Math.random() < 0.5 ? -1 : 1),
        vy: -Math.random() * 6,
      };
    }
    function drawCard(c, x, y) {
      const w = L.cw, h = L.ch, r = w * 0.08;
      ctx.fillStyle = '#fbf7ee';
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = CG.isRed(c) ? '#c8102e' : '#15171c';
      ctx.font = `700 ${w * 0.22}px Georgia`;
      ctx.textBaseline = 'top';
      ctx.fillText(CG.rankLabel(c.rank), x + w * 0.07, y + w * 0.06);
      ctx.font = `${w * 0.2}px Georgia`;
      ctx.fillText(CG.SUITS[c.suit].sym, x + w * 0.07, y + w * 0.3);
      ctx.font = `${w * 0.5}px Georgia`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(CG.SUITS[c.suit].sym, x + w / 2, y + h / 2);
      ctx.textAlign = 'left';
    }
    function frame() {
      if (finished) return;
      if (!active) {
        active = launch();
        if (!active) return finish();
      }
      // several physics steps per frame for a dense trail
      for (let s = 0; s < 2 && active; s++) {
        active.vy += 0.55;
        active.x += active.vx;
        active.y += active.vy;
        if (active.y + L.ch > L.H) {
          active.y = L.H - L.ch;
          active.vy *= -0.78;
        }
        drawCard(active.c, active.x, active.y);
        if (active.x < -L.cw || active.x > L.W) active = null;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Timer & stats ---------- */
  function startTimer() {
    stopTimer();
    timerId = setInterval(() => {
      seconds++;
      updateStats();
    }, 1000);
  }
  function stopTimer() {
    clearInterval(timerId);
    timerId = null;
  }
  const fmtTime = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function updateStats() {
    if (!root || !S) return;
    root.querySelector('[data-k=time]').textContent = fmtTime(seconds);
    root.querySelector('[data-k=moves]').textContent = S.moves;
    if (vegas) {
      const net = vegasCredited - VEGAS_COST;
      root.querySelector('[data-k=scorelbl]').textContent = 'Vegas';
      const el = root.querySelector('[data-k=score]');
      el.textContent = (net >= 0 ? '+' : '−') + CG.fmt(Math.abs(net));
      el.style.color = net >= 0 ? 'var(--good)' : 'var(--bad)';
    } else {
      root.querySelector('[data-k=scorelbl]').textContent = 'Score';
      root.querySelector('[data-k=score]').style.color = '';
      root.querySelector('[data-k=score]').textContent = CG.fmt(S.score);
    }
  }

  /** In Vegas mode the foundations are worth chips — pay (or claw back) the difference. */
  function settleVegas() {
    if (!vegas || !S) return;
    const target = S.found.reduce((a, p) => a + p.length, 0) * VEGAS_PER_CARD;
    const diff = target - vegasCredited;
    if (!diff) return;
    vegasCredited = target;
    if (diff > 0) CG.win('solitaire', diff, 0, { quiet: true });
    else CG.bank.add(diff);
  }

  function onKey(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
    } else if (e.key === 'n' || e.key === 'N') newGame();
    else if (e.key === 'h' || e.key === 'H') hint();
    else if (e.key === ' ') {
      e.preventDefault();
      draw();
    }
  }

  CG.games = CG.games || {};
  CG.games.solitaire = {
    title: 'Solitaire',
    init,
    enter,
    leave,
    onKey,
    stat() {
      const b = CG.store.get('sol.best', null);
      const w = CG.store.get('sol.wins', 0);
      if (vegas) return `Vegas mode · <b>5 chips</b> per card`;
      return b ? `Best <b>${fmtTime(b.time)}</b> · Wins <b>${w}</b>` : `Klondike · <b>Draw 1 or 3</b>`;
    },
    // used by automated tests
    _test: { state: () => S, render: () => render() },
  };
})();
