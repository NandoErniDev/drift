import type { GameEvent } from "../game/game";

export type Toast = GameEvent & { id: number; at: number };

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toasts">
      {toasts.map((toast) => {
        if (toast.type === "discovery") {
          return (
            <div key={toast.id} className="toast discovery">
              <div className="kicker">{toast.category} · recorded</div>
              <h4>{toast.name}</h4>
              <p>{toast.lore}</p>
            </div>
          );
        }
        if (toast.type === "collect") {
          return (
            <div key={toast.id} className="toast collect">
              <div className="kicker">{toast.kind === "oil" ? "Lamp oil found" : "Relic found"}</div>
              <h4>{toast.name}</h4>
              <p>{toast.lore}</p>
            </div>
          );
        }
        if (toast.type === "puzzle") {
          return (
            <div key={toast.id} className={`toast ${toast.tone === "good" ? "discovery" : "collect"}`}>
              <div className="kicker">The island answers</div>
              <h4>{toast.title}</h4>
              <p>{toast.message}</p>
            </div>
          );
        }
        return (
          <div key={toast.id} className="toast collect">
            <div className="kicker">{toast.title}</div>
            <p style={{ fontSize: 14, color: "rgba(236,229,213,0.8)", fontFamily: "var(--serif)" }}>{toast.message}</p>
          </div>
        );
      })}
    </div>
  );
}
