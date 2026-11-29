export type ItemId = "keycard1" | "keycard2" | "keycard3" | "fuse";

export type Settings = {
  mouseSensitivity: number;
  volume: number;
  musicVolume: number;
  voice: boolean;
  bloom: boolean;
  quality: "low" | "medium" | "high";
  fov: number;
  invertY: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  mouseSensitivity: 1,
  volume: 0.8,
  musicVolume: 0.55,
  voice: true,
  bloom: true,
  quality: "medium",
  fov: 74,
  invertY: false,
};

export type Screen = null | "pause" | "inventory" | "objectives" | "settings" | "help" | "ending";

export type TerminalEntry = { label: string; body: string[] };

export type Panel =
  | {
      kind: "terminal";
      id: string;
      title: string;
      subtitle: string;
      entries: TerminalEntry[];
      active: number;
    }
  | {
      kind: "log";
      id: string;
      title: string;
      author: string;
      date: string;
      lines: string[];
      playing: boolean;
      progress: number;
    }
  | {
      kind: "textlog";
      id: string;
      title: string;
      subtitle: string;
      lines: string[];
    }
  | {
      kind: "keypad";
      id: string;
      title: string;
      hint: string;
      value: string;
      error: string | null;
      solved: boolean;
    }
  | {
      kind: "breakers";
      switches: number[];
      required: number[];
      installed: boolean;
      attempts: number;
      message: string | null;
      solved: boolean;
    }
  | {
      kind: "valves";
      valves: number[];
      pressure: number;
      solved: boolean;
      message: string | null;
    }
  | {
      kind: "tuner";
      freq: number;
      phase: number;
      gain: number;
      solved: boolean;
      message: string | null;
    }
  | {
      kind: "array";
      rings: number[];
      target: number[];
      solved: boolean;
      calibrating: boolean;
      message: string | null;
    }
  | {
      kind: "airlock";
      state: "closed" | "cycling" | "equalized";
      pressure: number;
      powered: boolean;
      access: boolean;
    }
  | { kind: "ending"; choice: null | "answer" | "silence"; step: number };

export type Objective = { id: string; text: string; done: boolean; hint?: string };

export type Prompt = { key: string; text: string; locked?: boolean };

export type Toast = {
  id: number;
  kind: "info" | "objective" | "scan" | "log" | "system" | "error";
  title: string;
  message: string;
  at: number;
};

export type GameState = {
  phase: "title" | "playing" | "ending";
  room: string;
  roomSub: string;
  deck: string;
  prompt: Prompt | null;
  objectives: Objective[];
  objectiveTitle: string;
  inventory: { id: string; name: string; note: string; kind: string }[];
  logs: { id: string; title: string; author: string; played: boolean }[];
  scans: { id: string; name: string }[];
  docs: { id: string; title: string }[];
  powerOnline: boolean;
  power: number;
  panel: Panel | null;
  screen: Screen;
  settings: Settings;
  subtitle: { speaker: string; text: string } | null;
  transition: number;
  playtime: number;
  ending: null | "answer" | "silence";
  locked: boolean;
  hint: string | null;
  voiceSupported: boolean;
  flags: Record<string, boolean>;
};

export type LogDef = {
  id: string;
  title: string;
  author: string;
  date: string;
  seconds: number;
  lines: string[];
};

export type ScanDef = {
  id: string;
  name: string;
  category: string;
  lines: string[];
};

export type TextDoc = {
  id: string;
  title: string;
  subtitle: string;
  lines: string[];
};

export type TerminalDef = {
  id: string;
  title: string;
  subtitle: string;
  entries: TerminalEntry[];
};
