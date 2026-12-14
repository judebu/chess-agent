import { describe, expect, it } from "vitest";
import { previousHumanTurn, replay, result, selectMove } from "@/lib/chess";

describe("chess state", () => {
  it("requires a legal destination and recognizes pending promotion", () => {
    expect(selectMove(replay([]), "e2", "e5")).toBeNull();
    expect(selectMove(replay([]), "e2", "e4")).toEqual({ kind: "move", uci: "e2e4" });
    const board = replay([], "7k/P7/8/8/8/8/8/7K w - - 0 1");
    expect(selectMove(board, "a7", "a8")).toEqual({ kind: "promotion", from: "a7", to: "a8" });
  });

  it("undoes one human turn before or after the AI reply", () => {
    expect(previousHumanTurn(["e2e4"], "w")).toEqual([]);
    expect(previousHumanTurn(["e2e4", "e7e5"], "w")).toEqual([]);
    expect(previousHumanTurn(["e2e4"], "b")).toBeNull();
    expect(previousHumanTurn(["e2e4", "e7e5", "g1f3"], "b")).toEqual(["e2e4"]);
  });

  it("retains castling rights and supports en passant", () => {
    const castle = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
    expect(replay(["e1g1", "e8c8"], castle).fen()).toContain("R4RK1 w -");
    expect(replay(["e2e4", "a7a6", "e4e5", "d7d5", "e5d6"]).history().at(-1)).toBe("exd6");
  });

  it("ignores a pinned pawn’s unusable en passant target when counting repetition", () => {
    const board = replay(["d7d5", "e1f1", "a8b8", "f1e1", "b8a8", "e1f1", "a8b8", "f1e1", "b8a8"],
      "k3r3/3p4/8/4P3/8/8/8/4K3 b - - 0 1");
    expect(result(board, false, "w")?.reason).toBe("Threefold repetition");
  });

  it("finds checkmate, draws and resignation", () => {
    expect(result(replay(["f2f3", "e7e5", "g2g4", "d8h4"]), false, "w")?.reason).toBe("Checkmate");
    expect(result(replay(["g1f3", "g8f6", "f3g1", "f6g8", "g1f3", "g8f6", "f3g1", "f6g8"]), false, "w")?.reason)
      .toBe("Threefold repetition");
    expect(result(replay([], "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), false, "w")?.reason).toBe("Stalemate");
    expect(result(replay([]), true, "b")?.pgn).toBe("1-0");
  });
});
