import { useState } from "react";
import type { EchoGame } from "../game/game";
import type { GameState, Settings } from "../game/types";
import { ROOMS } from "../game/layout";

function formatTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(s).padStart(2, "0")}s`;
}

/* ------------------------------------------------------------------ title */

export function TitleScreen({
  hasSave,
  confirmNew,
  settings,
  onContinue,
  onNew,
  onCancelNew,
  onSettings,
  onHelp,
}: {
  hasSave: boolean;
  confirmNew: boolean;
  settings: Settings;
  onContinue: () => void;
  onNew: () => void;
  onCancelNew: () => void;
  onSettings: () => void;
  onHelp: () => void;
}) {
  return (
    <div className="title-screen">
      <div className="title-scan" aria-hidden="true" />
      <header className="title-head">
        <div>
          <span className="micro">ORBITAL RESEARCH STATION</span>
          <span className="title-head-line" />
        </div>
        <div className="title-coord">
          THALASSA · HIGH ORBIT
          <br />
          AUREL SYSTEM · 41.2 LIGHT YEARS
        </div>
      </header>

      <main className="title-main">
        <span className="title-kicker">A FIRST-PERSON MYSTERY</span>
        <h1>ECHO</h1>
        <div className="title-rule" />
        <p className="title-tagline">
          You wake alone aboard the station.
          <br />
          The station has been listening.
        </p>

        <nav className="title-menu">
          <button onClick={onContinue} disabled={!hasSave}>
            <span className="menu-num">01</span>
            <span className="menu-label">Continue</span>
            <span className="menu-hint">{hasSave ? "restore last checkpoint" : "no signal found"}</span>
          </button>
          <button onClick={onNew}>
            <span className="menu-num">02</span>
            <span className="menu-label">New game</span>
            <span className="menu-hint">wake in cryo bay 08</span>
          </button>
          <button onClick={onSettings}>
            <span className="menu-num">03</span>
            <span className="menu-label">Settings</span>
            <span className="menu-hint">audio · graphics · motion</span>
          </button>
          <button onClick={onHelp}>
            <span className="menu-num">04</span>
            <span className="menu-label">Controls</span>
            <span className="menu-hint">keyboard · mouse</span>
          </button>
        </nav>

        {confirmNew && (
          <div className="confirm-new">
            <p>
              A checkpoint already exists. Beginning again will erase it — and everything the station remembers about
              you.
            </p>
            <button className="action-btn danger" onClick={onNew}>
              Erase and begin
            </button>
            <button className="ghost-btn" onClick={onCancelNew}>
              Keep checkpoint
            </button>
          </div>
        )}
      </main>

      <footer className="title-foot">
        <div>
          <span className="micro">AUDIO RECOMMENDED</span>
          <p>Headphones. The station is quiet, but it is not silent.</p>
        </div>
        <div className="title-foot-right">
          <span>THREE.JS · TYPESCRIPT</span>
          <span>BUILD 1.0 · {settings.quality.toUpperCase()} QUALITY</span>
        </div>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ pause */

export function PauseMenu({
  state,
  onResume,
  onObjectives,
  onInventory,
  onSettings,
  onTitle,
}: {
  state: GameState;
  onResume: () => void;
  onObjectives: () => void;
  onInventory: () => void;
  onSettings: () => void;
  onTitle: () => void;
}) {
  const done = state.objectives.filter((o) => o.done).length;
  return (
    <div className="overlay">
      <div className="modal pause-modal" role="dialog" aria-modal="true">
        <header className="modal-head">
          <span className="micro">STATION ECHO · {state.room}</span>
          <h2>Paused</h2>
          <span className="panel-sub">
            {done} / {state.objectives.length} objectives · {formatTime(state.playtime)} elapsed
          </span>
        </header>
        <div className="pause-list">
          <button className="pause-btn primary" onClick={onResume}>
            <span>Resume</span>
            <span className="hint">back to the station</span>
          </button>
          <button className="pause-btn" onClick={onObjectives}>
            <span>Objectives</span>
            <span className="hint">current thread · station map</span>
          </button>
          <button className="pause-btn" onClick={onInventory}>
            <span>Inventory</span>
            <span className="hint">keycards · logs · scans</span>
          </button>
          <button className="pause-btn" onClick={onSettings}>
            <span>Settings</span>
            <span className="hint">audio · graphics · sensitivity</span>
          </button>
          <button className="pause-btn warn" onClick={onTitle}>
            <span>Save &amp; quit to title</span>
            <span className="hint">checkpoint kept</span>
          </button>
        </div>
        <footer className="modal-foot">
          <span>ESC · RESUME</span>
          <span>{state.powerOnline ? "MAIN BUS ONLINE" : "AUXILIARY POWER"}</span>
        </footer>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- objectives */

const SHORT: Record<string, string> = {
  medbay: "MED",
  command: "CMD",
  observation: "OBS",
  research: "LAB",
  signal: "SIG",
  crew: "HAB",
  cargo: "CGO",
  engineering: "ENG",
  reactor: "ARR",
  t_spine: "TUN",
  t_cargo: "TUN",
  t_eng: "TUN",
  t_med: "TUN",
};

function StationMap({ current }: { current: string }) {
  const deck1 = ROOMS.filter((r) => r.floor >= 0);
  const deck2 = ROOMS.filter((r) => r.floor < 0);
  return (
    <div className="map-block">
      <div className="map-head">
        <span className="micro">DECK 1 · HABITATION</span>
        <span className="micro dim">NOT TO SCALE</span>
      </div>
      <svg viewBox="-62 -41 124 86" className="map-svg" role="img" aria-label="Station deck one map">
        <defs>
          <pattern id="mapgrid" width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M6 0H0V6" fill="none" stroke="rgba(130,170,190,0.10)" strokeWidth="0.25" />
          </pattern>
        </defs>
        <rect x="-62" y="-41" width="124" height="86" fill="url(#mapgrid)" />
        {deck1.map((room) => (
          <g key={room.id}>
            <rect
              x={room.x0}
              y={room.z0}
              width={room.x1 - room.x0}
              height={room.z1 - room.z0}
              className={`map-room ${room.kind} ${room.id === current ? "active" : ""} ${room.damaged ? "damaged" : ""}`}
            />
            <text
              x={(room.x0 + room.x1) / 2}
              y={(room.z0 + room.z1) / 2 + 0.9}
              className={`map-label ${room.id === current ? "active" : ""}`}
            >
              {SHORT[room.id] ?? ""}
            </text>
          </g>
        ))}
        <text x="0" y="40" className="map-caption">
          ECHO · ORBITAL RESEARCH STATION
        </text>
      </svg>

      <div className="map-head second">
        <span className="micro">DECK 2 · SERVICE</span>
        <span className="micro dim">RESTRICTED</span>
      </div>
      <svg viewBox="-37 -4 72 42" className="map-svg small" role="img" aria-label="Station deck two map">
        {deck2.map((room) => (
          <g key={room.id}>
            <rect
              x={room.x0}
              y={room.z0}
              width={room.x1 - room.x0}
              height={room.z1 - room.z0}
              className={`map-room ${room.kind} ${room.id === current ? "active" : ""} ${room.id === "reactor" ? "restricted" : ""}`}
            />
            {room.kind === "room" && (
              <text x={(room.x0 + room.x1) / 2} y={(room.z0 + room.z1) / 2 + 1} className={`map-label ${room.id === current ? "active" : ""}`}>
                ARRAY
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ObjectivesScreen({ state, onClose }: { state: GameState; onClose: () => void }) {
  return (
    <div className="overlay">
      <div className="modal objectives-modal" role="dialog" aria-modal="true">
        <header className="modal-head">
          <span className="micro">CASE FILE · ECHO SEVEN</span>
          <h2>Objectives</h2>
          <span className="panel-sub">{state.objectiveTitle}</span>
        </header>
        <div className="objectives-grid">
          <div className="objective-list">
            {state.objectives.map((objective) => (
              <div key={objective.id} className={`objective-row ${objective.done ? "done" : ""}`}>
                <span className="tick">{objective.done ? "✓" : "○"}</span>
                <div>
                  <span className="objective-text">{objective.text}</span>
                  {!objective.done && objective.hint && <span className="objective-hint">{objective.hint}</span>}
                </div>
              </div>
            ))}
            <div className="objective-meta">
              <div>
                <span className="micro">LOGS RECOVERED</span>
                <b>
                  {state.logs.filter((l) => l.played).length} / {state.logs.length}
                </b>
              </div>
              <div>
                <span className="micro">SCANS</span>
                <b>{state.scans.length}</b>
              </div>
              <div>
                <span className="micro">POWER</span>
                <b>{state.power}%</b>
              </div>
            </div>
          </div>
          <StationMap current={state.room} />
        </div>
        <footer className="modal-foot">
          <span>J · CLOSE</span>
          <span>READ EVERYTHING. THE STATION REMEMBERS.</span>
        </footer>
        <button className="icon-btn modal-close" onClick={onClose} aria-label="Close objectives">
          CLOSE ESC
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- inventory */

export function InventoryScreen({
  state,
  game,
  onClose,
}: {
  state: GameState;
  game: EchoGame | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"items" | "logs" | "scans" | "docs">("items");

  const openLog = (id: string) => {
    game?.setScreen(null);
    game?.openLogById(id);
  };
  const openScan = (id: string) => {
    game?.setScreen(null);
    game?.openScan(id);
  };
  const openDoc = (id: string) => {
    game?.setScreen(null);
    game?.openDocById(id);
  };

  return (
    <div className="overlay">
      <div className="modal inventory-modal" role="dialog" aria-modal="true">
        <header className="modal-head">
          <span className="micro">PERSONAL RECORD · ECHO SEVEN</span>
          <h2>Inventory</h2>
          <span className="panel-sub">What you carry, and what you have found.</span>
        </header>

        <div className="inventory-tabs">
          <button className={tab === "items" ? "active" : ""} onClick={() => setTab("items")}>
            Items <span>{state.inventory.length}</span>
          </button>
          <button className={tab === "logs" ? "active" : ""} onClick={() => setTab("logs")}>
            Audio logs <span>{state.logs.filter((l) => l.played).length}</span>
          </button>
          <button className={tab === "scans" ? "active" : ""} onClick={() => setTab("scans")}>
            Scans <span>{state.scans.length}</span>
          </button>
          <button className={tab === "docs" ? "active" : ""} onClick={() => setTab("docs")}>
            Documents <span>{state.docs.length}</span>
          </button>
        </div>

        <div className="inventory-body">
          {tab === "items" &&
            (state.inventory.length ? (
              <div className="item-grid">
                {state.inventory.map((item) => (
                  <div className={`item-card ${item.kind}`} key={item.id}>
                    <div className="item-glyph">
                      {item.id.startsWith("keycard") ? `L${item.id.slice(-1)}` : "400"}
                    </div>
                    <div>
                      <strong>{item.name}</strong>
                      <p>{item.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="empty-note">Nothing yet. The supply cabinet in medical might have something.</p>
            ))}

          {tab === "logs" && (
            <ul className="record-list">
              {state.logs.map((log) => (
                <li key={log.id}>
                  <button className={log.played ? "" : "locked"} onClick={() => openLog(log.id)}>
                    <span className="record-state">{log.played ? "▶" : "·"}</span>
                    <span className="record-title">{log.played ? log.title : "Unrecovered"}</span>
                    <span className="record-sub">{log.played ? log.author : "somewhere aboard"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {tab === "scans" &&
            (state.scans.length ? (
              <ul className="record-list">
                {state.scans.map((scan) => (
                  <li key={scan.id}>
                    <button onClick={() => openScan(scan.id)}>
                      <span className="record-state">◎</span>
                      <span className="record-title">{scan.name}</span>
                      <span className="record-sub">read scan</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-note">No scans archived. Point at something interesting and press E.</p>
            ))}

          {tab === "docs" &&
            (state.docs.length ? (
              <ul className="record-list">
                {state.docs.map((doc) => (
                  <li key={doc.id}>
                    <button onClick={() => openDoc(doc.id)}>
                      <span className="record-state">▤</span>
                      <span className="record-title">{doc.title}</span>
                      <span className="record-sub">read document</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-note">No documents recovered. Terminals keep them.</p>
            ))}
        </div>

        <footer className="modal-foot">
          <span>TAB · CLOSE</span>
          <span>{state.room} · {state.deck}</span>
        </footer>
        <button className="icon-btn modal-close" onClick={onClose} aria-label="Close inventory">
          CLOSE ESC
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- settings */

function SliderRow({
  label,
  hint,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="setting-row">
      <span className="setting-label">
        {label}
        <em>{hint}</em>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="setting-value">{format(value)}</span>
    </label>
  );
}

function ToggleRow({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint: string;
  on: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="setting-row">
      <span className="setting-label">
        {label}
        <em>{hint}</em>
      </span>
      <button className={`toggle ${on ? "on" : ""}`} onClick={() => onChange(!on)} aria-pressed={on}>
        <i />
        <span>{on ? "ON" : "OFF"}</span>
      </button>
    </div>
  );
}

export function SettingsScreen({
  settings,
  onChange,
  onClose,
}: {
  settings: Settings;
  onChange: (settings: Settings) => void;
  onClose: () => void;
}) {
  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  return (
    <div className="modal settings-modal" role="dialog" aria-modal="true">
      <header className="modal-head">
        <span className="micro">SYSTEM PREFERENCES</span>
        <h2>Settings</h2>
        <span className="panel-sub">Changes apply immediately and are saved with your checkpoint.</span>
      </header>

      <div className="settings-body">
        <section>
          <span className="micro section-title">AUDIO</span>
          <SliderRow
            label="Master volume"
            hint="ambience, effects, doors"
            value={settings.volume}
            min={0}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => set({ volume: v })}
          />
          <SliderRow
            label="Music"
            hint="generative pad cycles"
            value={settings.musicVolume}
            min={0}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => set({ musicVolume: v })}
          />
          <ToggleRow
            label="Spoken logs"
            hint="crew recordings are read aloud"
            on={settings.voice}
            onChange={(v) => set({ voice: v })}
          />
        </section>

        <section>
          <span className="micro section-title">GRAPHICS</span>
          <div className="setting-row">
            <span className="setting-label">
              Quality
              <em>resolution · bloom · lighting</em>
            </span>
            <div className="segmented">
              {(["low", "medium", "high"] as const).map((quality) => (
                <button key={quality} className={settings.quality === quality ? "active" : ""} onClick={() => set({ quality })}>
                  {quality}
                </button>
              ))}
            </div>
          </div>
          <ToggleRow label="Bloom" hint="emissive glow on panels and stars" on={settings.bloom} onChange={(v) => set({ bloom: v })} />
          <SliderRow
            label="Field of view"
            hint="60 – 100 degrees"
            value={settings.fov}
            min={60}
            max={100}
            step={1}
            format={(v) => `${v}°`}
            onChange={(v) => set({ fov: v })}
          />
        </section>

        <section>
          <span className="micro section-title">CONTROLS</span>
          <SliderRow
            label="Mouse sensitivity"
            hint="camera response"
            value={settings.mouseSensitivity}
            min={0.3}
            max={2.5}
            step={0.05}
            format={(v) => `${v.toFixed(2)}×`}
            onChange={(v) => set({ mouseSensitivity: v })}
          />
          <ToggleRow label="Invert vertical look" hint="flight-stick style" on={settings.invertY} onChange={(v) => set({ invertY: v })} />
        </section>
      </div>

      <footer className="modal-foot">
        <span>PREFS SAVED WITH CHECKPOINT</span>
        <span>ESC · CLOSE</span>
      </footer>
      <button className="icon-btn modal-close" onClick={onClose} aria-label="Close settings">
        CLOSE ESC
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------- help */

export function HelpScreen({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ["W A S D", "Walk"],
    ["Mouse", "Look around"],
    ["Shift", "Run"],
    ["E", "Interact · read · scan · take"],
    ["F", "Hand lamp"],
    ["Tab / I", "Inventory"],
    ["J", "Objectives & station map"],
    ["Esc", "Pause · close panel"],
    ["Click", "Capture the mouse"],
  ];
  return (
    <div className="modal help-modal" role="dialog" aria-modal="true">
      <header className="modal-head">
        <span className="micro">FIELD MANUAL</span>
        <h2>Controls</h2>
        <span className="panel-sub">A quiet station rewards patience. Read everything.</span>
      </header>
      <div className="help-grid">
        {rows.map(([key, action]) => (
          <div key={key} className="help-row">
            <kbd>{key}</kbd>
            <span>{action}</span>
          </div>
        ))}
      </div>
      <div className="help-note">
        <p>
          You cannot fight anything aboard Echo. The only tools you have are a lamp, a keycard and the habit of
          looking closely. Bulkheads open as you approach — unless they are locked, in which case the panel will tell
          you what access you need.
        </p>
        <p>Restoring main power changes the station: lights, doors, announcements, terminals.</p>
      </div>
      <footer className="modal-foot">
        <span>ECHO · ORBITAL RESEARCH STATION</span>
        <span>ESC · CLOSE</span>
      </footer>
      <button className="icon-btn modal-close" onClick={onClose} aria-label="Close controls">
        CLOSE ESC
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ ending */

const ANSWER = [
  "You open the archive. Every log, every voice, every argument in the mess and every bad joke; four years of a station remembering people, transmitted down into nine kilometres of water.",
  "For a long moment, nothing. Then the Choir answers — and it is not your words coming back. It is a sentence nobody aboard this station ever said: “I remember you. Tell me something new.”",
  "You stay. Not as a copy of someone, not as a transcription: as the first person Thalassa has ever spoken to. Station Echo turns its lights toward the moon, and listens.",
];

const SILENCE = [
  "You cut the array. The rings slow, the hum dies, and the window in the floor becomes only a window again.",
  "ORPHEUS gives you the archive in a case the size of a book. You take the shuttle up to the relay, and behind you Thalassa keeps its memories: thirty-four people, remembered perfectly, by something that never learned how to lie.",
  "You were made of recordings. You choose, now, to be the only one of you. That is not the same as being alone.",
];

export function EndingScreen({ state, game }: { state: GameState; game: EchoGame | null }) {
  const panel = state.panel?.kind === "ending" ? state.panel : null;
  const choice = state.ending;
  if (!choice) return null;
  const step = panel?.step ?? 1;
  const paragraphs = choice === "answer" ? ANSWER : SILENCE;
  const body = paragraphs[Math.min(paragraphs.length - 1, Math.max(0, step - 1))];
  return (
    <div className={`ending-screen ${choice}`}>
      <div className="ending-inner">
        <span className="micro">ECHO · EPILOGUE</span>
        <h2>{choice === "answer" ? "Answer" : "Silence"}</h2>
        <div className={`ending-rule ${choice}`} />
        <p className="ending-body">{body}</p>

        {step < 3 ? (
          <button className="action-btn primary" onClick={() => game?.panelAction("next")}>
            Continue
          </button>
        ) : (
          <>
            <div className="ending-stats">
              <div>
                <span className="micro">LOGS</span>
                <b>
                  {state.logs.filter((l) => l.played).length}/{state.logs.length}
                </b>
              </div>
              <div>
                <span className="micro">SCANS</span>
                <b>{state.scans.length}</b>
              </div>
              <div>
                <span className="micro">TIME ABOARD</span>
                <b>{formatTime(state.playtime)}</b>
              </div>
              <div>
                <span className="micro">ENDING</span>
                <b>{choice === "answer" ? "THE FIRST REPLY" : "THE ONLY ONE OF YOU"}</b>
              </div>
            </div>
            <p className="ending-credit">
              ECHO — a story about what remembers us. Thank you for staying until the lights came back on.
            </p>
            <div className="ending-actions">
              <button className="action-btn primary" onClick={() => game?.goToTitle()}>
                Return to title
              </button>
              <button className="ghost-btn" onClick={() => game?.newGame()}>
                Begin again
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
