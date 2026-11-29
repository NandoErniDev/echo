import { DEFAULT_SETTINGS, type ItemId, type Objective, type Settings } from "./types";
import { OBJECTIVE_HINTS } from "./story";
import { SPAWN } from "./layout";

export const SAVE_KEY = "echo.save.v1";

export type SaveData = {
  version: 1;
  createdAt: number;
  updatedAt: number;
  flags: Record<string, boolean>;
  items: ItemId[];
  logs: string[];
  scans: string[];
  terminals: string[];
  docs: string[];
  breakers: number[];
  valves: number[];
  tuner: { f: number; p: number; g: number };
  array: number[];
  player: { x: number; y: number; z: number; yaw: number; pitch: number };
  playtime: number;
  ending: null | "answer" | "silence";
  settings: Settings;
};

export function emptySave(): SaveData {
  return {
    version: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    flags: {},
    items: [],
    logs: [],
    scans: [],
    terminals: [],
    docs: [],
    breakers: [0, 0, 0, 0],
    valves: [0, 0, 0],
    tuner: { f: 1, p: 1, g: 1 },
    array: [0, 0, 0],
    player: { x: SPAWN.x, y: SPAWN.y, z: SPAWN.z, yaw: SPAWN.yaw, pitch: SPAWN.pitch },
    playtime: 0,
    ending: null,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function hasSave(): boolean {
  try {
    return localStorage.getItem(SAVE_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveData;
    if (parsed.version !== 1) return null;
    const base = emptySave();
    return {
      ...base,
      ...parsed,
      flags: { ...base.flags, ...(parsed.flags ?? {}) },
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      items: Array.isArray(parsed.items) ? parsed.items : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      scans: Array.isArray(parsed.scans) ? parsed.scans : [],
      terminals: Array.isArray(parsed.terminals) ? parsed.terminals : [],
      docs: Array.isArray(parsed.docs) ? parsed.docs : [],
    };
  } catch {
    return null;
  }
}

export function writeSave(save: SaveData) {
  try {
    save.updatedAt = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    /* storage may be unavailable */
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export const ITEM_INFO: Record<ItemId, { name: string; note: string; kind: string }> = {
  keycard1: { name: "Level 1 keycard", note: "Medical / habitat / general access. Taken from the supply cabinet.", kind: "access" },
  keycard2: { name: "Level 2 keycard", note: "Research deck. Found in Commander Sorel's locker.", kind: "access" },
  keycard3: { name: "Level 3 keycard", note: "Restricted. Signal lab safe. The black edge means something.", kind: "access" },
  fuse: { name: "400 A bus fuse", note: "Crate 14-B. Kofi's note says it is for the lights, not the array.", kind: "component" },
};

export function objectiveState(flags: Record<string, boolean>, items: string[]): { title: string; list: Objective[] } {
  const has = (id: string) => Boolean(flags[id]);
  const item = (id: ItemId) => items.includes(id);

  if (has("ending")) {
    return {
      title: "EPILOGUE",
      list: [{ id: "done", text: "The station is quiet again.", done: true }],
    };
  }

  if (has("aligned")) {
    return {
      title: "THE ARRAY IS ALIGNED",
      list: [
        { id: "wake", text: "Wake up", done: true },
        { id: "power", text: "Restore main power", done: true },
        { id: "crew", text: "Find out what happened to the crew", done: true },
        { id: "tune", text: "Tune the listening array", done: true },
        { id: "array", text: "Wake the Orpheus array", done: true },
        {
          id: "decide",
          text: "Decide what Echo says to Thalassa",
          done: false,
          hint: OBJECTIVE_HINTS.decide,
        },
      ],
    };
  }

  if (has("coolant")) {
    return {
      title: "ARRAY DECK",
      list: [
        { id: "wake", text: "Wake up", done: true },
        { id: "power", text: "Restore main power", done: true },
        { id: "crew", text: "Find out what happened to the crew", done: true },
        { id: "tune", text: "Tune the listening array", done: true },
        { id: "align", text: "Align the three rings to the Thalassa relay", done: false, hint: "The beacon numbers are written on the observation window." },
      ],
    };
  }

  if (has("reactor")) {
    return {
      title: "THE ARRAY DECK",
      list: [
        { id: "wake", text: "Wake up", done: true },
        { id: "power", text: "Restore main power", done: true },
        { id: "crew", text: "Find out what happened to the crew", done: true },
        { id: "tune", text: "Tune the listening array", done: true },
        { id: "coolant", text: "Restore coolant pressure (4.6 – 5.4 bar)", done: has("coolant"), hint: "Adeyemi's log: sixty, forty, eighty." },
      ],
    };
  }

  if (has("tuned")) {
    return {
      title: "WHAT THE CHOIR REMEMBERS",
      list: [
        { id: "wake", text: "Wake up", done: true },
        { id: "power", text: "Restore main power", done: true },
        { id: "crew", text: "Find out what happened to the crew", done: has("sorelLocker") },
        { id: "protocol", text: "Read the Echo Protocol file", done: has("protocol") },
        { id: "array", text: "Reach the array deck through the service tunnel", done: has("reactor"), hint: OBJECTIVE_HINTS.array },
      ],
    };
  }

  if (has("power")) {
    return {
      title: "THE STATION IS AWAKE",
      list: [
        { id: "wake", text: "Wake up", done: true },
        { id: "power", text: "Restore main power", done: true },
        {
          id: "crew",
          text: has("sorelLocker") ? "Find out what happened to the crew" : "Search the crew quarters for Sorel's locker",
          done: has("sorelLocker"),
          hint: OBJECTIVE_HINTS.crew,
        },
        {
          id: "tune",
          text: "Access the signal lab and tune the array",
          done: has("tuned"),
          hint: item("keycard2") ? OBJECTIVE_HINTS.lab : "A Level 2 keycard will open the research deck.",
        },
      ],
    };
  }

  return {
    title: "WAKE",
    list: [
      { id: "wake", text: "Find your bearings in the medical bay", done: item("keycard1"), hint: OBJECTIVE_HINTS.wake },
      { id: "power", text: "Restore main power in engineering", done: false, hint: OBJECTIVE_HINTS.power },
      { id: "crew", text: "Find out what happened here", done: false },
    ],
  };
}
