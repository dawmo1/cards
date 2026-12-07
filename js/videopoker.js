/* Video Poker — Jacks or Better (9/6 full-pay) with Double-or-Nothing */
(function () {
  'use strict';
  const CG = window.CG;
  CG.games = CG.games || {};

  const PAYS = [
    ['Royal Flush', 250, 'royal'],
    ['Straight Flush', 50, 'sf'],
    ['Four of a Kind', 25, 'quads'],
    ['Full House', 9, 'fh'],
    ['Flush', 6, 'flush'],
    ['Straight', 4, 'straight'],
    ['Three of a Kind', 3, 'trips'],
    ['Two Pair', 2, 'twopair'],
    ['Jacks or Better', 1, 'jacks'],
  ];
  const DENOMS = [1, 5, 25, 100];

  function classify(cards) {
    const { eval5, enc } = CG.handEval;
    const s = eval5(...cards.map(enc));
    const cat = Math.floor(s / 15 ** 5);
    const top = Math.floor(s / 15 ** 4) % 15;
    if (cat === 8) return top === 14 ? 'royal' : 'sf';
    return { 7: 'quads', 6: 'fh', 5: 'flush', 4: 'straight', 3: 'trips', 2: 'twopair', 1: top >= 11 ? 'jacks' : null, 0: null }[cat];
  }
  function payFor(kind, coins) {
    if (!kind) return 0;
    const row = PAYS.find((p) => p[2] === kind);
    if (kind === 'royal' && coins === 5) return 800 * 5;
    return row[1] * coins;
  }

  let root, $, deck = [], hand = [], held = [false, false, false, false, false];
  let phase = 'idle', coins = CG.store.get('vp.coins', 5), denom = CG.store.get('vp.denom', 5), busy = false;
  let lastWin = 0, stake = 0;
  let gamble = null;

  function init(section) {
    root = section;
    section.innerHTML = `
      <div class="vp-wrap">
        <div class="vp-machine">
          <table class="vp-pays" data-k="pays"></table>
          <div class="vp-screen">
            <div class="vp-banner" data-k="banner">PLACE YOUR BET</div>
            <div class="vp-hand" data-k="hand">${[0, 1, 2, 3, 4].map((i) => `<div class="vp-slot" data-i="${i}"><div class="vp-hold">HELD</div><div class="vp-card"></div><button class="vp-hbtn" data-hold="${i}">HOLD <kbd>${i + 1}</kbd></button></div>`).join('')}</div>
            <div class="vp-status"><span>WIN <b data-k="win">0</b></span><span>BET <b data-k="bet">0</b></span><span>COIN <b data-k="denom">0</b></span></div>
          </div>
        </div>
        <div class="controls">
          <div class="seg" data-k="denoms">${DENOMS.map((d) => `<button data-denom="${d}">${d}</button>`).join('')}</div>
          <button class="btn ghost" data-a="one">Bet One</button>
          <button class="btn" data-a="max">Bet Max</button>
          <button class="btn gold big" data-a="deal">Deal <kbd>␣</kbd></button>
          <button class="btn green big" data-a="gamble" hidden>Double or Nothing</button>
          <button class="btn ghost big" data-a="take" hidden>Collect</button>
        </div>
      </div>`;
    $ = (k) => section.querySelector(`[data-k=${k}]`);
    section.querySelectorAll('[data-hold]').forEach((b) => (b.onclick = () => toggleHold(+b.dataset.hold)));
    section.querySelectorAll('.vp-slot').forEach((s) => s.querySelector('.vp-card').addEventListener('click', () => toggleHold(+s.dataset.i)));
    section.querySelectorAll('[data-denom]').forEach((b) => (b.onclick = () => setDenom(+b.dataset.denom)));
    const on = (a, f) => (section.querySelector(`[data-a=${a}]`).onclick = f);
    on('one', () => setCoins((coins % 5) + 1));
    on('max', () => {
      setCoins(5);
      dealOrDraw();
    });
    on('deal', dealOrDraw);
    on('gamble', startGamble);
    on('take', collect);
    // show five backs to start
    hand = CG.newDeck().slice(0, 5);
    renderHand(true);
    renderPays();
    sync();
  }
  function enter() {
    sync();
  }
  function leave() {}

  function setCoins(c) {
    if (phase !== 'idle') return;
    coins = c;
    CG.store.set('vp.coins', coins);
    CG.sfx.play('chip');
    renderPays();
    sync();
  }
  function setDenom(d) {
    if (phase !== 'idle') return;
    denom = d;
    CG.store.set('vp.denom', denom);
    CG.sfx.play('click');
    sync();
  }

  function renderPays(hit) {
    $('pays').innerHTML = PAYS.map(
      ([name, p, k]) =>
        `<tr class="${hit === k ? 'hit' : ''}"><th>${name}</th>${[1, 2, 3, 4, 5]
          .map((c) => `<td class="${c === coins ? 'cur' : ''}">${CG.fmt(payFor(k, c))}</td>`)
          .join('')}</tr>`
    ).join('');
  }

  function renderHand(backs) {
    root.querySelectorAll('.vp-slot').forEach((slot, i) => {
      const wrap = slot.querySelector('.vp-card');
      wrap.innerHTML = '';
      const el = CG.cardEl(hand[i], !backs);
      wrap.appendChild(el);
      slot.classList.toggle('held', held[i]);
    });
  }

  function sync() {
    $('bet').textContent = CG.fmt(coins * denom);
    $('denom').textContent = denom;
    root.querySelectorAll('[data-denom]').forEach((b) => {
      b.classList.toggle('on', +b.dataset.denom === denom);
      b.disabled = phase !== 'idle';
    });
    root.querySelector('[data-a=one]').disabled = phase !== 'idle' || busy;
    root.querySelector('[data-a=max]').disabled = phase !== 'idle' || busy;
    const deal = root.querySelector('[data-a=deal]');
    deal.innerHTML = (phase === 'held' ? 'Draw' : 'Deal') + ' <kbd>␣</kbd>';
    deal.disabled = busy;
    deal.hidden = phase === 'won' || phase === 'gamble';
    root.querySelector('[data-a=gamble]').hidden = phase !== 'won';
    root.querySelector('[data-a=take]').hidden = phase !== 'won';
    root.querySelectorAll('[data-hold]').forEach((b) => (b.disabled = phase !== 'held' || busy));
  }

  function toggleHold(i) {
    if (phase === 'gamble') return pickGamble(i);
    if (phase !== 'held' || busy) return;
    held[i] = !held[i];
    CG.sfx.play('click');
    root.querySelectorAll('.vp-slot')[i].classList.toggle('held', held[i]);
  }

  async function dealOrDraw() {
    if (busy) return;
    if (phase === 'idle') return deal();
    if (phase === 'held') return draw();
  }

  async function deal() {
    stake = coins * denom;
    if (!CG.wager('videopoker', stake)) {
      CG.toast('Not enough chips — try a smaller coin');
      CG.sfx.play('bad');
      return;
    }
    busy = true;
    phase = 'dealing';
    renderPays();
    $('win').textContent = '0';
    deck = CG.shuffle(CG.newDeck());
    hand = deck.splice(0, 5);
    held = [false, false, false, false, false];
    renderHand(true);
    sync();
    const els = root.querySelectorAll('.vp-card .card');
    for (let i = 0; i < 5; i++) {
      await CG.sleep(90);
      els[i].classList.remove('down');
      CG.sfx.play('card');
    }
    // dealt-hand hint: what are you already holding?
    const k = classify(hand);
    $('banner').textContent = k ? PAYS.find((p) => p[2] === k)[0].toUpperCase() + '!' : 'HOLD CARDS, THEN DRAW';
    if (k) renderPays(k);
    phase = 'held';
    busy = false;
    sync();
  }

  async function draw() {
    busy = true;
    sync();
    const els = [...root.querySelectorAll('.vp-card .card')];
    const swap = [];
    for (let i = 0; i < 5; i++)
      if (!held[i]) {
        els[i].classList.add('down');
        swap.push(i);
      }
    if (swap.length) await CG.sleep(320);
    for (const i of swap) {
      hand[i] = deck.pop();
      const el = CG.cardEl(hand[i], false);
      els[i].replaceWith(el);
      await CG.sleep(110);
      el.classList.remove('down');
      CG.sfx.play('card');
    }
    await CG.sleep(250);
    const kind = classify(hand);
    const won = payFor(kind, coins) * denom;
    renderPays(kind);
    root.querySelectorAll('.vp-slot').forEach((s) => s.classList.remove('held'));
    busy = false;
    if (won) {
      lastWin = won;
      $('win').textContent = CG.fmt(won);
      $('banner').textContent = PAYS.find((p) => p[2] === kind)[0].toUpperCase() + ` — WIN ${CG.fmt(won)}`;
      $('banner').classList.add('flash');
      setTimeout(() => $('banner').classList.remove('flash'), 1500);
      CG.sfx.play(won / stake >= 9 ? 'big' : 'win');
      phase = 'won';
      if (won / stake >= 10) {
        // big hands get paid & celebrated immediately
        collect();
        return;
      }
    } else {
      $('banner').textContent = 'GAME OVER — DEAL AGAIN';
      phase = 'idle';
    }
    sync();
  }

  function collect() {
    if (!lastWin) return;
    CG.win('videopoker', lastWin, stake);
    CG.coinBurst($('win'), Math.min(50, 8 + Math.round((lastWin / stake) * 3)));
    lastWin = 0;
    phase = 'idle';
    gamble = null;
    root.querySelector('.vp-wrap').classList.remove('gambling');
    sync();
  }

  /* ---------- Double or nothing: beat the dealer's card ---------- */
  async function startGamble() {
    if (phase !== 'won') return;
    phase = 'gamble';
    sync();
    const d = CG.shuffle(CG.newDeck());
    gamble = { cards: d.slice(0, 5) };
    hand = gamble.cards;
    held = [false, false, false, false, false];
    renderHand(true);
    root.querySelector('.vp-wrap').classList.add('gambling');
    await CG.sleep(200);
    root.querySelector('.vp-card .card').classList.remove('down');
    CG.sfx.play('flip');
    $('banner').textContent = `DOUBLE ${CG.fmt(lastWin)} → ${CG.fmt(lastWin * 2)}? PICK A CARD THAT BEATS THE DEALER`;
  }
  async function pickGamble(i) {
    if (!gamble || i === 0 || gamble.picked) return;
    gamble.picked = true;
    const els = root.querySelectorAll('.vp-card .card');
    els.forEach((e, k) => k && k !== i && e.classList.add('dim'));
    els[i].classList.remove('down', 'dim');
    CG.sfx.play('flip');
    await CG.sleep(500);
    const rv = (c) => (c.rank === 1 ? 14 : c.rank);
    const a = rv(gamble.cards[0]), b = rv(gamble.cards[i]);
    for (let k = 1; k < 5; k++) els[k].classList.remove('down');
    if (b > a) {
      lastWin *= 2;
      $('banner').textContent = `YOU WIN — ${CG.fmt(lastWin)}! DOUBLE AGAIN?`;
      $('win').textContent = CG.fmt(lastWin);
      els[i].classList.add('glow');
      CG.sfx.play('win');
      phase = 'won';
    } else if (b === a) {
      $('banner').textContent = `PUSH — STILL ${CG.fmt(lastWin)}`;
      CG.sfx.play('click');
      phase = 'won';
    } else {
      $('banner').textContent = 'DEALER WINS — BETTER LUCK NEXT HAND';
      $('win').textContent = '0';
      CG.sfx.play('lose');
      lastWin = 0;
      phase = 'idle';
      root.querySelector('.vp-wrap').classList.remove('gambling');
    }
    gamble = null;
    sync();
  }

  function onKey(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (phase === 'won') collect();
      else dealOrDraw();
    } else if (/^[1-5]$/.test(e.key)) toggleHold(+e.key - 1);
    else if (e.key.toLowerCase() === 'g' && phase === 'won') startGamble();
  }

  CG.games.videopoker = {
    title: 'Video Poker',
    init,
    enter,
    leave,
    onKey,
    stat() {
      const g = CG.profile.games.videopoker;
      return g && g.plays ? `Hands <b>${g.plays}</b> · Best <b>+${CG.fmt(g.biggest)}</b>` : `Jacks or Better · <b>9/6</b>`;
    },
    _test: { classify },
  };
})();
