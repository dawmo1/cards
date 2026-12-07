/* Midnight Card Club — shared core: cards, sound, bank, effects */
(function () {
  'use strict';
  const CG = (window.CG = window.CG || {});

  /* ---------- Cards ---------- */
  const SUITS = {
    s: { sym: '♠', red: false, name: 'Spades' },
    h: { sym: '♥', red: true, name: 'Hearts' },
    d: { sym: '♦', red: true, name: 'Diamonds' },
    c: { sym: '♣', red: false, name: 'Clubs' },
  };
  const SUIT_ORDER = ['s', 'h', 'd', 'c'];
  const RANK_LABEL = [null, 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  // Classic pip layouts, [x%, y%] inside the pip box.
  const PIPS = {
    2: [[50, 0], [50, 100]],
    3: [[50, 0], [50, 50], [50, 100]],
    4: [[20, 0], [80, 0], [20, 100], [80, 100]],
    5: [[20, 0], [80, 0], [50, 50], [20, 100], [80, 100]],
    6: [[20, 0], [80, 0], [20, 50], [80, 50], [20, 100], [80, 100]],
    7: [[20, 0], [80, 0], [50, 25], [20, 50], [80, 50], [20, 100], [80, 100]],
    8: [[20, 0], [80, 0], [50, 25], [20, 50], [80, 50], [50, 75], [20, 100], [80, 100]],
    9: [[20, 0], [80, 0], [20, 33], [80, 33], [50, 50], [20, 67], [80, 67], [20, 100], [80, 100]],
    10: [[20, 0], [80, 0], [50, 17], [20, 33], [80, 33], [20, 67], [80, 67], [50, 83], [20, 100], [80, 100]],
  };

  let uid = 0;
  CG.SUITS = SUITS;
  CG.SUIT_ORDER = SUIT_ORDER;
  CG.rankLabel = (r) => RANK_LABEL[r];
  CG.isRed = (c) => SUITS[c.suit].red;
  CG.cardName = (c) => RANK_LABEL[c.rank] + SUITS[c.suit].sym;

  CG.newDeck = function (decks = 1) {
    const out = [];
    for (let d = 0; d < decks; d++)
      for (const s of SUIT_ORDER)
        for (let r = 1; r <= 13; r++) out.push({ id: 'c' + uid++, rank: r, suit: s });
    return out;
  };

  CG.rand = function (n) {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] % n;
  };

  CG.shuffle = function (a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = CG.rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  CG.cardEl = function (card, faceUp = true) {
    const el = document.createElement('div');
    const suit = SUITS[card.suit];
    el.className = 'card ' + (suit.red ? 'red' : 'black') + (faceUp ? '' : ' down');
    el.dataset.id = card.id;
    const r = RANK_LABEL[card.rank];
    const s = suit.sym;
    let center;
    if (card.rank === 1) {
      center = `<div class="ace">${s}</div>`;
    } else if (card.rank > 10) {
      center = `<div class="court"><span>${r}</span><i class="t">${s}</i><i class="b">${s}</i></div><div class="bigsuit">${s}</div>`;
    } else {
      center =
        '<div class="pips">' +
        PIPS[card.rank]
          .map(([x, y]) => `<span class="pip${y > 50 ? ' flip' : ''}" style="left:${x}%;top:${y}%">${s}</span>`)
          .join('') +
        `</div><div class="bigsuit">${s}</div>`;
    }
    el.innerHTML =
      `<div class="inner"><div class="front">` +
      `<div class="corner tl"><b>${r}</b><i>${s}</i></div>${center}` +
      `<div class="corner br"><b>${r}</b><i>${s}</i></div>` +
      `</div><div class="back"></div></div>`;
    el.setAttribute('aria-label', faceUp ? `${r} of ${suit.name}` : 'Face-down card');
    return el;
  };

  /** Animate an element flying from another element's position into its current spot. */
  CG.flyFrom = function (el, fromEl, opts = {}) {
    if (!fromEl || !el.animate) return Promise.resolve();
    const a = fromEl.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const dx = a.left + a.width / 2 - (b.left + b.width / 2);
    const dy = a.top + a.height / 2 - (b.top + b.height / 2);
    const rot = opts.rotate ?? (Math.random() * 30 - 15);
    const anim = el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(${opts.scale ?? 0.85})`, opacity: opts.fade ? 0 : 1 },
        { transform: 'translate(0,0) rotate(0) scale(1)', opacity: 1 },
      ],
      { duration: opts.duration ?? 380, easing: 'cubic-bezier(.2,.8,.2,1)' }
    );
    return anim.finished.catch(() => {});
  };

  CG.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  CG.fmt = (n) => Math.round(n).toLocaleString('en-US');

  /* ---------- Storage ---------- */
  CG.store = {
    get(k, d) {
      try {
        const v = localStorage.getItem('mcc.' + k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('mcc.' + k, JSON.stringify(v));
      } catch (e) {}
    },
  };

  /* ---------- Sound (tiny WebAudio synth, no assets) ---------- */
  CG.sfx = {
    muted: CG.store.get('muted', false),
    ctx: null,
    _ac() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    _tone(freq, dur, type = 'sine', vol = 0.15, delay = 0, slide = 0) {
      const ac = this._ac();
      if (!ac) return;
      const t = ac.currentTime + delay;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + dur + 0.05);
    },
    _noise(dur, vol = 0.2, freq = 3000, delay = 0) {
      const ac = this._ac();
      if (!ac) return;
      const t = ac.currentTime + delay;
      const len = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const f = ac.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq;
      f.Q.value = 0.8;
      const g = ac.createGain();
      g.gain.value = vol;
      src.connect(f).connect(g).connect(ac.destination);
      src.start(t);
    },
    play(type) {
      if (this.muted) return;
      try {
        switch (type) {
          case 'card': this._noise(0.07, 0.35, 2500 + Math.random() * 1500); break;
          case 'flip': this._noise(0.05, 0.25, 4200); break;
          case 'chip':
            this._tone(2400, 0.06, 'triangle', 0.08);
            this._tone(3100, 0.08, 'triangle', 0.06, 0.03);
            break;
          case 'click': this._tone(900, 0.04, 'square', 0.03); break;
          case 'tick': this._tone(1800 + Math.random() * 600, 0.025, 'square', 0.025); break;
          case 'peg': this._tone(600 + Math.random() * 900, 0.05, 'sine', 0.05); break;
          case 'reel':
            this._noise(0.06, 0.4, 900);
            this._tone(140, 0.09, 'sine', 0.14, 0, -40);
            break;
          case 'ding': this._tone(1568, 0.3, 'sine', 0.1); this._tone(2093, 0.4, 'sine', 0.06, 0.08); break;
          case 'bad': this._tone(220, 0.15, 'square', 0.05, 0, -80); break;
          case 'win':
            [523, 659, 784, 1047].forEach((f, i) => this._tone(f, 0.25, 'triangle', 0.12, i * 0.09));
            break;
          case 'big':
            [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this._tone(f, 0.35, 'triangle', 0.12, i * 0.08));
            break;
          case 'lose':
            [392, 330, 262].forEach((f, i) => this._tone(f, 0.25, 'sawtooth', 0.05, i * 0.12));
            break;
        }
      } catch (e) {}
    },
    toggle() {
      this.muted = !this.muted;
      CG.store.set('muted', this.muted);
      return this.muted;
    },
  };

  /* ---------- Bank (shared chips for Blackjack & Poker) ---------- */
  const START_BANK = 1000;
  CG.bank = {
    value: CG.store.get('bank', START_BANK),
    _shown: null,
    get() { return this.value; },
    set(v) {
      const old = this.value;
      this.value = Math.max(0, Math.round(v));
      CG.store.set('bank', this.value);
      this.render(this.value - old);
    },
    add(d) { this.set(this.value + d); },
    rebuy() { this.set(Math.max(this.value, START_BANK)); },
    render(delta = 0) {
      const el = document.getElementById('bankAmt');
      if (!el) return;
      const from = this._shown ?? this.value;
      const to = this.value;
      this._shown = to;
      const wrap = el.closest('.bank');
      if (delta && wrap) {
        wrap.classList.remove('up', 'down');
        void wrap.offsetWidth;
        wrap.classList.add(delta > 0 ? 'up' : 'down');
      }
      const t0 = performance.now();
      const dur = 450;
      const step = (t) => {
        const k = Math.min(1, (t - t0) / dur);
        el.textContent = CG.fmt(from + (to - from) * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    },
  };

  /* ---------- Chips ---------- */
  CG.CHIP_VALUES = [5, 25, 100, 500, 1000];
  CG.chipEl = function (v, tag = 'div') {
    const el = document.createElement(tag);
    el.className = 'chip v' + v;
    el.innerHTML = `<span>${v >= 1000 ? v / 1000 + 'K' : v}</span>`;
    return el;
  };
  /** Break an amount into chip denominations (max n chips) for display stacks. */
  CG.chipBreakdown = function (amt, max = 12) {
    const out = [];
    const vals = [...CG.CHIP_VALUES].reverse();
    for (const v of vals) {
      while (amt >= v && out.length < max) {
        out.push(v);
        amt -= v;
      }
    }
    return out.reverse();
  };
  CG.renderStack = function (container, amt) {
    container.innerHTML = '';
    CG.chipBreakdown(amt, 10).forEach((v, i) => {
      const c = CG.chipEl(v);
      c.style.setProperty('--i', i);
      container.appendChild(c);
    });
  };

  /* ---------- Toast ---------- */
  let toastT;
  CG.toast = function (msg, ms = 2200) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), ms);
  };

  /* ---------- Confetti ---------- */
  CG.confetti = function (count = 160) {
    const cv = document.getElementById('fx');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    cv.width = innerWidth * dpr;
    cv.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = ['#f2c76e', '#ffffff', '#d3263b', '#3fd58b', '#5aa9ff', '#c99a3b'];
    const parts = Array.from({ length: count }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 200,
      y: innerHeight * 0.45,
      vx: (Math.random() - 0.5) * 16,
      vy: -Math.random() * 16 - 6,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      w: 6 + Math.random() * 8,
      h: 4 + Math.random() * 6,
      c: colors[(Math.random() * colors.length) | 0],
      s: Math.random() < 0.15 ? ['♠', '♥', '♦', '♣'][(Math.random() * 4) | 0] : null,
    }));
    cv.classList.add('on');
    const t0 = performance.now();
    function frame(t) {
      const el = t - t0;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of parts) {
        p.vy += 0.38;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.globalAlpha = Math.max(0, 1 - el / 3200);
        ctx.fillStyle = p.c;
        if (p.s) {
          ctx.font = 'bold 20px Georgia';
          ctx.fillText(p.s, -7, 7);
        } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (el < 3300) requestAnimationFrame(frame);
      else {
        ctx.clearRect(0, 0, innerWidth, innerHeight);
        cv.classList.remove('on');
      }
    }
    requestAnimationFrame(frame);
  };
})();
