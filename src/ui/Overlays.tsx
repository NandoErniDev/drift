import { useMemo, useState } from "react";
import type { GameState, Screen } from "../game/game";
import type { Settings } from "../game/save";
import { COLLECTIBLES, DISCOVERIES, rankFor, totalPoints } from "../game/discoveries";
import { SKY_PRESETS, type SkyPreset } from "../game/sky";
import { MapCanvas } from "./MapCanvas";

type Props = {
  state: GameState;
  onClose: () => void;
  onScreen: (screen: Screen) => void;
  onSettings: (settings: Settings) => void;
  onTimePreset: (preset: SkyPreset) => void;
  onQuit: () => void;
};

function formatPlaytime(seconds: number) {
  const s = Math.floor(seconds % 60);
  const m = Math.floor((seconds / 60) % 60);
  const h = Math.floor(seconds / 3600);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${String(s).padStart(2, "0")}s`;
}

export function Overlays({ state, onClose, onScreen, onSettings, onTimePreset, onQuit }: Props) {
  if (!state.screen) return null;

  return (
    <div className="overlay" role="dialog" aria-modal="true">
      {state.screen === "journal" && <Journal state={state} onClose={onClose} />}
      {state.screen === "map" && <MapPanel state={state} onClose={onClose} />}
      {state.screen === "settings" && (
        <SettingsPanel
          settings={state.settings}
          playtime={state.playtime}
          rank={state.rank}
          onClose={onClose}
          onSettings={onSettings}
          onTimePreset={onTimePreset}
        />
      )}
      {state.screen === "help" && <HelpPanel onClose={onClose} />}
      {state.screen === "pause" && <PausePanel state={state} onClose={onClose} onScreen={onScreen} onQuit={onQuit} />}
    </div>
  );
}

function PanelHead({ eyebrow, title, meta, onClose }: { eyebrow: string; title: string; meta?: string; onClose: () => void }) {
  return (
    <div className="panel-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h2>{title}</h2>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 26 }}>
        {meta && <div className="meta">{meta}</div>}
        <button className="close-btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

function Journal({ state, onClose }: { state: GameState; onClose: () => void }) {
  const found = useMemo(() => DISCOVERIES.filter((d) => state.discoveries.includes(d.id)), [state.discoveries]);
  const [selectedId, setSelectedId] = useState<string | null>(found[found.length - 1]?.id ?? null);
  const [tab, setTab] = useState<"places" | "relics" | "clues">("places");
  const selected = found.find((d) => d.id === selectedId) ?? found[found.length - 1] ?? null;
  const relics = COLLECTIBLES.filter((c) => c.kind === "relic");
  const oils = COLLECTIBLES.filter((c) => c.kind === "oil");
  const undiscovered = DISCOVERIES.filter((d) => !state.discoveries.includes(d.id) && !d.secretOf);

  return (
    <div className="panel" style={{ width: "min(1180px, 95vw)" }}>
      <PanelHead
        eyebrow="Explorer's journal"
        title="What the island keeps"
        meta={`${state.discoveries.length} of ${DISCOVERIES.length} places\n${state.relics.length} relics · ${state.oils.length} oils`}
        onClose={onClose}
      />
      <div className="tabs">
        <button className={tab === "places" ? "active" : ""} onClick={() => setTab("places")}>
          Places <span className="count">{found.length}</span>
        </button>
        <button className={tab === "relics" ? "active" : ""} onClick={() => setTab("relics")}>
          Relics & oils <span className="count">{state.relics.length + state.oils.length}</span>
        </button>
        <button className={tab === "clues" ? "active" : ""} onClick={() => setTab("clues")}>
          Unfinished business <span className="count">{undiscovered.length}</span>
        </button>
      </div>
      <div className="panel-body">
        {tab === "places" && (
          <div className="journal">
            <div className="journal-list">
              {found.length === 0 && <p className="empty-note">Nothing recorded. The island is only what you have walked.</p>}
              {found.map((d, i) => (
                <button key={d.id} className={`entry ${selected?.id === d.id ? "active" : ""}`} onClick={() => setSelectedId(d.id)}>
                  <span className="num">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <span className="name">{d.name}</span>
                    <span className="cat">
                      {d.category} · {d.access === "boat" ? "by boat" : d.access === "dive" ? "by diving" : d.access === "swim" ? "by swimming" : "on foot"}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <div className="journal-detail">
              {selected ? (
                <>
                  <div className="kicker">{selected.category} · discovered</div>
                  <h3>{selected.name}</h3>
                  <p>{selected.lore}</p>
                  <div className="detail-rule" />
                  <div className="detail-meta">
                    <span>Position {Math.round(selected.x)} / {Math.round(selected.z)}</span>
                    <span>{selected.access === "boat" ? "Reachable by boat" : selected.access === "dive" ? "Requires a deep dive" : selected.access === "swim" ? "Reachable by swimming" : "Walk in"}</span>
                    {selected.secretOf && <span>Secret</span>}
                  </div>
                </>
              ) : (
                <p className="empty-note">
                  The journal begins empty. Walk the beach, climb the ridge, swim into the dark water — every place you reach is written down here
                  automatically.
                </p>
              )}
            </div>
          </div>
        )}

        {tab === "relics" && (
          <>
            <div className="detail-meta" style={{ marginBottom: 18 }}>
              <span>Relics {state.relics.length}/{relics.length}</span>
              <span>Lamp oil {state.oils.length}/{oils.length}</span>
              <span>Three flasks light the Long Light</span>
            </div>
            <div className="relic-grid">
              {[...relics, ...oils].map((item) => {
                const got = state.relics.includes(item.id) || state.oils.includes(item.id);
                return (
                  <div key={item.id} className={`relic ${got ? "got" : ""}`}>
                    <div className="mark" />
                    <h4>{got ? item.name : item.kind === "oil" ? "Lamp oil — not found" : "Relic — not found"}</h4>
                    <p>{got ? item.lore : item.hint}</p>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === "clues" && (
          <>
            <p className="empty-note" style={{ marginBottom: 22 }}>
              Leads you have not followed yet. The island does not mark itself; these are the things you overheard, saw from a ridge, or read in a
              hermit's notebook.
            </p>
            <div className="clue-list">
              {undiscovered.map((d) => (
                <div key={d.id} className="clue">
                  <div className="who">{d.category} · unrecorded</div>
                  <div className="what">{d.hint ?? "Somewhere out there."}</div>
                </div>
              ))}
              {!state.stonesSolved && (
                <div className="clue">
                  <div className="who">Puzzle · The Singing Stones</div>
                  <div className="what">
                    The hermit wrote: "Strike the deep ones first, and answer with the shallow." Four stones, four notes. {state.stoneProgress > 0
                      ? `${state.stoneProgress} of the notes are holding.`
                      : "They have fallen silent."}
                  </div>
                </div>
              )}
              {!state.beaconLit && (
                <div className="clue">
                  <div className="who">Puzzle · The Long Light</div>
                  <div className="what">
                    The lighthouse lamp is dry. Find three flasks of whale oil — the hamlet, the hermit's camp, and the eastern lookout.
                    {state.oils.length > 0 ? ` (${state.oils.length} of 3 found.)` : ""}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
      <div className="panel-foot">
        <span>{rankFor(totalPoints(state.discoveries, state.relics))} · {totalPoints(state.discoveries, state.relics)} marks</span>
        <span>J to close · ESC to close</span>
      </div>
    </div>
  );
}

function MapPanel({ state, onClose }: { state: GameState; onClose: () => void }) {
  return (
    <div className="panel" style={{ width: "min(1120px, 95vw)" }}>
      <PanelHead
        eyebrow="Chart of the island"
        title="Drift"
        meta={`${state.discoveries.length} of ${DISCOVERIES.length} places recorded\nposition ${Math.round(state.playerPos.x)} / ${Math.round(state.playerPos.z)}`}
        onClose={onClose}
      />
      <div className="panel-body">
        <div className="map-wrap">
          <MapCanvas state={state} />
          <div className="map-side">
            <div className="legend">
              <div>
                <span className="dot found" /> discovered place
              </div>
              <div>
                <span className="dot" style={{ background: "#d9bf8f" }} /> secret
              </div>
              <div>
                <span className="dot you" /> you
              </div>
            </div>
            <div className="map-stat">
              Rank<strong>{state.rank}</strong>
            </div>
            <div className="map-stat">
              Places<strong>{state.discoveries.length} / {DISCOVERIES.length}</strong>
            </div>
            <div className="map-stat">
              Relics<strong>{state.relics.length} / {COLLECTIBLES.filter((c) => c.kind === "relic").length}</strong>
            </div>
            <p style={{ fontSize: 11, lineHeight: 1.7, color: "rgba(236,229,213,0.4)", margin: 0 }}>
              Only places you have stood in are charted. The blank water is not empty — it is simply unvisited.
            </p>
          </div>
        </div>
      </div>
      <div className="panel-foot">
        <span>The four islets require a boat</span>
        <span>M to close</span>
      </div>
    </div>
  );
}

export function SettingsPanel({
  settings,
  playtime,
  rank,
  onClose,
  onSettings,
  onTimePreset,
}: {
  settings: Settings;
  playtime: number;
  rank: string;
  onClose: () => void;
  onSettings: (settings: Settings) => void;
  onTimePreset: (preset: SkyPreset) => void;
}) {
  const s = settings;
  return (
    <div className="panel" style={{ width: "min(900px, 94vw)" }}>
      <PanelHead eyebrow="Options" title="Settings" meta="applies immediately" onClose={onClose} />
      <div className="panel-body">
        <div className="settings-grid">
          <div className="field">
            <label>Render quality</label>
            <div className="seg">
              {(["low", "medium", "high"] as const).map((q) => (
                <button key={q} className={s.quality === q ? "active" : ""} onClick={() => onSettings({ ...s, quality: q })}>
                  {q}
                </button>
              ))}
            </div>
            <span className="value" style={{ fontSize: 12, opacity: 0.5 }}>
              Shadows, resolution and draw distance.
            </span>
          </div>

          <div className="field">
            <label>Field of view · {s.fov}°</label>
            <input type="range" min={58} max={88} step={1} value={s.fov} onChange={(e) => onSettings({ ...s, fov: Number(e.target.value) })} />
            <span className="value" style={{ fontSize: 12, opacity: 0.5 }}>
              Wider views trade intimacy for horizon.
            </span>
          </div>

          <div className="field">
            <label>Mouse sensitivity · {s.mouseSensitivity.toFixed(1)}×</label>
            <input
              type="range"
              min={0.4}
              max={2}
              step={0.1}
              value={s.mouseSensitivity}
              onChange={(e) => onSettings({ ...s, mouseSensitivity: Number(e.target.value) })}
            />
          </div>

          <div className="field">
            <label>Sun & time</label>
            <div className="seg" style={{ flexWrap: "wrap" }}>
              {(Object.keys(SKY_PRESETS) as SkyPreset[]).map((preset) => (
                <button key={preset} onClick={() => onTimePreset(preset)}>
                  {SKY_PRESETS[preset].label}
                </button>
              ))}
            </div>
            <div className="switch">
              <span>Living daylight (slow sun drift)</span>
              <button className={`toggle ${s.dayCycle ? "on" : ""}`} aria-label="Toggle day cycle" onClick={() => onSettings({ ...s, dayCycle: !s.dayCycle })} />
            </div>
          </div>

          <div className="field">
            <label>Comfort & atmosphere</label>
            <div className="switch">
              <span>Bloom &amp; light bloom</span>
              <button className={`toggle ${s.bloom ? "on" : ""}`} aria-label="Toggle bloom" onClick={() => onSettings({ ...s, bloom: !s.bloom })} />
            </div>
            <div className="switch">
              <span>Invert vertical look</span>
              <button className={`toggle ${s.invertY ? "on" : ""}`} aria-label="Toggle invert" onClick={() => onSettings({ ...s, invertY: !s.invertY })} />
            </div>
          </div>

          <div className="field">
            <label>Session</label>
            <span className="value" style={{ fontSize: 13, opacity: 0.7 }}>
              {formatPlaytime(playtime)} explored · {rank}
            </span>
            <span className="value" style={{ fontSize: 12, opacity: 0.45 }}>
              Progress saves automatically whenever you discover or collect something.
            </span>
          </div>
        </div>
      </div>
      <div className="panel-foot">
        <span>Quality changes may hitch for a moment</span>
        <span>ESC to close</span>
      </div>
    </div>
  );
}

export function HelpPanel({ onClose }: { onClose: () => void }) {
  const groups = [
    {
      title: "On foot",
      rows: [
        ["Walk", ["W", "A", "S", "D"]],
        ["Sprint", ["Shift"]],
        ["Jump / climb", ["Space"]],
        ["Look", ["Mouse"]],
        ["Zoom", ["Wheel"]],
        ["First / third person", ["V"]],
        ["Interact", ["E"]],
      ],
    },
    {
      title: "Water",
      rows: [
        ["Swim", ["W", "A", "S", "D"]],
        ["Dive", ["Ctrl"]],
        ["Surface", ["Space"]],
        ["Watch breath", ["—"]],
        ["Board boat", ["E"]],
        ["Leave boat", ["E"]],
      ],
    },
    {
      title: "Boats",
      rows: [
        ["Throttle / reverse", ["W", "S"]],
        ["Steer", ["A", "D"]],
        ["Look around", ["Mouse"]],
        ["Zoom", ["Wheel"]],
        ["The sloop unlocks", ["3 discoveries"]],
      ],
    },
    {
      title: "Journal & map",
      rows: [
        ["Journal", ["J"]],
        ["Map", ["M"]],
        ["Pause / close", ["Esc"]],
        ["Save & quit", ["Pause menu"]],
      ],
    },
  ];

  return (
    <div className="panel" style={{ width: "min(980px, 94vw)" }}>
      <PanelHead eyebrow="How to explore" title="Controls" meta="desktop · mouse & keyboard" onClose={onClose} />
      <div className="panel-body">
        <div className="controls">
          {groups.map((group) => (
            <div key={group.title} className="control-group">
              <h4>{group.title}</h4>
              {group.rows.map(([label, keys]) => (
                <div key={label as string} className="control-row">
                  <span>{label as string}</span>
                  <span className="keys">
                    {(keys as string[]).map((k) => (
                      <kbd key={k}>{k}</kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="detail-rule" />
        <p className="empty-note" style={{ maxWidth: "none" }}>
          There is no objective marker and no timer. Places are recorded when you reach them. Relics and lamp oil must be picked up. Two things on this
          island can be solved: the ring of singing stones, and the long light on the eastern point. Everything else is simply there.
        </p>
      </div>
      <div className="panel-foot">
        <span>Click the world to capture the mouse</span>
        <span>ESC to close</span>
      </div>
    </div>
  );
}

function PausePanel({
  state,
  onClose,
  onScreen,
  onQuit,
}: {
  state: GameState;
  onClose: () => void;
  onScreen: (screen: Screen) => void;
  onQuit: () => void;
}) {
  return (
    <div className="panel" style={{ width: "min(720px, 92vw)" }}>
      <PanelHead eyebrow="An island, and the sea around it" title="Drift" meta={`${formatPlaytime(state.playtime)}\n${state.rank}`} onClose={onClose} />
      <div className="panel-body">
        <div className="pause-menu">
          <button onClick={onClose}>
            Resume exploring <span style={{ fontSize: 10, letterSpacing: "0.2em", color: "rgba(217,191,143,0.6)" }}>ESC</span>
          </button>
          <button onClick={() => onScreen("journal")}>Journal</button>
          <button onClick={() => onScreen("map")}>Chart of the island</button>
          <button onClick={() => onScreen("settings")}>Settings</button>
          <button onClick={() => onScreen("help")}>Controls</button>
          <button onClick={onQuit} className="danger">
            Save &amp; return to title
          </button>
        </div>
        <div className="detail-rule" />
        <div className="pause-meta">
          {state.discoveries.length} places · {state.relics.length} relics · {state.oils.length} oil flasks
          <br />
          The game has already saved your progress.
        </div>
      </div>
      <div className="panel-foot">
        <span>DRIFT · a small island, patiently modelled</span>
        <span>ESC to resume</span>
      </div>
    </div>
  );
}
