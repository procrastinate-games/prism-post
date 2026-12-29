# Prism Post

## Pitch

Ninety seconds on the midnight mail shift. Rotate a three-color prism sorter with one tap to send glowing envelopes to the right mailboxes, keep the streak alive, and watch a perfect run melt into a rainbow bonus.

## Core gameplay loop

A single lane of luminous, paper-textured envelopes glides down toward the **prism sorter**, a three-lobed sorting disc with a rose/heart lobe, an amber/star lobe and a teal/moon lobe. One lobe sits at the intake bay at the top of the disc. The player reads each envelope's wax seal (color **and** symbol) and **rotates** the sorter (one tap, click or Space = one 120° step) so the matching lobe is waiting at the intake bay when the envelope arrives.

- Correct lobe at arrival: the envelope swoops to its matching mailbox, the mailbox hops, confetti and `+100`/`+200` float up, the streak grows.
- Wrong lobe at arrival: the envelope is stamped, drops into the wrong mailbox, a wax seal cracks, the streak resets.
- Streak 5 turns on **Rainbow Bonus**: every further correct sort is worth ×2, with rainbow trails and bursts. Streak 10 adds a prism milestone celebration.
- The machine ramps through three clearly named speed classes: **Calm → Brisk → Express**.

Verbs: **read** the seal, **rotate** the sorter, **deliver** the envelope, **protect** the streak, **chase** the best score.

## Game rules

- Round length: **90 seconds**. A run also ends early when all **3 wax seals** crack.
- The sorter has exactly three lobes in a fixed cyclic order (rose → amber → teal). Each rotation moves the next lobe to the intake bay. Any envelope can therefore be lined up in at most two taps.
- An envelope resolves at the moment it reaches the intake bay (top of the sorter) and drops into whichever lobe is at the bay.
- **Scoring:** correct sort = 100 points; while Rainbow Bonus is active (streak ≥ 5) each correct sort = 200 points. A wrong sort = 0 points, −1 seal, streak → 0, Rainbow ends.
- **Streak milestones:** 5 = Rainbow Bonus activates (`×2`); 10 = Prism Streak milestone celebration. Rainbow stays active as long as the streak keeps growing.
- **Speed classes** (by envelope arrival time, also shown in the HUD):
  - Calm: `0–24 s`, 3.0 s approach, 2.5–3.0 s between arrivals.
  - Brisk: `24–54 s`, 2.1 s approach, 2.0–2.4 s between arrivals.
  - Express: `54–90 s`, 1.45 s approach, 1.55–1.9 s between arrivals.
- **Solvability:** every generated sequence is validated at creation time: the first envelope matches the starting lobe, gaps respect the tier minimums (more than enough for the two taps any envelope can require), and the last envelope arrives before the clock ends. A reference solver sorts every generated run perfectly.
- **Telegraphing:** when an approaching envelope is inside the warning window (last 0.9 s before the bay) and the lobe at the bay does not match, the envelope, its seal and the intake bay pulse a clear rose-red warning with an exclamation badge. When it matches, the bay shows a calm "locked" confirmation glow. Wrong sorts also get a visible X-stamp, wrong-mailbox drop and cracked seal animation.
- **Pause:** P / Esc or the on-screen pause button freezes the clock and every envelope. Resume, restart, switch language or return to the menu from the pause card. The tab losing visibility auto-pauses.
- **Persistence:** best score (with best streak and sorted count) and the chosen language are stored separately under `pg:prism-post:best` and `pg:prism-post:locale`. Restarting a run never resets the language; switching language never resets a run.
- **Determinism:** each run is generated from a 32-bit seed (random in play, injectable in tests); the simulation is a pure step function independent of Phaser.

## Win / lose conditions

- **Win the shift:** survive to 90 seconds. Score, best streak and rainbow sorts are shown on the result card; a new best is celebrated.
- **Lose early:** crack all 3 seals before time runs out. The result card explains why the shift ended.
- The best score is the long-term goal; a perfect run with every envelope sorted with Rainbow active from the fifth envelope to the end is the mastery ceiling.

## Art style

2D, portrait- and landscape-adaptive "paper-craft post office at night": tactile cream paper envelopes and postcards (folded flaps, airmail edging, wax seals, paper grain, soft drop shadows) layered over deep midnight indigo and plum gradients with **soft neon** rose, amber, teal and violet glows. All artwork is original and generated in code at runtime (Phaser Graphics + offscreen canvas textures); the only third-party assets are OFL-licensed bundled fonts (Nunito and Pacifico, both with Cyrillic). Each color always travels with a distinct symbol — heart (rose), star (amber), crescent moon (teal) — so color is never the only cue. Typography: rounded bold Nunito for UI, Pacifico script for the logo and postcard handwriting.

## Audio direction

Silent by design for v1: **no music** and no sound assets. All feedback is visual and tactile (spring rotation, ripple, flashes, confetti, stamp splats, floating score).

## Player goals

- Short term: read the next seal, land the rotation, keep the streak alive, chase Rainbow Bonus.
- Long term: beat the local best score, reach a full Rainbow shift, master Express pacing.

## Anti-goals

- No endless mode, power-ups, upgrades, currencies, leaderboards, accounts or backend.
- No music, voice or audio assets.
- No third-party art, icon packs, sprites or runtime network requests.
- Not a color-only matching game; symbols and labels always accompany color.
- No desktop-only interactions; every action works by touch, mouse and keyboard.

## References

- Rhythm-sorter arcade games (timing + one-button rotation) for readability of the single decision.
- Paper-craft dioramas and airmail stationery for tactility.
- Soft neon / synthwave night palettes for the glow language.

## Open questions

The first playable draft is ready for a human playtest.
