<div align="center">

# ♠ Midnight Card Club ♥

**Solitaire · Blackjack · Texas Hold'em: three classic card games, one gorgeous table, zero installs.**

![HTML5](https://img.shields.io/badge/HTML5-no%20build%20step-e34f26?style=flat-square&logo=html5&logoColor=white)
![Vanilla JS](https://img.shields.io/badge/JavaScript-vanilla-f7df1e?style=flat-square&logo=javascript&logoColor=black)
![Dependencies](https://img.shields.io/badge/dependencies-0-3fd58b?style=flat-square)
![Mobile](https://img.shields.io/badge/mobile-friendly-5aa9ff?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-c99a3b?style=flat-square)

### [▶ Play now](https://dawmo1.github.io/cards/)

<img src="docs/lobby.jpg" alt="Midnight Card Club lobby" width="860">

</div>

---

## 🎴 The games

<table>
<tr>
<td width="50%" valign="top">

### 🂡 Solitaire (Klondike)
<img src="docs/solitaire.jpg" alt="Solitaire">

- **Drag & drop** whole runs of cards, or just **tap a card** and it jumps to the best spot
- Draw-1 or Draw-3 modes
- Unlimited **undo**, **hints**, timer, moves, and Windows-style scoring
- One-click **auto-finish** once every card is face up
- The classic **bouncing-card victory cascade** 🎉

</td>
<td width="50%" valign="top">

### 🃏 Blackjack
<img src="docs/blackjack.jpg" alt="Blackjack">

- 6-deck shoe with a cut card and reshuffles
- **Hit, Stand, Double, Split** (up to 4 hands)
- Blackjack pays **3:2**, dealer stands on all 17s
- Dealer peeks for blackjack
- Chips fly from your rack to the betting circle

</td>
</tr>
<tr>
<td colspan="2" valign="top">

### ♠ Texas Hold'em
<img src="docs/poker.jpg" alt="Texas Hold'em">

- **No-limit** Hold'em, you vs. three AI rivals:
  - 🦊 **Lucky Lou**, loose and lively
  - 🐺 **Stone Cold Sue**, tight and patient
  - 🐙 **Bluffing Bo**, aggressive and loves a bluff
- The bots decide using **Monte-Carlo equity simulation** plus pot odds, each with their own aggression, looseness, and bluff frequency
- Correct **side pots**, split pots, and returned uncalled bets
- Showdowns name each hand (*"Full House, Kings over Twos"*) and **highlight the winning five cards**
- Raise slider with **Min / ½ Pot / Pot / All-in** shortcuts

</td>
</tr>
</table>

## ✨ Extras

- 💰 **Shared bankroll.** Your chips carry over between Blackjack and Hold'em and are saved in your browser. Broke? Rebuy with one click.
- 🔊 **Synthesized sound effects** (card snaps, chip clinks, win fanfares) made with the Web Audio API, so the repo ships no audio files. Mute anytime.
- 🃏 **All cards are pure HTML/CSS** with real pip layouts, 3D flip animations, and container-query scaling from phone to 4K.
- 📱 **Responsive** and touch-friendly.
- ⌨️ **Keyboard shortcuts** everywhere.

## 🚀 Play it

No build, no install, no dependencies. Open `index.html` in a browser:

```bash
git clone https://github.com/dawmo1/cards && cd cards
open index.html          # macOS (or double-click the file)
```

Or serve it locally:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

**GitHub Pages:** go to *Settings → Pages → Deploy from branch → `main` / root* and the club goes live.

## ⌨️ Controls

| Where | Keys |
|---|---|
| Lobby | `1` Solitaire · `2` Blackjack · `3` Hold'em · `Esc` back to lobby |
| Solitaire | `Space` draw · `Ctrl/⌘+Z` undo · `H` hint · `N` new game |
| Blackjack | `Space` deal · `H` hit · `S` stand · `D` double · `P` split |
| Hold'em | `Space` deal / check-call · `F` fold · `C` check/call · `R` raise |

## 🗂 Project structure

```
cards/
├── index.html          # app shell + lobby
├── css/style.css       # theme, cards, chips, tables
├── js/
│   ├── core.js         # deck, card rendering, sound synth, bankroll, confetti
│   ├── solitaire.js    # Klondike engine + drag/drop + victory cascade
│   ├── blackjack.js    # shoe, hand logic, splits/doubles, payouts
│   ├── poker.js        # hand evaluator, equity sim, AI, side pots
│   └── app.js          # routing, lobby, keyboard shortcuts
└── docs/               # screenshots
```

## 🧪 Under the hood

- **Shuffling** uses Fisher–Yates driven by `crypto.getRandomValues`.
- **Poker hand evaluation** scores every 5-card subset of the 7 available cards and packs category + kickers into one comparable integer, so ties and kickers resolve correctly (including the A-2-3-4-5 wheel).
- **Bot equity** comes from about 250 random run-outs of the board and opponents' hands per decision.
- **Side pots** are built from each player's total contribution, level by level, so short all-ins only win what they could cover.

## 📜 License

[MIT](LICENSE). Shuffle up and deal.
