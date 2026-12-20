# ASHFALL SCOOP

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/hlm428/flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/hlm428/flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

![Offline HTML5 Canvas](https://img.shields.io/badge/runtime-Offline_HTML5_Canvas-0d7cc4) ![Zero Dependencies](https://img.shields.io/badge/deps-Zero_External_Requests-2e6f46) ![Controls](https://img.shields.io/badge/input-Keyboard_%2B_Mouse_%2B_Touch-ff961c) ![Bounty](https://img.shields.io/badge/make.fun-best--flight--game--20261220--1200-dc2b22)

**Bounty:** https://make.fun/bounty/best-flight-game-20261220-1200

An offline chase-view amphibious water-bomber flight game built in Canvas 2D pseudo-3D with zero external requests and procedural WebAudio.

## How to Play

1. **Skim Mirror Lake** below **30 ft** at **90–130 kt** (wings level within 22°) to scoop water into your **400-gallon** tank at **100 gal/s**.
2. **Climb and bank** toward active wildfires while managing airspeed (**65–180 kt**, stall at 65 kt, **+15% induced turn drag** at full 45° bank), fuel, and smoke-column heat (**+12/s** in smoke, cockpit shake above 70%, hull loss at 100%).
3. **Release 400 gallons over 2.0 s** across the fire front. Douse all **12 fires** (**4 grass / 5 pine / 3 crown** — crown fires take **2 full loads**, totaling **15 loads / 6,000 gallons**) before the **6:00** mission clock runs out.
4. **Read the 5 wind shifts** (every 1:00, with next-wind preview) pushing fire fronts toward **3 villages (73 houses)**. Touch-and-go on **Ashfall Field** airstrip to refuel and cool your hull.
5. **Win:** Douse 12/12 fires — graded **S / A / B / C** by houses saved, drop accuracy, and time remaining. **Lose:** All 3 villages burn, hull heat reaches 100%, fuel runs dry off-strip, terrain impact, or clock hits 0:00.

## Controls

| Action | Keyboard | Mouse | Touch (Portrait / Mobile) |
| :--- | :--- | :--- | :--- |
| **Bank Left / Right** | `A` / `D` or `←` / `→` | Click-drag horizontally | Left virtual **STEER** pad |
| **Climb / Dive** | `W` / `S` or `↑` / `↓` | Click-drag vertically | Left virtual **STEER** pad |
| **Throttle Up / Down** | `E` / `Q` or `Shift` / `Ctrl` | Scroll wheel | Right vertical **THR** slider |
| **Release Water** | `Space` | Right-click | Big **RELEASE** button |
| **Pause / Restart / Mute** | `P` (or `Esc`) / `R` / `M` | — | Tap overlay prompts |

## Run Locally

```bash
node serve.ts
# Open http://localhost:8080
# Deterministic screenshot scenes:
#   http://localhost:8080/?shot=cover&seed=7
#   http://localhost:8080/?shot=scoop&seed=7
#   http://localhost:8080/?shot=release&seed=7
#   http://localhost:8080/?shot=phone&seed=7

# Run automated simulation & determinism tests:
node tests.mjs
```
