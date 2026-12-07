/* Midnight 7s — 5-reel, 10-line video slot with wilds, scatters & free spins */
(function () {
  'use strict';
  const CG = window.CG;
  CG.games = CG.games || {};

  const SYM = {
    cherry: { e: '🍒', pay: [6, 17, 55], w: [9, 9, 9, 9, 9] },
    lemon: { e: '🍋', pay: [6, 17, 55], w: [9, 9, 9, 9, 9] },
    grape: { e: '🍇', pay: [9, 30, 85], w: [7, 7, 7, 7, 7] },
    bell: { e: '🔔', pay: [15, 50, 150], w: [6, 6, 6, 6, 6] },
    clover: { e: '🍀', pay: [22, 85, 300], w: [5, 5, 5, 5, 5] },
    gem: { e: '💎', pay: [36, 150, 600], w: [3, 3, 3, 3, 3] },
    seven: { e: '7', pay: [75, 360, 1500], w: [2, 2, 2, 2, 2], cls: 'seven' },
    wild: { e: 'WILD', pay: [75, 360, 1500], w: [0, 2, 2, 2, 0], cls: 'wild' },
    star: { e: '⭐', w: [2, 2, 2, 2, 2], cls: 'scatter' },
  };
  const NAMES = Object.keys(SYM);
  const LINES = [
    [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
    [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1],
  ];
  const LINE_COLORS = ['#f2c76e', '#ff5d6c', '#3fd58b', '#5aa9ff', '#c77dff', '#ff9f43', '#2ee6d6', '#ff6bd6', '#a3e635', '#ffffff'];
  const SCATTER = { 3: [2, 8], 4: [10, 12], 5: [50, 20] }; // [× total bet, free spins]
  const BETS = [10, 20, 50, 100, 200, 500, 1000];

  // build weighted reel strips
  const STRIPS = [0, 1, 2, 3, 4].map((r) => {
    const s = [];
    NAMES.forEach((n) => {
      for (let k = 0; k < SYM[n].w[r]; k++) s.push(n);
    });
    // spread symbols so there are no long clumps
    CG.shuffle(s);
    return s;
  });

  /** Spin outcome: grid[reel][row]. Each cell is an independent weighted draw, so the odds are fixed. */
  function roll() {
    return STRIPS.map((strip) => {
      const col = [];
      while (col.length < 3) {
        const s = strip[CG.rand(strip.length)];
        if (s === 'star' && col.includes('star')) continue; // one scatter per reel
        col.push(s);
      }
      return col;
    });
  }

  function evaluate(grid, bet) {
    const lineBet = bet / LINES.length;
    const wins = [];
    LINES.forEach((line, li) => {
      const syms = line.map((row, reel) => grid[reel][row]);
      let base = syms.find((s) => s !== 'wild');
      if (!base) base = 'wild';
      if (base === 'star') return;
      let n = 0;
      for (const s of syms) {
        if (s === base || s === 'wild') n++;
        else break;
      }
      if (n >= 3) {
        // a run of only wilds pays as wild; otherwise as the base symbol
        const allWild = syms.slice(0, n).every((s) => s === 'wild');
        const pay = SYM[allWild ? 'wild' : base].pay[n - 3] * lineBet;
        wins.push({ line: li, n, sym: allWild ? 'wild' : base, pay });
      }
    });
    const stars = [];
    grid.forEach((col, r) => col.forEach((s, row) => s === 'star' && stars.push([r, row])));
    let scatter = null;
    if (stars.length >= 3) {
      const [mult, fs] = SCATTER[Math.min(5, stars.length)];
      scatter = { cells: stars, pay: mult * bet, fs };
    }
    const total = wins.reduce((a, w) => a + w.pay, 0) + (scatter ? scatter.pay : 0);
    return { wins, scatter, total };
  }

  let root, $, reels = [], grid, picker, spinning = false, auto = false, turbo = CG.store.get('sl.turbo', false);
  let freeSpins = 0, freeTotal = 0, freeWin = 0, lineTimer = null;

  function init(section) {
    root = section;
    section.innerHTML = `
      <div class="sl-wrap">
        <div class="sl-cabinet">
          <div class="sl-marquee"><div class="bulbs"></div><h3><span>MIDNIGHT</span> <em>7s</em></h3><div class="sl-jackpot">5 × <span class="seven-ico">7</span> pays <b data-k="top">0</b></div></div>
          <div class="sl-window">
            <div class="sl-lines-l">${LINES.map((_, i) => `<span style="--c:${LINE_COLORS[i]}">${i + 1}</span>`).join('')}</div>
            <div class="sl-reels" data-k="reels">${[0, 1, 2, 3, 4].map(() => '<div class="sl-reel"><div class="sl-strip"></div></div>').join('')}<svg class="sl-svg" data-k="svg" preserveAspectRatio="none"></svg></div>
            <div class="sl-lines-r">${LINES.map((_, i) => `<span style="--c:${LINE_COLORS[i]}">${i + 1}</span>`).join('')}</div>
          </div>
          <div class="sl-meter">
            <div class="sl-fs" data-k="fs" hidden></div>
            <div class="sl-win"><small>WIN</small><b data-k="win">0</b></div>
            <div class="sl-msg" data-k="msg">10 lines · Wilds on reels 2–4 · 3+ ⭐ trigger free spins</div>
          </div>
        </div>
        <div class="controls sl-controls">
          <button class="btn ghost" data-a="pays">Paytable</button>
          <button class="btn ghost toggle" data-a="turbo">⚡ Turbo</button>
          <div data-k="bet"></div>
          <button class="sl-spin" data-a="spin" aria-label="Spin"><span>SPIN</span></button>
          <button class="btn ghost toggle" data-a="auto">⟳ Auto</button>
          <button class="btn ghost" data-a="max">Max Bet</button>
        </div>
      </div>`;
    $ = (k) => section.querySelector(`[data-k=${k}]`);
    reels = [...section.querySelectorAll('.sl-reel')];
    const bulbs = section.querySelector('.bulbs');
    for (let i = 0; i < 26; i++) bulbs.appendChild(document.createElement('i'));
    picker = CG.betPicker($('bet'), BETS, CG.store.get('sl.bet', 20), (v) => {
      CG.store.set('sl.bet', v);
      $('top').textContent = CG.fmt((SYM.seven.pay[2] * v) / LINES.length);
    });
    grid = roll();
    reels.forEach((r, i) => setStrip(r, grid[i]));
    const on = (a, f) => (section.querySelector(`[data-a=${a}]`).onclick = f);
    on('spin', () => spin());
    on('auto', toggleAuto);
    on('turbo', () => {
      turbo = !turbo;
      CG.store.set('sl.turbo', turbo);
      syncToggles();
    });
    on('max', () => {
      const affordable = BETS.filter((b) => b <= CG.bank.get());
      picker.set(affordable.length ? affordable[affordable.length - 1] : BETS[0]);
      CG.sfx.play('chip');
    });
    on('pays', showPaytable);
    syncToggles();
  }
  function enter() {}
  function leave() {
    auto = false;
    syncToggles();
  }

  function symHTML(name) {
    const s = SYM[name];
    return `<div class="sl-sym ${s.cls || ''}" data-s="${name}"><span>${s.e}</span></div>`;
  }
  function setStrip(reel, syms) {
    const strip = reel.querySelector('.sl-strip');
    strip.innerHTML = syms.map(symHTML).join('');
    strip.style.transform = 'translateY(0)';
  }

  function syncToggles() {
    root.querySelector('[data-a=auto]').classList.toggle('on', auto);
    root.querySelector('[data-a=turbo]').classList.toggle('on', turbo);
  }
  function toggleAuto() {
    auto = !auto;
    syncToggles();
    CG.sfx.play('click');
    if (auto && !spinning) spin();
  }

  function clearWins() {
    clearInterval(lineTimer);
    $('svg').innerHTML = '';
    root.querySelectorAll('.sl-sym.hit').forEach((e) => e.classList.remove('hit'));
    root.querySelectorAll('.sl-lines-l span, .sl-lines-r span').forEach((e) => e.classList.remove('on'));
  }

  async function spin() {
    if (spinning) return;
    const bet = picker.get();
    const free = freeSpins > 0;
    if (!free && !CG.wager('slots', bet)) {
      auto = false;
      syncToggles();
      CG.toast('Not enough chips — lower your bet or grab free chips 🎁');
      CG.sfx.play('bad');
      return;
    }
    spinning = true;
    picker.disable(true);
    root.querySelector('[data-a=spin]').classList.add('spinning');
    clearWins();
    $('win').textContent = '0';
    if (free) {
      freeSpins--;
      renderFS();
    }

    const next = roll();
    const base = turbo ? 380 : 750;
    const gap = turbo ? 110 : 230;
    const h = reels[0].clientHeight / 3;
    const anticip = next.slice(0, 3).flat().filter((s) => s === 'star').length >= 2; // tease the last reels
    CG.sfx.play('flip');
    await Promise.all(
      reels.map((reel, i) => {
        const strip = reel.querySelector('.sl-strip');
        const fillerN = 14 + i * 4 + (anticip && i >= 3 ? 14 : 0);
        const filler = Array.from({ length: fillerN }, () => STRIPS[i][CG.rand(STRIPS[i].length)]);
        const all = [...next[i], ...filler, ...grid[i]];
        strip.innerHTML = all.map(symHTML).join('');
        const startY = -(all.length - 3) * h;
        strip.style.transform = `translateY(${startY}px)`;
        reel.classList.add('blur');
        const dur = base + i * gap + (anticip && i >= 3 ? (turbo ? 500 : 1100) : 0);
        if (anticip && i >= 3) setTimeout(() => reel.classList.add('tease'), base + 2 * gap);
        const anim = strip.animate(
          [{ transform: `translateY(${startY}px)` }, { transform: 'translateY(12px)', offset: 0.92 }, { transform: 'translateY(0)' }],
          { duration: dur, easing: 'cubic-bezier(.25,.1,.25,1)', fill: 'forwards' }
        );
        setTimeout(() => reel.classList.remove('blur'), dur * 0.85);
        return anim.finished.then(() => {
          strip.style.transform = 'translateY(0)';
          anim.cancel();
          setStrip(reel, next[i]);
          reel.classList.remove('tease');
          CG.sfx.play('reel');
          if (next[i].includes('star')) CG.sfx.play('ding');
        });
      })
    );
    grid = next;
    const res = evaluate(grid, bet);
    let total = res.total;
    if (free) total *= 2;
    await present(res, total, bet, free);

    if (free) freeWin += total;
    if (res.scatter) {
      const was = freeSpins;
      freeSpins += res.scatter.fs;
      if (!was && !free) {
        freeTotal = res.scatter.fs;
        freeWin = 0;
      } else freeTotal += res.scatter.fs;
      CG.toast(`⭐ ${res.scatter.fs} FREE SPINS! All wins ×2`);
      CG.sfx.play('big');
      CG.confetti(120);
      renderFS();
      await CG.sleep(turbo ? 600 : 1400);
    }

    spinning = false;
    picker.disable(freeSpins > 0);
    root.querySelector('[data-a=spin]').classList.remove('spinning');
    if (free && freeSpins === 0) {
      $('msg').textContent = `Free spins finished — won ${CG.fmt(freeWin)}`;
      renderFS();
      if (freeWin >= bet * 10) CG.bigWin(freeWin, freeWin / bet);
      await CG.sleep(1200);
    }
    if (freeSpins > 0) {
      await CG.sleep(turbo ? 250 : 650);
      return spin();
    }
    if (auto) {
      await CG.sleep(total ? (turbo ? 700 : 1500) : turbo ? 150 : 400);
      if (auto && root.classList.contains('active')) spin();
    }
  }

  function renderFS() {
    const el = $('fs');
    el.hidden = freeSpins <= 0 && !freeTotal;
    if (freeSpins > 0) el.innerHTML = `FREE SPINS <b>${freeTotal - freeSpins}/${freeTotal}</b> · WINS ×2 · <b>${CG.fmt(freeWin)}</b>`;
    else {
      el.hidden = true;
      freeTotal = 0;
    }
  }

  function cell(reel, row) {
    return reels[reel].querySelectorAll('.sl-sym')[row];
  }

  function drawLine(li) {
    const svg = $('svg');
    const box = $('reels').getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const pts = LINES[li].map((row, reel) => {
      const r = cell(reel, row).getBoundingClientRect();
      return `${r.left - box.left + r.width / 2},${r.top - box.top + r.height / 2}`;
    });
    const first = cell(0, LINES[li][0]).getBoundingClientRect();
    const last = cell(4, LINES[li][4]).getBoundingClientRect();
    pts.unshift(`${first.left - box.left},${first.top - box.top + first.height / 2}`);
    pts.push(`${last.right - box.left},${last.top - box.top + last.height / 2}`);
    return `<polyline points="${pts.join(' ')}" stroke="${LINE_COLORS[li]}" />`;
  }

  async function present(res, total, bet, free) {
    if (!total) {
      $('msg').textContent = free ? 'No win this spin' : 'Good luck!';
      return;
    }
    // light every winning line at once…
    $('svg').innerHTML = res.wins.map((w) => drawLine(w.line)).join('');
    res.wins.forEach((w) => {
      for (let r = 0; r < w.n; r++) cell(r, LINES[w.line][r]).classList.add('hit');
      root.querySelectorAll(`.sl-lines-l span:nth-child(${w.line + 1}), .sl-lines-r span:nth-child(${w.line + 1})`).forEach((e) => e.classList.add('on'));
    });
    if (res.scatter) res.scatter.cells.forEach(([r, row]) => cell(r, row).classList.add('hit'));
    // …count the meter up
    const mult = total / bet;
    CG.sfx.play(mult >= 5 ? 'big' : 'win');
    const winEl = $('win');
    const dur = Math.min(2200, 500 + mult * 120) * (turbo ? 0.5 : 1);
    const t0 = performance.now();
    await new Promise((res2) => {
      (function tick(t) {
        const k = Math.min(1, (t - t0) / dur);
        winEl.textContent = CG.fmt(total * k);
        if (k < 1) requestAnimationFrame(tick);
        else res2();
      })(t0);
    });
    CG.win('slots', total, free ? 0 : bet, { quiet: free });
    if (!free && mult < 10) CG.coinBurst(winEl, Math.min(40, 6 + Math.round(mult * 4)));
    const best = res.wins.sort((a, b) => b.pay - a.pay)[0];
    $('msg').textContent = best
      ? `${best.n} × ${SYM[best.sym].e === '7' ? '7' : SYM[best.sym].e} on line ${best.line + 1}${res.wins.length > 1 ? ` + ${res.wins.length - 1} more` : ''}${free ? ' · ×2' : ''}`
      : `Scatter pays ${CG.fmt(res.scatter.pay)}`;
    // then cycle through lines one by one
    if (res.wins.length > 1) {
      let k = 0;
      lineTimer = setInterval(() => {
        if (spinning) return clearInterval(lineTimer);
        const w = res.wins[k++ % res.wins.length];
        $('svg').innerHTML = drawLine(w.line);
        root.querySelectorAll('.sl-sym.hit').forEach((e) => e.classList.remove('hit'));
        for (let r = 0; r < w.n; r++) cell(r, LINES[w.line][r]).classList.add('hit');
        $('msg').textContent = `Line ${w.line + 1}: ${w.n} × ${SYM[w.sym].e} pays ${CG.fmt(w.pay * (free ? 2 : 1))}`;
      }, 1300);
    }
    await CG.sleep(turbo ? 200 : 500);
  }

  function showPaytable() {
    const bet = picker.get();
    const lb = bet / LINES.length;
    const rows = NAMES.filter((n) => n !== 'star')
      .reverse()
      .map((n) => `<tr><td>${symHTML(n)}</td>${SYM[n].pay.map((p) => `<td>${CG.fmt(p * lb)}</td>`).join('')}</tr>`)
      .join('');
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="modal sl-paytable">
      <h2>Paytable</h2>
      <div class="sub">Bet ${CG.fmt(bet)} · ${CG.fmt(lb)} per line · left-to-right on 10 lines</div>
      <table><thead><tr><th></th><th>×3</th><th>×4</th><th>×5</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="pt-note">${symHTML('wild')} substitutes for everything except ${symHTML('star')}<br>
      ${symHTML('star')} anywhere: 3 = ${CG.fmt(2 * bet)} + 8 free spins · 4 = ${CG.fmt(10 * bet)} + 12 · 5 = ${CG.fmt(50 * bet)} + 20<br>All free-spin wins pay double.</p>
      <div class="row"><button class="btn gold">Got it</button></div></div>`;
    ov.onclick = (e) => (e.target === ov || e.target.closest('button')) && ov.remove();
    root.querySelector('.sl-wrap').appendChild(ov);
  }

  function onKey(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      spin();
    } else if (e.key.toLowerCase() === 'a') toggleAuto();
  }

  CG.games.slots = {
    title: 'Midnight 7s',
    init,
    enter,
    leave,
    onKey,
    stat() {
      const g = CG.profile.games.slots;
      return g && g.plays ? `Spins <b>${g.plays}</b> · Best <b>+${CG.fmt(g.biggest)}</b>` : `10 lines · <b>Free spins</b>`;
    },
    _test: { roll, evaluate, LINES },
  };
})();
