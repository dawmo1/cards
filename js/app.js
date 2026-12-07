/* App shell: lobby, routing, global keys */
(function () {
  'use strict';
  const CG = window.CG;
  const ORDER = ['roulette', 'blackjack', 'poker', 'slots', 'videopoker', 'plinko', 'solitaire'];
  const inited = {};
  let current = 'menu';

  function show(name) {
    if (name !== 'menu' && !CG.games[name]) name = 'menu';
    if (name === current && (name === 'menu' || inited[name])) return;
    if (current !== 'menu') CG.games[current]?.leave?.();
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
    document.getElementById('lobbyBtn').hidden = name === 'menu';
    document.getElementById('crumb').textContent = name === 'menu' ? '' : '/ ' + CG.games[name].title;
    document.body.dataset.screen = name;
    current = name;
    if (name === 'menu') {
      renderLobby();
      document.title = 'Midnight Card Club — Casino';
    } else {
      const g = CG.games[name];
      if (!inited[name]) {
        g.init(document.getElementById('screen-' + name));
        inited[name] = true;
      }
      requestAnimationFrame(() => g.enter());
      document.title = g.title + ' — Midnight Card Club';
    }
    if (location.hash.slice(1) !== (name === 'menu' ? '' : name)) {
      history.pushState(null, '', name === 'menu' ? location.pathname + location.search : '#' + name);
    }
  }

  function renderLobby() {
    document.querySelectorAll('[data-stat]').forEach((el) => (el.innerHTML = CG.games[el.dataset.stat].stat()));
    const P = CG.profile;
    const li = CG.levelInfo();
    const q = (k) => document.querySelector(`[data-pp=${k}]`);
    q('level').textContent = li.level;
    q('xp').innerHTML = `<div class="xpbar"><i style="width:${Math.round(li.pct * 100)}%"></i></div><span>${CG.fmt(li.into)} / ${CG.fmt(li.need)} XP</span>`;
    document.querySelector('.pp-ring').style.setProperty('--p', li.pct);
    q('bank').textContent = CG.fmt(CG.bank.get());
    q('wagered').textContent = CG.fmt(P.wagered);
    q('biggest').innerHTML = P.biggest ? `+${CG.fmt(P.biggest)} <small>${CG.games[P.biggestGame]?.title || ''}</small>` : '—';
    CG.renderHUD();
  }

  function buildLobbyArt() {
    document.querySelectorAll('[data-fan]').forEach((fan) => {
      fan.dataset.fan.split(',').forEach((code) => {
        const card = { id: 'fan' + code + Math.random(), rank: parseInt(code, 10), suit: code.slice(-1) };
        fan.appendChild(CG.cardEl(card, true));
      });
    });
    const fl = document.querySelector('.floaters');
    for (let i = 0; i < 14; i++) {
      let el;
      if (i % 3 === 0) {
        el = CG.chipEl([5, 25, 100, 500, 1000][CG.rand(5)]);
        el.classList.add('float-chip');
      } else el = CG.cardEl({ id: 'fl' + i, rank: 1 + CG.rand(13), suit: CG.SUIT_ORDER[CG.rand(4)] }, Math.random() < 0.7);
      el.style.left = Math.random() * 100 + '%';
      el.style.setProperty('--r0', Math.random() * 360 - 180 + 'deg');
      el.style.setProperty('--r1', Math.random() * 360 - 180 + 'deg');
      el.style.animationDuration = 18 + Math.random() * 22 + 's';
      el.style.animationDelay = -Math.random() * 40 + 's';
      fl.appendChild(el);
    }
    // marquee light bulbs around the sign
    const bulbs = document.querySelector('.marquee-bulbs');
    for (let i = 0; i < 64; i++) bulbs.appendChild(document.createElement('i'));
    layoutBulbs();
    window.addEventListener('resize', layoutBulbs);
    // mini plinko art
    const mp = document.querySelector('.mini-plinko');
    for (let r = 0; r < 6; r++)
      for (let j = 0; j < r + 3; j++) {
        const d = document.createElement('i');
        d.style.left = 50 + (j - (r + 2) / 2) * 13 + '%';
        d.style.top = 14 + r * 13 + '%';
        mp.appendChild(d);
      }
    const ball = document.createElement('b');
    mp.appendChild(ball);
    document.querySelectorAll('.tile').forEach((t) => {
      t.addEventListener('pointermove', (e) => {
        const r = t.getBoundingClientRect();
        t.style.setProperty('--mx', ((e.clientX - r.left) / r.width) * 100 + '%');
        t.style.setProperty('--rx', ((e.clientY - r.top) / r.height - 0.5) * -6 + 'deg');
        t.style.setProperty('--ry', ((e.clientX - r.left) / r.width - 0.5) * 8 + 'deg');
      });
      t.addEventListener('pointerleave', () => {
        t.style.setProperty('--rx', '0deg');
        t.style.setProperty('--ry', '0deg');
      });
    });
  }

  function layoutBulbs() {
    const m = document.querySelector('.marquee');
    const bulbs = [...document.querySelectorAll('.marquee-bulbs i')];
    const w = m.offsetWidth, h = m.offsetHeight;
    const per = 2 * (w + h);
    bulbs.forEach((b, i) => {
      let d = (i / bulbs.length) * per;
      let x, y;
      if (d < w) (x = d), (y = 0);
      else if ((d -= w) < h) (x = w), (y = d);
      else if ((d -= h) < w) (x = w - d), (y = h);
      else (d -= w), (x = 0), (y = h - d);
      b.style.left = x + 'px';
      b.style.top = y + 'px';
      b.style.animationDelay = (i % 3) * 0.25 + 's';
    });
  }

  function boot() {
    buildLobbyArt();
    CG.bank.render();
    CG.renderHUD();
    const mute = document.getElementById('muteBtn');
    const syncMute = () => (mute.textContent = CG.sfx.muted ? '🔇' : '🔊');
    syncMute();
    mute.onclick = () => {
      CG.sfx.toggle();
      syncMute();
      CG.sfx.play('click');
    };
    document.getElementById('bonusBtn').onclick = () => {
      if (!CG.claimBonus()) CG.toast('Free chips recharge every 10 minutes ⏳');
      if (current === 'menu') renderLobby();
    };
    document.querySelector('[data-pp=bonus]').onclick = () => document.getElementById('bonusBtn').click();
    document.querySelectorAll('[data-game]').forEach((b) =>
      b.addEventListener('click', () => {
        CG.sfx.play('card');
        show(b.dataset.game);
      })
    );
    document.querySelectorAll('[data-go=menu]').forEach((b) => {
      b.addEventListener('click', () => show('menu'));
      b.addEventListener('keydown', (e) => e.key === 'Enter' && show('menu'));
    });
    window.addEventListener('popstate', () => show(location.hash.slice(1) || 'menu'));
    document.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea')) return;
      if (e.key === 'Escape') return show('menu');
      if (current === 'menu') {
        const n = +e.key;
        if (n >= 1 && n <= ORDER.length) show(ORDER[n - 1]);
        return;
      }
      if (e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) e.preventDefault();
      CG.games[current]?.onKey?.(e);
    });
    // keep lobby numbers fresh when the wallet changes
    setInterval(() => current === 'menu' && document.visibilityState === 'visible' && renderLobby(), 2000);
    document.body.dataset.screen = 'menu';
    renderLobby();
    const start = location.hash.slice(1);
    if (CG.games[start]) {
      history.replaceState(null, '', location.pathname + location.search);
      show(start);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
