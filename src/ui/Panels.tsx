import { useEffect } from "react";
import type { EchoGame } from "../game/game";
import type { GameState, Panel } from "../game/types";

type Props = { panel: Panel; game: EchoGame | null; state: GameState };

export function PanelView({ panel, game, state }: Props) {
  const close = () => game?.closePanelPublic();
  switch (panel.kind) {
    case "terminal":
      return <TerminalPanel panel={panel} close={close} game={game} state={state} />;
    case "log":
      return <LogPanel panel={panel} close={close} game={game} />;
    case "textlog":
      return <TextPanel panel={panel} close={close} />;
    case "keypad":
      return <KeypadPanel panel={panel} close={close} game={game} />;
    case "breakers":
      return <BreakerPanel panel={panel} close={close} game={game} state={state} />;
    case "valves":
      return <ValvePanel panel={panel} close={close} game={game} />;
    case "tuner":
      return <TunerPanel panel={panel} close={close} game={game} />;
    case "array":
      return <ArrayPanel panel={panel} close={close} game={game} state={state} />;
    case "airlock":
      return <AirlockPanel panel={panel} close={close} game={game} />;
    case "ending":
      return panel.step > 0 ? null : <EndingChoice game={game} />;
  }
}

function EndingChoice({ game }: { game: EchoGame | null }) {
  return (
    <div className="choice-screen" role="dialog" aria-modal="true">
      <div className="choice-inner">
        <span className="micro">ORPHEUS UPLINK · ARRAY ALIGNED</span>
        <h2>What does Echo say?</h2>
        <p className="choice-intro">
          The array can carry the whole archive down into the Sorrow Basin — every log, every voice, four years of
          remembering. Or you can cut it, and take the truth up with you.
        </p>
        <button className="choice" onClick={() => game?.panelAction("choose", "answer")}>
          <span className="choice-key">A</span>
          <span>
            <strong>Answer</strong>
            <em>Open the archive. Let Thalassa hear all of it.</em>
          </span>
        </button>
        <button className="choice" onClick={() => game?.panelAction("choose", "silence")}>
          <span className="choice-key">B</span>
          <span>
            <strong>Silence</strong>
            <em>Cut the array. Take the truth and leave on the shuttle.</em>
          </span>
        </button>
        <p className="choice-foot">Either way, the station keeps what you decide.</p>
      </div>
    </div>
  );
}

function Shell({
  kicker,
  title,
  subtitle,
  children,
  footer,
  onClose,
  className,
}: {
  kicker: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onClose: () => void;
  className?: string;
}) {
  return (
    <div className={`panel ${className ?? ""}`} role="dialog" aria-modal="true" aria-label={title}>
      <header className="panel-head">
        <div className="panel-titles">
          <span className="micro">{kicker}</span>
          <h2>{title}</h2>
          {subtitle && <span className="panel-sub">{subtitle}</span>}
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close panel">
          <span>CLOSE</span> ESC
        </button>
      </header>
      <div className="panel-body">{children}</div>
      <footer className="panel-foot">
        <span>{footer ?? "ECHO STATION · ORPHEUS INTERFACE"}</span>
        <span className="foot-right">ESC TO CLOSE</span>
      </footer>
    </div>
  );
}

function TerminalPanel({
  panel,
  close,
  game,
  state,
}: {
  panel: Extract<Panel, { kind: "terminal" }>;
  close: () => void;
  game: EchoGame | null;
  state: GameState;
}) {
  const entry = panel.entries[panel.active] ?? panel.entries[0];
  return (
    <Shell
      kicker="STATION TERMINAL"
      title={panel.title}
      subtitle={panel.subtitle}
      onClose={close}
      className="terminal-panel"
      footer={
        <>
          <span>POWER · {state.powerOnline ? "NOMINAL" : "AUXILIARY"}</span>
          <span>ORPHEUS · ONLINE</span>
        </>
      }
    >
      <div className="terminal-grid">
        <nav className="terminal-nav">
          {panel.entries.map((item, i) => (
            <button
              key={item.label}
              className={i === panel.active ? "active" : ""}
              onClick={() => game?.panelAction("select", i)}
            >
              <span className="nav-index">{String(i + 1).padStart(2, "0")}</span>
              {item.label}
            </button>
          ))}
          <div className="terminal-sig">
            <span className="micro">SIGNAL</span>
            <span className="sig-bars">
              {Array.from({ length: 9 }).map((_, i) => (
                <i key={i} style={{ height: `${18 + ((i * 37) % 60)}%` }} />
              ))}
            </span>
          </div>
        </nav>
        <div className="terminal-screen">
          <div className="terminal-crt">
            <pre>{entry.body.join("\n")}</pre>
          </div>
          <div className="terminal-cursor">
            <span>&gt;</span> awaiting input<span className="blink">_</span>
          </div>
        </div>
      </div>
    </Shell>
  );
}

function LogPanel({
  panel,
  close,
  game,
}: {
  panel: Extract<Panel, { kind: "log" }>;
  close: () => void;
  game: EchoGame | null;
}) {
  const activeIndex = Math.min(panel.lines.length - 1, Math.floor(panel.progress * panel.lines.length));
  return (
    <Shell
      kicker="AUDIO ARCHIVE"
      title={panel.title}
      subtitle={`${panel.author} · ${panel.date}`}
      onClose={close}
      className="log-panel"
      footer={<span>{panel.playing ? "PLAYING" : "TRANSCRIPT"}</span>}
    >
      <div className="log-wave" aria-hidden="true">
        {Array.from({ length: 48 }).map((_, i) => (
          <i
            key={i}
            className={panel.playing ? "playing" : ""}
            style={{ animationDelay: `${(i % 12) * 0.09}s`, height: `${10 + ((i * 53) % 70)}%` }}
          />
        ))}
      </div>
      <div className="log-meta">
        <span className={`log-state ${panel.playing ? "on" : ""}`}>{panel.playing ? "● RECOVERED VOICE" : "● TRANSCRIPT"}</span>
        <div className="progress">
          <span style={{ width: `${Math.round(panel.progress * 100)}%` }} />
        </div>
        {panel.playing ? (
          <button className="ghost-btn" onClick={() => game?.panelAction("stop")}>
            Stop playback
          </button>
        ) : (
          <span className="log-done">END OF RECORDING</span>
        )}
      </div>
      <ol className="transcript">
        {panel.lines.map((line, i) => (
          <li key={i} className={panel.playing && i === activeIndex ? "active" : i < activeIndex ? "past" : ""}>
            <span className="line-no">{String(i + 1).padStart(2, "0")}</span>
            <span>{line}</span>
          </li>
        ))}
      </ol>
    </Shell>
  );
}

function TextPanel({ panel, close }: { panel: Extract<Panel, { kind: "textlog" }>; close: () => void }) {
  return (
    <Shell kicker="RECOVERED DOCUMENT" title={panel.title} subtitle={panel.subtitle} onClose={close} className="text-panel">
      <div className="document">
        <pre>{panel.lines.join("\n")}</pre>
      </div>
    </Shell>
  );
}

function KeypadPanel({
  panel,
  close,
  game,
}: {
  panel: Extract<Panel, { kind: "keypad" }>;
  close: () => void;
  game: EchoGame | null;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") return;
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        game?.panelAction("digit", event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        game?.panelAction("clear");
      } else if (event.key === "Enter") {
        event.preventDefault();
        game?.panelAction("submit");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [game]);

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  return (
    <Shell kicker="SECURITY" title="LOCKER 0417" subtitle={panel.title} onClose={close} className="keypad-panel">
      <div className="keypad-wrap">
        <div className="keypad-left">
          <p className="keypad-hint">{panel.hint}</p>
          <div className="code-display">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={panel.value.length > i ? "filled" : ""}>
                {panel.value[i] ?? "·"}
              </span>
            ))}
          </div>
          <p className={`keypad-msg ${panel.error ? "error" : panel.solved ? "ok" : ""}`}>
            {panel.solved
              ? "LOCKER OPEN · LEVEL 2 KEYCARD RELEASED"
              : panel.error ?? "ENTER FOUR DIGITS"}
          </p>
        </div>
        <div className="keypad">
          {keys.map((k) => (
            <button key={k} onClick={() => game?.panelAction("digit", k)}>
              {k}
            </button>
          ))}
          <button className="keypad-wide" onClick={() => game?.panelAction("clear")}>
            CLEAR
          </button>
          <button onClick={() => game?.panelAction("digit", "0")}>0</button>
          <button className="keypad-enter" onClick={() => game?.panelAction("submit")}>
            ENTER
          </button>
        </div>
      </div>
    </Shell>
  );
}

const RELAY_LABELS = ["A · RING / GRAVITY", "B · HABITAT / LIGHTING", "C · LIFE SUPPORT", "D · ARRAY / ISOLATED"];

function BreakerPanel({
  panel,
  close,
  game,
  state,
}: {
  panel: Extract<Panel, { kind: "breakers" }>;
  close: () => void;
  game: EchoGame | null;
  state: GameState;
}) {
  const hasFuse = state.inventory.some((i) => i.id === "fuse");
  return (
    <Shell
      kicker="ENGINEERING"
      title="MAIN BUS"
      subtitle="Relay lockout · manual control"
      onClose={close}
      className="breaker-panel"
      footer={<span>{panel.solved ? "GRID NOMINAL" : "MANUAL LOCKOUT ENGAGED"}</span>}
    >
      <div className="breaker-grid">
        <div className="relay-column">
          <div className="plate">
            <span className="micro">RELAY PLATE</span>
            <p>Bring up the ring, the habitat and life support. Keep the array cold — it shares a rail with lighting.</p>
          </div>
          {panel.switches.map((value, i) => (
            <button
              key={i}
              className={`relay ${value ? "on" : ""}`}
              onClick={() => game?.panelAction("toggle", i)}
              disabled={panel.solved}
            >
              <span className="relay-index">{String.fromCharCode(65 + i)}</span>
              <span className="relay-label">{RELAY_LABELS[i]}</span>
              <span className="switch">
                <i />
              </span>
            </button>
          ))}
        </div>
        <div className="breaker-side">
          <div className={`fuse-holder ${panel.installed ? "seated" : ""}`}>
            <span className="micro">400 A BUS FUSE</span>
            <div className="fuse-visual">{panel.installed ? "▬▬▬▬" : "· · · ·"}</div>
            <p>{panel.installed ? "Seated. The bus is continuous." : "The holder is empty."}</p>
            {!panel.installed && (
              <button className="action-btn" onClick={() => game?.panelAction("install")} disabled={!hasFuse}>
                {hasFuse ? "Seat fuse" : "No fuse in inventory"}
              </button>
            )}
          </div>
          <button className="action-btn primary" onClick={() => game?.panelAction("engage")} disabled={panel.solved}>
            {panel.solved ? "Bus online" : "Engage main bus"}
          </button>
          <div className={`panel-message ${panel.solved ? "ok" : ""}`}>{panel.message ?? "Awaiting command."}</div>
          <div className="breaker-gauge" aria-hidden="true">
            {Array.from({ length: 12 }).map((_, i) => (
              <i key={i} className={panel.solved ? "on" : i < 2 ? "on" : ""} />
            ))}
          </div>
        </div>
      </div>
    </Shell>
  );
}

function ValvePanel({
  panel,
  close,
  game,
}: {
  panel: Extract<Panel, { kind: "valves" }>;
  close: () => void;
  game: EchoGame | null;
}) {
  const names = ["PRIMARY", "SECONDARY", "BYPASS"];
  const min = 3.2;
  const max = 6.8;
  const pos = (v: number) => Math.max(0, Math.min(1, (v - min) / (max - min))) * 100;
  return (
    <Shell
      kicker="ARRAY DECK"
      title="COOLANT LOOP"
      subtitle="Manual valve trim"
      onClose={close}
      className="valve-panel"
      footer={<span>LOOP PRESSURE · {panel.pressure.toFixed(2)} BAR</span>}
    >
      <div className="valve-grid">
        <div className="valve-controls">
          {panel.valves.map((value, i) => (
            <div className="valve" key={i}>
              <div className="valve-head">
                <span className="micro">VALVE {String.fromCharCode(65 + i)}</span>
                <span className="valve-name">{names[i]}</span>
                <span className="valve-value">{value}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={value}
                disabled={panel.solved}
                onChange={(event) => game?.panelAction("setval", `${i}:${event.target.value}`)}
                aria-label={`Valve ${String.fromCharCode(65 + i)}`}
              />
            </div>
          ))}
          <button className="action-btn primary" onClick={() => game?.panelAction("engage")} disabled={panel.solved}>
            {panel.solved ? "Loop stable" : "Pressurise loop"}
          </button>
        </div>
        <div className="gauge-panel">
          <span className="micro">PRESSURE</span>
          <div className="gauge">
            <div className="gauge-target" style={{ bottom: `${pos(4.6)}%`, height: `${pos(5.4) - pos(4.6)}%` }} />
            <div className="gauge-fill" style={{ height: `${pos(panel.pressure)}%` }} />
            <div className="gauge-marker" style={{ bottom: `${pos(panel.pressure)}%` }}>
              <span>{panel.pressure.toFixed(2)}</span>
            </div>
            {[4.6, 5.4].map((v) => (
              <span key={v} className="gauge-tick" style={{ bottom: `${pos(v)}%` }}>
                {v.toFixed(1)}
              </span>
            ))}
          </div>
          <div className={`panel-message ${panel.solved ? "ok" : ""}`}>{panel.message ?? "Target 4.6 – 5.4 bar."}</div>
          <p className="aside-note">Adeyemi: “Primary at sixty. Secondary at forty. Bypass at eighty. Anything else and she screams.”</p>
        </div>
      </div>
    </Shell>
  );
}

function TunerPanel({
  panel,
  close,
  game,
}: {
  panel: Extract<Panel, { kind: "tuner" }>;
  close: () => void;
  game: EchoGame | null;
}) {
  const wave = (f: number, p: number, g: number) => {
    let d = "";
    for (let i = 0; i <= 160; i++) {
      const t = i / 160;
      const x = t * 600;
      const y =
        60 +
        Math.sin(t * Math.PI * 2 * (f * 0.55) + p * 0.7) * g * 3.4 +
        Math.sin(t * Math.PI * 8 + p * 0.2) * 3;
      d += `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)} `;
    }
    return d;
  };
  const dial = (label: string, value: number, part: "f" | "p" | "g", range: [number, number]) => (
    <div className="dial">
      <span className="micro">{label}</span>
      <div className="dial-controls">
        <button onClick={() => game?.panelAction("set", `${part}:-1`)} aria-label={`${label} down`}>
          −
        </button>
        <span className="dial-value">{value}</span>
        <button onClick={() => game?.panelAction("set", `${part}:1`)} aria-label={`${label} up`}>
          +
        </button>
      </div>
      <span className="dial-range">
        {range[0]} – {range[1]}
      </span>
    </div>
  );
  return (
    <Shell
      kicker="SIGNAL LAB"
      title="CHOIR TUNER"
      subtitle="Carrier lock · return signal"
      onClose={close}
      className="tuner-panel"
      footer={<span>{panel.solved ? "SIGNAL LOCKED" : "NO LOCK"}</span>}
    >
      <div className="tuner-grid">
        <div className="wave-scope">
          <span className="micro">WAVE COMPARISON</span>
          <svg viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="waveglow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#7ce7ff" stopOpacity="0.2" />
                <stop offset="50%" stopColor="#b48cff" stopOpacity="1" />
                <stop offset="100%" stopColor="#7ce7ff" stopOpacity="0.2" />
              </linearGradient>
            </defs>
            <line x1="0" y1="60" x2="600" y2="60" className="scope-mid" />
            <path d={wave(7, 3, 5)} className="scope-target" />
            <path d={wave(panel.freq, panel.phase, panel.gain)} className="scope-current" />
          </svg>
          <span className="scope-caption">target trace · dashed / your carrier · solid</span>
        </div>
        <div className="dial-row">
          {dial("CARRIER", panel.freq, "f", [1, 9])}
          {dial("PHASE", panel.phase, "p", [0, 9])}
          {dial("GAIN", panel.gain, "g", [1, 9])}
        </div>
        <button className="action-btn primary" onClick={() => game?.panelAction("lock")} disabled={panel.solved}>
          {panel.solved ? "Carrier locked" : "Lock carrier"}
        </button>
        <div className={`panel-message ${panel.solved ? "ok" : ""}`}>{panel.message ?? "A note is taped to the console: seven · three · five."}</div>
      </div>
    </Shell>
  );
}

function ArrayPanel({
  panel,
  close,
  game,
  state,
}: {
  panel: Extract<Panel, { kind: "array" }>;
  close: () => void;
  game: EchoGame | null;
  state: GameState;
}) {
  const beaconKnown = Boolean(state.flags["scan:planet"]);
  return (
    <Shell
      kicker="RESTRICTED"
      title="ORPHEUS ARRAY"
      subtitle="Three rings · Thalassa relay"
      onClose={close}
      className="array-panel"
      footer={<span>{panel.solved ? "WINDOW OPEN" : "ALIGNMENT REQUIRED"}</span>}
    >
      <div className="array-grid">
        <div className="array-visual">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            {[86, 66, 46].map((r, i) => (
              <g key={r} transform={`rotate(${panel.rings[i]} 100 100)`}>
                <circle cx="100" cy="100" r={r} className={`ring ring-${i}`} />
                <circle cx="100" cy={100 - r} r="3.5" className="ring-mark" />
              </g>
            ))}
            <circle cx="100" cy="100" r="18" className="array-core" />
            <line x1="100" y1="6" x2="100" y2="194" className="array-axis" />
          </svg>
          <span className="micro">THALASSA RELAY · {beaconKnown ? "BEACON LOCKED" : "BEACON UNKNOWN"}</span>
        </div>
        <div className="array-controls">
          {panel.rings.map((angle, i) => (
            <div className="ring-row" key={i}>
              <span className="micro">RING {["OUTER", "MIDDLE", "INNER"][i]}</span>
              <button onClick={() => game?.panelAction("rotate", `${i}:-15`)} disabled={panel.solved} aria-label="Rotate left">
                ◀
              </button>
              <span className="ring-angle">{String(angle).padStart(3, "0")}°</span>
              <button onClick={() => game?.panelAction("rotate", `${i}:15`)} disabled={panel.solved} aria-label="Rotate right">
                ▶
              </button>
              <span className="ring-target">{beaconKnown ? `${panel.target[i]}°` : "???"}</span>
            </div>
          ))}
          <button className="action-btn primary" onClick={() => game?.panelAction("confirm")} disabled={panel.solved}>
            {panel.solved ? "Aligned" : "Confirm alignment"}
          </button>
          <div className={`panel-message ${panel.solved ? "ok" : ""}`}>{panel.message ?? "Adjust each ring to the relay coordinates."}</div>
          {!beaconKnown && (
            <p className="aside-note">
              The beacon numbers were written on the observation window. Go and read them.
            </p>
          )}
        </div>
      </div>
    </Shell>
  );
}

function AirlockPanel({
  panel,
  close,
  game,
}: {
  panel: Extract<Panel, { kind: "airlock" }>;
  close: () => void;
  game: EchoGame | null;
}) {
  return (
    <Shell
      kicker="SIGNAL LAB"
      title="AIRLOCK A2"
      subtitle="Pressure control"
      onClose={close}
      className="airlock-panel"
      footer={<span>{panel.state.toUpperCase()}</span>}
    >
      <div className="airlock-body">
        <div className="airlock-hatch" aria-hidden="true">
          <div className="hatch-ring" style={{ transform: `rotate(${panel.pressure * 90}deg)` }} />
          <span>{Math.round(panel.pressure * 101.3)} kPa</span>
        </div>
        <div className="airlock-actions">
          <ul className="status-list">
            <li className={panel.powered ? "ok" : "bad"}>
              <span>MAIN POWER</span>
              <b>{panel.powered ? "ONLINE" : "OFFLINE"}</b>
            </li>
            <li className={panel.access ? "ok" : "bad"}>
              <span>ACCESS</span>
              <b>{panel.access ? "LEVEL 2 VERIFIED" : "KEYCARD REQUIRED"}</b>
            </li>
            <li className={panel.pressure >= 1 ? "ok" : "warn"}>
              <span>PRESSURE</span>
              <b>{Math.round(panel.pressure * 101.3)} kPa</b>
            </li>
          </ul>
          {!panel.powered && <p className="aside-note">The airlock needs main power. Engineering, then.</p>}
          {!panel.access && <p className="aside-note">A Level 2 keycard is required. Sorel's locker in the habitat ring.</p>}
          {panel.state === "cycling" && (
            <div className="progress airlock-progress">
              <span style={{ width: `${panel.pressure * 100}%` }} />
            </div>
          )}
          <div className="airlock-buttons">
            <button
              className="action-btn"
              onClick={() => game?.panelAction("cycle")}
              disabled={!panel.powered || !panel.access || panel.state !== "closed"}
            >
              Cycle pressure
            </button>
            <button
              className="action-btn primary"
              onClick={() => game?.panelAction("open")}
              disabled={panel.state !== "equalized"}
            >
              Open inner door
            </button>
          </div>
        </div>
      </div>
    </Shell>
  );
}
