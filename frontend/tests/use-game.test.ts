import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useGame } from "@/hooks/use-game";
import { evaluate, search } from "@/lib/engine";
import type { SearchReport } from "@/types/engine";

vi.mock("@/lib/engine", () => ({ evaluate: vi.fn(), search: vi.fn() }));

const reply: SearchReport = {
  move: "e7e5", evaluation: 0.5, status: "playing", searchDepth: 2, nodesSearched: 40,
  positionsEvaluated: 30, thinkingTimeMs: 20, nodesPerSecond: 2000, alphaBetaCutoffs: 4,
  transpositionHits: 1, principalVariation: ["e7e5"],
};

beforeEach(() => {
  vi.mocked(evaluate).mockResolvedValue({ evaluation: 0.5, sideToMove: "white", status: "playing",
    logit: 0, bias: 0, features: [] });
});

async function readyGame() {
  const hook = renderHook(useGame);
  await waitFor(() => expect(hook.result.current.evaluation).toBeDefined());
  return hook.result;
}

it("locks the board during an AI turn and ignores a stale reply after undo", async () => {
  let finish!: (data: SearchReport) => void;
  vi.mocked(search).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const result = await readyGame();
  act(() => { expect(result.current.makeMove("e2e4")).toBe(true); });
  expect(result.current.thinking).toBe(true);
  expect(result.current.makeMove("d2d4")).toBe(false);
  const signal = vi.mocked(search).mock.calls.at(-1)?.[2];
  act(() => result.current.undo());
  expect(signal?.aborted).toBe(true);
  await act(async () => finish(reply));
  expect(result.current.game.moves).toEqual([]);
  expect(result.current.canPlay).toBe(true);
});

it("keeps the game on failure and can retry the same AI turn", async () => {
  vi.mocked(search).mockRejectedValueOnce(new Error("Network disconnected")).mockResolvedValueOnce(reply);
  const result = await readyGame();
  act(() => { result.current.makeMove("e2e4"); });
  await waitFor(() => expect(result.current.error).toBe("Network disconnected"));
  expect(result.current.game.moves).toEqual(["e2e4"]);
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.game.moves).toEqual(["e2e4", "e7e5"]));
  act(() => result.current.view(1));
  expect(result.current.board.history()).toEqual(["e4"]);
  expect(result.current.live.history()).toEqual(["e4", "e5"]);
  expect(result.current.makeMove("g1f3")).toBe(false);
});

it("starts a new game as Black, persists settings, and invalidates the previous request", async () => {
  let finish!: (data: SearchReport) => void;
  vi.mocked(search).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValueOnce({ ...reply, move: "d2d4" });
  const result = await readyGame();
  act(() => { result.current.makeMove("e2e4"); });
  const oldSignal = vi.mocked(search).mock.calls.at(-1)?.[2];
  act(() => result.current.start({ side: "black", difficulty: "expert", sound: false }));
  await waitFor(() => expect(result.current.game.moves).toEqual(["d2d4"]));
  expect(result.current.game.human).toBe("b");
  expect(result.current.orientation).toBe("black");
  expect(vi.mocked(search).mock.calls.at(-1)?.slice(0, 2)).toEqual([[], "expert"]);
  expect(localStorage.getItem("chess-ai/preferences")).toContain('"difficulty":"expert"');
  expect(oldSignal?.aborted).toBe(true);
  await act(async () => finish(reply));
  expect(result.current.game.moves).toEqual(["d2d4"]);
  act(() => result.current.flip());
  expect(result.current.orientation).toBe("white");
});
