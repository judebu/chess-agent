export const difficulties = ["beginner", "intermediate", "advanced", "expert"] as const;
export type Difficulty = (typeof difficulties)[number];
export type SidePreference = "white" | "black" | "random";

export type PositionStatus = "playing" | "checkmate" | "stalemate" | "insufficient_material"
  | "threefold_repetition" | "fifty_move_rule";

export interface FeatureValue {
  name: string;
  value: number;
  weight: number;
  contribution: number;
}

export interface Evaluation {
  evaluation: number;
  status: PositionStatus;
  sideToMove: "white" | "black";
  bias: number;
  logit: number;
  features: FeatureValue[];
}

export interface SearchReport {
  move: string | null;
  evaluation: number;
  status: PositionStatus;
  searchDepth: number;
  nodesSearched: number;
  positionsEvaluated: number;
  thinkingTimeMs: number;
  nodesPerSecond: number;
  alphaBetaCutoffs: number;
  transpositionHits: number;
  principalVariation: string[];
}
