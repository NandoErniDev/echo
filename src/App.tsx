import { useCallback, useEffect, useRef, useState } from "react";
import { EchoGame } from "./game/game";
import type { GameState, Settings, Toast } from "./game/types";
import { DEFAULT_SETTINGS } from "./game/types";
import { Hud } from "./ui/Hud";
import { Toasts } from "./ui/Toasts";
import {
  EndingScreen,
  HelpScreen,
  InventoryScreen,
  ObjectivesScreen,
  PauseMenu,
  SettingsScreen,
  TitleScreen,
} from "./ui/Menus";
import { PanelView } from "./ui/Panels";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<EchoGame | null>(null);
  const [state, setState] = useState<GameState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [ready, setReady] = useState(false);
  const [hasSave, setHasSave] = useState(false);
  const [titleModal, setTitleModal] = useState<"settings" | "help" | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new EchoGame(canvas, {
      onState: (next) => setState(next),
      onToast: (toast) => setToasts((list) => [...list.slice(-3), toast]),
    });
    gameRef.current = game;
    setSettings(game.getSettings());
    setHasSave(game.hasSave());
    setReady(true);
    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!toasts.length) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setToasts((list) => list.filter((t) => now - t.at < 9000));
    }, 800);
    return () => window.clearInterval(timer);
  }, [toasts.length]);

  const updateSettings = useCallback((next: Settings) => {
    setSettings(next);
    gameRef.current?.setSettings(next);
  }, []);

  const startNew = useCallback(() => {
    if (hasSave && !confirmNew) {
      setConfirmNew(true);
      return;
    }
    setConfirmNew(false);
    setTitleModal(null);
    gameRef.current?.newGame();
    setHasSave(true);
  }, [hasSave, confirmNew]);

  const continueGame = useCallback(() => {
    setTitleModal(null);
    gameRef.current?.continueGame();
    setHasSave(true);
  }, []);

  const quitToTitle = useCallback(() => {
    gameRef.current?.goToTitle();
    setHasSave(gameRef.current?.hasSave() ?? false);
  }, []);

  const phase = state?.phase ?? "title";
  const playing = phase === "playing" || phase === "ending";

  return (
    <div className="app">
      <div className="stage">
        <canvas ref={canvasRef} />
      </div>

      {!ready && (
        <div className="boot">
          <div className="boot-inner">
            <span className="boot-mark">E C H O</span>
            <span className="boot-line" />
            <p>PRESSURISING HABITAT RING</p>
          </div>
        </div>
      )}

      {ready && state && (
        <>
          {state.phase === "title" && (
            <TitleScreen
              hasSave={hasSave}
              confirmNew={confirmNew}
              settings={settings}
              onContinue={continueGame}
              onNew={startNew}
              onCancelNew={() => setConfirmNew(false)}
              onSettings={() => setTitleModal("settings")}
              onHelp={() => setTitleModal("help")}
            />
          )}

          {playing && (
            <>
              <Hud state={state} />
              <Toasts toasts={toasts} />
            </>
          )}

          {state.phase === "playing" && state.screen === "pause" && (
            <PauseMenu
              state={state}
              onResume={() => gameRef.current?.setScreen(null)}
              onObjectives={() => gameRef.current?.setScreen("objectives")}
              onInventory={() => gameRef.current?.setScreen("inventory")}
              onSettings={() => gameRef.current?.setScreen("settings")}
              onTitle={quitToTitle}
            />
          )}

          {state.phase === "playing" && state.screen === "objectives" && (
            <ObjectivesScreen state={state} onClose={() => gameRef.current?.setScreen(null)} />
          )}

          {state.phase === "playing" && state.screen === "inventory" && (
            <InventoryScreen
              state={state}
              game={gameRef.current}
              onClose={() => gameRef.current?.setScreen(null)}
            />
          )}

          {state.phase === "playing" && state.screen === "settings" && (
            <SettingsScreen
              settings={state.settings}
              onChange={updateSettings}
              onClose={() => gameRef.current?.setScreen(null)}
            />
          )}

          {state.phase === "playing" && state.screen === "help" && (
            <HelpScreen onClose={() => gameRef.current?.setScreen(null)} />
          )}

          {state.phase === "ending" && state.screen === "ending" && (
            <EndingScreen state={state} game={gameRef.current} />
          )}

          {state.panel && (
            <PanelView panel={state.panel} game={gameRef.current} state={state} />
          )}

          <div
            className="fade-veil"
            style={{ opacity: Math.min(1, state.transition * 1.15) }}
            aria-hidden="true"
          />

          {state.panel && <div className="panel-backdrop" aria-hidden="true" />}
        </>
      )}

      {titleModal === "settings" && (
        <div className="overlay">
          <SettingsScreen
            settings={settings}
            onChange={updateSettings}
            onClose={() => setTitleModal(null)}
          />
        </div>
      )}
      {titleModal === "help" && (
        <div className="overlay">
          <HelpScreen onClose={() => setTitleModal(null)} />
        </div>
      )}
    </div>
  );
}
