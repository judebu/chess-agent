import { difficulties, type Difficulty, type SidePreference } from "@/types/engine";

export type ThemePreference = "light" | "dark";
export type Preferences = {
  side: SidePreference;
  difficulty: Difficulty;
  sound: boolean;
  theme?: ThemePreference;
  showCoordinates?: boolean;
  showLegalMoves?: boolean;
};

export const defaults: Preferences = {
  side: "white",
  difficulty: "intermediate",
  sound: true,
  theme: "light",
  showCoordinates: true,
  showLegalMoves: true,
};
const key = "chess-ai/preferences";

export function readPreferences(): Preferences {
  try {
    const saved: Partial<Preferences> | null = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!saved) return defaults;
    return {
      side: saved.side === "black" || saved.side === "random" ? saved.side : "white",
      difficulty: saved.difficulty && difficulties.includes(saved.difficulty) ? saved.difficulty : defaults.difficulty,
      sound: saved.sound !== false,
      theme: saved.theme === "dark" ? "dark" : "light",
      showCoordinates: saved.showCoordinates !== false,
      showLegalMoves: saved.showLegalMoves !== false,
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(preferences: Preferences) {
  try { localStorage.setItem(key, JSON.stringify(preferences)); } catch { /* Private storage may be unavailable. */ }
}
