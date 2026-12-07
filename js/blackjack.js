/* Blackjack — 6-deck shoe, S17, 3:2, double, split */
(function () {
  'use strict';
  const CG = window.CG;
  const DECKS = 6;
  const MIN_BET = 5;

  let root, $, shoe = [], phase = 'bet', busy = false;
  let bet = 0, lastBet = CG.store.get('bj.last', 25);
  let hands = [], active = 0, dealer = [];
  let stats = CG.store.get('bj.stats', { played: 0, won: 0, bj: 0 });

  function init(section) {
    root = section;
    section.innerHTML = `
      <div class="bj-wrap">
        <div class="bj-table felt">
          <div class="shoe"><div class="card down black"><div class="inner"><div class="front"></div><div class="back"></div></div></div><span data-k="shoe"></span></div>
          <div class="hand-area dealer">
            <div class="hand-label">Dealer <span class="total" data-k="dtotal"></span></div>
            <div class="hand" data-k="dhand"></div>
          </div>
          <div class="bj-mid">
            <div class="bj-rules"><b>BLACKJACK PAYS 3 TO 2</b>Dealer stands on all 17s · Insurance not offered</div>
            <div class="bj-msg" data-k="msg"></div>
          </div>
          <div class="player-hands" data-k="phands"></div>
          <div class="bet-spot" data-k="betspot">
            <div class="bet-circle"><div class="stack" data-k="betstack"></div></div>
            <div class="bet-amt" data-k="betamt"></div>
          </div>
        </div>
        <div class="controls" data-k="betctl">
          <div class="chips">${[5, 25, 100, 500].map((v) => `<button class="chip v${v}" data-chip="${v}" aria-label="Add ${v}"><span>${v}</span></button>`).join('')}</div>
          <span class="sep"></span>
          <button class="btn ghost" data-a="clear">Clear</button>
          <button class="btn" data-a="rebet">Rebet <span data-k="lastbet"></span></button>
          <button class="btn gold big" data-a="deal">Deal <kbd>␣</kbd></button>
          <button class="btn green big" data-a="rebuy" hidden>Rebuy 1,000 chips</button>
        </div>
        <div class="controls" data-k="playctl" hidden>
          <button class="btn big green" data-a="hit">Hit <kbd>H</kbd></button>
          <button class="btn big red" data-a="stand">Stand <kbd>S</kbd></button>
          <button class="btn big gold" data-a="double">Double <kbd>D</kbd></button>
          <button class="btn big" data-a="split">Split <kbd>P</kbd></button>
        </div>
      </div>`;
    $ = (k) => section.querySelector(`[data-k=${k}]`);
    section.querySelectorAll('[data-chip]').forEach((b) => (b.onclick = () => addChip(+b.dataset.chip, b)));
    const on = (a, f) => (section.querySelector(`[data-a=${a}]`).onclick = f);
    on('clear', clearBet);
    on('rebet', rebet);
    on('deal', deal);
    on('rebuy', () => {
      CG.bank.rebuy();
      CG.sfx.play('chip');
      syncControls();
    });
    on('hit', hit);
    on('stand', stand);
    on('double', double);
    on('split', split);
    newShoe();
    renderBet();
  }

  function enter() {
    syncControls();
  }
  function leave() {}

  /* ---------- Shoe ---------- */
  function newShoe() {
    shoe = CG.shuffle(CG.newDeck(DECKS));
    CG.toast('Fresh shoe — 6 decks shuffled');
    updateShoe();
  }
  function updateShoe() {
    $('shoe').textContent = `${shoe.length} cards`;
  }
  function take() {
    if (!shoe.length) newShoe();
    const c = shoe.pop();
    updateShoe();
    return c;
  }

  /* ---------- Hand math ---------- */
  function value(cards) {
    let t = 0, aces = 0;
    for (const c of cards) {
      if (c.hidden) continue;
      if (c.rank === 1) { aces++; t += 11; }
      else t += Math.min(10, c.rank);
    }
    while (t > 21 && aces) { t -= 10; aces--; }
    return { total: t, soft: aces > 0 };
  }
  const isBJ = (cards) => cards.length === 2 && value(cards).total === 21;
  const cardVal = (c) => Math.min(10, c.rank);

  /* ---------- Betting ---------- */
  function addChip(v, btn) {
    if (phase !== 'bet' || busy) return;
    if (phase === 'bet' && hands.length) clearTable();
    if (bet + v > CG.bank.get()) {
      CG.toast('Not enough chips');
      CG.sfx.play('bad');
      return;
    }
    bet += v;
    CG.sfx.play('chip');
    renderBet();
    const top = $('betstack').lastElementChild;
    if (top && btn) CG.flyFrom(top, btn, { rotate: 0, scale: 1, duration: 320 });
    syncControls();
  }
  function clearBet() {
    if (phase !== 'bet') return;
    bet = 0;
    renderBet();
    syncControls();
  }
  function rebet() {
    if (phase !== 'bet') return;
    if (hands.length) clearTable();
    bet = Math.min(lastBet, CG.bank.get());
    CG.sfx.play('chip');
    renderBet();
    syncControls();
  }
  function renderBet() {
    CG.renderStack($('betstack'), bet);
    $('betamt').textContent = bet ? CG.fmt(bet) : 'Place your bet';
  }

  function syncControls() {
    const betting = phase === 'bet';
    $('betctl').hidden = !betting;
    $('playctl').hidden = betting;
    $('lastbet').textContent = CG.fmt(lastBet);
    const broke = CG.bank.get() < MIN_BET && bet === 0;
    root.querySelector('[data-a=rebuy]').hidden = !broke;
    root.querySelector('[data-a=deal]').hidden = broke;
    root.querySelector('[data-a=deal]').disabled = bet < MIN_BET || busy;
    root.querySelector('[data-a=rebet]').disabled = busy || lastBet > CG.bank.get() || lastBet < MIN_BET;
    root.querySelectorAll('[data-chip]').forEach((b) => (b.disabled = busy || bet + +b.dataset.chip > CG.bank.get()));
    $('betspot').style.visibility = betting || hands.length === 0 ? 'visible' : 'hidden';
    if (!betting) {
      const h = hands[active];
      const canAct = !busy && h && !h.done;
      root.querySelector('[data-a=hit]').disabled = !canAct;
      root.querySelector('[data-a=stand]').disabled = !canAct;
      root.querySelector('[data-a=double]').disabled = !canAct || h.cards.length !== 2 || CG.bank.get() < h.bet;
      root.querySelector('[data-a=split]').disabled =
        !canAct || h.cards.length !== 2 || cardVal(h.cards[0]) !== cardVal(h.cards[1]) || CG.bank.get() < h.bet || hands.length >= 4;
    }
  }

  /* ---------- Table rendering ---------- */
  function clearTable() {
    hands = [];
    dealer = [];
    $('dhand').innerHTML = '';
    $('phands').innerHTML = '';
    $('dtotal').textContent = '';
    $('dtotal').className = 'total';
    showMsg('');
  }

  function makeHandEl(h) {
    const el = document.createElement('div');
    el.className = 'phand';
    el.innerHTML = `<div class="hand"></div><div class="hand-label"><span class="total"></span><span class="bet-tag"></span></div>`;
    h.el = el;
    h.cardsEl = el.querySelector('.hand');
    $('phands').appendChild(el);
    renderHandInfo(h);
    return el;
  }

  function renderHandInfo(h) {
    const v = value(h.cards);
    const t = h.el.querySelector('.total');
    t.textContent = h.cards.length ? (v.soft && v.total < 21 && !h.done ? `${v.total - 10}/${v.total}` : v.total) : '';
    t.className = 'total' + (v.total > 21 ? ' bust' : isBJ(h.cards) && !h.split ? ' bj' : '');
    h.el.querySelector('.bet-tag').textContent = `Bet ${CG.fmt(h.bet)}${h.doubled ? ' ×2' : ''}`;
  }

  function renderDealerTotal() {
    const v = value(dealer);
    const t = $('dtotal');
    t.textContent = dealer.length ? v.total : '';
    t.className = 'total' + (v.total > 21 ? ' bust' : isBJ(dealer) && !dealer.some((c) => c.hidden) ? ' bj' : '');
  }

  function highlight() {
    hands.forEach((h, i) => {
      h.el.classList.toggle('active', phase === 'play' && i === active && hands.length > 1);
      h.el.classList.toggle('waiting', phase === 'play' && i !== active && hands.length > 1);
    });
  }

  async function dealTo(target, container, hidden = false) {
    const c = take();
    c.hidden = hidden;
    target.push(c);
    const el = CG.cardEl(c, false);
    c.el = el;
    container.appendChild(el);
    CG.sfx.play('card');
    await CG.flyFrom(el, root.querySelector('.shoe .card'), { duration: 360 });
    if (!hidden) {
      el.classList.remove('down');
      CG.sfx.play('flip');
    }
    await CG.sleep(120);
    return c;
  }

  let msgT;
  function showMsg(text, ms = 0) {
    const m = $('msg');
    m.textContent = text;
    m.classList.toggle('show', !!text);
    clearTimeout(msgT);
    if (ms) msgT = setTimeout(() => m.classList.remove('show'), ms);
  }

  /* ---------- Round flow ---------- */
  async function deal() {
    if (phase !== 'bet' || busy || bet < MIN_BET || bet > CG.bank.get()) return;
    busy = true;
    clearTable();
    if (shoe.length < DECKS * 52 * 0.25) newShoe();
    lastBet = bet;
    CG.store.set('bj.last', lastBet);
    if (!CG.wager('blackjack', bet)) return (busy = false);
    phase = 'play';
    hands = [{ cards: [], bet, done: false }];
    active = 0;
    makeHandEl(hands[0]);
    bet = 0;
    renderBet();
    syncControls();
    const h = hands[0];
    await dealTo(h.cards, h.cardsEl);
    renderHandInfo(h);
    await dealTo(dealer, $('dhand'));
    renderDealerTotal();
    await dealTo(h.cards, h.cardsEl);
    renderHandInfo(h);
    await dealTo(dealer, $('dhand'), true);

    // dealer peeks with an Ace or ten showing
    const up = dealer[0];
    const dealerBJ = (up.rank === 1 || cardVal(up) === 10) && value(dealer.map((c) => ({ ...c, hidden: false }))).total === 21;
    if (dealerBJ || isBJ(h.cards)) {
      if (dealerBJ) {
        showMsg('Dealer checks…');
        await CG.sleep(500);
      }
      busy = false;
      return finishRound();
    }
    busy = false;
    highlight();
    syncControls();
  }

  async function hit() {
    const h = hands[active];
    if (phase !== 'play' || busy || !h || h.done) return;
    busy = true;
    syncControls();
    await dealTo(h.cards, h.cardsEl);
    const v = value(h.cards);
    if (v.total >= 21) {
      h.done = true;
      if (v.total > 21) {
        CG.sfx.play('bad');
        showMsg('Bust!', 900);
      }
    }
    renderHandInfo(h);
    busy = false;
    if (h.done) return next();
    syncControls();
  }

  function stand() {
    const h = hands[active];
    if (phase !== 'play' || busy || !h || h.done) return;
    h.done = true;
    renderHandInfo(h);
    CG.sfx.play('click');
    next();
  }

  async function double() {
    const h = hands[active];
    if (phase !== 'play' || busy || !h || h.done || h.cards.length !== 2 || CG.bank.get() < h.bet) return;
    busy = true;
    CG.wager('blackjack', h.bet);
    h.bet *= 2;
    h.doubled = true;
    CG.sfx.play('chip');
    syncControls();
    await dealTo(h.cards, h.cardsEl);
    h.cards[2].el.style.transform = 'rotate(90deg) translateX(-10%)';
    h.done = true;
    renderHandInfo(h);
    if (value(h.cards).total > 21) CG.sfx.play('bad');
    busy = false;
    next();
  }

  async function split() {
    const h = hands[active];
    if (phase !== 'play' || busy || !h || h.cards.length !== 2) return;
    if (cardVal(h.cards[0]) !== cardVal(h.cards[1]) || CG.bank.get() < h.bet || hands.length >= 4) return;
    busy = true;
    CG.wager('blackjack', h.bet);
    CG.sfx.play('chip');
    const moved = h.cards.pop();
    const nh = { cards: [moved], bet: h.bet, done: false, split: true };
    h.split = true;
    hands.splice(active + 1, 0, nh);
    const el = makeHandEl(nh);
    $('phands').insertBefore(el, h.el.nextSibling);
    nh.cardsEl.appendChild(moved.el);
    CG.flyFrom(moved.el, h.cardsEl.lastElementChild || h.cardsEl, { rotate: 0, scale: 1 });
    renderHandInfo(h);
    renderHandInfo(nh);
    highlight();
    const aces = h.cards[0].rank === 1;
    await dealTo(h.cards, h.cardsEl);
    renderHandInfo(h);
    await dealTo(nh.cards, nh.cardsEl);
    renderHandInfo(nh);
    if (aces) {
      h.done = nh.done = true;
      renderHandInfo(h);
      renderHandInfo(nh);
      busy = false;
      return next();
    }
    if (value(h.cards).total === 21) h.done = true;
    if (value(nh.cards).total === 21) nh.done = true;
    busy = false;
    if (h.done) return next();
    syncControls();
  }

  function next() {
    while (active < hands.length && hands[active].done) active++;
    if (active >= hands.length) {
      active = hands.length - 1;
      return finishRound();
    }
    highlight();
    syncControls();
  }

  async function finishRound() {
    busy = true;
    phase = 'dealer';
    highlight();
    syncControls();
    // reveal hole card
    const hole = dealer.find((c) => c.hidden);
    if (hole) {
      hole.hidden = false;
      hole.el.classList.remove('down');
      CG.sfx.play('flip');
      renderDealerTotal();
      await CG.sleep(550);
    }
    const allBust = hands.every((h) => value(h.cards).total > 21);
    const onlyNaturals = hands.length === 1 && isBJ(hands[0].cards);
    if (!allBust && !onlyNaturals && !isBJ(dealer)) {
      while (value(dealer).total < 17) {
        await dealTo(dealer, $('dhand'));
        renderDealerTotal();
        await CG.sleep(250);
      }
    }
    renderDealerTotal();
    settle();
  }

  function settle() {
    const d = value(dealer).total;
    const dBJ = isBJ(dealer);
    let net = 0, paidTotal = 0, anyWin = false, naturals = 0;
    hands.forEach((h) => {
      const v = value(h.cards).total;
      const natural = isBJ(h.cards) && !h.split;
      let kind, pay = 0;
      if (v > 21) kind = 'lose';
      else if (natural && !dBJ) { kind = 'bj'; pay = h.bet * 2.5; naturals++; }
      else if (dBJ && !natural) kind = 'lose';
      else if (natural && dBJ) { kind = 'push'; pay = h.bet; }
      else if (d > 21 || v > d) { kind = 'win'; pay = h.bet * 2; }
      else if (v === d) { kind = 'push'; pay = h.bet; }
      else kind = 'lose';
      paidTotal += pay;
      net += pay - h.bet;
      if (kind === 'win' || kind === 'bj') anyWin = true;
      const b = document.createElement('div');
      b.className = 'result-badge ' + kind;
      b.textContent = { win: `WIN +${CG.fmt(pay - h.bet)}`, bj: `BLACKJACK +${CG.fmt(pay - h.bet)}`, lose: v > 21 ? 'BUST' : 'LOSE', push: 'PUSH' }[kind];
      h.el.appendChild(b);
      stats.played++;
      if (kind === 'win' || kind === 'bj') stats.won++;
      if (kind === 'bj') stats.bj++;
    });
    CG.store.set('bj.stats', stats);
    if (paidTotal) CG.win('blackjack', paidTotal, hands.reduce((a, h) => a + h.bet, 0));
    if (naturals) {
      CG.sfx.play('big');
      CG.confetti(120);
    } else if (anyWin && net > 0) CG.sfx.play('win');
    else if (net < 0) CG.sfx.play('lose');
    showMsg(d > 21 ? 'Dealer busts!' : net > 0 ? `You win ${CG.fmt(net)}!` : net < 0 ? 'Dealer wins' : 'Push', 1800);
    phase = 'bet';
    busy = false;
    bet = Math.min(lastBet, CG.bank.get());
    if (bet < MIN_BET) bet = 0;
    renderBet();
    syncControls();
  }

  function onKey(e) {
    const k = e.key.toLowerCase();
    if (phase === 'bet' && (k === ' ' || k === 'enter')) {
      e.preventDefault();
      deal();
    } else if (phase === 'play') {
      if (k === 'h') hit();
      else if (k === 's') stand();
      else if (k === 'd') double();
      else if (k === 'p') split();
    }
  }

  CG.games = CG.games || {};
  CG.games.blackjack = {
    title: 'Blackjack',
    init,
    enter,
    leave,
    onKey,
    stat() {
      return stats.played ? `Won <b>${stats.won}</b> of <b>${stats.played}</b> hands` : `Pays <b>3:2</b> · Split & Double`;
    },
  };
})();
