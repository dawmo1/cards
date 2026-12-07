<div align="center">

# ♠ Midnight Card Club ♥

**A whole casino in your browser: Roulette, Blackjack, Hold'em, Slots, Video Poker, Plinko and Solitaire, all sharing one wallet.**

![HTML5](https://img.shields.io/badge/HTML5-no%20build%20step-e34f26?style=flat-square&logo=html5&logoColor=white)
![Vanilla JS](https://img.shields.io/badge/JavaScript-vanilla-f7df1e?style=flat-square&logo=javascript&logoColor=black)
![Dependencies](https://img.shields.io/badge/dependencies-0-3fd58b?style=flat-square)
![Games](https://img.shields.io/badge/games-7-ff3d7f?style=flat-square)
![Mobile](https://img.shields.io/badge/mobile-friendly-5aa9ff?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-c99a3b?style=flat-square)

### [▶ Play now](https://dawmo1.github.io/cards/)

<img src="docs/lobby.jpg" alt="Midnight Card Club lobby" width="860">

</div>

---

## 💰 One wallet, seven games

Every chip you win or lose follows you from table to table. Your balance, level, and stats are saved in your browser.

- **Levels & XP.** Every chip you wager earns XP. Each level-up pays a chip reward that grows with your level.
- **Free chips.** 🎁 Claim a top-up every 10 minutes, so you can always get back in the game.
- **Big / Mega / Epic wins.** Hit 10×, 25×, or 100× your bet and the screen erupts in a coin shower.
- **Lobby stats.** Track your total wagered, biggest win, and per-game records.

<p align="center"><img src="docs/bigwin.jpg" alt="Mega win celebration" width="700"></p>

## 🎰 The games

<table>
<tr>
<td width="50%" valign="top">

### 🎡 Roulette
<img src="docs/roulette.jpg" alt="Roulette">

- European single-zero wheel drawn on canvas: the ball skates the track, drops, and bounces across the frets into its pocket
- Full layout: straight up (35:1), dozens & columns (2:1), red/black, odd/even, 1–18/19–36
- Hover any bet to see which numbers it covers
- Undo, rebet, double, plus a history strip with red/black/zero stats

</td>
<td width="50%" valign="top">

### 🍒 Midnight 7s (Slots)
<img src="docs/slots.jpg" alt="Slots">

- 5 reels × 3 rows, **10 paylines** drawn in neon when they hit
- **WILD** on reels 2–4, **⭐ scatters** pay anywhere
- 3+ scatters trigger **8–20 free spins with double wins** (and can retrigger)
- Reel "tease" when a feature is one star away
- Auto-spin, turbo, and an in-game paytable
- Tuned by simulation to about **95% return to player**

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🃏 Video Poker
<img src="docs/videopoker.jpg" alt="Video Poker">

- **Jacks or Better**, full-pay 9/6 table (about 99.5% with good play)
- 1–5 coins and four coin sizes. The Royal pays **4,000** at max coins
- Live paytable highlights your hand as it's dealt
- **Double or Nothing**: beat the dealer's card to double your win

</td>
<td width="50%" valign="top">

### 🔴 Plinko
<img src="docs/plinko.jpg" alt="Plinko">

- 12 rows of pegs, with **Low / Medium / High** risk (up to **170×**)
- Drop as many balls as you like at once, or auto-drop
- Pegs flash and chime as balls bounce past
- Every risk level returns about 99%, checked analytically

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🂡 Blackjack
<img src="docs/blackjack.jpg" alt="Blackjack">

- 6-deck shoe, **hit / stand / double / split** (up to 4 hands)
- Blackjack pays **3:2**, dealer stands on all 17s and peeks for blackjack

</td>
<td width="50%" valign="top">

### ♠ Texas Hold'em
<img src="docs/poker.jpg" alt="Texas Hold'em">

- No-limit, against 🦊 **Lucky Lou**, 🐺 **Stone Cold Sue**, and 🐙 **Bluffing Bo**
- The bots estimate their odds by simulating run-outs, each with its own personality
- Proper side pots, with the winning five cards highlighted

</td>
</tr>
<tr>
<td colspan="2" valign="top">

### 🃑 Solitaire (Klondike): Classic or Vegas
<img src="docs/solitaire.jpg" alt="Solitaire" width="49%">

- **Classic:** drag & drop or tap-to-move, draw 1/3, undo, hints, auto-finish, and the bouncing-card victory cascade
- **Vegas 💰:** pay 52 chips to deal and earn **5 chips for every card** you get onto the foundations. Clear the deck to win 260.

</td>
</tr>
</table>

## 🚀 Run it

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
| Lobby | `1`–`7` jump to a game · `Esc` back to lobby |
| Roulette | `Space` spin · `1`–`5` pick chip · `Backspace` undo · right-click a bet to remove it |
| Slots | `Space` spin · `A` auto-spin |
| Video Poker | `Space` deal/draw/collect · `1`–`5` hold · `G` double or nothing |
| Plinko | `Space` drop · `A` auto-drop |
| Blackjack | `Space` deal · `H` hit · `S` stand · `D` double · `P` split |
| Hold'em | `Space` deal / check-call · `F` fold · `C` check/call · `R` raise |
| Solitaire | `Space` draw · `Ctrl/⌘+Z` undo · `H` hint · `N` new game |

## 🗂 Project structure

```
cards/
├── index.html           # app shell + lobby
├── css/
│   ├── style.css        # theme, cards, chips, card tables
│   └── casino.css       # lobby, HUD, big wins, roulette/slots/video poker/plinko
├── js/
│   ├── core.js          # deck, card rendering, sound synth, wallet, confetti
│   ├── casino.js        # wagers & payouts, XP/levels, free chips, coin showers, big wins
│   ├── roulette.js      # canvas wheel & ball physics, betting layout
│   ├── slots.js         # reels, paylines, wilds, scatters, free spins
│   ├── videopoker.js    # Jacks or Better + double-or-nothing
│   ├── plinko.js        # peg board, multi-ball animation
│   ├── blackjack.js     # shoe, splits/doubles, payouts
│   ├── poker.js         # hand evaluator, odds simulation, AI, side pots
│   ├── solitaire.js     # Klondike + Vegas scoring
│   └── app.js           # routing, lobby, keyboard shortcuts
└── docs/                # screenshots
```

## 🧪 Fair play

- Every shuffle, spin, and drop uses `crypto.getRandomValues`.
- Outcomes are decided by the random number generator first and animated afterwards, so the visuals never change the result.
- The house edge is measured, not guessed: the slots were simulated over hundreds of thousands of spins, and the Plinko returns were computed exactly from the binomial odds.
- The wallet keeps a strict ledger. Automated tests play every game and confirm the balance always equals starting chips − bets + winnings + rewards.

> Play money only. No real currency is involved.

## 📜 License

[MIT](LICENSE). Shuffle up and deal.
