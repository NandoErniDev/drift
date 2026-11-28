import { useEffect, useRef } from "react";
import { terrainHeight } from "../game/world";
import { DISCOVERIES } from "../game/discoveries";
import type { GameState } from "../game/game";

type Props = { state: GameState };

const RANGE = 232;

function colorFor(h: number): string {
  if (h < -16) return "#0a2b33";
  if (h < -7) return "#0e3d43";
  if (h < -2.5) return "#17605f";
  if (h < 0) return "#2b8a7e";
  if (h < 2.4) return "#c9b78d";
  if (h < 8) return "#9a9d6d";
  if (h < 20) return "#57703f";
  if (h < 30) return "#3e5b35";
  if (h < 44) return "#6f6a58";
  if (h < 56) return "#928b7a";
  return "#c5bca7";
}

export function MapCanvas({ state }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const size = 720;
    canvas.width = size;
    canvas.height = Math.round(size * 0.87);

    if (!baseRef.current) {
      const off = document.createElement("canvas");
      off.width = size;
      off.height = Math.round(size * 0.87);
      const ctx = off.getContext("2d")!;
      const w = off.width;
      const h = off.height;
      const step = 3;

      const ocean = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.15, w * 0.5, h * 0.5, w * 0.72);
      ocean.addColorStop(0, "#155a5c");
      ocean.addColorStop(0.65, "#0d3f45");
      ocean.addColorStop(1, "#08252b");
      ctx.fillStyle = ocean;
      ctx.fillRect(0, 0, w, h);

      const image = ctx.getImageData(0, 0, w, h);
      const data = image.data;
      for (let py = 0; py < h; py += step) {
        for (let px = 0; px < w; px += step) {
          const x = (px / w - 0.5) * RANGE * 2;
          const z = (py / h - 0.5) * RANGE * 2;
          const height = terrainHeight(x, z);
          const e = 1.8;
          const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
          const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
          const slope = Math.min(1, Math.hypot(dx, dz) / 8);
          const c = colorFor(height);
          const r = parseInt(c.slice(1, 3), 16) * (1 - slope * 0.28);
          const g = parseInt(c.slice(3, 5), 16) * (1 - slope * 0.28);
          const b = parseInt(c.slice(5, 7), 16) * (1 - slope * 0.28);
          for (let yy = 0; yy < step; yy++) {
            for (let xx = 0; xx < step; xx++) {
              const idx = ((py + yy) * w + px + xx) * 4;
              data[idx] = r;
              data[idx + 1] = g;
              data[idx + 2] = b;
              data[idx + 3] = 255;
            }
          }
        }
      }
      ctx.putImageData(image, 0, 0);

      // Contours.
      ctx.strokeStyle = "rgba(15, 30, 26, 0.22)";
      ctx.lineWidth = 1;
      for (let py = 0; py < h; py += 2) {
        for (let px = 0; px < w; px += 2) {
          const x = (px / w - 0.5) * RANGE * 2;
          const z = (py / h - 0.5) * RANGE * 2;
          const height = terrainHeight(x, z);
          const band = ((height + 40) / 8) % 1;
          if (height > 0 && band < 0.08) ctx.fillRect(px, py, 2, 2);
        }
      }

      // Graticule.
      ctx.strokeStyle = "rgba(217, 191, 143, 0.07)";
      for (let i = 1; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo((w / 8) * i, 0);
        ctx.lineTo((w / 8) * i, h);
        ctx.moveTo(0, (h / 8) * i);
        ctx.lineTo(w, (h / 8) * i);
        ctx.stroke();
      }
      baseRef.current = off;
    }

    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(baseRef.current, 0, 0);

    const w = canvas.width;
    const h = canvas.height;
    const toX = (x: number) => (x / (RANGE * 2) + 0.5) * w;
    const toY = (z: number) => (z / (RANGE * 2) + 0.5) * h;

    // Discovered locations.
    DISCOVERIES.forEach((d) => {
      if (!state.discoveries.includes(d.id)) return;
      const x = toX(d.x);
      const y = toY(d.z);
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(6, 16, 15, 0.8)";
      ctx.fill();
      ctx.strokeStyle = d.secretOf ? "#d9bf8f" : "#6fdccb";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = d.secretOf ? "#d9bf8f" : "#6fdccb";
      ctx.fill();
      ctx.font = "italic 15px 'Iowan Old Style', Palatino, Georgia, serif";
      ctx.fillStyle = "rgba(6, 16, 15, 0.7)";
      ctx.fillText(d.name, x + 12, y + 5);
      ctx.fillStyle = "rgba(238, 232, 216, 0.92)";
      ctx.fillText(d.name, x + 11, y + 4);
    });

    // Boats.
    const px = toX(state.playerPos.x);
    const py = toY(state.playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((-state.compass * Math.PI) / 180);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fillStyle = "#f5efe0";
    ctx.fill();
    ctx.strokeStyle = "rgba(6, 16, 15, 0.8)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Compass rose.
    ctx.save();
    ctx.translate(w - 48, 46);
    ctx.strokeStyle = "rgba(217, 191, 143, 0.5)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(4, 4);
    ctx.lineTo(0, 0);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fillStyle = "rgba(217, 191, 143, 0.85)";
    ctx.fill();
    ctx.fillStyle = "rgba(236, 229, 213, 0.7)";
    ctx.font = "10px 'Avenir Next', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("N", 0, -28);
    ctx.restore();

    // Scale bar.
    ctx.fillStyle = "rgba(236, 229, 213, 0.5)";
    ctx.font = "11px 'Avenir Next', system-ui, sans-serif";
    ctx.fillText("0          100 m", 22, h - 20);
    ctx.fillRect(22, h - 32, (100 / (RANGE * 2)) * w, 1);
    ctx.fillRect(22, h - 36, 1, 8);
    ctx.fillRect(22 + (100 / (RANGE * 2)) * w, h - 36, 1, 8);
  }, [state]);

  return (
    <div className="map-frame">
      <canvas ref={canvasRef} />
    </div>
  );
}
