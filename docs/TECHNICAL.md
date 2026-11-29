# ECHO — Technical Notes

A single-page Three.js game with a React interface. No server code, no external assets, no network calls at
runtime. Everything the player sees and hears is generated in the browser.

- **Stack:** TypeScript 5.9, React 19, Three.js 0.179, Vite 7
- **Entry:** `src/main.tsx` → `src/App.tsx` → `EchoGame` (`src/game/game.ts`)
- **Build:** `tsc --noEmit && vite build` → `dist/` (relative base, so it can be hosted at any path)
- **Persistence:** `localStorage` under `echo.save.v1`; seen endings under `echo.endings`

---

## 1. Architecture

```
App.tsx ──owns──> <canvas> ──> EchoGame (imperative Three.js)
   │                              │  onState(GameState)  (8 Hz + on demand)
   │                              │  onToast(Toast)
   └── React UI (title, HUD, panels, menus) ──commands──> game methods
```

`EchoGame` is the single source of truth. React never touches Three.js objects; it renders from a serialisable
`GameState` snapshot and calls public commands (`newGame`, `continueGame`, `panelAction`, `setSettings`,
`closePanelPublic`, `goToTitle`, …). This keeps the 60 fps loop out of React's render path: the loop mutates
Three.js objects directly and only emits a shallow state snapshot eight times a second.

### Modules

| File | Responsibility |
| --- | --- |
| `game/game.ts` | Engine, render pipeline, camera, interaction, puzzles, doors, endings, announcements, save loop |
| `game/layout.ts` | Hand-authored rooms, doors, hatches, spawn, palettes, light specs, `roomAt()` |
| `game/station.ts` | Builds geometry, walls/openings, props, screens, interactables, colliders, lights; animates doors/hatches |
| `game/player.ts` | First-person controller and capsule-vs-AABB collision |
| `game/space.ts` | Star field, nebula, planet, atmosphere, sun and moon shaders |
| `game/textures.ts` | Procedural canvas textures (panels, grime, grates, signs, screens, hazard tape) |
| `game/materials.ts` | Cached material library |
| `game/props.ts` | Reusable prefabs: cryo pod, console, crates, chairs, bunks, lockers, tanks, racks… |
| `game/audio.ts` | WebAudio ambience, SFX, pads, voice playback |
| `game/state.ts` | Save schema, load/write/clear, item info, objective derivation |
| `game/story.ts` | All logs, scans, documents, terminals, announcements, hints |
| `game/types.ts` | Shared types (`GameState`, `Panel`, `Settings`, …) |
| `ui/*` | HUD, title, pause, inventory, objectives + map, settings, help, puzzle panels, endings |

## 2. Rendering

- `WebGLRenderer` (antialias, ACES filmic tone mapping, exposure ≈1.08, sRGB output).
- `EffectComposer`: `RenderPass` → `UnrealBloomPass` (strength 0.42, threshold 0.82) → custom `ShaderPass`
  doing vignette, subtle chromatic edge, scanline, damage/alert tint and the fade-to-black transition.
- Resolution follows the quality setting (`low` 0.7, `medium` 0.9, `high` min(devicePixelRatio, 1.75)).
- Fog is exponential and tuned per deck so corridors read as depth without hiding geometry.
- Lights: a dim hemisphere + ambient for readability, per-room point lights (24× intensity multiplier),
  red emergency lamps in damaged rooms, a spotlight hand lamp, and the title-only key/fill/rim rig.
- The station exterior for the title/ending is built once from primitives and slowly rotated; the planet,
  atmosphere, nebulae and stars are shader meshes in `space.ts`.

### Geometry and texture scale

Rooms are axis-aligned boxes from `layout.ts`. Floors, ceilings and walls are boxes whose UVs are baked
(`scaleUV`) so one shared material tiles at ~3 m per panel regardless of room size. Openings (doors, windows,
passages) are cut by splitting each wall into segments around the hole; a window opening also gets a glass
plane and a frame. Shared walls are emitted once (the owning room omits the opening, the neighbour omits the
wall), which avoids z-fighting.

## 3. Player and collision

`Player` is a capsule of radius 0.34 and eye height 1.66. Movement uses acceleration/damping, sprint, head bob
and a step-up allowance for the 0.2 m tunnel thresholds. Collision is resolved per axis against the station's
AABB list (`tryAxis`), with the floor height taken from `roomAt(x, z, y)`; this gives stable sliding along
walls and makes the two decks independent (y = 0 and y = −6.2).

Mouse look is applied from accumulated `mousemove` deltas only while the pointer is locked; the title and all
panels release the lock. `Esc` closes panel → screen → pause in that order.

## 4. Interaction

Every interactive thing registers an `InteractPoint` (kind, position, radius, payload, floor) or is a door.
Each frame `updateInteraction()` scores candidates by facing dot product, distance and floor proximity, and
shows the best prompt. `E` runs the selected action. Doors additionally auto-open when powered and the player
is within 4.2 m, unless locked.

Interaction kinds: `terminal`, `log`, `textlog`, `scan`, `pickup`, `breaker`, `keypad`, `crate`, `safe`,
`airlock`, `hatch`, `valves`, `tuner`, `array-control`, `array-final`, `ending`.

## 5. Station simulation

All persistent world changes are flags in the save:

| Flag | Effect |
| --- | --- |
| `power` | Lights to full colour/intensity, strips change, doors auto-open, screens update, ORPHEUS announcement |
| `fuseInstalled` | Breaker panel accepts engagement |
| `keycard1/2/3` | Access levels; doors unlock permanently via `unlock:<doorId>` |
| `airlockOpen` | Signal bulkhead leaves open and the airlock reports equalised |
| `tuned` | Safe opens, lab screens report carrier lock |
| `coolant` | Array safeties disengage |
| `aligned` | Orpheus uplink console unlocks |
| `ending`, `answered`, `silenced` | Epilogue and objective state |

`Station.update(dt, time, { powered, ending })` animates door leaves, hatch iris, screens, beacons, dust,
valve/array machinery and emergency flicker. Screens are canvas textures redrawn by `refreshScreens()` after
each milestone (power, logs, scans, tuner, coolant, alignment).

## 6. Puzzles

All puzzle state lives in the save and is mirrored into the open panel object:

- **Breakers:** `switches[4]` vs `[1,1,1,0]`, requires the fuse; wrong attempts surface escalating hints.
- **Keypad:** 4 digits, `0417`; success grants the Level 2 card.
- **Valves:** pressure = `0.4·primary + 0.3·secondary + 0.3·bypass`; engage inside 4.6–5.4 bar.
- **Tuner:** frequency 7 / phase 3 / gain 5, stepped ±1 within 1–9.
- **Array:** three rings in 15° steps; target 135/210/255; requires coolant.
- **Airlock:** powered + Level 2 → cycle (pressure ramps over ~2.2 s) → open, which unlocks the signal door.

## 7. Save data

```ts
{
  version: 1,
  createdAt, updatedAt, playtime,
  flags: Record<string, boolean>,
  items: ("keycard1"|"keycard2"|"keycard3"|"fuse")[],
  logs: string[], scans: string[], terminals: string[], docs: string[],
  breakers: number[4], valves: number[3],
  tuner: { f, p, g }, array: number[3],
  player: { x, y, z, yaw, pitch },
  ending: null | "answer" | "silence",
  settings: Settings
}
```

`checkpoint()` writes immediately; the loop also autosaves every 10 s when no panel or screen is open.
`loadSave()` merges with defaults so older/partial saves remain valid. `Continue` calls `begin(false)`;
`New Game` replaces the save with `emptySave()`.

## 8. Interface

`styles.css` holds the complete design system: monospace micro-labels, hairline borders, cyan/amber accents,
glass panels, animated scanlines. The title, pause, inventory, objectives/map, settings, help and ending
screens are React components; puzzle panels are a single `PanelView` switch. Panels pause simulation and
release the pointer; `Esc` and their close buttons return control.

Graphics settings apply live: bloom on/off, quality (pixel ratio), FOV, sensitivity, invert Y, master/music
volume and voice on/off.

## 9. Audio

`AudioEngine` lazily creates an `AudioContext` on the first user gesture. It builds a master gain, a music bus
and an SFX bus, then synthesises room tone (filtered noise), a low drone, slow pad chords, door servos,
keypad beeps, alarms, hatch hydraulics and the power-up sweep. Footsteps vary by surface (`metal`, `grate`).
Narration and logs use `speechSynthesis` (ORPHEUS at low pitch/slow rate); if unavailable, subtitles still run.

## 10. Performance and limits

- 19 spaces, 17 point lights plus ambient/hemisphere fill and one shadowless spotlight; no real-time GI.
- After construction the station's static opaque meshes are merged per material. This keeps a wide
  command-center sightline at roughly 520 draw calls instead of ~990, without moving any collider or prop.
- Resolution is capped by preset (high 1.5×, medium 1.25×, low 1.0× device pixel ratio). If the game still runs
  below 45 fps it drops render scale in steps to 0.62× and finally turns bloom off, with a one-time
  "Performance mode" notice. Sampling is paused while the tab is hidden, so background throttling cannot
  trigger it.
- Gameplay shader variants are compiled during the fade-in, so the first seconds of play do not stutter on a
  cold start.
- Measured on an Apple M1 at 1280×720, DPR 1 (ANGLE/Metal): ~6–7 ms per frame at the command-center
  sightline after warm-up, with game logic at ~0.4 ms. Development-machine numbers, not a guarantee for other
  GPUs.
- Known limits: keyboard/mouse only (no touch controls), narration depends on OS voices, and progress is
  per-browser (no accounts or cloud saves).

## 11. Run, build, deploy

```bash
npm install
npm run dev       # http://127.0.0.1:5173
npm run build     # type-check + production bundle in dist/
npm run preview   # serve the production build
```

Deployed on Vercel as a static Vite site: build `npm run build`, output `dist`, framework Vite. Custom domain
`echo.naerdev.ch` is a DNS-only CNAME to `cname.vercel-dns.com`.

## 12. Verification performed

- `npm run build` (TypeScript + Vite) passes after the play-test fixes below.
- Engine-level puzzle chain: fuse + breakers, keypad `0417`, tuner 7/3/5, coolant 60/40/80 at 5.0 bar, array
  135/210/255, airlock cycle, and both ending branches.
- **On-foot play-test with real key events** from the spawn: medical bay (keycard) → corridor A → command
  center → cargo (crate 14-B, fuse) → service link → engineering (breakers → power) → habitat link → crew
  quarters (keypad → Level 2) → command → research bulkhead (Level 2) → research lab (tuner) → airlock
  (cycle/open) → signal lab (safe → Level 3) → cargo → hatch down to the service deck → tunnel → array deck
  (Level 3) → coolant and array consoles → uplink → ending (`phase: ending`, Answer). Movement, prompts, door
  gating and hatch transitions were driven by W/Shift/E key events. The power leg was replayed through the
  engine's puzzle calls after a reload for the later fixes; it had already been walked in an earlier pass. A
  fresh session was used for each fixed build; the hatch fade uses a real 320 ms timer, so it completes between
  test steps.
- Collision reachability audit: 0.4 m grid flood fill over the real colliders on both decks (doors treated as
  open because they open on approach). All 56 interactables have a reachable standing position inside their
  interaction radius; the command-table scan resolves at 2.2 m from the table edge.
- Blockers found and fixed during the play-test:
  - Every doorway was sealed: wall lintels/sills added a **full-height** collider across the opening. Colliders
    now use the wall segment's actual height, so lintels are above the player and sills stay low.
  - The habitat link was sealed by cryo pods standing against the west bulkhead. Two pods are omitted so the
    aisle to the bulkhead is clear.
  - A command console and the cargo terminal stood directly in front of the south and engineering bulkheads.
    Both were moved aside.
- Performance work: static-geometry merge (~990 → ~520 draw calls in the heaviest tested view), point lights
  43 → 17, device-pixel-ratio caps, adaptive render scaling, and shader precompilation. See section 10.
- Not verified: every optional log, scan and terminal was not individually opened; no Safari/Firefox or mobile
  play-test; audio quality was not judged; frame times come from one Apple M1 machine. A covered or minimised
  tab suspends `requestAnimationFrame` and can look like 0–2 fps; the game pauses in that state by design.
