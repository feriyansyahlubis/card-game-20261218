# THUNDERHARVEST — a card duel of storm-farmers

[![make.fun](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/feriyansyahlubis/card-game-20261218/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/feriyansyahlubis/card-game-20261218/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

Entry for the make.fun bounty **"Make the best card game"** (`best-card-game-20261218-0000`).

You are a storm-farmer in a volcanic archipelago. Six rival island-keepers guard
their granaries; empty each granary before they empty yours, draft a relic after
every duel, and take the harvest crown from the Storm Matriarch herself.

Open `game/index.html` in a desktop browser — no network, no build step, no
assets. Every picture is drawn by code (canvas/SVG/CSS), every sound is
synthesized with WebAudio.

## What's in the game

- **52 distinct illustrated cards** — 13 ranks × 4 suits, each with its own
  name (from *First Drizzle* to *The Last Hurricane*), charge cost, power,
  effect line, and procedurally painted art: suit motif, island/volcano
  silhouette, rank pips, royal crowns. Values, suits and costs stay readable
  at screenshot size.
- **Four suits, four jobs** — 💧 RAIN heals + shields, 🔥 EMBER burns (strong
  Ember sets a burn-over-time), 🌿 ROOT raises big shields and draws,
  🌀 GALE strikes and cycles your hand.
- **Counter wheel, shown on the table** — Rain douses Ember → Ember burns
  Root → Root anchors Gale → Gale scatters Rain. The rival's **ward suit**
  (the last suit they played) is marked on the wheel: play its counter for
  **+50% power**, play what it counters for −30%.
- **Weather that turns, forecast in plain words** — Monsoon / Heatwave /
  Bloom / Tempest rotate every two rounds, boosting one suit by +3. The
  table always shows the explicit forecast ("⏭ Heatwave in 2 rounds — Ember
  +3"), cards matching the current sky glow with a ☀ badge, cards matching
  the next sky carry a ⏭ badge, and ambient rain/embers/petals/gusts drift
  over the table.
- **Duels that end** — shields **cap at 14 and halve** at the start of
  their owner's turn, so Root/Rain walls can't stall forever; from **round
  7 the Storm Surge** adds growing damage (+2, +4, +6…) to every Ember/Gale
  strike on both sides. Charge starts at 4. Typical duel: 6–9 rounds (hint-driven autoplay: 5–9, avg ≈7).
- **Same-turn combos** — Kindred (2 of a suit) +3, Pair +4, Trio +9, Run +7
  and draw, Flush +10, with live combo-progress hints ("second RAIN =
  KINDRED +3"), banners and arpeggios.
- **Six rivals, six named abilities** — Pippa's 🪁 Tailwind (Gale +2),
  Bram's 🔥 Kiln Heart (burns +1), Sinta's ☔ Monsoon Mother (Rain +4
  shield), Mahesa's 🌳 Deep Roots (Root +4 shield), Vex's 🎲 Loaded Dice
  (counter ×1.75), the Matriarch's 👑 Storm Crown (weather +5). The ability
  is chipped on the rival bar and the campaign map, and each rival's deck
  genuinely leans into their favoured suit.
- **An adaptive rival** — each rival tracks your most-played suit ("👁 Reads
  you: favours RAIN → answers GALE") and preferentially plays its counter,
  counters your ward, heals when desperate, chases its own combos and takes
  lethal when it sees it (with real Gale-85% + Surge maths). Skill rises
  island by island; the Matriarch barely misplays. The rival's hand is
  face-up — plan around it.
- **Lookahead hint that tells the truth** — press **H**: the hint searches
  every affordable play two plies deep with real damage numbers (Gale at
  85%, Storm Surge included), spots combo-lethal and **two-card lethal
  chains**, devalues heal/shield when your granary is full or your shield
  is already thick, races when the rival granary is low, and explains its
  pick in words. Playable cards also carry ☠ LETHAL / COUNTER ×1.5 badges.
- **Campaign of 6 islands** — archipelago map, escalating granaries
  (56 → 98), and a **draft of 1-of-3 relics** after every won duel (9 relics:
  Lightning Rod, Counterweight Wheel, Thorn Fence, Second Wind, …) that stay
  for the whole run.
- **Win and loss screens, both real** — beat all six for the VICTORY screen
  (final score, duels won, rounds, best score, relics); lose any duel for the
  DEFEAT screen with island retry that keeps your relics and score. Per-duel
  victory flows into the relic draft.
- **Full table state** — granary life totals with animated bars, shields,
  burn status, Storm Charge pips, physical deck/discard/rival-deck piles with
  counts, played-cards zone, score, round/island chip.
- **Juice** — card fly/flip/land animations, particle bursts, ambient weather
  particles, screen shake with decay, hit-stop on big hits, damage floaters,
  flash, synthesized SFX (play/hit/heal/shield/counter/combo/thunder/win/lose
  jingles) with a mute toggle.
- **Controls** — mouse click, touch, and full keyboard: ←/→ choose, Enter
  play, 1–8 play directly, E end turn, H hint, ? help, M mute, Esc pause
  (resume / restart duel / help / quit). Help overlay explains everything.
- **Persistence** — best island, crowns, best score, mute and campaign
  progress in `localStorage`; Continue from the title screen.
- **Deterministic seed** — `?seed=N` reproduces shuffles and AI noise;
  `?scene=table|draft|map|victory|defeat` opens seeded showcase states
  (used for the screenshots, which are real renders of this code).

## How to play

1. **Start the Harvest** → campaign map → duel the highlighted island.
2. Each round you gain ⚡ Storm Charge (4, +1 per round, max 8) and draw 2.
   Play cards for their charge cost; press **End Turn** when done. Shields
   cap at 14 and halve each round; from round 7 the Storm Surge escalates
   every strike.
3. Counter the rival's ward suit, hold cards for the forecast sky, chain
   kindreds/pairs/runs/flushes, mind the rival's named ability, and vary
   your suits — the rival is watching. Stuck? Press **H** for the hint.
4. Empty the rival's granary to win the duel and draft a relic. Empty all
   six for the crown. If your granary falls, you get the defeat screen and
   may retry the island with relics intact.

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `game.js`), static
  files only, plays offline in desktop Chrome.
- `screenshots/` — 4 real 1280×800 renders: cover/title, mid-duel table,
  relic draft, victory screen. (The defeat screen is in the game and
  reachable by losing any duel; `?scene=defeat` shows it instantly.)
- `main.ts` — Node 22 program: copies `game/` + `screenshots/` to the output
  directory (`MAKEFUN_OUTPUT_DIR` or `/output`) and writes `dossier.json`
  via `vendor/makefun-game.ts` (kit file, unchanged) with the bounty caps.
- `LICENSE` — MIT.
