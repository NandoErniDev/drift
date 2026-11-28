export type Quality = "low" | "medium" | "high";

export type Settings = {
  quality: Quality;
  mouseSensitivity: number;
  invertY: boolean;
  fov: number;
  bloom: boolean;
  dayCycle: boolean;
  subtitles: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  quality: "high",
  mouseSensitivity: 1,
  invertY: false,
  fov: 68,
  bloom: true,
  dayCycle: true,
  subtitles: true,
};

export type SaveData = {
  version: 2;
  createdAt: number;
  updatedAt: number;
  discoveries: string[];
  relics: string[];
  oils: string[];
  stonesSolved: boolean;
  beaconLit: boolean;
  stoneProgress: number[];
  player: { x: number; y: number; z: number; yaw: number };
  boat: { type: string; x: number; z: number; heading: number } | null;
  timeOfDay: number;
  settings: Settings;
  playtime: number;
};

const KEY = "drift.save.v2";

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (!parsed || parsed.version !== 2) return null;
    return {
      version: 2,
      createdAt: parsed.createdAt ?? Date.now(),
      updatedAt: parsed.updatedAt ?? Date.now(),
      discoveries: Array.isArray(parsed.discoveries) ? parsed.discoveries : [],
      relics: Array.isArray(parsed.relics) ? parsed.relics : [],
      oils: Array.isArray(parsed.oils) ? parsed.oils : [],
      stonesSolved: Boolean(parsed.stonesSolved),
      beaconLit: Boolean(parsed.beaconLit),
      stoneProgress: Array.isArray(parsed.stoneProgress) ? parsed.stoneProgress : [],
      player: parsed.player ?? { x: -6, y: 2, z: 93, yaw: Math.PI },
      boat: parsed.boat ?? null,
      timeOfDay: typeof parsed.timeOfDay === "number" ? parsed.timeOfDay : 0.345,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      playtime: parsed.playtime ?? 0,
    };
  } catch {
    return null;
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...data, updatedAt: Date.now() }));
  } catch {
    // Storage can be unavailable in private mode; the game still runs.
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function hasSave(): boolean {
  return loadSave() !== null;
}
