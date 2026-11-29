/* Station geometry, hand-authored.
 *
 * Coordinates are metres. Deck 1 floor is y = 0, deck 2 (service level) is
 * y = -6.2. Rooms are axis-aligned boxes; walls are generated with openings.
 * Corridors omit the walls they share with the rooms at either end.
 */

export type Wall = "n" | "s" | "e" | "w";

export type Opening = {
  at: number;
  width: number;
  bottom?: number;
  top?: number;
  kind?: "door" | "window" | "passage";
};

export type Palette = {
  wall: string;
  wallDark: string;
  floor: string;
  floorDark: string;
  accent: string;
  trim: string;
  light: string;
};

export const PALETTES: Record<string, Palette> = {
  med: {
    wall: "#b4bfc0",
    wallDark: "#78878a",
    floor: "#7f8f92",
    floorDark: "#536265",
    accent: "#74e6d2",
    trim: "#eef7f6",
    light: "#e9f7fc",
  },
  command: {
    wall: "#28313d",
    wallDark: "#161d26",
    floor: "#1b2029",
    floorDark: "#0e1218",
    accent: "#6cb6ff",
    trim: "#e8b264",
    light: "#bcd6ff",
  },
  observation: {
    wall: "#2c3742",
    wallDark: "#181f27",
    floor: "#1d242c",
    floorDark: "#0f1419",
    accent: "#8fd0ff",
    trim: "#5b7184",
    light: "#cfe6ff",
  },
  research: {
    wall: "#283836",
    wallDark: "#16211f",
    floor: "#1c2725",
    floorDark: "#0e1614",
    accent: "#5fe0b4",
    trim: "#cfe8dd",
    light: "#bffbe6",
  },
  signal: {
    wall: "#282235",
    wallDark: "#171320",
    floor: "#1a1622",
    floorDark: "#0d0b12",
    accent: "#b48cff",
    trim: "#7ce7ff",
    light: "#cbb6ff",
  },
  crew: {
    wall: "#3a322a",
    wallDark: "#241f1a",
    floor: "#2a241e",
    floorDark: "#17130f",
    accent: "#ffb877",
    trim: "#d8c4a6",
    light: "#ffd7ab",
  },
  cargo: {
    wall: "#37312a",
    wallDark: "#221e1a",
    floor: "#242019",
    floorDark: "#14110d",
    accent: "#ff9a45",
    trim: "#95866c",
    light: "#ffc48c",
  },
  engineering: {
    wall: "#2f3439",
    wallDark: "#1b1f23",
    floor: "#1f2428",
    floorDark: "#111518",
    accent: "#ffb04a",
    trim: "#93a4ad",
    light: "#ffd29a",
  },
  tunnel: {
    wall: "#1e2523",
    wallDark: "#121716",
    floor: "#171c1b",
    floorDark: "#0b0f0e",
    accent: "#ff5a4a",
    trim: "#5d6b63",
    light: "#ff8a7a",
  },
  reactor: {
    wall: "#232a3a",
    wallDark: "#131826",
    floor: "#171b26",
    floorDark: "#0b0e15",
    accent: "#ffc46b",
    trim: "#7fa8ff",
    light: "#ffd8a0",
  },
};

export type RoomSpec = {
  id: string;
  name: string;
  subtitle: string;
  deck: string;
  kind: "room" | "corridor" | "tunnel";
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  floor: number;
  ceiling: number;
  palette: keyof typeof PALETTES;
  omit?: Wall[];
  openings?: Partial<Record<Wall, Opening[]>>;
  damaged?: boolean;
  windowWall?: Wall;
};

const deck1 = "Deck 1 · Habitation";
const deck2 = "Deck 2 · Service";

export const ROOMS: RoomSpec[] = [
  {
    id: "medbay",
    name: "MEDICAL BAY",
    subtitle: "cryo array · diagnostics",
    deck: deck1,
    kind: "room",
    x0: -36,
    x1: -18,
    z0: -9,
    z1: 9,
    floor: 0,
    ceiling: 4.2,
    palette: "med",
    openings: {
      e: [{ at: 0, width: 3.6, kind: "door" }],
      w: [{ at: 0, width: 3.6, kind: "door" }],
    },
  },
  {
    id: "command",
    name: "COMMAND CENTER",
    subtitle: "station operations · ORPHEUS",
    deck: deck1,
    kind: "room",
    x0: -12,
    x1: 12,
    z0: -10,
    z1: 10,
    floor: 0,
    ceiling: 6.4,
    palette: "command",
    openings: {
      w: [{ at: 0, width: 3.6, kind: "door" }],
      e: [{ at: 0, width: 3.6, kind: "door" }],
      n: [{ at: 0, width: 3.6, kind: "door" }],
      s: [{ at: 0, width: 3.6, kind: "door" }],
    },
  },
  {
    id: "observation",
    name: "OBSERVATION DECK",
    subtitle: "forward view · memorial",
    deck: deck1,
    kind: "room",
    x0: -12,
    x1: 12,
    z0: -38,
    z1: -22,
    floor: 0,
    ceiling: 5,
    palette: "observation",
    openings: {
      s: [{ at: 0, width: 3.6, kind: "door" }],
      n: [{ at: 0, width: 17, bottom: 0.55, top: 4.6, kind: "window" }],
    },
    windowWall: "n",
  },
  {
    id: "research",
    name: "RESEARCH LAB",
    subtitle: "xenology · hydrophone",
    deck: deck1,
    kind: "room",
    x0: 20,
    x1: 42,
    z0: -10,
    z1: 10,
    floor: 0,
    ceiling: 4.6,
    palette: "research",
    openings: {
      w: [{ at: 0, width: 3.6, kind: "door" }],
      e: [{ at: 0, width: 3.6, kind: "door" }],
    },
  },
  {
    id: "signal",
    name: "SIGNAL LAB",
    subtitle: "restricted · the Choir",
    deck: "Deck 1 · Restricted",
    kind: "room",
    x0: 42,
    x1: 58,
    z0: -7,
    z1: 7,
    floor: 0,
    ceiling: 4.6,
    palette: "signal",
    omit: ["w"],
    openings: {
      n: [{ at: 50, width: 11, bottom: 1.0, top: 4.0, kind: "window" }],
    },
    windowWall: "n",
  },
  {
    id: "crew",
    name: "CREW QUARTERS",
    subtitle: "habitat ring · personal",
    deck: deck1,
    kind: "room",
    x0: -58,
    x1: -40,
    z0: -11,
    z1: 11,
    floor: 0,
    ceiling: 4.2,
    palette: "crew",
    openings: {
      e: [{ at: 0, width: 3.6, kind: "door" }],
    },
    damaged: true,
  },
  {
    id: "cargo",
    name: "CARGO STORAGE",
    subtitle: "logistics · crate 14-B",
    deck: deck1,
    kind: "room",
    x0: -11,
    x1: 11,
    z0: 16,
    z1: 38,
    floor: 0,
    ceiling: 5.6,
    palette: "cargo",
    openings: {
      n: [{ at: 0, width: 3.6, kind: "door" }],
      w: [{ at: 26.5, width: 3.6, kind: "door" }],
    },
    damaged: true,
  },
  {
    id: "engineering",
    name: "ENGINEERING",
    subtitle: "main bus · power core",
    deck: deck1,
    kind: "room",
    x0: -40,
    x1: -16,
    z0: 18,
    z1: 40,
    floor: 0,
    ceiling: 5.2,
    palette: "engineering",
    openings: {
      e: [{ at: 26.5, width: 3.6, kind: "door" }],
    },
  },
  {
    id: "c_med",
    name: "CORRIDOR A",
    subtitle: "medical · command",
    deck: deck1,
    kind: "corridor",
    x0: -18,
    x1: -12,
    z0: -2.5,
    z1: 2.5,
    floor: 0,
    ceiling: 3.2,
    palette: "command",
    omit: ["w", "e"],
  },
  {
    id: "c_north",
    name: "CORRIDOR B",
    subtitle: "command · observation",
    deck: deck1,
    kind: "corridor",
    x0: -2.5,
    x1: 2.5,
    z0: -22,
    z1: -10,
    floor: 0,
    ceiling: 3.2,
    palette: "observation",
    omit: ["n", "s"],
  },
  {
    id: "c_research",
    name: "CORRIDOR C",
    subtitle: "command · research",
    deck: deck1,
    kind: "corridor",
    x0: 12,
    x1: 20,
    z0: -2.5,
    z1: 2.5,
    floor: 0,
    ceiling: 3.2,
    palette: "research",
    omit: ["w", "e"],
  },
  {
    id: "c_cargo",
    name: "CORRIDOR D",
    subtitle: "command · cargo",
    deck: deck1,
    kind: "corridor",
    x0: -2.5,
    x1: 2.5,
    z0: 10,
    z1: 16,
    floor: 0,
    ceiling: 3.2,
    palette: "cargo",
    omit: ["n", "s"],
  },
  {
    id: "c_crew",
    name: "HABITAT LINK",
    subtitle: "medical · quarters",
    deck: deck1,
    kind: "corridor",
    x0: -40,
    x1: -36,
    z0: -2.5,
    z1: 2.5,
    floor: 0,
    ceiling: 3.2,
    palette: "crew",
    omit: ["w", "e"],
  },
  {
    id: "c_eng",
    name: "SERVICE LINK",
    subtitle: "cargo · engineering",
    deck: deck1,
    kind: "corridor",
    x0: -16,
    x1: -11,
    z0: 24,
    z1: 29,
    floor: 0,
    ceiling: 3.2,
    palette: "engineering",
    omit: ["w", "e"],
  },
  {
    id: "t_spine",
    name: "MAINTENANCE TUNNEL",
    subtitle: "service crawlway · junction 7",
    deck: deck2,
    kind: "tunnel",
    x0: -34,
    x1: 8,
    z0: -1.5,
    z1: 1.5,
    floor: -6.2,
    ceiling: -3.3,
    palette: "tunnel",
    damaged: true,
    openings: {
      n: [{ at: -32, width: 3.5, kind: "passage" }],
      s: [
        { at: -32, width: 3.5, kind: "passage" },
        { at: 6.25, width: 3.5, kind: "passage" },
      ],
    },
  },
  {
    id: "t_med",
    name: "MAINTENANCE TUNNEL",
    subtitle: "medical service hatch",
    deck: deck2,
    kind: "tunnel",
    x0: -33.75,
    x1: -30.25,
    z0: 1.5,
    z1: 6,
    floor: -6.2,
    ceiling: -3.3,
    palette: "tunnel",
    damaged: true,
    omit: ["n"],
  },
  {
    id: "t_cargo",
    name: "MAINTENANCE TUNNEL",
    subtitle: "cargo service hatch",
    deck: deck2,
    kind: "tunnel",
    x0: 4.5,
    x1: 8,
    z0: 1.5,
    z1: 34,
    floor: -6.2,
    ceiling: -3.3,
    palette: "tunnel",
    omit: ["n", "e"],
    openings: {
      w: [{ at: 24, width: 3.0, kind: "passage" }],
    },
    damaged: true,
  },
  {
    id: "t_eng",
    name: "MAINTENANCE TUNNEL",
    subtitle: "engineering service hatch",
    deck: deck2,
    kind: "tunnel",
    x0: -22,
    x1: 4.5,
    z0: 22.5,
    z1: 25.5,
    floor: -6.2,
    ceiling: -3.3,
    palette: "tunnel",
    omit: ["e"],
    damaged: true,
  },
  {
    id: "reactor",
    name: "ARRAY CONTROL",
    subtitle: "restricted · Orpheus array",
    deck: "Deck 2 · Restricted",
    kind: "room",
    x0: 8,
    x1: 34,
    z0: 2,
    z1: 22,
    floor: -6.2,
    ceiling: -2.0,
    palette: "reactor",
    openings: {
      w: [{ at: 5.5, width: 3.0, kind: "door" }],
    },
  },
];

export const ROOM_BY_ID: Record<string, RoomSpec> = Object.fromEntries(ROOMS.map((r) => [r.id, r]));

export function roomAt(x: number, z: number, y: number): RoomSpec | null {
  for (const room of ROOMS) {
    if (y < room.floor - 0.8 || y > room.ceiling + 0.4) continue;
    if (x >= room.x0 - 0.2 && x <= room.x1 + 0.2 && z >= room.z0 - 0.2 && z <= room.z1 + 0.2) return room;
  }
  return null;
}

export type DoorSpec = {
  id: string;
  name: string;
  x: number;
  z: number;
  axis: "x" | "z";
  width: number;
  access: 0 | 1 | 2 | 3;
  airlock?: boolean;
  heavy?: boolean;
};

export const DOORS: DoorSpec[] = [
  { id: "door-med", name: "MEDICAL BULKHEAD", x: -12, z: 0, axis: "x", width: 3.6, access: 0 },
  { id: "door-north", name: "OBSERVATION BULKHEAD", x: 0, z: -10, axis: "z", width: 3.6, access: 0 },
  { id: "door-east", name: "RESEARCH BULKHEAD", x: 12, z: 0, axis: "x", width: 3.6, access: 2 },
  { id: "door-south", name: "CARGO BULKHEAD", x: 0, z: 10, axis: "z", width: 3.6, access: 0 },
  { id: "door-crew", name: "HABITAT BULKHEAD", x: -40, z: 0, axis: "x", width: 3.6, access: 0 },
  { id: "door-eng", name: "ENGINEERING BULKHEAD", x: -11, z: 26.5, axis: "x", width: 3.6, access: 0, heavy: true },
  {
    id: "door-signal",
    name: "SIGNAL LAB AIRLOCK",
    x: 42,
    z: 0,
    axis: "x",
    width: 3.6,
    access: 2,
    airlock: true,
    heavy: true,
  },
  { id: "door-reactor", name: "ARRAY DECK BULKHEAD", x: 8, z: 5.5, axis: "x", width: 3.0, access: 3, heavy: true },
];

export type HatchSpec = {
  id: string;
  name: string;
  deck: string;
  x: number;
  z: number;
  topY: number;
  bottomY: number;
  targetRoom: string;
  yaw: number;
};

export const HATCHES: HatchSpec[] = [
  {
    id: "hatch-med",
    name: "Service hatch · medical",
    deck: "MEDICAL BAY",
    x: -33,
    z: 2.2,
    topY: 0,
    bottomY: -6.2,
    targetRoom: "t_med",
    yaw: Math.PI,
  },
  {
    id: "hatch-cargo",
    name: "Service hatch · cargo",
    deck: "CARGO STORAGE",
    x: 6,
    z: 31,
    topY: 0,
    bottomY: -6.2,
    targetRoom: "t_cargo",
    yaw: Math.PI,
  },
  {
    id: "hatch-eng",
    name: "Service hatch · engineering",
    deck: "ENGINEERING",
    x: -20,
    z: 24,
    topY: 0,
    bottomY: -6.2,
    targetRoom: "t_eng",
    yaw: Math.PI,
  },
];

export const SPAWN = {
      x: -28.6,
    z: 6.4,
    y: 0,
    yaw: 1.92,
  pitch: -0.05,
};

export const ROOM_LIGHTS: Record<string, { x: number; z: number; y: number; color: string; intensity: number; distance: number }[]> = {
  medbay: [
    { x: -27, z: 0, y: 3.6, color: "#e8f6ff", intensity: 24, distance: 22 },
    { x: -33, z: 7, y: 2.6, color: "#bfe6ff", intensity: 12, distance: 11 },
  ],
  command: [
    { x: 0, z: -1, y: 5.4, color: "#bcd6ff", intensity: 26, distance: 26 },
    { x: 0, z: 7, y: 3.8, color: "#f0b35a", intensity: 10, distance: 14 },
  ],
  observation: [
    { x: 0, z: -30, y: 4.2, color: "#cfe6ff", intensity: 30, distance: 26 },
    { x: 0, z: -36.5, y: 2.6, color: "#9fd7ff", intensity: 14, distance: 14 },
    { x: 0, z: -24, y: 1.6, color: "#f0b35a", intensity: 8, distance: 12 },
  ],
  research: [
    { x: 28, z: 0, y: 4, color: "#bffbe6", intensity: 20, distance: 22 },
    { x: 38, z: -5, y: 3, color: "#5fe0b4", intensity: 9, distance: 12 },
  ],
  signal: [
    { x: 50, z: 0, y: 4, color: "#cbb6ff", intensity: 17, distance: 22 },
    { x: 50, z: -2, y: 1.8, color: "#7ce7ff", intensity: 8, distance: 10 },
  ],
  crew: [
    { x: -49, z: 0, y: 3.6, color: "#ffd7ab", intensity: 16, distance: 22 },
    { x: -54, z: -7, y: 3.2, color: "#ffb877", intensity: 7, distance: 10 },
  ],
  cargo: [
    { x: 0, z: 26, y: 4.8, color: "#ffc48c", intensity: 17, distance: 26 },
    { x: -6, z: 34, y: 3.6, color: "#ff9a45", intensity: 8, distance: 14 },
  ],
  engineering: [
    { x: -28, z: 27, y: 4.4, color: "#ffd29a", intensity: 20, distance: 24 },
    { x: -34, z: 34, y: 3.4, color: "#ffb04a", intensity: 10, distance: 14 },
  ],
  reactor: [
    { x: 21, z: 12, y: -2.6, color: "#ffd8a0", intensity: 26, distance: 28 },
    { x: 21, z: 6, y: -3.4, color: "#7fa8ff", intensity: 12, distance: 16 },
  ],
  t_spine: [
    { x: -28, z: 0, y: -3.8, color: "#ff8a7a", intensity: 8, distance: 12 },
    { x: -16, z: 0, y: -3.8, color: "#ff8a7a", intensity: 8, distance: 12 },
    { x: -4, z: 0, y: -3.8, color: "#ff8a7a", intensity: 8, distance: 12 },
    { x: 5, z: 0, y: -3.8, color: "#ff8a7a", intensity: 8, distance: 12 },
  ],
  t_cargo: [
    { x: 6, z: 10, y: -3.8, color: "#ff8a7a", intensity: 8, distance: 13 },
    { x: 6, z: 24, y: -3.8, color: "#ff8a7a", intensity: 8, distance: 13 },
    { x: 6, z: 33, y: -3.8, color: "#ff8a7a", intensity: 8, distance: 13 },
  ],
  t_eng: [
    { x: -14, z: 24, y: -3.8, color: "#ff8a7a", intensity: 8, distance: 13 },
    { x: 0, z: 24, y: -3.8, color: "#ff8a7a", intensity: 8, distance: 13 },
  ],
  t_med: [{ x: -32, z: 4, y: -3.8, color: "#ff8a7a", intensity: 7, distance: 9 }],
  c_med: [{ x: -15, z: 0, y: 2.8, color: "#bcd6ff", intensity: 12, distance: 11 }],
  c_north: [{ x: 0, z: -16, y: 2.8, color: "#cfe6ff", intensity: 14, distance: 14 }],
  c_research: [{ x: 16, z: 0, y: 2.8, color: "#bffbe6", intensity: 12, distance: 11 }],
  c_cargo: [{ x: 0, z: 13, y: 2.8, color: "#ffc48c", intensity: 12, distance: 11 }],
  c_crew: [{ x: -38, z: 0, y: 2.8, color: "#ffd7ab", intensity: 12, distance: 11 }],
  c_eng: [{ x: -13.5, z: 26.5, y: 2.8, color: "#ffd29a", intensity: 12, distance: 11 }],
};
