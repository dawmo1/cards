/* Plinko — 12 rows, three risk levels, many balls at once */
(function () {
  'use strict';
  const CG = window.CG;
  CG.games = CG.games || {};

  const ROWS = 12;
  const MULTS = {
    low: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    medium: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    high: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
  };
  const BETS = [10, 20, 50, 100, 200, 500, 1000];

  let root, $, cv, ctx, W = 600, H = 500, L = {}, picker;
  let risk = CG.store.get('pk2.risk', 'medium');
  let balls = [], pegFlash = new Map(), binBump = new Array(ROWS + 1).fill(0), raf = null, autoT = null;
  let lastPeg = 0;

  function init(section) {
    root = section;
    section.innerHTML = `
      <div class="pl-wrap">
        <div class="pl-side">
          <div class="pl-card">
            <div class="pl-label">Risk</div>
            <div class="seg pl-risk">${['low', 'medium', 'high'].map((r) => `<button data-risk="${r}">${r[0].toUpperCase() + r.slice(1)}</button>`).join('')}</div>
            <div class="pl-label">Bet per ball</div>
            <div data-k="bet"></div>
            <button class="btn gold big pl-drop" data-a="drop">Drop Ball <kbd>␣</kbd></button>
            <button class="btn ghost toggle" data-a="auto">⟳ Auto-drop</button>
            <div class="pl-stats"><span>In play <b data-k="live">0</b></span><span>Session <b data-k="net">0</b></span></div>
          </div>
          <div class="pl-card">
            <div class="pl-label">Recent</div>
            <div class="pl-recent" data-k="recent"></div>
          </div>
        </div>
        <div class="pl-board felt"><canvas></canvas></div>
      </div>`;
    $ = (k) => section.querySelector(`[data-k=${k}]`);
    cv = section.querySelector('canvas');
    ctx = cv.getContext('2d');
    picker = CG.betPicker($('bet'), BETS, CG.store.get('pk2.bet', 20), (v) => CG.store.set('pk2.bet', v));
    section.querySelectorAll('[data-risk]').forEach((b) => (b.onclick = () => setRisk(b.dataset.risk)));
    section.querySelector('[data-a=drop]').onclick = drop;
    section.querySelector('[data-a=auto]').onclick = toggleAuto;
    setRisk(risk, true);
    window.addEventListener('resize', () => root.classList.contains('active') && resize());
  }
  let net = 0;

  function enter() {
    resize();
    start();
  }
  function leave() {
    stopAuto();
  }

  function setRisk(r, silent) {
    if (balls.length && !silent) return CG.toast('Wait for the balls to land');
    risk = r;
    CG.store.set('pk2.risk', r);
    root.querySelectorAll('[data-risk]').forEach((b) => b.classList.toggle('on', b.dataset.risk === r));
    if (!silent) CG.sfx.play('click');
    draw();
  }

  function resize() {
    const box = root.querySelector('.pl-board');
    W = box.clientWidth;
    H = box.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr;
    cv.height = H * dpr;
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const binH = Math.max(30, Math.min(46, H * 0.08));
    const top = H * 0.08;
    const usableH = H - top - binH - 26;
    const s = Math.min((W - 30) / (ROWS + 2), usableH / (ROWS - 0.2));
    L = { s, cx: W / 2, top, rowH: s * 0.98, pegR: Math.max(2.5, s * 0.1), ballR: Math.max(4.5, s * 0.22), binH };
    L.binY = L.top + (ROWS - 1) * L.rowH + s * 0.75;
    draw();
  }

  const pegX = (r, j) => L.cx + (j - (r + 2) / 2) * L.s;
  const pegY = (r) => L.top + r * L.rowH;

  function binColor(i) {
    const d = Math.abs(i - ROWS / 2) / (ROWS / 2); // 0 center → 1 edge
    const hue = 50 - d * 52; // gold → red
    return `hsl(${hue}, 95%, ${55 - d * 6}%)`;
  }

  function draw() {
    if (!L.s) return;
    ctx.clearRect(0, 0, W, H);
    const now = performance.now();
    // pegs
    for (let r = 0; r < ROWS; r++)
      for (let j = 0; j < r + 3; j++) {
        const x = pegX(r, j), y = pegY(r);
        const f = pegFlash.get(r * 100 + j);
        const k = f ? Math.max(0, 1 - (now - f) / 350) : 0;
        if (k <= 0 && f) pegFlash.delete(r * 100 + j);
        if (k > 0) {
          ctx.fillStyle = `rgba(242,199,110,${0.35 * k})`;
          ctx.beginPath();
          ctx.arc(x, y, L.pegR * (2 + 2 * k), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = k > 0 ? '#fff4d1' : 'rgba(255,255,255,.85)';
        ctx.beginPath();
        ctx.arc(x, y, L.pegR * (1 + k * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    // bins
    const m = MULTS[risk];
    for (let i = 0; i <= ROWS; i++) {
      const x = L.cx + (i - ROWS / 2) * L.s;
      const bump = binBump[i] ? Math.max(0, 1 - (now - binBump[i]) / 400) : 0;
      const w = L.s * 0.9, h = L.binH;
      const y = L.binY + Math.sin(bump * Math.PI) * 8;
      ctx.fillStyle = binColor(i);
      ctx.shadowColor = binColor(i);
      ctx.shadowBlur = bump ? 22 * bump : 0;
      roundRect(x - w / 2, y, w, h, 6);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      roundRect(x - w / 2, y + h - 5, w, 5, 3);
      ctx.fill();
      ctx.fillStyle = '#1b1405';
      ctx.font = `800 ${Math.min(14, w * 0.3)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m[i] + (m[i] < 100 ? '×' : ''), x, y + h / 2 - 1);
    }
    // balls
    for (const b of balls) {
      const g = ctx.createRadialGradient(b.x - L.ballR * 0.3, b.y - L.ballR * 0.3, 1, b.x, b.y, L.ballR);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.5, '#ff7d8a');
      g.addColorStop(1, '#b3122b');
      ctx.fillStyle = g;
      ctx.shadowColor = 'rgba(255,93,108,.7)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(b.x, b.y, L.ballR, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function start() {
    if (raf) return;
    const frame = (now) => {
      update(now);
      draw();
      if (balls.length || pegFlash.size || binBump.some((t) => t && now - t < 400) || root.classList.contains('active')) raf = requestAnimationFrame(frame);
      else raf = null;
    };
    raf = requestAnimationFrame(frame);
  }

  const SEG = 125; // ms per peg hop
  function update(now) {
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      const t = Math.max(0, (now - b.t0) / SEG);
      const seg = Math.floor(t);
      const u = t - seg;
      if (seg >= b.pts.length - 1) {
        land(b);
        balls.splice(i, 1);
        continue;
      }
      const a = b.pts[seg], c = b.pts[seg + 1];
      b.x = a.x + (c.x - a.x) * u;
      const hop = seg === 0 ? 0 : L.s * 0.35;
      b.y = a.y + (c.y - a.y) * u * u - hop * 4 * u * (1 - u) * 0.6;
      if (seg !== b.lastSeg) {
        b.lastSeg = seg;
        if (seg > 0 && seg <= ROWS) {
          pegFlash.set((seg - 1) * 100 + b.pegs[seg - 1], now);
          if (now - lastPeg > 35) {
            CG.sfx.play('peg');
            lastPeg = now;
          }
        }
      }
    }
    $('live').textContent = balls.length;
  }

  function drop() {
    const bet = picker.get();
    if (!CG.wager('plinko', bet)) {
      stopAuto();
      CG.toast('Not enough chips — lower the bet or grab free chips 🎁');
      CG.sfx.play('bad');
      return;
    }
    net -= bet;
    renderNet();
    // decide the path up-front, then animate it
    let off = 0;
    const pts = [{ x: L.cx + (Math.random() - 0.5) * 4, y: L.top - L.s * 0.9 }];
    const pegs = [];
    for (let r = 0; r < ROWS; r++) {
      // peg index hit on row r: offset 'off' (in half-steps) maps to j
      const j = off / 2 + (r + 2) / 2;
      pegs.push(j);
      pts.push({ x: pegX(r, j) + (Math.random() - 0.5) * L.s * 0.08, y: pegY(r) - L.pegR - L.ballR });
      off += Math.random() < 0.5 ? -1 : 1;
    }
    const bin = off / 2 + ROWS / 2;
    pts.push({ x: L.cx + (bin - ROWS / 2) * L.s, y: L.binY - L.ballR + 4 });
    balls.push({ pts, pegs, bin, bet, t0: performance.now(), x: pts[0].x, y: pts[0].y, risk });
    CG.sfx.play('click');
    start();
  }

  function land(b) {
    binBump[b.bin] = performance.now();
    const mult = MULTS[b.risk][b.bin];
    const pay = Math.round(b.bet * mult);
    if (pay) CG.win('plinko', pay, b.bet);
    net += pay;
    renderNet();
    CG.sfx.play(mult >= 10 ? 'big' : mult >= 1 ? 'chip' : 'tick');
    if (mult >= 3) {
      const r = cv.getBoundingClientRect();
      const fake = { getBoundingClientRect: () => ({ left: r.left + b.x, top: r.top + L.binY, width: 0, height: 0 }) };
      CG.coinBurst(fake, Math.min(40, Math.round(mult * 2)));
    }
    const pill = document.createElement('span');
    pill.className = 'pl-pill';
    pill.style.background = binColor(b.bin);
    pill.textContent = mult + '×';
    $('recent').prepend(pill);
    while ($('recent').children.length > 12) $('recent').lastChild.remove();
  }

  function renderNet() {
    const el = $('net');
    el.textContent = (net >= 0 ? '+' : '') + CG.fmt(net);
    el.style.color = net > 0 ? 'var(--good)' : net < 0 ? 'var(--bad)' : '';
  }

  function toggleAuto() {
    if (autoT) return stopAuto();
    root.querySelector('[data-a=auto]').classList.add('on');
    drop();
    autoT = setInterval(drop, 420);
  }
  function stopAuto() {
    clearInterval(autoT);
    autoT = null;
    root?.querySelector('[data-a=auto]').classList.remove('on');
  }

  function onKey(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      drop();
    } else if (e.key.toLowerCase() === 'a') toggleAuto();
  }

  CG.games.plinko = {
    title: 'Plinko',
    init,
    enter,
    leave,
    onKey,
    stat() {
      const g = CG.profile.games.plinko;
      return g && g.plays ? `Balls <b>${g.plays}</b> · Best <b>+${CG.fmt(g.biggest)}</b>` : `Up to <b>170×</b> on high risk`;
    },
    _test: { MULTS, ROWS },
  };
})();
