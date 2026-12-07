/* Casino layer: one wallet for every game, XP & levels, free chips, big-win celebrations */
(function () {
  'use strict';
  const CG = window.CG;

  /* ---------- Profile ---------- */
  const DEF = { xp: 0, level: 1, wagered: 0, won: 0, biggest: 0, biggestGame: '', spins: 0, games: {} };
  const P = (CG.profile = Object.assign({}, DEF, CG.store.get('profile', {})));
  const save = () => CG.store.set('profile', P);

  // Total XP needed to *reach* level L (L>=1). Gentle curve: 400, 1200, 2400, 4000…
  const xpFor = (L) => 200 * (L - 1) * L;
  CG.levelInfo = function () {
    const cur = xpFor(P.level), next = xpFor(P.level + 1);
    return { level: P.level, xp: P.xp, into: P.xp - cur, need: next - cur, pct: (P.xp - cur) / (next - cur) };
  };

  function gameStat(game) {
    return (P.games[game] = P.games[game] || { wagered: 0, won: 0, plays: 0, biggest: 0 });
  }

  function addXP(n) {
    P.xp += Math.max(1, Math.round(n));
    let leveled = false;
    while (P.xp >= xpFor(P.level + 1)) {
      P.level++;
      leveled = true;
      const reward = 100 * P.level;
      setTimeout(() => {
        CG.bank.add(reward);
        CG.levelUp(P.level, reward);
      }, 600);
    }
    renderLevel(leveled);
  }

  /** Take a stake from the wallet. Returns false if you can't afford it. */
  CG.wager = function (game, amt) {
    amt = Math.round(amt);
    if (amt <= 0) return true;
    if (amt > CG.bank.get()) return false;
    CG.bank.add(-amt);
    P.wagered += amt;
    const g = gameStat(game);
    g.wagered += amt;
    g.plays++;
    addXP(amt / 2);
    save();
    return true;
  };

  /** Record a stake that was already taken elsewhere (e.g. poker pots). */
  CG.trackWager = function (game, amt) {
    if (amt <= 0) return;
    P.wagered += amt;
    gameStat(game).wagered += amt;
    addXP(amt / 2);
    save();
  };

  /** Pay out a win. `stake` lets us decide whether to throw a party. */
  CG.win = function (game, amt, stake = 0, opts = {}) {
    amt = Math.round(amt);
    if (amt <= 0) return;
    if (!opts.noCredit) CG.bank.add(amt);
    P.won += amt;
    const g = gameStat(game);
    g.won += amt;
    const profit = amt - stake;
    if (profit > g.biggest) g.biggest = profit;
    if (profit > P.biggest) {
      P.biggest = profit;
      P.biggestGame = game;
    }
    save();
    const mult = stake ? amt / stake : 0;
    if (!opts.quiet && stake && mult >= 10) CG.bigWin(amt, mult);
  };

  /* ---------- Free chips ---------- */
  const BONUS_EVERY = 10 * 60 * 1000;
  CG.bonusAmount = () => 250 + 50 * P.level;
  function bonusReadyIn() {
    const last = CG.store.get('bonusAt', 0);
    return Math.max(0, last + BONUS_EVERY - Date.now());
  }
  CG.claimBonus = function () {
    if (bonusReadyIn() > 0) return false;
    CG.store.set('bonusAt', Date.now());
    const amt = CG.bonusAmount();
    CG.bank.add(amt);
    CG.sfx.play('big');
    CG.coinBurst(document.getElementById('bonusBtn'), 30);
    CG.toast(`🎁 +${CG.fmt(amt)} free chips!`);
    renderBonus();
    return true;
  };
  function renderBonus() {
    const b = document.getElementById('bonusBtn');
    if (!b) return;
    const ms = bonusReadyIn();
    b.classList.toggle('ready', ms === 0);
    const lbl = b.querySelector('.lbl');
    if (ms === 0) lbl.textContent = `+${CG.fmt(CG.bonusAmount())}`;
    else {
      const s = Math.ceil(ms / 1000);
      lbl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
  }
  setInterval(renderBonus, 1000);

  /* ---------- Level badge ---------- */
  function renderLevel(pulse) {
    const el = document.getElementById('levelBadge');
    if (!el) return;
    const li = CG.levelInfo();
    el.querySelector('b').textContent = li.level;
    el.style.setProperty('--p', Math.min(1, li.pct));
    el.title = `Level ${li.level} · ${CG.fmt(li.into)} / ${CG.fmt(li.need)} XP to next level`;
    if (pulse) {
      el.classList.remove('pulse');
      void el.offsetWidth;
      el.classList.add('pulse');
    }
  }
  CG.renderHUD = function () {
    renderLevel(false);
    renderBonus();
  };

  /* ---------- Coin shower canvas ---------- */
  const coins = [];
  let coinRaf = null;
  function coinCanvas() {
    const cv = document.getElementById('fx2');
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== innerWidth * dpr) {
      cv.width = innerWidth * dpr;
      cv.height = innerHeight * dpr;
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { cv, ctx };
  }
  function drawCoin(ctx, c) {
    const w = Math.abs(Math.cos(c.flip)) * c.r;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    const g = ctx.createLinearGradient(-c.r, -c.r, c.r, c.r);
    g.addColorStop(0, '#fff2bf');
    g.addColorStop(0.45, '#f2c76e');
    g.addColorStop(1, '#a8741f');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1, w), c.r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,80,10,.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (w > c.r * 0.4) {
      ctx.fillStyle = 'rgba(120,80,10,.75)';
      ctx.font = `bold ${c.r * 1.1}px Georgia`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.scale(w / c.r, 1);
      ctx.fillText('♠', 0, 1);
    }
    ctx.restore();
  }
  function coinLoop() {
    const { cv, ctx } = coinCanvas();
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      c.vy += 0.42;
      c.x += c.vx;
      c.y += c.vy;
      c.flip += c.vf;
      c.rot += c.vr;
      if (c.y > innerHeight + 40) coins.splice(i, 1);
      else drawCoin(ctx, c);
    }
    if (coins.length) {
      cv.classList.add('on');
      coinRaf = requestAnimationFrame(coinLoop);
    } else {
      cv.classList.remove('on');
      coinRaf = null;
    }
  }
  CG.coinBurst = function (fromEl, n = 40) {
    let x = innerWidth / 2, y = innerHeight / 2;
    if (fromEl) {
      const r = fromEl.getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top + r.height / 2;
    }
    for (let i = 0; i < n; i++) {
      coins.push({
        x, y,
        vx: (Math.random() - 0.5) * 14,
        vy: -Math.random() * 13 - 4,
        r: 9 + Math.random() * 7,
        flip: Math.random() * 6, vf: 0.15 + Math.random() * 0.2,
        rot: Math.random(), vr: (Math.random() - 0.5) * 0.1,
      });
    }
    if (!coinRaf) coinLoop();
  };
  CG.coinRain = function (seconds = 3, rate = 6) {
    const end = performance.now() + seconds * 1000;
    (function drip() {
      for (let i = 0; i < rate; i++)
        coins.push({
          x: Math.random() * innerWidth, y: -30 - Math.random() * 60,
          vx: (Math.random() - 0.5) * 2, vy: Math.random() * 3,
          r: 10 + Math.random() * 9,
          flip: Math.random() * 6, vf: 0.12 + Math.random() * 0.2,
          rot: 0, vr: (Math.random() - 0.5) * 0.05,
        });
      if (!coinRaf) coinLoop();
      if (performance.now() < end) setTimeout(drip, 60);
    })();
  };

  /* ---------- Big win overlay ---------- */
  CG.bigWin = function (amt, mult) {
    const tier = mult >= 100 ? ['EPIC WIN', 'epic'] : mult >= 25 ? ['MEGA WIN', 'mega'] : ['BIG WIN', 'big'];
    document.querySelector('.bigwin')?.remove();
    const el = document.createElement('div');
    el.className = 'bigwin ' + tier[1];
    el.innerHTML = `<div class="bw-rays"></div><div class="bw-inner">
        <div class="bw-title">${tier[0]}</div>
        <div class="bw-amt">0</div>
        <div class="bw-mult">${mult.toFixed(mult < 100 ? 1 : 0)}× your bet</div>
        <div class="bw-tap">tap to continue</div></div>`;
    document.body.appendChild(el);
    CG.sfx.play('big');
    setTimeout(() => CG.sfx.play('big'), 450);
    CG.coinRain(tier[1] === 'big' ? 2.2 : 3.6, tier[1] === 'epic' ? 10 : 6);
    const amtEl = el.querySelector('.bw-amt');
    const t0 = performance.now();
    const dur = tier[1] === 'big' ? 1600 : 2600;
    (function tick(t) {
      const k = Math.min(1, (t - t0) / dur);
      amtEl.textContent = CG.fmt(amt * (1 - Math.pow(1 - k, 3)));
      if (k < 1 && el.isConnected) requestAnimationFrame(tick);
    })(t0);
    const close = () => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 400);
    };
    el.addEventListener('pointerdown', close);
    setTimeout(close, dur + 2600);
  };

  CG.levelUp = function (level, reward) {
    const el = document.createElement('div');
    el.className = 'levelup';
    el.innerHTML = `<div class="lu-star">★</div><div><b>Level ${level}!</b><span>+${CG.fmt(reward)} chips reward</span></div>`;
    document.body.appendChild(el);
    CG.sfx.play('win');
    CG.coinBurst(document.getElementById('levelBadge'), 25);
    setTimeout(() => el.classList.add('out'), 3200);
    setTimeout(() => el.remove(), 3700);
  };

  /* ---------- Shared bet-amount picker (used by machine games) ---------- */
  CG.betPicker = function (container, values, initial, onChange) {
    let idx = Math.max(0, values.indexOf(initial));
    container.classList.add('betpick');
    container.innerHTML = `<button class="bp-btn" data-d="-1" aria-label="Lower bet">−</button>
      <div class="bp-val"><small>BET</small><b></b></div>
      <button class="bp-btn" data-d="1" aria-label="Raise bet">+</button>`;
    const val = container.querySelector('b');
    const api = {
      get: () => values[idx],
      set(v) {
        const i = values.indexOf(v);
        if (i >= 0) idx = i;
        render();
      },
      disable(d) {
        container.querySelectorAll('button').forEach((b) => (b.disabled = d));
      },
    };
    function render() {
      val.textContent = CG.fmt(values[idx]);
      onChange && onChange(values[idx]);
    }
    container.querySelectorAll('.bp-btn').forEach(
      (b) =>
        (b.onclick = () => {
          idx = Math.max(0, Math.min(values.length - 1, idx + +b.dataset.d));
          CG.sfx.play('chip');
          render();
        })
    );
    render();
    return api;
  };
})();
