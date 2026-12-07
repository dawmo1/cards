/* Texas Hold'em — you vs three AI players */
(function () {
  'use strict';
  const CG = window.CG;
  const SB = 10, BB = 20, BOT_BUYIN = 1000;

  /* ---------- Hand evaluation ---------- */
  const HAND_NAMES = ['High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'];
  const RN = { 14: 'Aces', 13: 'Kings', 12: 'Queens', 11: 'Jacks', 10: 'Tens', 9: 'Nines', 8: 'Eights', 7: 'Sevens', 6: 'Sixes', 5: 'Fives', 4: 'Fours', 3: 'Threes', 2: 'Twos' };
  const RN1 = { 14: 'Ace', 13: 'King', 12: 'Queen', 11: 'Jack', 10: 'Ten', 9: 'Nine', 8: 'Eight', 7: 'Seven', 6: 'Six', 5: 'Five', 4: 'Four', 3: 'Three', 2: 'Two' };
  const SUIT_IX = { s: 0, h: 1, d: 2, c: 3 };
  // compact card: r (2..14) * 4 + suit
  const enc = (c) => (c.rank === 1 ? 14 : c.rank) * 4 + SUIT_IX[c.suit];

  function eval5(a, b, c, d, e) {
    const rs = [a >> 2, b >> 2, c >> 2, d >> 2, e >> 2].sort((x, y) => y - x);
    const flush = (a & 3) === (b & 3) && (a & 3) === (c & 3) && (a & 3) === (d & 3) && (a & 3) === (e & 3);
    let straightHigh = 0;
    if (rs[0] !== rs[1] && rs[1] !== rs[2] && rs[2] !== rs[3] && rs[3] !== rs[4]) {
      if (rs[0] - rs[4] === 4) straightHigh = rs[0];
      else if (rs[0] === 14 && rs[1] === 5) straightHigh = 5; // wheel
    }
    const cnt = {};
    for (const r of rs) cnt[r] = (cnt[r] || 0) + 1;
    const groups = Object.keys(cnt).map(Number).sort((x, y) => cnt[y] - cnt[x] || y - x);
    const shape = groups.map((g) => cnt[g]);
    let cat, ks;
    if (straightHigh && flush) { cat = 8; ks = [straightHigh]; }
    else if (shape[0] === 4) { cat = 7; ks = groups; }
    else if (shape[0] === 3 && shape[1] === 2) { cat = 6; ks = groups; }
    else if (flush) { cat = 5; ks = rs; }
    else if (straightHigh) { cat = 4; ks = [straightHigh]; }
    else if (shape[0] === 3) { cat = 3; ks = groups; }
    else if (shape[0] === 2 && shape[1] === 2) { cat = 2; ks = groups; }
    else if (shape[0] === 2) { cat = 1; ks = groups; }
    else { cat = 0; ks = rs; }
    let score = cat;
    for (let i = 0; i < 5; i++) score = score * 15 + (ks[i] || 0);
    return score;
  }

  const COMBOS = [];
  for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) COMBOS.push([a, b]); // indices to EXCLUDE

  /** Best 5 of up to 7 encoded cards → {score, keep:[indices]} */
  function best(cards) {
    if (cards.length === 5) return { score: eval5(...cards), keep: [0, 1, 2, 3, 4] };
    let bestScore = -1, keep = null;
    const n = cards.length;
    if (n === 6) {
      for (let x = 0; x < 6; x++) {
        const h = cards.filter((_, i) => i !== x);
        const s = eval5(...h);
        if (s > bestScore) { bestScore = s; keep = [0, 1, 2, 3, 4, 5].filter((i) => i !== x); }
      }
      return { score: bestScore, keep };
    }
    for (const [x, y] of COMBOS) {
      const h = [];
      for (let i = 0; i < 7; i++) if (i !== x && i !== y) h.push(cards[i]);
      const s = eval5(h[0], h[1], h[2], h[3], h[4]);
      if (s > bestScore) { bestScore = s; keep = [0, 1, 2, 3, 4, 5, 6].filter((i) => i !== x && i !== y); }
    }
    return { score: bestScore, keep };
  }

  function describe(score) {
    const ks = [];
    let s = score;
    for (let i = 0; i < 5; i++) { ks.unshift(s % 15); s = Math.floor(s / 15); }
    const cat = s;
    switch (cat) {
      case 8: return ks[0] === 14 ? 'Royal Flush' : `Straight Flush, ${RN1[ks[0]]} high`;
      case 7: return `Four ${RN[ks[0]]}`;
      case 6: return `Full House, ${RN[ks[0]]} over ${RN[ks[1]]}`;
      case 5: return `Flush, ${RN1[ks[0]]} high`;
      case 4: return `Straight, ${RN1[ks[0]]} high`;
      case 3: return `Three ${RN[ks[0]]}`;
      case 2: return `Two Pair, ${RN[ks[0]]} & ${RN[ks[1]]}`;
      case 1: return `Pair of ${RN[ks[0]]}`;
      default: return `${RN1[ks[0]]} High`;
    }
  }

  CG.handEval = { eval5, best, describe, enc, HAND_NAMES };

  /** Monte-Carlo equity of `hole` vs `nOpp` random hands. */
  function equity(hole, boardCards, nOpp, iters = 260) {
    const used = new Set([...hole, ...boardCards]);
    const deck = [];
    for (let r = 2; r <= 14; r++) for (let s = 0; s < 4; s++) { const c = r * 4 + s; if (!used.has(c)) deck.push(c); }
    const need = 5 - boardCards.length;
    let total = 0;
    for (let it = 0; it < iters; it++) {
      const k = need + nOpp * 2;
      for (let i = 0; i < k; i++) {
        const j = i + Math.floor(Math.random() * (deck.length - i));
        const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
      }
      const brd = boardCards.concat(deck.slice(0, need));
      const me = best(hole.concat(brd)).score;
      let bestOpp = -1, ties = 0;
      for (let o = 0; o < nOpp; o++) {
        const oh = [deck[need + o * 2], deck[need + o * 2 + 1]];
        const s = best(oh.concat(brd)).score;
        if (s > bestOpp) { bestOpp = s; ties = 0; }
        if (s === me) ties++;
      }
      if (me > bestOpp) total += 1;
      else if (me === bestOpp) total += 1 / (ties + 1);
    }
    return total / iters;
  }

  /* ---------- Players ---------- */
  const BOTS = [
    { name: 'Lucky Lou', avatar: '🦊', agg: 0.6, loose: 0.55, bluff: 0.09 },
    { name: 'Stone Cold Sue', avatar: '🐺', agg: 0.35, loose: 0.2, bluff: 0.03 },
    { name: 'Bluffing Bo', avatar: '🐙', agg: 0.85, loose: 0.65, bluff: 0.2 },
  ];

  let root, $, tableEl, players = [], deck = [], board = [], button = 0;
  let currentBet = 0, minRaise = BB, raises = 0, running = false, humanResolve = null;
  let stats = CG.store.get('pk.stats', { hands: 0, won: 0, biggest: 0 });

  function init(section) {
    root = section;
    section.innerHTML = `
      <div class="pk-wrap">
        <div class="pk-stage">
          <div class="pk-table felt">
            <div class="pk-logo">♠ MIDNIGHT HOLD'EM ♥</div>
            <div class="pk-center">
              <div class="pot"><span class="chip v100"></span><span>Pot <span data-k="pot">0</span></span></div>
              <div class="board" data-k="board"></div>
            </div>
            <div class="pk-banner" data-k="banner"></div>
          </div>
        </div>
        <div class="controls" data-k="ctl">
          <span class="status-line" data-k="status">Blinds ${SB}/${BB} · No-limit</span>
          <button class="btn gold big" data-a="next">Deal Hand <kbd>␣</kbd></button>
          <button class="btn green big" data-a="rebuy" hidden>Rebuy 1,000 chips</button>
        </div>
        <div class="controls" data-k="act" hidden>
          <button class="btn big red" data-a="fold">Fold <kbd>F</kbd></button>
          <button class="btn big green" data-a="call">Check <kbd>C</kbd></button>
          <span class="sep"></span>
          <div class="raise-box">
            <div class="quick">
              <button data-q="min">Min</button><button data-q="half">½ Pot</button><button data-q="pot">Pot</button><button data-q="all">All-in</button>
            </div>
            <input type="range" data-k="slider" aria-label="Raise amount">
            <span class="amt" data-k="ramt"></span>
          </div>
          <button class="btn big gold" data-a="raise">Raise <kbd>R</kbd></button>
        </div>
      </div>`;
    $ = (k) => section.querySelector(`[data-k=${k}]`);
    tableEl = section.querySelector('.pk-table');

    players = [
      { name: 'You', avatar: '😎', human: true, stack: CG.bank.get() },
      ...BOTS.map((b) => ({ ...b, def: b, stack: BOT_BUYIN })),
    ];
    players.forEach((p, i) => {
      p.seat = i;
      const s = document.createElement('div');
      s.className = 'seat';
      s.dataset.pos = i;
      s.innerHTML = `<div class="cards"></div><div class="plate"><div class="avatar">${p.avatar}</div><div class="who"><b>${p.name}</b><span class="stk"></span></div></div>`;
      if (i === 0) s.insertBefore(s.querySelector('.plate'), s.firstChild);
      tableEl.appendChild(s);
      p.el = s;
      p.cardsEl = s.querySelector('.cards');
      const bet = document.createElement('div');
      bet.className = 'seat-bet';
      bet.dataset.pos = i;
      bet.innerHTML = `<div class="stack"></div><span class="amt"></span>`;
      tableEl.appendChild(bet);
      p.betEl = bet;
      p.cards = [];
      p.bet = 0;
      p.total = 0;
      p.folded = false;
      p.allIn = false;
    });
    button = CG.rand(4);
    renderBoardGhosts();

    const on = (a, f) => (section.querySelector(`[data-a=${a}]`).onclick = f);
    on('next', () => playHand());
    on('rebuy', () => {
      CG.bank.rebuy();
      players[0].stack = CG.bank.get();
      CG.sfx.play('chip');
      renderAll();
      syncIdle();
    });
    on('fold', () => humanAct({ type: 'fold' }));
    on('call', () => humanAct({ type: 'call' }));
    on('raise', () => humanAct({ type: 'raise', to: +$('slider').value }));
    $('slider').addEventListener('input', updateRaiseLabel);
    section.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => quick(b.dataset.q)));
    renderAll();
  }

  function enter() {
    if (!running) {
      players[0].stack = CG.bank.get();
      renderAll();
      syncIdle();
    }
  }
  function leave() {}

  /* ---------- Rendering ---------- */
  function renderBoardGhosts() {
    const b = $('board');
    b.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const g = document.createElement('div');
      g.className = 'slot-ghost';
      b.appendChild(g);
    }
  }

  function potTotal() {
    return players.reduce((a, p) => a + p.total, 0);
  }

  function renderAll() {
    players.forEach((p, i) => {
      p.el.querySelector('.stk').textContent = CG.fmt(p.stack);
      p.el.classList.toggle('folded', !!p.folded);
      let d = p.el.querySelector('.dealer-btn');
      if (i === button && !d) {
        d = document.createElement('div');
        d.className = 'dealer-btn';
        d.textContent = 'D';
        p.el.querySelector('.plate').appendChild(d);
      } else if (i !== button && d) d.remove();
      const stackEl = p.betEl.querySelector('.stack');
      if (p.bet > 0) {
        CG.renderStack(stackEl, p.bet);
        p.betEl.querySelector('.amt').textContent = CG.fmt(p.bet);
        p.betEl.style.visibility = 'visible';
      } else p.betEl.style.visibility = 'hidden';
    });
    $('pot').textContent = CG.fmt(potTotal());
  }

  function tag(p, text, cls) {
    p.el.querySelector('.action-tag')?.remove();
    if (!text) return;
    const t = document.createElement('div');
    t.className = 'action-tag ' + (cls || '');
    t.textContent = text;
    p.el.appendChild(t);
  }

  function banner(text) {
    $('banner').textContent = text;
  }

  function syncIdle() {
    const broke = players[0].stack < BB;
    $('ctl').hidden = false;
    $('act').hidden = true;
    root.querySelector('[data-a=rebuy]').hidden = !broke;
    root.querySelector('[data-a=next]').hidden = broke;
    root.querySelector('[data-a=next]').disabled = running;
    $('status').textContent = broke ? 'You’re out of chips.' : `Blinds ${SB}/${BB} · No-limit · Hands won ${stats.won}/${stats.hands}`;
  }

  /* ---------- Game flow ---------- */
  const nextIdx = (i) => (i + 1) % players.length;
  const live = () => players.filter((p) => !p.folded);
  const canAct = () => players.filter((p) => !p.folded && !p.allIn);
  function put(p, amt) {
    amt = Math.min(amt, p.stack);
    p.stack -= amt;
    p.bet += amt;
    p.total += amt;
    if (p.stack === 0) p.allIn = true;
    if (p.human) {
      // move chips out of the shared wallet as they go into the pot
      CG.bank.add(-amt);
      CG.trackWager('poker', amt);
    }
    CG.sfx.play('chip');
  }

  async function dealCard(p, faceUp) {
    const c = deck.pop();
    p.cards.push(c);
    const el = CG.cardEl(c, false);
    c.el = el;
    p.cardsEl.appendChild(el);
    CG.sfx.play('card');
    await CG.flyFrom(el, $('board'), { duration: 300 });
    if (faceUp) el.classList.remove('down');
  }

  async function dealBoard(n) {
    const b = $('board');
    for (let i = 0; i < n; i++) {
      const c = deck.pop();
      board.push(c);
      const el = CG.cardEl(c, false);
      c.el = el;
      const ghost = b.querySelector('.slot-ghost');
      b.replaceChild(el, ghost);
      CG.sfx.play('card');
      await CG.flyFrom(el, players[button].el, { duration: 320 });
      el.classList.remove('down');
      CG.sfx.play('flip');
      await CG.sleep(160);
    }
  }

  async function collectBets() {
    if (!players.some((p) => p.bet > 0)) return;
    await CG.sleep(250);
    players.forEach((p) => {
      p.bet = 0;
    });
    CG.sfx.play('chip');
    renderAll();
  }

  async function playHand() {
    if (running) return;
    if (players[0].stack < BB) return syncIdle();
    running = true;
    players[0].stack = CG.bank.get();
    $('ctl').hidden = true;
    banner('');
    // rebuy busted bots
    players.forEach((p) => {
      if (!p.human && p.stack < BB) {
        p.stack = BOT_BUYIN;
        CG.toast(`${p.name} rebuys for ${CG.fmt(BOT_BUYIN)}`);
      }
    });
    // reset
    deck = CG.shuffle(CG.newDeck());
    board = [];
    renderBoardGhosts();
    players.forEach((p) => {
      p.cards = [];
      p.cardsEl.innerHTML = '';
      p.bet = 0;
      p.total = 0;
      p.folded = false;
      p.allIn = false;
      p.el.classList.remove('winner', 'turn');
      p.el.querySelector('.hand-name')?.remove();
      tag(p, '');
    });
    button = nextIdx(button);
    const sb = nextIdx(button);
    const bb = nextIdx(sb);
    put(players[sb], SB);
    tag(players[sb], `SB ${SB}`, 'call');
    put(players[bb], BB);
    tag(players[bb], `BB ${BB}`, 'call');
    currentBet = BB;
    minRaise = BB;
    renderAll();
    for (let r = 0; r < 2; r++)
      for (let k = 1; k <= 4; k++) {
        const p = players[(button + k) % 4];
        await dealCard(p, p.human);
      }
    await CG.sleep(200);

    const streets = [
      { name: 'Preflop', n: 0 },
      { name: 'Flop', n: 3 },
      { name: 'Turn', n: 1 },
      { name: 'River', n: 1 },
    ];
    for (let s = 0; s < streets.length; s++) {
      if (s > 0) {
        await collectBets();
        players.forEach((p) => !p.folded && !p.allIn && tag(p, ''));
        await dealBoard(streets[s].n);
        currentBet = 0;
        minRaise = BB;
      }
      if (live().length < 2) break;
      if (canAct().length >= 2 || (canAct().length === 1 && canAct()[0].bet < currentBet)) {
        const start = s === 0 ? nextIdx(bb) : nextIdx(button);
        await bettingRound(start);
      }
      if (live().length < 2) break;
    }
    await collectBets();
    await showdown();
    running = false;
    syncIdle();
  }

  async function bettingRound(start) {
    players.forEach((p) => (p.acted = false));
    raises = 0;
    let i = start;
    let guard = 0;
    while (guard++ < 200) {
      if (live().length < 2) return;
      const actors = canAct();
      if (actors.every((p) => p.acted && p.bet === currentBet)) return;
      if (actors.length === 0) return;
      const p = players[i];
      if (!p.folded && !p.allIn && !(p.acted && p.bet === currentBet)) {
        if (actors.length === 1 && p.bet >= currentBet) return; // nobody left to bet against
        p.el.classList.add('turn');
        const a = p.human ? await askHuman(p) : await botDecide(p);
        p.el.classList.remove('turn');
        apply(p, a);
        renderAll();
      }
      i = nextIdx(i);
    }
  }

  function apply(p, a) {
    const toCall = currentBet - p.bet;
    if (a.type === 'fold') {
      if (toCall <= 0) a = { type: 'call' }; // never fold when you can check
      else {
        p.folded = true;
        p.acted = true;
        tag(p, 'Fold', 'fold');
        p.cards.forEach((c) => c.el.classList.add('dim'));
        CG.sfx.play('click');
        return;
      }
    }
    if (a.type === 'call') {
      if (toCall <= 0) {
        tag(p, 'Check', 'check');
        CG.sfx.play('click');
      } else {
        put(p, toCall);
        tag(p, p.allIn ? `All-in ${CG.fmt(p.bet)}` : `Call ${CG.fmt(p.bet)}`, p.allIn ? 'allin' : 'call');
      }
      p.acted = true;
      return;
    }
    if (a.type === 'raise') {
      const maxTo = p.bet + p.stack;
      let to = Math.min(Math.max(a.to, currentBet + minRaise), maxTo);
      if (to <= currentBet) return apply(p, { type: 'call' });
      const raiseBy = to - currentBet;
      put(p, to - p.bet);
      const wasBet = currentBet === 0;
      if (raiseBy >= minRaise) minRaise = raiseBy;
      currentBet = to;
      raises++;
      players.forEach((q) => q !== p && (q.acted = false));
      p.acted = true;
      tag(p, p.allIn ? `All-in ${CG.fmt(p.bet)}` : `${wasBet ? 'Bet' : 'Raise'} ${CG.fmt(to)}`, p.allIn ? 'allin' : 'raise');
    }
  }

  /* ---------- Human ---------- */
  function askHuman(p) {
    const toCall = currentBet - p.bet;
    $('act').hidden = false;
    $('ctl').hidden = true;
    const callBtn = root.querySelector('[data-a=call]');
    callBtn.innerHTML = toCall <= 0 ? 'Check <kbd>C</kbd>' : toCall >= p.stack ? `All-in ${CG.fmt(p.stack)} <kbd>C</kbd>` : `Call ${CG.fmt(toCall)} <kbd>C</kbd>`;
    root.querySelector('[data-a=fold]').disabled = toCall <= 0;
    const maxTo = p.bet + p.stack;
    const minTo = Math.min(maxTo, currentBet + minRaise);
    const canRaise = maxTo > currentBet && live().filter((q) => q !== p && !q.allIn).length > 0;
    const sl = $('slider');
    sl.min = minTo;
    sl.max = maxTo;
    sl.step = 5;
    sl.value = minTo;
    root.querySelector('.raise-box').style.visibility = canRaise ? 'visible' : 'hidden';
    root.querySelector('[data-a=raise]').hidden = !canRaise;
    updateRaiseLabel();
    return new Promise((res) => (humanResolve = res));
  }

  function updateRaiseLabel() {
    const sl = $('slider');
    const v = +sl.value;
    $('ramt').textContent = CG.fmt(v);
    const all = v >= +sl.max;
    root.querySelector('[data-a=raise]').innerHTML = (all ? 'All-in' : currentBet === 0 ? 'Bet' : 'Raise to') + ' <kbd>R</kbd>';
  }

  function quick(q) {
    const sl = $('slider');
    const pot = potTotal();
    const p = players[0];
    const toCall = currentBet - p.bet;
    let v;
    if (q === 'min') v = +sl.min;
    else if (q === 'all') v = +sl.max;
    else {
      const frac = q === 'half' ? 0.5 : 1;
      v = currentBet + Math.round(((pot + toCall) * frac) / 5) * 5;
    }
    sl.value = Math.max(+sl.min, Math.min(+sl.max, v));
    if (q === 'all') sl.value = sl.max;
    updateRaiseLabel();
    CG.sfx.play('click');
  }

  function humanAct(a) {
    if (!humanResolve) return;
    const r = humanResolve;
    humanResolve = null;
    $('act').hidden = true;
    r(a);
  }

  /* ---------- Bots ---------- */
  async function botDecide(p) {
    await CG.sleep(550 + Math.random() * 650);
    const toCall = currentBet - p.bet;
    const opps = live().filter((q) => q !== p).length;
    const eq = equity(p.cards.map(enc), board.map(enc), opps, board.length ? 260 : 200);
    const pot = potTotal();
    const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;
    const d = p.def;
    const fair = 1 / (opps + 1);
    const r = Math.random();
    const strength = (eq - fair) / (1 - fair); // 0 ≈ average, 1 = nuts
    const maxTo = p.bet + p.stack;

    const sizeTo = (mult) => {
      let amt = Math.round(((pot + toCall) * mult) / 5) * 5;
      return Math.min(maxTo, Math.max(currentBet + minRaise, currentBet + amt));
    };

    // monsters: raise, occasionally shove
    if (strength > 0.62 && raises < 4) {
      if (strength > 0.85 && r < 0.25 + d.agg * 0.2) return { type: 'raise', to: maxTo };
      if (r < 0.5 + d.agg * 0.45) return { type: 'raise', to: sizeTo(0.55 + Math.random() * 0.6) };
      return { type: 'call' };
    }
    // good hands: value bet / call
    if (strength > 0.3 - d.loose * 0.15) {
      if (toCall === 0 && r < d.agg * 0.6 && raises < 3) return { type: 'raise', to: sizeTo(0.4 + Math.random() * 0.35) };
      if (eq > potOdds - 0.02 || toCall <= BB) return { type: 'call' };
    }
    // bluffs
    if (raises < 2 && r < d.bluff && (toCall === 0 || toCall < pot * 0.35)) return { type: 'raise', to: sizeTo(0.5 + Math.random() * 0.4) };
    if (toCall === 0) return { type: 'call' };
    // marginal calls with pot odds
    if (eq > potOdds + 0.04 - d.loose * 0.08) return { type: 'call' };
    if (toCall <= BB && board.length === 0 && Math.random() < 0.35 + d.loose * 0.5) return { type: 'call' };
    return { type: 'fold' };
  }

  /* ---------- Showdown ---------- */
  async function showdown() {
    const contenders = live();
    let handScores = new Map();
    if (contenders.length > 1) {
      // reveal
      for (const p of contenders) {
        if (!p.human) {
          p.cards.forEach((c) => c.el.classList.remove('down'));
          CG.sfx.play('flip');
          await CG.sleep(250);
        }
        const all = [...p.cards, ...board];
        const res = best(all.map(enc));
        handScores.set(p, { score: res.score, cards: res.keep.map((i) => all[i]) });
        const hn = document.createElement('div');
        hn.className = 'hand-name';
        hn.textContent = describe(res.score);
        p.el.querySelector('.hand-name')?.remove();
        p.el.appendChild(hn);
      }
      await CG.sleep(400);
    }

    // build pots (handles side pots and uncalled bets)
    const levels = [...new Set(contenders.map((p) => p.total))].sort((a, b) => a - b);
    const winnings = new Map();
    let prev = 0;
    const pots = [];
    for (const L of levels) {
      let amt = 0;
      for (const p of players) amt += Math.max(0, Math.min(p.total, L) - prev);
      const elig = contenders.filter((p) => p.total >= L);
      if (amt > 0) pots.push({ amt, elig });
      prev = L;
    }
    // anything above the top live level (folded overbets) goes to last pot
    const leftover = players.reduce((a, p) => a + Math.max(0, p.total - prev), 0);
    if (leftover && pots.length) pots[pots.length - 1].amt += leftover;

    const winCards = new Set();
    for (const pot of pots) {
      let winners;
      if (pot.elig.length === 1) winners = pot.elig;
      else {
        const top = Math.max(...pot.elig.map((p) => handScores.get(p).score));
        winners = pot.elig.filter((p) => handScores.get(p).score === top);
        winners.forEach((w) => handScores.get(w).cards.forEach((c) => winCards.add(c)));
      }
      const share = Math.floor(pot.amt / winners.length);
      let rem = pot.amt - share * winners.length;
      winners.forEach((w) => {
        const got = share + (rem-- > 0 ? 1 : 0);
        winnings.set(w, (winnings.get(w) || 0) + got);
      });
    }

    // highlight winning cards
    if (winCards.size) {
      [...board, ...contenders.flatMap((p) => p.cards)].forEach((c) => {
        c.el.classList.toggle('glow', winCards.has(c));
        c.el.classList.toggle('dim', !winCards.has(c));
      });
    }

    const contrib = new Map(players.map((p) => [p, p.total]));
    players.forEach((p) => (p.total = 0));
    const msgs = [];
    for (const [p, amt] of winnings) {
      p.stack += amt;
      p.el.classList.add('winner');
      const hs = handScores.get(p);
      tag(p, `+${CG.fmt(amt)}`, 'win');
      msgs.push(`${p.name === 'You' ? 'You win' : p.name + ' wins'} ${CG.fmt(amt)}${hs && contenders.length > 1 ? ' with ' + describe(hs.score) : ''}`);
      if (p.human) {
        CG.win('poker', amt, contrib.get(p));
        stats.won++;
        stats.biggest = Math.max(stats.biggest, amt);
        if (hs && Math.floor(hs.score / 15 ** 5) >= 6) {
          CG.confetti(140);
          CG.sfx.play('big');
        } else CG.sfx.play('win');
      }
    }
    if (!winnings.has(players[0]) && !players[0].folded) CG.sfx.play('lose');
    stats.hands++;
    CG.store.set('pk.stats', stats);
    banner(msgs.join(' · '));
    renderAll();
  }

  function onKey(e) {
    const k = e.key.toLowerCase();
    if (!running && (k === ' ' || k === 'enter')) {
      e.preventDefault();
      playHand();
    } else if (humanResolve) {
      if (k === 'f') humanAct({ type: 'fold' });
      else if (k === 'c' || k === ' ') {
        e.preventDefault();
        humanAct({ type: 'call' });
      } else if (k === 'r' && !root.querySelector('[data-a=raise]').hidden) humanAct({ type: 'raise', to: +$('slider').value });
    }
  }

  CG.games = CG.games || {};
  CG.games.poker = {
    title: "Texas Hold'em",
    init,
    enter,
    leave,
    onKey,
    stat() {
      return stats.hands ? `Won <b>${stats.won}</b> of <b>${stats.hands}</b> hands` : `vs <b>3 AI players</b> · No-limit`;
    },
    _test: { best, describe, enc, equity },
  };
})();
