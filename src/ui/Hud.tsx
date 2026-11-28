import type { GameState } from "../game/game";
import { DISCOVERIES, COLLECTIBLES } from "../game/discoveries";

type Props = {
  state: GameState;
  onJournal: () => void;
  onMap: () => void;
  onPause: () => void;
};

const CARDINALS: Record<number, string> = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };

export function Hud({ state, onJournal, onMap, onPause }: Props) {
  const places = DISCOVERIES.length;
  const relics = COLLECTIBLES.filter((c) => c.kind === "relic").length;
  const oils = COLLECTIBLES.filter((c) => c.kind === "oil").length;
  const mostRecent = state.discoveries[state.discoveries.length - 1];
  const recent = DISCOVERIES.find((d) => d.id === mostRecent);

  const ticks: { deg: number; label: string; x: number }[] = [];
  for (let deg = 0; deg < 360; deg += 15) {
    let rel = deg - state.compass;
    while (rel > 180) rel -= 360;
    while (rel < -180) rel += 360;
    if (Math.abs(rel) > 70) continue;
    ticks.push({ deg, label: CARDINALS[deg] ?? "·", x: 50 + (rel / 140) * 100 });
  }

  const modes: Record<GameState["mode"], string> = {
    foot: "On foot",
    swim: state.depth > 0.4 ? "Diving" : "Swimming",
    boat: `Aboard the ${state.boatName ?? "boat"}`,
  };

  return (
    <div className="hud">
      <div className="hud-top">
        <div className="hud-card">
          <div className="hud-label">Expedition · {state.rank}</div>
          <div className="hud-value">
            {state.discoveries.length}
            <span style={{ opacity: 0.4, fontSize: 13 }}> / {places} places found</span>
          </div>
          <div className="hud-progress" style={{ marginTop: 10 }}>
            <div className="hud-dots">
              {Array.from({ length: Math.min(places, 20) }).map((_, i) => (
                <span key={i} className={`hud-dot ${i < Math.ceil((state.discoveries.length / places) * 20) ? "on" : ""}`} />
              ))}
            </div>
            <span style={{ fontSize: 9, letterSpacing: "0.2em", color: "rgba(236,229,213,0.42)", textTransform: "uppercase" }}>
              {state.relics.length}/{relics} relics · {state.oils.length}/{oils} oil
            </span>
          </div>
        </div>

        <div className="compass" aria-hidden="true">
          <div className="compass-inner">
            {ticks.map((tick) => (
              <div key={tick.deg} className={`compass-tick ${CARDINALS[tick.deg] && tick.deg % 90 === 0 ? "major" : ""}`} style={{ left: `${tick.x}%` }}>
                {tick.label}
              </div>
            ))}
          </div>
          <div className="compass-needle" />
        </div>

        <div className="hud-buttons">
          <button className="hud-btn" onClick={onJournal}>
            Journal <kbd>J</kbd>
          </button>
          <button className="hud-btn" onClick={onMap}>
            Map <kbd>M</kbd>
          </button>
          <button className="hud-btn" onClick={onPause}>
            Menu <kbd>ESC</kbd>
          </button>
        </div>
      </div>

      <div className="hud-bottom">
        <div className="hud-mode">
          <div className="mode-name">{modes[state.mode]}</div>
          <div className="mode-sub">
            {state.mode === "boat"
              ? `${Math.round(state.speed * 1.94)} kn · ${state.boatType === "sailboat" ? "sloop" : "skiff"}`
              : state.mode === "swim"
                ? `${state.depth > 0.4 ? `${state.depth.toFixed(1)} m below` : "surface"}`
                : recent
                  ? `last found · ${recent.name}`
                  : "no discoveries yet"}
          </div>
          {state.mode !== "foot" && (
            <div className="meter" style={{ marginTop: 6 }}>
              <span style={{ width: `${state.mode === "boat" ? Math.min(100, (state.speed / 17.5) * 100) : state.breath * 100}%` }} />
            </div>
          )}
        </div>

        <div className="hud-right">
          {state.mode === "swim" && (
            <div className="breath">
              <div className="hud-label" style={{ margin: 0 }}>
                Breath {Math.round(state.breath * 100)}%
              </div>
              <div className={`meter ${state.breath < 0.28 ? "low" : ""}`}>
                <span style={{ width: `${state.breath * 100}%` }} />
              </div>
            </div>
          )}
          <div className="hud-readout">
            {state.timeLabel} island time
            <br />
            {Math.round(state.playerPos.x)}, {Math.round(state.playerPos.z)}
            <br />
            {state.viewpoint === "first" ? "first person" : "third person"} · V
            <br />
            {Math.round(state.fps)} fps
          </div>
        </div>
      </div>

      {state.prompt && !state.screen && (
        <div className="prompt" key={state.prompt.text}>
          <span className="key">{state.prompt.key}</span>
          <span>{state.prompt.text}</span>
        </div>
      )}
    </div>
  );
}
