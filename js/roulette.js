/* European Roulette — single zero, animated wheel & ball */
(function () {
  'use strict';
  const CG = window.CG;
  const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  const STEP = (Math.PI * 2) / 37;
  const CHIPS = [5, 25, 100, 500, 1000];
  CG.games = CG.games || {};
  const colorOf = (n) => (n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black');

  // what each bet covers and pays (total return multiplier)
  function betInfo(key) {
    const [t, v] = key.split(':');
    const nums = [];
    let ret = 2;
    for (let n = 0; n <= 36; n++) {
      let hit = false;
      if (t === 'n') hit = n === +v;
      else if (n === 0) hit = false;
      else if (t === 'col') hit = n % 3 === +v % 3;
      else if (t === 'doz') hit = Math.ceil(n / 12) === +v;
      else if (t === 'red') hit = REDS.has(n);
      else if (t === 'black') hit = !REDS.has(n);
      else if (t === 'even') hit = n % 2 === 0;
      else if (t === 'odd') hit = n % 2 === 1;
      else if (t === 'low') hit = n <= 18;
      else if (t === 'high') hit = n >= 19;
      if (hit) nums.push(n);
    }
    if (t === 'n') ret = 36;
    else if (t === 'col' || t === 'doz') ret = 3;
    return { nums, ret };
  }

  let root, $, cv, ctx, wheelImg, bowlImg, size = 400;
  let W = 0, B = 0, ballR = 0.9, ballIdx = null, spinning = false, raf = null;
  let bets = {}, actions = [], lastBets = {}, chip = 25;
  let history = CG.store.get('rl.history', []);
  let lastTickPocket = null;

  function init(section) {
    root = section;
    section.innerHTML = `
      <div class="rl-wrap">
        <div class="rl-left">
          <div class="rl-wheel">
            <canvas></canvas>
            <div class="rl-result" data-k="result"></div>
          </div>
          <div class="rl-history">
            <div class="rl-hist-label">Last spins</div>
            <div class="rl-hist" data-k="hist"></div>
            <div class="rl-split" data-k="split"></div>
          </div>
        </div>
        <div class="rl-right">
          <div class="rl-board felt" data-k="board"></div>
          <div class="rl-info"><span>Total bet <b data-k="total">0</b></span><span class="rl-hover" data-k="hover">Click to bet · right-click to remove</span></div>
          <div class="controls rl-controls">
            <div class="chips">${CHIPS.map((v) => `<button class="chip v${v} selectable" data-chip="${v}"><span>${v >= 1000 ? '1K' : v}</span></button>`).join('')}</div>
            <span class="sep"></span>
            <button class="btn ghost" data-a="undo">↶ Undo</button>
            <button class="btn ghost" data-a="clear">Clear</button>
            <button class="btn" data-a="rebet">Rebet</button>
            <button class="btn" data-a="double">2×</button>
            <button class="btn gold big" data-a="spin">Spin <kbd>␣</kbd></button>
          </div>
        </div>
      </div>`;
    $ = (k) => section.querySelector(`[data-k=${k}]`);
    cv = section.querySelector('canvas');
    ctx = cv.getContext('2d');
    buildBoard();
    section.querySelectorAll('[data-chip]').forEach((b) => (b.onclick = () => selectChip(+b.dataset.chip)));
    const on = (a, f) => (section.querySelector(`[data-a=${a}]`).onclick = f);
    on('undo', undo);
    on('clear', clearBets);
    on('rebet', rebet);
    on('double', doubleBets);
    on('spin', spin);
    selectChip(25);
    renderHistory();
    window.addEventListener('resize', () => root.classList.contains('active') && sizeWheel());
  }

  function enter() {
    sizeWheel();
    loop();
    sync();
  }
  function leave() {
    if (!spinning) cancelAnimationFrame(raf), (raf = null);
  }

  /* ---------- Board ---------- */
  function buildBoard() {
    const b = $('board');
    const cell = (key, label, cls, style) =>
      `<div class="rl-cell ${cls || ''}" data-bet="${key}" style="${style || ''}"><span>${label}</span></div>`;
    let html = cell('n:0', '0', 'green zero', 'grid-row:1/4;grid-column:1');
    for (let c = 0; c < 12; c++)
      for (let r = 0; r < 3; r++) {
        const n = c * 3 + (3 - r);
        html += cell('n:' + n, n, colorOf(n), `grid-row:${r + 1};grid-column:${c + 2}`);
      }
    // columns (top row = numbers ≡ 0 mod 3)
    ['col:3', 'col:2', 'col:1'].forEach((k, r) => (html += cell(k, '2:1', 'out', `grid-row:${r + 1};grid-column:14`)));
    ['1st 12', '2nd 12', '3rd 12'].forEach((l, i) => (html += cell('doz:' + (i + 1), l, 'out', `grid-row:4;grid-column:${2 + i * 4}/${6 + i * 4}`)));
    const outs = [['low', '1–18'], ['even', 'EVEN'], ['red', '<i class="dia r"></i>'], ['black', '<i class="dia b"></i>'], ['odd', 'ODD'], ['high', '19–36']];
    outs.forEach(([k, l], i) => (html += cell(k, l, 'out', `grid-row:5;grid-column:${2 + i * 2}/${4 + i * 2}`)));
    b.innerHTML = html;
    b.querySelectorAll('.rl-cell').forEach((el) => {
      el.addEventListener('click', () => place(el.dataset.bet));
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        remove(el.dataset.bet);
      });
      el.addEventListener('mouseenter', () => hover(el.dataset.bet));
      el.addEventListener('mouseleave', () => hover(null));
    });
  }

  function hover(key) {
    $('board').querySelectorAll('.hl').forEach((e) => e.classList.remove('hl'));
    if (!key) {
      $('hover').textContent = 'Click to bet · right-click to remove';
      return;
    }
    const { nums, ret } = betInfo(key);
    nums.forEach((n) => $('board').querySelector(`[data-bet="n:${n}"]`).classList.add('hl'));
    $('hover').textContent = `Pays ${ret - 1} to 1 · covers ${nums.length} number${nums.length > 1 ? 's' : ''}`;
  }

  function selectChip(v) {
    chip = v;
    root.querySelectorAll('[data-chip]').forEach((b) => b.classList.toggle('sel', +b.dataset.chip === v));
    CG.sfx.play('click');
  }

  const total = () => Object.values(bets).reduce((a, b) => a + b, 0);

  function place(key, amt = chip, silent) {
    if (spinning) return;
    if (total() + amt > CG.bank.get()) {
      CG.toast('Not enough chips for that bet');
      CG.sfx.play('bad');
      return;
    }
    bets[key] = (bets[key] || 0) + amt;
    actions.push([key, amt]);
    if (!silent) CG.sfx.play('chip');
    renderBets();
  }
  function remove(key) {
    if (spinning || !bets[key]) return;
    delete bets[key];
    actions = actions.filter((a) => a[0] !== key);
    CG.sfx.play('click');
    renderBets();
  }
  function undo() {
    if (spinning || !actions.length) return;
    const [k, a] = actions.pop();
    bets[k] -= a;
    if (bets[k] <= 0) delete bets[k];
    CG.sfx.play('click');
    renderBets();
  }
  function clearBets() {
    if (spinning) return;
    bets = {};
    actions = [];
    renderBets();
  }
  function rebet() {
    if (spinning) return;
    const t = Object.values(lastBets).reduce((a, b) => a + b, 0);
    if (!t) return CG.toast('No previous bets');
    if (t > CG.bank.get()) return CG.toast('Not enough chips to rebet');
    bets = { ...lastBets };
    actions = Object.entries(bets);
    CG.sfx.play('chip');
    renderBets();
  }
  function doubleBets() {
    if (spinning || !total()) return;
    if (total() * 2 > CG.bank.get()) return CG.toast('Not enough chips to double');
    for (const k in bets) {
      actions.push([k, bets[k]]);
      bets[k] *= 2;
    }
    CG.sfx.play('chip');
    renderBets();
  }

  function renderBets() {
    $('board').querySelectorAll('.rl-cell').forEach((el) => {
      const amt = bets[el.dataset.bet];
      let c = el.querySelector('.chip');
      if (!amt) {
        c?.remove();
        return;
      }
      const denom = [...CHIPS].reverse().find((v) => amt >= v) || 5;
      if (!c) {
        c = document.createElement('div');
        el.appendChild(c);
        c.className = 'chip';
        c.animate([{ transform: 'translate(-50%,-50%) scale(1.8)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,1.4,.4,1)' });
      }
      c.className = 'chip v' + denom;
      c.innerHTML = `<span>${amt >= 1000 ? (amt / 1000).toFixed(amt % 1000 ? 1 : 0) + 'K' : amt}</span>`;
    });
    $('total').textContent = CG.fmt(total());
    sync();
  }

  function sync() {
    const t = total();
    root.querySelector('[data-a=spin]').disabled = spinning || !t;
    ['undo', 'clear', 'rebet', 'double'].forEach((a) => (root.querySelector(`[data-a=${a}]`).disabled = spinning));
    root.querySelectorAll('[data-chip]').forEach((b) => (b.disabled = spinning));
    $('board').classList.toggle('locked', spinning);
  }

  /* ---------- Wheel drawing ---------- */
  function sizeWheel() {
    const box = root.querySelector('.rl-wheel');
    size = Math.max(220, Math.min(box.clientWidth, box.clientHeight || box.clientWidth));
    const dpr = window.devicePixelRatio || 1;
    cv.width = cv.height = size * dpr;
    cv.style.width = cv.style.height = size + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    wheelImg = renderWheel(size * dpr);
    bowlImg = renderBowl(size * dpr);
    draw();
  }

  function renderBowl(px) {
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d');
    const R = px / 2;
    g.translate(R, R);
    // wooden rim
    let gr = g.createRadialGradient(0, 0, R * 0.85, 0, 0, R);
    gr.addColorStop(0, '#2a160a');
    gr.addColorStop(0.35, '#6b3b1c');
    gr.addColorStop(0.7, '#8a4f26');
    gr.addColorStop(1, '#3a1f0e');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, R, 0, Math.PI * 2);
    g.fill();
    // ball track
    gr = g.createRadialGradient(0, 0, R * 0.8, 0, 0, R * 0.95);
    gr.addColorStop(0, '#1a1a1a');
    gr.addColorStop(0.5, '#3b3b3b');
    gr.addColorStop(1, '#151515');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, R * 0.95, 0, Math.PI * 2);
    g.fill();
    // gold trim
    g.strokeStyle = '#c99a3b';
    g.lineWidth = R * 0.012;
    g.beginPath();
    g.arc(0, 0, R * 0.95, 0, Math.PI * 2);
    g.stroke();
    // deflector diamonds
    for (let i = 0; i < 8; i++) {
      g.save();
      g.rotate((i * Math.PI) / 4 + Math.PI / 8);
      g.fillStyle = '#e8d6a6';
      g.beginPath();
      g.moveTo(0, -R * 0.93);
      g.lineTo(R * 0.025, -R * 0.89);
      g.lineTo(0, -R * 0.85);
      g.lineTo(-R * 0.025, -R * 0.89);
      g.closePath();
      g.fill();
      g.restore();
    }
    return c;
  }

  function renderWheel(px) {
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d');
    const R = px / 2;
    g.translate(R, R);
    const r0 = R * 0.84, r1 = R * 0.7, r2 = R * 0.56;
    for (let i = 0; i < 37; i++) {
      const n = ORDER[i];
      const a0 = i * STEP - STEP / 2 - Math.PI / 2, a1 = a0 + STEP;
      const col = n === 0 ? '#0d8a4e' : REDS.has(n) ? '#b3122b' : '#141418';
      // number band
      g.fillStyle = col;
      g.beginPath();
      g.arc(0, 0, r0, a0, a1);
      g.arc(0, 0, r1, a1, a0, true);
      g.closePath();
      g.fill();
      // pocket
      const gr = g.createRadialGradient(0, 0, r2, 0, 0, r1);
      gr.addColorStop(0, shade(col, -0.45));
      gr.addColorStop(1, shade(col, -0.15));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, r1, a0, a1);
      g.arc(0, 0, r2, a1, a0, true);
      g.closePath();
      g.fill();
      // frets
      g.strokeStyle = '#d8b25c';
      g.lineWidth = R * 0.008;
      g.beginPath();
      g.moveTo(Math.cos(a0) * r2, Math.sin(a0) * r2);
      g.lineTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
      g.stroke();
      // number text
      g.save();
      g.rotate(i * STEP);
      g.fillStyle = '#fff';
      g.font = `700 ${R * 0.075}px Georgia, serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(n), 0, -(r0 + r1) / 2);
      g.restore();
    }
    [r0, r1, r2].forEach((r) => {
      g.strokeStyle = '#d8b25c';
      g.lineWidth = R * 0.012;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    });
    // cone
    let gr = g.createRadialGradient(-R * 0.15, -R * 0.15, R * 0.05, 0, 0, r2);
    gr.addColorStop(0, '#a0643a');
    gr.addColorStop(0.6, '#5e3218');
    gr.addColorStop(1, '#2c160a');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, r2 - R * 0.006, 0, Math.PI * 2);
    g.fill();
    // turret
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate((i * Math.PI) / 2);
      const tg = g.createLinearGradient(0, 0, 0, -R * 0.34);
      tg.addColorStop(0, '#fff1c4');
      tg.addColorStop(1, '#a87a25');
      g.fillStyle = tg;
      g.beginPath();
      g.moveTo(-R * 0.03, 0);
      g.lineTo(-R * 0.012, -R * 0.3);
      g.arc(0, -R * 0.32, R * 0.03, Math.PI, 0);
      g.lineTo(R * 0.03, 0);
      g.closePath();
      g.fill();
      g.restore();
    }
    gr = g.createRadialGradient(-R * 0.03, -R * 0.03, 0, 0, 0, R * 0.1);
    gr.addColorStop(0, '#fff7da');
    gr.addColorStop(0.5, '#e2b856');
    gr.addColorStop(1, '#7a5313');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, R * 0.1, 0, Math.PI * 2);
    g.fill();
    return c;
  }

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 + k))));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  function draw() {
    if (!wheelImg) return;
    const R = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(bowlImg, 0, 0, size, size);
    ctx.save();
    ctx.translate(R, R);
    ctx.rotate(W);
    ctx.drawImage(wheelImg, -R, -R, size, size);
    ctx.restore();
    // ball
    const a = B - Math.PI / 2;
    const bx = R + Math.cos(a) * ballR * R;
    const by = R + Math.sin(a) * ballR * R;
    const br = R * 0.035;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath();
    ctx.arc(bx + br * 0.3, by + br * 0.4, br, 0, Math.PI * 2);
    ctx.fill();
    const gr = ctx.createRadialGradient(bx - br * 0.35, by - br * 0.35, br * 0.1, bx, by, br);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.6, '#e6e6e6');
    gr.addColorStop(1, '#8d8d8d');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    // glass glare
    const gl = ctx.createLinearGradient(0, 0, size, size);
    gl.addColorStop(0, 'rgba(255,255,255,.10)');
    gl.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(R, R, R * 0.95, 0, Math.PI * 2);
    ctx.fill();
  }

  // idle animation: wheel drifts, ball rides in its pocket
  function loop() {
    cancelAnimationFrame(raf);
    const step = () => {
      if (!spinning) {
        W += 0.0035;
        if (ballIdx != null) B = W + ballIdx * STEP;
        draw();
      }
      if (root.classList.contains('active') || spinning) raf = requestAnimationFrame(step);
      else raf = null;
    };
    raf = requestAnimationFrame(step);
  }

  /* ---------- Spin ---------- */
  const easeOutCubic = (k) => 1 - Math.pow(1 - k, 3);
  const easeOutQuart = (k) => 1 - Math.pow(1 - k, 4);
  function easeOutBounce(x) {
    const n1 = 7.5625, d1 = 2.75;
    if (x < 1 / d1) return n1 * x * x;
    if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
    if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
    return n1 * (x -= 2.625 / d1) * x + 0.984375;
  }

  async function spin() {
    const t = total();
    if (spinning || !t) return;
    if (!CG.wager('roulette', t)) return CG.toast('Not enough chips');
    spinning = true;
    lastBets = { ...bets };
    sync();
    $('result').className = 'rl-result';
    $('board').querySelectorAll('.win-cell').forEach((e) => e.classList.remove('win-cell'));

    const ri = CG.rand(37);
    const T = 6200;
    const W0 = W, Wtot = Math.PI * 2 * 2.2;
    const W_T = W0 + Wtot;
    const B0 = ballIdx == null ? B : W + ballIdx * STEP;
    const target = W_T + ri * STEP;
    const mod = (x) => ((x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const Btot = Math.PI * 2 * 5 + mod(B0 - Math.PI * 2 * 5 - target);
    ballIdx = null;
    CG.sfx.play('flip');

    await new Promise((resolve) => {
      const t0 = performance.now();
      const frame = (now) => {
        const k = Math.min(1, (now - t0) / T);
        W = W0 + Wtot * easeOutQuart(k);
        B = B0 - Btot * easeOutCubic(k);
        if (k < 0.62) ballR = 0.9;
        else ballR = 0.9 - (0.9 - 0.63) * easeOutBounce((k - 0.62) / 0.38);
        // fret ticks once the ball starts dropping
        if (k > 0.55) {
          const p = Math.floor(((B - W) / STEP) % 37);
          if (p !== lastTickPocket) {
            lastTickPocket = p;
            if (k < 0.97) CG.sfx.play('tick');
          }
        }
        draw();
        if (k < 1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });

    ballIdx = ri;
    ballR = 0.63;
    spinning = false;
    loop();
    settle(ORDER[ri]);
  }

  function settle(n) {
    const color = colorOf(n);
    const res = $('result');
    res.innerHTML = `<b>${n}</b><small>${color === 'green' ? 'ZERO' : color.toUpperCase()}${n ? ' · ' + (n % 2 ? 'ODD' : 'EVEN') : ''}</small>`;
    res.className = 'rl-result show ' + color;
    $('board').querySelector(`[data-bet="n:${n}"]`).classList.add('win-cell');
    history.unshift(n);
    history = history.slice(0, 50);
    CG.store.set('rl.history', history);
    renderHistory();

    let paid = 0;
    const t = Object.values(lastBets).reduce((a, b) => a + b, 0);
    $('board').querySelectorAll('.rl-cell').forEach((el) => {
      const key = el.dataset.bet;
      if (!bets[key]) return;
      const { nums, ret } = betInfo(key);
      const c = el.querySelector('.chip');
      if (nums.includes(n)) {
        paid += bets[key] * ret;
        c?.classList.add('won');
      } else c?.classList.add('lost');
    });
    if (paid) {
      CG.win('roulette', paid, t);
      CG.coinBurst(res, Math.min(60, 10 + Math.round(paid / t) * 4));
      CG.sfx.play(paid / t >= 10 ? 'big' : 'win');
      CG.toast(`${n} ${color} — you win ${CG.fmt(paid)}!`);
    } else {
      CG.sfx.play('lose');
      CG.toast(`${n} ${color} — house wins`);
    }
    setTimeout(() => {
      if (spinning) return;
      bets = {};
      actions = [];
      renderBets();
    }, 1700);
  }

  function renderHistory() {
    $('hist').innerHTML = history
      .slice(0, 16)
      .map((n, i) => `<span class="rl-h ${colorOf(n)}${i === 0 ? ' latest' : ''}">${n}</span>`)
      .join('') || '<span class="muted">No spins yet</span>';
    if (history.length) {
      const r = history.filter((n) => REDS.has(n)).length, z = history.filter((n) => n === 0).length;
      const b = history.length - r - z;
      const pct = (x) => Math.round((x / history.length) * 100);
      $('split').innerHTML = `<div class="bar"><i class="r" style="flex:${r}"></i><i class="z" style="flex:${z}"></i><i class="b" style="flex:${b}"></i></div><small>Red ${pct(r)}% · Zero ${pct(z)}% · Black ${pct(b)}% <em>(last ${history.length})</em></small>`;
    }
  }

  function onKey(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      spin();
    } else if (e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')) {
      e.preventDefault();
      undo();
    } else if (/^[1-5]$/.test(e.key) && !e.ctrlKey) selectChip(CHIPS[+e.key - 1]);
  }

  CG.games.roulette = {
    title: 'Roulette',
    init,
    enter,
    leave,
    onKey,
    stat() {
      const g = CG.profile.games.roulette;
      return g && g.plays ? `Spins <b>${g.plays}</b> · Best <b>+${CG.fmt(g.biggest)}</b>` : `European · <b>35:1</b> straight up`;
    },
  };
})();
