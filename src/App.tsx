import { useCallback, useEffect, useRef, useState } from "react";
import { DriftGame, type GameEvent, type GameState, type Screen } from "./game/game";
import { clearSave, DEFAULT_SETTINGS, hasSave, loadSave, type SaveData, type Settings } from "./game/save";
import { Hud } from "./ui/Hud";
import { HelpPanel, Overlays, SettingsPanel } from "./ui/Overlays";
import { Toasts, type Toast } from "./ui/Toasts";
import type { SkyPreset } from "./game/sky";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<DriftGame | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const toastId = useRef(0);

  const [ready, setReady] = useState(false);
  const [state, setState] = useState<GameState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [titlePanel, setTitlePanel] = useState<"settings" | "help" | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [saveExists, setSaveExists] = useState(() => hasSave());
  const [titleSettings, setTitleSettings] = useState<Settings>(() => loadSave()?.settings ?? DEFAULT_SETTINGS);

  const pushToast = useCallback((event: GameEvent) => {
    toastId.current += 1;
    setToasts((list) => [...list.slice(-2), { ...event, id: toastId.current, at: Date.now() }]);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new DriftGame(canvas, {
      onState: (next) => {
        stateRef.current = next;
        setState(next);
      },
      onEvent: (event) => pushToast(event),
    });
    gameRef.current = game;
    setReady(true);
    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, [pushToast]);

  useEffect(() => {
    if (!toasts.length) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setToasts((list) => list.filter((t) => now - t.at < (t.type === "discovery" ? 11000 : 8000)));
    }, 700);
    return () => window.clearInterval(timer);
  }, [toasts.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const current = stateRef.current;
      if (!current || current.phase !== "playing" || current.paused || current.screen) return;
      if (event.code === "KeyJ") {
        event.preventDefault();
        gameRef.current?.setScreen("journal");
      } else if (event.code === "KeyM") {
        event.preventDefault();
        gameRef.current?.setScreen("map");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const startGame = (save: SaveData | null) => {
    setConfirmNew(false);
    setTitlePanel(null);
    gameRef.current?.begin(save);
    setSaveExists(true);
    if (!save) {
      pushToast({
        type: "unlock",
        title: "You wake on the sand",
        message: "A jetty, a mountain, and the whole sea. Press J for your journal, M for the chart.",
      });
    } else {
      pushToast({
        type: "unlock",
        title: "Welcome back",
        message: `${save.discoveries.length} places recorded. The island has not moved.`,
      });
    }
  };

  const handleContinue = () => {
    const save = loadSave();
    if (save) startGame(save);
  };

  const handleNew = () => {
    if (saveExists && !confirmNew) {
      setConfirmNew(true);
      return;
    }
    clearSave();
    startGame(null);
  };

  const handleSettings = (settings: Settings) => {
    gameRef.current?.setSettings(settings);
    setTitleSettings(settings);
  };

  const handleTimePreset = (preset: SkyPreset) => {
    gameRef.current?.setTimePreset(preset);
    setTitleSettings((s) => ({ ...s, dayCycle: false }));
  };

  const handleQuit = () => {
    gameRef.current?.returnToTitle();
    setSaveExists(hasSave());
    setConfirmNew(false);
  };

  const openScreen = (screen: Screen) => gameRef.current?.setScreen(screen);
  const closeScreen = () => gameRef.current?.setScreen(null);
  const playing = state?.phase === "playing";
  const settings = state?.settings ?? titleSettings;

  return (
    <div className="app">
      <div className="stage">
        <canvas ref={canvasRef} />
      </div>

      {!ready && (
        <div className="loading">
          <div className="loading-inner">
            <h2>DRIFT</h2>
            <p>Raising the island</p>
          </div>
        </div>
      )}

      {ready && playing && state && (
        <>
          <Hud state={state} onJournal={() => openScreen("journal")} onMap={() => openScreen("map")} onPause={() => openScreen("pause")} />
          <Toasts toasts={toasts} />
          <Overlays
            state={state}
            onClose={closeScreen}
            onScreen={openScreen}
            onSettings={handleSettings}
            onTimePreset={handleTimePreset}
            onQuit={handleQuit}
          />
        </>
      )}

      {ready && !playing && (
        <>
          <div className="title">
            <div className="title-top">
              <div className="title-mark">An island exploration</div>
              <div className="title-coord">
                14° 22′ S · 61° 04′ W
                <br />
                one island · four islets
              </div>
            </div>

            <div className="title-main">
              <h1>DRIFT</h1>
              <p className="tagline">
                A lost island, a dry lighthouse,
                <br />
                and the sea that keeps coming back.
              </p>
              <div className="blurb">Exploration · swimming · boats · discoveries</div>

              <div className="menu">
                <button onClick={handleContinue} disabled={!saveExists}>
                  Continue <span className="hint">{saveExists ? "saved expedition" : "no journal yet"}</span>
                </button>
                <button onClick={handleNew}>
                  {confirmNew ? "Begin again — erase journal" : "New expedition"} <span className="hint">{confirmNew ? "this cannot be undone" : "from the beach"}</span>
                </button>
                <button
                  onClick={() => {
                    setTitlePanel("settings");
                    setTitleSettings(settings);
                  }}
                >
                  Settings <span className="hint">light, quality, view</span>
                </button>
                <button onClick={() => setTitlePanel("help")}>
                  Controls <span className="hint">walk · swim · sail</span>
                </button>
              </div>
              {confirmNew && (
                <div style={{ marginTop: 16, display: "flex", gap: 22, alignItems: "center" }}>
                  <span style={{ fontSize: 11, letterSpacing: "0.12em", color: "rgba(236,229,213,0.5)", maxWidth: 330, lineHeight: 1.6 }}>
                    Your journal, relics and charted places will be replaced by a brand-new island.
                  </span>
                  <button className="close-btn" onClick={() => setConfirmNew(false)}>
                    Keep it
                  </button>
                </div>
              )}
            </div>

            <div className="title-foot">
              <span>Handcrafted · Three.js · 60 fps desktop</span>
              <div className="hints">
                Mouse look · WASD move · E interact
                <br />
                J journal · M map · Esc pause
              </div>
            </div>
          </div>

          {titlePanel === "settings" && (
            <div className="overlay" role="dialog" aria-modal="true">
              <SettingsPanel
                settings={settings}
                playtime={loadSave()?.playtime ?? 0}
                rank={loadSave() ? "Saved expedition" : "New expedition"}
                onClose={() => setTitlePanel(null)}
                onSettings={handleSettings}
                onTimePreset={handleTimePreset}
              />
            </div>
          )}
          {titlePanel === "help" && (
            <div className="overlay" role="dialog" aria-modal="true">
              <HelpPanel onClose={() => setTitlePanel(null)} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
