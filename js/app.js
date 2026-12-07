/* App shell: lobby, routing, global keys */
(function () {
  'use strict';
  const CG = window.CG;
  const ORDER = ['solitaire', 'blackjack', 'poker'];
  const inited = {};
  let current = 'menu';

  function show(name) {
    if (name !== 'menu' && !CG.games[name]) name = 'menu';
    if (name === current && inited[name] !== undefined) return;
    if (current !== 'menu') CG.games[current]?.leave?.();
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
    document.getElementById('lobbyBtn').hidden = name === 'menu';
    document.getElementById('crumb').textContent = name === 'menu' ? '' : '/ ' + CG.games[name].title;
    current = name;
    if (name === 'menu') {
      renderStats();
      document.title = 'Midnight Card Club — Solitaire · Blackjack · Poker';
    } else {
      const g = CG.games[name];
      if (!inited[name]) {
        g.init(document.getElementById('screen-' + name));
        inited[name] = true;
      }
      // let layout settle before games measure the screen
      requestAnimationFrame(() => g.enter());
      document.title = g.title + ' — Midnight Card Club';
    }
    if (location.hash.slice(1) !== (name === 'menu' ? '' : name)) {
      history.pushState(null, '', name === 'menu' ? location.pathname + location.search : '#' + name);
    }
  }

  function renderStats() {
    document.querySelectorAll('[data-stat]').forEach((el) => (el.innerHTML = CG.games[el.dataset.stat].stat()));
  }

  function buildLobbyArt() {
    document.querySelectorAll('[data-fan]').forEach((fan) => {
      fan.dataset.fan.split(',').forEach((code) => {
        const card = { id: 'fan' + code, rank: parseInt(code, 10), suit: code.slice(-1) };
        fan.appendChild(CG.cardEl(card, true));
      });
    });
    const fl = document.querySelector('.floaters');
    for (let i = 0; i < 14; i++) {
      const c = { id: 'fl' + i, rank: 1 + CG.rand(13), suit: CG.SUIT_ORDER[CG.rand(4)] };
      const el = CG.cardEl(c, Math.random() < 0.7);
      el.style.left = Math.random() * 100 + '%';
      el.style.setProperty('--r0', Math.random() * 360 - 180 + 'deg');
      el.style.setProperty('--r1', Math.random() * 360 - 180 + 'deg');
      el.style.animationDuration = 18 + Math.random() * 22 + 's';
      el.style.animationDelay = -Math.random() * 40 + 's';
      fl.appendChild(el);
    }
    document.querySelectorAll('.tile').forEach((t) => {
      t.addEventListener('pointermove', (e) => {
        const r = t.getBoundingClientRect();
        t.style.setProperty('--mx', ((e.clientX - r.left) / r.width) * 100 + '%');
      });
    });
  }

  function boot() {
    buildLobbyArt();
    CG.bank.render();
    const mute = document.getElementById('muteBtn');
    const syncMute = () => (mute.textContent = CG.sfx.muted ? '🔇' : '🔊');
    syncMute();
    mute.onclick = () => {
      CG.sfx.toggle();
      syncMute();
      CG.sfx.play('click');
    };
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
        if (n >= 1 && n <= 3) show(ORDER[n - 1]);
        return;
      }
      if (e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) e.preventDefault();
      CG.games[current]?.onKey?.(e);
    });
    renderStats();
    const start = location.hash.slice(1);
    if (CG.games[start]) {
      current = 'menu';
      history.replaceState(null, '', location.pathname + location.search);
      show(start);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
