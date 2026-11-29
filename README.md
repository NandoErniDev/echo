# ECHO

**A first-person sci-fi mystery aboard an abandoned orbital research station.**

You wake in cryo bay 08 with no crew, twelve percent power, and a station that has been listening for four years.
Restore the main bus, read the logs people left behind, and decide what Echo Station says to the thing under the ice.

![ECHO title screen](screenshots/01-title.png)

- **Play:** https://echo.naerdev.ch
- **Source:** https://github.com/NandoErniDev/echo

---

## Play

ECHO runs in the browser with mouse and keyboard. Headphones recommended — the station is quiet, but it is not silent.

| Input | Action |
| --- | --- |
| `W A S D` | Walk |
| Mouse | Look (click the view to capture the pointer) |
| `Shift` | Sprint |
| `E` | Interact, read, scan, take |
| `F` | Hand lamp |
| `Tab` / `I` | Inventory |
| `J` | Objectives & station map |
| `Esc` | Pause / close panel |

Progress is written to `localStorage` (`echo.save.v1`) at checkpoints and every ten seconds. **Continue** on the title screen restores the last checkpoint.

## The station

Nine connected spaces across two decks, each with its own palette, lighting and purpose:

- **Medical bay** — cryo array, diagnostics arch, the first keycard.
- **Command center** — ORPHEUS, the station operations table, the memorial wall.
- **Observation deck** — a full-height window onto Thalassa and the Sorrow Basin.
- **Research lab** — xenology benches, the hydrophone, the Choir.
- **Crew quarters** — bunks, Sorel's locker, the last argument in the mess.
- **Cargo storage** — crate 14-B, logistics, the fuse that brings the lights back.
- **Engineering** — the main bus, breaker panel, coolant loop.
- **Maintenance tunnels** — a service deck under the habitation ring, emergency-lit and damaged.
- **Signal lab / array control** — restricted. The tuner, the safe, the listening array.

Doors are physical bulkheads. They open as you approach once the station has power; locked ones require a keycard level and tell you which. The signal lab is behind an airlock that must be cycled. The service hatches fade you between decks.

## What you actually do

1. Wake, read the bay, take the Level 1 keycard, find a 400 A fuse.
2. Restore the main bus at the engineering breaker panel (A, B, C on; D cold) — lights, doors, terminals and announcements come back with it.
3. Recover the crew's story from ten audio logs, terminals, scans and paper documents.
4. Open Sorel's locker, reach the research deck, tune the listening array to the Choir, and open the safe.
5. Descend into the service deck, stabilise the coolant loop and align the three array rings.
6. Choose: **Answer** the signal, or **Silence** it and leave.

The world reacts: power changes light colour and intensity, screens update with live system values, bulkheads unlock, ORPHEUS makes announcements as milestones fall, damaged sections keep their red emergency lighting, and the airlock has real closed / cycling / equalised states.

## Puzzles

<details>
<summary>Spoilers</summary>

| Puzzle | Solution |
| --- | --- |
| Breaker panel | Seat the fuse, then A/B/C on, D off |
| Sorel's locker keypad | `0417` — the time in her last log |
| Signal tuner | frequency 7, phase 3, gain 5 |
| Coolant valves | 60 / 40 / 80 (≈5.0 bar; the loop wants 4.6–5.4) |
| Array rings | 135° / 210° / 255° (rotate in 15° steps) |
| Airlock | power on, Level 2 card, cycle to equalise, then open |

</details>

## Running locally

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # tsc --noEmit && vite build -> dist/
npm run preview
```

Requires Node 20+. There are no runtime assets to download: every texture, screen, planet, star field and sound is generated at runtime, so the build is self-contained.

## How it is built

- **TypeScript + React 19** for the interface, **Three.js** for the world, **Vite** for the build.
- A hand-authored station layout (`src/game/layout.ts`) generates walls with openings, floors, ceilings, light coves, colliders and interactables.
- Custom capsule-vs-AABB first-person controller with step-up, sprint and head bob.
- `EffectComposer` with bloom, a custom grade/vignette/scanline shader and ACES tone mapping.
- Procedural canvas textures, shader planets and nebulae, and a WebAudio engine (room tone, drones, door servos, alarms) with `speechSynthesis` for ORPHEUS and the recovered logs.
- A single game-state manager owns flags, inventory, puzzles, doors, hatches, announcements, checkpoints and the two endings.

See [docs/TECHNICAL.md](docs/TECHNICAL.md) for architecture and [docs/NARRATIVE.md](docs/NARRATIVE.md) for the story bible.

## Repository layout

```
src/
  game/      engine, station builder, layout, player, audio, story content, save state
  ui/        HUD, title, pause, inventory, objectives/map, settings, panels, endings
  App.tsx    engine <-> React bridge
  styles.css interface styling
docs/        technical and narrative documentation
screenshots/ captured from the running build
```

## Credits

Design, code, writing and procedural art: built for this project. No third-party art, audio or fonts are bundled; the interface uses system font stacks and the station is entirely procedural.
