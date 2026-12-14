import { difficulties, type Difficulty, type SidePreference } from "@/types/engine";

export type Preferences = { side: SidePreference; difficulty: Difficulty; sound: boolean };
export const defaults: Preferences = { side: "white", difficulty: "intermediate", sound: false };
const key = "chess-ai/preferences";

export function readPreferences(): Preferences {
  try {
    const saved: Partial<Preferences> | null = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!saved) return defaults;
    return {
      side: saved.side === "black" || saved.side === "random" ? saved.side : "white",
      difficulty: saved.difficulty && difficulties.includes(saved.difficulty) ? saved.difficulty : defaults.difficulty,
      sound: saved.sound === true,
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(preferences: Preferences) {
  try { localStorage.setItem(key, JSON.stringify(preferences)); } catch { /* Private storage may be unavailable. */ }
}
