import type { Difficulty, Evaluation, SearchReport } from "@/types/engine";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080").replace(/\/+$/, "");

async function request<T>(route: string, body: object, signal: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(18_000);
  try {
    const response = await fetch(`${API}/api/engine/${route}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, timeout]),
    });
    if (!response.ok) {
      const error: { message?: string } | null = await response.json().catch(() => null);
      throw new Error(error?.message || "The engine is unavailable. Try again in a moment.");
    }
    return await response.json() as T;
  } catch (error) {
    if (timeout.aborted) throw new Error("The engine took too long to respond. It may be waking up.");
    if (error instanceof TypeError) throw new Error("Couldn’t reach the engine. Check your connection and retry.");
    throw error;
  }
}

export function evaluate(moves: string[], signal: AbortSignal) {
  return request<Evaluation>("evaluate", { moves }, signal);
}

export function search(moves: string[], difficulty: Difficulty, signal: AbortSignal) {
  return request<SearchReport>("move", { moves, difficulty }, signal);
}
