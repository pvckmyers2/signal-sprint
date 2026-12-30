# AI Showcase

In this session, Junie built **Signal Sprint**, a static neon courier game using plain HTML, CSS, and JavaScript. The implementation uses a canvas for the two-lane playfield and CSS/HTML for the HUD and start/game-over screens. It supports pointer input on the game page, Space/ArrowUp/ArrowDown lane switching, responsive canvas sizing, packet combos, obstacle hit invulnerability, and a 45-second round. No build step or external game library is required.

The requested tuning constants are:

- Round length: **45 seconds**
- Starting object speed: **260 px/second**, increasing by **7 px/second each elapsed second**
- Spawn interval: **780 ms**, randomized from **0.85× to 1.25×**
- Obstacle chance: **0.42**
- Lane switch duration: **130 ms**, using an ease-out cubic curve
- Obstacle-hit invulnerability: **0.9 seconds**

Packets increase the combo and award `10 × min(combo, 8)` points; obstacles reset the combo and briefly make the courier blink. This document describes the files created for this implementation and does not claim additional testing or assets beyond what was done in this session.