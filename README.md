# Aetherfall — Blade of the Ember Vale

[![Smoke check](https://github.com/Vietanh252531/aetherfall-blade-of-the-ember-vale/actions/workflows/smoke.yml/badge.svg)](https://github.com/Vietanh252531/aetherfall-blade-of-the-ember-vale/actions/workflows/smoke.yml)

A 3D action-adventure browser game set in the Ember Vale. Choose one of three heroes, follow story quests, fight through the Arena of Thorns and challenge powerful bosses across Easy, Normal and Hard difficulty.

**[Play in your browser](https://vietanh252531.github.io/aetherfall-blade-of-the-ember-vale/)**

![Aetherfall key artwork](assets/keyart.webp)

## Features

- Three playable heroes with distinct presentation
- Story Quest, Arena of Thorns and Boss Rush modes
- Real-time melee combat with chained attacks and a heavy finisher
- Dodge rolls with invincibility, jumping, potions and a Whirlwind skill
- Inventory, upgrades, map, pause/settings and Hall of Heroes records
- Difficulty selection and score/kill/time tracking
- 3D world and characters rendered with Three.js

## Controls

| Input | Action |
|---|---|
| WASD | Move |
| Mouse drag | Camera |
| Mouse wheel | Zoom |
| Click | Attack; chain three swings for a finisher |
| Shift | Dodge roll |
| Space | Jump |
| Q | Whirlwind skill |
| R | Drink potion |
| E | Talk / interact |
| Tab | Inventory and upgrades |
| M | Map |
| Esc | Pause |

Touch controls are available on supported mobile browsers.

## Engineering highlights

- Static Three.js deployment with no backend requirement
- Mode, quest, combat, enemy, boss, inventory and progression systems in one browser build
- Local key artwork and bundled runtime for predictable loading
- Responsive HUD and touch-control layer

## Project structure

```text
index.html      Entry page and UI shell
game.js         World, heroes, combat, quests, bosses and progression
assets/         Key artwork
lib/            Bundled Three.js runtime
tests/          Repository smoke checks
```

## Run locally

```bash
python3 -m http.server 8000
```

Open http://localhost:8000. A local server is recommended because browsers restrict some asset loading from `file://` pages.

## Quality checks

```bash
node tests/smoke.mjs
```

The smoke check verifies the entry page, title and every local script/style/image reference used by `index.html`. GitHub Actions runs the same check on every push and pull request.

## Compatibility and performance

- Modern desktop and mobile browsers with WebGL/Web Audio support
- Keyboard/mouse and touch controls where listed above
- Static hosting only; no backend or account is required
- Progress/settings are stored locally in the browser when the game provides them
- For the smoothest experience, use hardware acceleration and close unused GPU-heavy tabs

## Repository notes

This is the clean standalone portfolio build. Private project files, credentials and customer data are not included. Third-party libraries retain their own licenses.

Copyright © 2026 Viet Anh / Merge Bakery Studio. All rights reserved.
