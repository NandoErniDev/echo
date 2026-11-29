import type { GameState } from "../game/types";

export function Hud({ state }: { state: GameState }) {
  const current = state.objectives.find((o) => !o.done);
  const showHint = !state.locked && !state.panel && !state.screen;
  return (
    <div className="hud">
      <div className="hud-top">
        <div className="hud-room">
          <span className="micro">{state.deck}</span>
          <strong>{state.room}</strong>
          <span className="hud-room-sub">{state.roomSub}</span>
        </div>

        <div className="hud-right">
          <div className="bus">
            <span className="micro">MAIN BUS</span>
            <span className={`bus-bar ${state.powerOnline ? "on" : "aux"}`}>
              <i style={{ width: `${state.power}%` }} />
            </span>
            <span className="bus-val">{state.power}%</span>
          </div>
          {current && (
            <div className="hud-objective">
              <span className="micro">OBJECTIVE</span>
              <span>{current.text}</span>
            </div>
          )}
        </div>
      </div>

      <div className={`crosshair ${state.prompt ? "active" : ""}`} aria-hidden="true">
        <span />
      </div>

      {state.prompt && (
        <div className={`prompt ${state.prompt.locked ? "locked" : ""}`}>
          <span className="prompt-key">{state.prompt.key}</span>
          <span className="prompt-text">{state.prompt.text}</span>
        </div>
      )}

      {state.subtitle && (
        <div className="subtitle">
          <span className="subtitle-speaker">{state.subtitle.speaker}</span>
          <span className="subtitle-line">{state.subtitle.text}</span>
        </div>
      )}

      <div className="hud-foot">
        <span>
          <b>TAB</b> inventory
        </span>
        <span>
          <b>J</b> objectives
        </span>
        <span>
          <b>F</b> lamp
        </span>
        <span>
          <b>ESC</b> pause
        </span>
      </div>

      {showHint && <div className="lock-hint">CLICK TO CAPTURE MOUSE</div>}
    </div>
  );
}
