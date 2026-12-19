import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

export const pieceNames: Record<PieceSymbol, string> = {
  p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king",
};
export const materialValues: Record<PieceSymbol, number> = {
  p: 1, n: 3, b: 3, r: 5, q: 9, k: 0,
};
const captureOrder: Record<PieceSymbol, number> = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 };

export function sortCaptured(codes: string[]): string[] {
  return [...codes].sort((a, b) => {
    const pa = a[1].toLowerCase() as PieceSymbol;
    const pb = b[1].toLowerCase() as PieceSymbol;
    return (captureOrder[pa] ?? 0) - (captureOrder[pb] ?? 0);
  });
}

export function materialBalance(board: Chess): number {
  let score = 0;
  for (const row of board.board()) {
    for (const piece of row) {
      if (!piece) continue;
      const val = materialValues[piece.type] ?? 0;
      score += piece.color === "w" ? val : -val;
    }
  }
  return score;
}

export const promotions = ["q", "r", "b", "n"] as const;
export type Promotion = (typeof promotions)[number];
export const colorName = (color: Color) => color === "w" ? "White" : "Black";
export const toUci = (move: Move) => move.from + move.to + (move.promotion ?? "");

export function playUci(board: Chess, uci: string) {
  return board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}

export function replay(moves: readonly string[], fen?: string) {
  const board = new Chess(fen);
  moves.forEach((move) => playUci(board, move));
  return board;
}

export function selectMove(board: Chess, from: Square, to: Square) {
  const move = board.moves({ square: from, verbose: true }).find((candidate) => candidate.to === to);
  if (!move) return null;
  return move.promotion ? { kind: "promotion" as const, from, to } : { kind: "move" as const, uci: toUci(move) };
}

export function previousHumanTurn(moves: readonly string[], human: Color) {
  const lastPly = moves.length - 1;
  const offset = human === "w" ? 0 : 1;
  if (lastPly < offset) return null;
  const humanPly = lastPly - (lastPly - offset) % 2;
  return moves.slice(0, humanPly);
}

function hasThreefoldRepetition(board: Chess) {
  // FEN omits the en passant target when the only capturing pawn is pinned.
  const key = (fen: string) => fen.split(" ", 4).join(" ");
  const current = key(board.fen());
  let occurrences = 1;
  for (const move of board.history({ verbose: true })) {
    if (key(move.before) === current && ++occurrences >= 3) return true;
  }
  return false;
}

export function result(board: Chess, resigned: boolean, human: Color) {
  if (resigned || board.isCheckmate()) {
    const loser = resigned ? human : board.turn();
    return { pgn: loser === "w" ? "0-1" : "1-0", label: loser === human ? "Botfish wins" : "You win",
      reason: resigned ? "You resigned" : "Checkmate" };
  }
  const reason = board.isStalemate() ? "Stalemate"
    : board.isInsufficientMaterial() ? "Insufficient material"
    : hasThreefoldRepetition(board) ? "Threefold repetition"
    : board.isDrawByFiftyMoves() ? "Fifty-move rule" : null;
  return reason ? { pgn: "1/2-1/2", label: "Draw", reason } : null;
}

export function variationSan(moves: readonly string[], variation: readonly string[]) {
  const board = replay(moves);
  return variation.map((move) => playUci(board, move).san);
}
