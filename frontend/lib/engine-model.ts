import { Chess, type Square } from "chess.js";

/**
 * Exact trained parameters from repository root `params.model`.
 * Mirrors `src/pas/chess/core/LogisticModel.java` and `BoardFeatures.java`.
 */
export const MODEL_WEIGHTS: readonly number[] = [
  1.0001102466597807, // 0 Pawn material
  1.0002600370261634, // 1 Knight material
  1.0002374040008877, // 2 Bishop material
  1.0000646708327359, // 3 Rook material
  1.0002795908289175, // 4 Queen material
  1.0002571044111126, // 5 Piece placement
  1.000001332851423,  // 6 Pawn structure
  1.0000044367122312, // 7 Rook activity
  1.0000194756941192, // 8 King activity & safety
  1.0000240350793068, // 9 Bishop pair
  1.0000005026768557, // 10 Tempo
];

export const MODEL_BIAS = 2.0215405794173584e-4;
export const FEATURE_SCALE = 400.0;

export const DIFFICULTY_SPECS = [
  { id: "beginner", label: "Beginner", timeCapMs: 150, depthCap: 2, summary: "Fast replies, shallow lookahead" },
  { id: "intermediate", label: "Intermediate", timeCapMs: 500, depthCap: 4, summary: "Balanced club-style search" },
  { id: "advanced", label: "Advanced", timeCapMs: 1500, depthCap: 8, summary: "Deeper tactical calculation" },
  { id: "expert", label: "Expert", timeCapMs: 4000, depthCap: 16, summary: "Longest time budget, max depth" },
] as const;

export type FeatureMeta = {
  index: number;
  name: string;
  shortName: string;
  category: "Material" | "Positional" | "Tactical";
  description: string;
  formula: string;
};

export const FEATURE_DEFINITIONS: readonly FeatureMeta[] = [
  {
    index: 0,
    name: "Pawn material",
    shortName: "Pawns",
    category: "Material",
    description: "Net difference in pawns between White and Black, weighted at 100 centipawns per pawn.",
    formula: "100 × (P_w − P_b) / 400",
  },
  {
    index: 1,
    name: "Knight material",
    shortName: "Knights",
    category: "Material",
    description: "Net difference in knights, weighted slightly below bishops at 310 centipawns.",
    formula: "310 × (N_w − N_b) / 400",
  },
  {
    index: 2,
    name: "Bishop material",
    shortName: "Bishops",
    category: "Material",
    description: "Net difference in bishops, weighted at 335 centipawns.",
    formula: "335 × (B_w − B_b) / 400",
  },
  {
    index: 3,
    name: "Rook material",
    shortName: "Rooks",
    category: "Material",
    description: "Net difference in rooks, weighted at 510 centipawns.",
    formula: "510 × (R_w − R_b) / 400",
  },
  {
    index: 4,
    name: "Queen material",
    shortName: "Queens",
    category: "Material",
    description: "Net difference in queens, weighted at 950 centipawns.",
    formula: "950 × (Q_w − Q_b) / 400",
  },
  {
    index: 5,
    name: "Piece placement",
    shortName: "Placement",
    category: "Positional",
    description: "Rewards centralization and pawn advancement, penalizes undeveloped minor pieces, and discourages early queen sorties during the middlegame.",
    formula: "Σ sign · (center, advance, dev) / 400",
  },
  {
    index: 6,
    name: "Pawn structure",
    shortName: "Structure",
    category: "Positional",
    description: "Applies penalties for doubled (−16) and isolated (−13) pawns, and a quadratic bonus (10 + 3·adv²) for passed pawns.",
    formula: "Σ (passed − doubled − isolated) / 400",
  },
  {
    index: 7,
    name: "Rook activity",
    shortName: "Rook files",
    category: "Positional",
    description: "Bonuses for rooks on open files (+25), semi-open files (+13), and the opponent’s second rank (+18).",
    formula: "Σ (open + semi + 7th) / 400",
  },
  {
    index: 8,
    name: "King activity & safety",
    shortName: "King safety",
    category: "Positional",
    description: "Blends opening/middlegame pawn shelter and castling (+30) with endgame centralization and mating-net king proximity based on game phase.",
    formula: "(m·safety + (1−m)·endgame) / 400",
  },
  {
    index: 9,
    name: "Bishop pair",
    shortName: "Bishop pair",
    category: "Tactical",
    description: "Awards +35 centipawns to any side retaining two or more bishops.",
    formula: "35 × (pair_w − pair_b) / 400",
  },
  {
    index: 10,
    name: "Tempo",
    shortName: "Tempo",
    category: "Tactical",
    description: "Small static bonus (+10 for White, −10 for Black) reflecting the initiative of having the move.",
    formula: "±10 / 400",
  },
];

export type ComputedFeature = FeatureMeta & {
  raw: number;
  normalized: number;
  weight: number;
  contribution: number;
  highlights: Record<string, "positive" | "negative" | "neutral">;
  notes: string[];
};

export type PositionBreakdown = {
  fen: string;
  phase: number;
  middleFactor: number;
  features: ComputedFeature[];
  bias: number;
  logit: number;
  expectedScore: number;
};

const PIECE_VALUES: Record<string, number> = { p: 100, n: 310, b: 335, r: 510, q: 950, k: 0 };
const FILES = "abcdefgh";

function squareName(file: number, rank: number): Square {
  return `${FILES[file]}${rank + 1}` as Square;
}

export function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export function extractFeatures(fen: string): PositionBreakdown {
  const chess = new Chess(fen);
  const board = chess.board(); // [rank8 .. rank1]

  const raw = new Array<number>(11).fill(0);
  const highlights: Array<Record<string, "positive" | "negative" | "neutral">> =
    Array.from({ length: 11 }, () => ({}));
  const notes: string[][] = Array.from({ length: 11 }, () => []);

  // Gather piece locations by color (0 = white, 1 = black)
  const pawnsByColor: [Array<{ file: number; rank: number }>, Array<{ file: number; rank: number }>] = [[], []];
  const bishopsCount = [0, 0];
  let phase = 0;

  for (let rIdx = 0; rIdx < 8; rIdx++) {
    const rank = 7 - rIdx;
    for (let file = 0; file < 8; file++) {
      const piece = board[rIdx][file];
      if (!piece) continue;
      const color = piece.color === "w" ? 0 : 1;
      if (piece.type === "p") pawnsByColor[color].push({ file, rank });
      if (piece.type === "b") {
        bishopsCount[color]++;
        phase += 1;
      } else if (piece.type === "n") {
        phase += 1;
      } else if (piece.type === "r") {
        phase += 2;
      } else if (piece.type === "q") {
        phase += 4;
      }
    }
  }

  const middle = Math.min(1.0, phase / 24.0);
  let whiteKing = { file: 4, rank: 0 };
  let blackKing = { file: 4, rank: 7 };

  for (let color = 0; color < 2; color++) {
    const sign = color === 0 ? 1 : -1;
    const tone: "positive" | "negative" = color === 0 ? "positive" : "negative";
    const friendlyPawns = pawnsByColor[color];
    const enemyPawns = pawnsByColor[1 - color];

    // Bishop pair (feature 9)
    if (bishopsCount[color] >= 2) {
      raw[9] += sign * 35;
      notes[9].push(`${color === 0 ? "White" : "Black"} retains the bishop pair (+35)`);
    }

    // Doubled & isolated pawns (feature 6)
    for (let file = 0; file < 8; file++) {
      const inFile = friendlyPawns.filter((p) => p.file === file);
      if (inFile.length > 1) {
        raw[6] -= sign * 16 * (inFile.length - 1);
        for (const p of inFile) {
          highlights[6][squareName(p.file, p.rank)] = "negative";
        }
        notes[6].push(`${color === 0 ? "White" : "Black"} doubled pawns on ${FILES[file]}-file (−${16 * (inFile.length - 1)})`);
      }
      const hasNeighbor = friendlyPawns.some((p) => Math.abs(p.file - file) === 1);
      if (inFile.length > 0 && !hasNeighbor) {
        raw[6] -= sign * 13 * inFile.length;
        for (const p of inFile) {
          highlights[6][squareName(p.file, p.rank)] = "negative";
        }
        notes[6].push(`${color === 0 ? "White" : "Black"} isolated pawn on ${FILES[file]}-file (−${13 * inFile.length})`);
      }
    }

    for (let rIdx = 0; rIdx < 8; rIdx++) {
      const rank = 7 - rIdx;
      for (let file = 0; file < 8; file++) {
        const piece = board[rIdx][file];
        if (!piece || (piece.color === "w" ? 0 : 1) !== color) continue;
        const sq = squareName(file, rank);
        const advance = color === 0 ? rank : 7 - rank;
        const center = 7 - Math.abs(file - 3.5) - Math.abs(rank - 3.5);

        if (piece.type === "p") {
          raw[0] += sign * PIECE_VALUES.p;
          highlights[0][sq] = tone;
          raw[5] += sign * (3 * center + 4 * advance);
          highlights[5][sq] = tone;

          const blocked = enemyPawns.some(
            (ep) => Math.abs(ep.file - file) <= 1 && (color === 0 ? ep.rank > rank : ep.rank < rank),
          );
          if (!blocked) {
            const bonus = 10 + 3 * advance * advance;
            raw[6] += sign * bonus;
            highlights[6][sq] = "positive";
            notes[6].push(`${color === 0 ? "White" : "Black"} passed pawn on ${sq} (+${bonus})`);
          }
        } else if (piece.type === "n") {
          raw[1] += sign * PIECE_VALUES.n;
          highlights[1][sq] = tone;
          raw[5] += sign * (9 * center - (advance === 0 ? 18 : 0));
          highlights[5][sq] = advance === 0 ? "neutral" : tone;
        } else if (piece.type === "b") {
          raw[2] += sign * PIECE_VALUES.b;
          highlights[2][sq] = tone;
          raw[5] += sign * (5 * center - (advance === 0 ? 12 : 0));
          highlights[5][sq] = advance === 0 ? "neutral" : tone;
          if (bishopsCount[color] >= 2) highlights[9][sq] = tone;
        } else if (piece.type === "r") {
          raw[3] += sign * PIECE_VALUES.r;
          highlights[3][sq] = tone;
          const ownOnFile = friendlyPawns.some((p) => p.file === file);
          const oppOnFile = enemyPawns.some((p) => p.file === file);
          if (!ownOnFile) {
            const bonus = oppOnFile ? 13 : 25;
            raw[7] += sign * bonus;
            highlights[7][sq] = "positive";
            for (let fr = 0; fr < 8; fr++) {
              const fileSq = squareName(file, fr);
              if (!highlights[7][fileSq]) highlights[7][fileSq] = "neutral";
            }
            notes[7].push(`${color === 0 ? "White" : "Black"} rook on ${oppOnFile ? "semi-open" : "open"} ${FILES[file]}-file (+${bonus})`);
          }
          if (advance === 6) {
            raw[7] += sign * 18;
            highlights[7][sq] = "positive";
            notes[7].push(`${color === 0 ? "White" : "Black"} rook on the 7th rank (+18)`);
          }
        } else if (piece.type === "q") {
          raw[4] += sign * PIECE_VALUES.q;
          highlights[4][sq] = tone;
          raw[5] += sign * (2 * center - (advance > 2 ? 12 * middle : 0));
          highlights[5][sq] = advance > 2 && middle > 0.35 ? "negative" : tone;
        } else if (piece.type === "k") {
          if (color === 0) whiteKing = { file, rank };
          else blackKing = { file, rank };
          highlights[8][sq] = tone;
          let shield = 0;
          const nextRank = rank + sign;
          if (nextRank >= 0 && nextRank < 8) {
            for (let f = Math.max(0, file - 1); f <= Math.min(7, file + 1); f++) {
              if (friendlyPawns.some((p) => p.file === f && p.rank === nextRank)) {
                shield++;
                highlights[8][squareName(f, nextRank)] = "positive";
              }
            }
          }
          let safety = 13 * shield - 7 * center - 8 * advance;
          if (advance === 0 && (file === 6 || file === 2)) {
            safety += 30;
            notes[8].push(`${color === 0 ? "White" : "Black"} castled king bonus (+30 early)`);
          }
          raw[8] += sign * (middle * safety + (1 - middle) * 9 * center);
          notes[8].push(`${color === 0 ? "White" : "Black"} king pawn shield: ${shield} pawn${shield === 1 ? "" : "s"}`);
        }
      }
    }
  }

  // Endgame king drive (feature 8)
  const totalMaterial = raw[0] + raw[1] + raw[2] + raw[3] + raw[4];
  if (Math.abs(totalMaterial) >= 400 && middle < 0.5) {
    const target = totalMaterial > 0 ? blackKing : whiteKing;
    const edge = Math.min(target.file, 7 - target.file, target.rank, 7 - target.rank);
    const distance = Math.max(Math.abs(whiteKing.file - blackKing.file), Math.abs(whiteKing.rank - blackKing.rank));
    raw[8] += Math.sign(totalMaterial) * (1 - middle) * (20 * (3 - edge) + 10 * (7 - distance));
    notes[8].push("Endgame king proximity bonus active");
  }

  // Tempo (feature 10)
  const sideToMove = chess.turn();
  raw[10] = sideToMove === "w" ? 10 : -10;
  const kingSq = sideToMove === "w" ? squareName(whiteKing.file, whiteKing.rank) : squareName(blackKing.file, blackKing.rank);
  highlights[10][kingSq] = sideToMove === "w" ? "positive" : "negative";
  notes[10].push(`${sideToMove === "w" ? "White" : "Black"} to move (${sideToMove === "w" ? "+10" : "−10"})`);

  let logit = MODEL_BIAS;
  const features: ComputedFeature[] = FEATURE_DEFINITIONS.map((meta, i) => {
    const normalized = raw[i] / FEATURE_SCALE;
    const weight = MODEL_WEIGHTS[i];
    const contribution = normalized * weight;
    logit += contribution;
    return {
      ...meta,
      raw: raw[i],
      normalized,
      weight,
      contribution,
      highlights: highlights[i],
      notes: notes[i],
    };
  });

  return {
    fen,
    phase,
    middleFactor: middle,
    features,
    bias: MODEL_BIAS,
    logit,
    expectedScore: sigmoid(logit),
  };
}

export const SAMPLE_POSITIONS = [
  {
    id: "opening",
    label: "Starting position",
    caption: "Symmetric material; only tempo (+10) separates the sides.",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  },
  {
    id: "middlegame",
    label: "Active middlegame",
    caption: "Equal-material Sicilian Dragon: asymmetric piece placement, king safety, and open files.",
    fen: "r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 2 9",
  },
  {
    id: "passed",
    label: "Rook & passed pawn",
    caption: "White’s passed pawn on d6 and active rook on the 7th dominate.",
    fen: "6k1/3R2pp/3P4/8/8/8/5PPP/6K1 w - - 0 32",
  },
  {
    id: "endgame",
    label: "King activity endgame",
    caption: "Low phase activates the endgame king-centralization & mating term.",
    fen: "8/8/4k3/8/4P3/4K3/8/2R5 w - - 0 50",
  },
] as const;
