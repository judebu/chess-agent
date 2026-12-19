"use client";

import { useState } from "react";
import { Blocks, Cpu, Database, GitBranch, Layers3, Monitor } from "lucide-react";

type ArchNode = {
  id: string;
  title: string;
  subtitle: string;
  path: string;
  Icon: typeof Monitor;
  description: string;
  contract: string;
};

const ARCH_NODES: ArchNode[] = [
  {
    id: "frontend",
    title: "Next.js & React UI",
    subtitle: "Chessboard, notation & analysis",
    path: "frontend/components/",
    Icon: Monitor,
    description: "Manages interactive play, drag-and-drop/click moves, move history review, evaluation charts, and client-side educational visualizations.",
    contract: "Sends UCI move lists via POST JSON to /api/engine/move and /api/engine/evaluate.",
  },
  {
    id: "state",
    title: "Local Game State",
    subtitle: "chess.js rules & session hook",
    path: "frontend/hooks/use-game.ts",
    Icon: Layers3,
    description: "Tracks live move history, turn locking during engine calls, stale-reply cancellation with AbortController, undo, resignation, and PGN/FEN export.",
    contract: "Replays full UCI history from starting position; detects threefold repetition & 50-move draws.",
  },
  {
    id: "api",
    title: "Spring Boot REST API",
    subtitle: "Validation, CORS & limits",
    path: "backend/src/main/java/chess/web/",
    Icon: Blocks,
    description: "Reconstructs and validates each requested position from scratch, enforces concurrency semaphores, request size caps (16 KiB), and rate limits.",
    contract: "Returns structured JSON with legal UCI move, search counters, principal variation, and feature contributions.",
  },
  {
    id: "search",
    title: "Adversarial Search",
    subtitle: "Iterative deepening + α-β",
    path: "src/pas/chess/core/ChessSearch.java",
    Icon: GitBranch,
    description: "Performs depth-limited minimax with alpha-beta pruning, MVV-LVA move ordering, and request-local hash caches capped at 60,000 entries.",
    contract: "Time-bounded cooperatively; returns deepest fully completed iteration and exact search metrics.",
  },
  {
    id: "features",
    title: "Feature Extractor",
    subtitle: "11 bitboard heuristics",
    path: "src/pas/chess/core/BoardFeatures.java",
    Icon: Cpu,
    description: "Computes material (5 types), piece placement, pawn structure, rook activity, phase-tapered king safety, bishop pair, and tempo from chesslib bitboards.",
    contract: "Scales every raw centipawn score by ÷400.0 before passing to the logistic model.",
  },
  {
    id: "model",
    title: "Logistic Model",
    subtitle: "11 weights + 1 bias",
    path: "params.model · LogisticModel.java",
    Icon: Database,
    description: "Immutable linear weights loaded once at API startup. Evaluates σ(b + w·x) as White’s expected game score and scales to [−99, +99] during search.",
    contract: "Read-only across concurrent HTTP requests; zero shared mutable state.",
  },
];

export function ArchitectureDiagram() {
  const [activeId, setActiveId] = useState("search");
  const active = ARCH_NODES.find((n) => n.id === activeId) ?? ARCH_NODES[0];

  return (
    <figure className="edu-figure">
      <div className="arch-interactive">
        <div className="arch-grid" role="tablist" aria-label="System components">
          {ARCH_NODES.map((node, i) => {
            const Icon = node.Icon;
            const isSelected = node.id === activeId;
            return (
              <button
                key={node.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`arch-node-card ${isSelected ? "is-selected" : ""}`}
                onClick={() => setActiveId(node.id)}
              >
                <span className="arch-index">{String(i + 1).padStart(2, "0")}</span>
                <Icon size={17} className="arch-icon" />
                <span className="arch-node-text">
                  <strong>{node.title}</strong>
                  <small>{node.subtitle}</small>
                </span>
              </button>
            );
          })}
        </div>

        <div className="arch-inspector" role="tabpanel">
          <div className="arch-inspector-head">
            <h4>{active.title}</h4>
            <code>{active.path}</code>
          </div>
          <p>{active.description}</p>
          <div className="arch-contract">
            <span className="section-eyebrow">Data contract</span>
            <p>{active.contract}</p>
          </div>
        </div>
      </div>

      <figcaption className="edu-figcaption">
        <strong>Figure 7.</strong> End-to-end architecture derived directly from the repository source files. Select any component above to inspect its role and interface contract.
      </figcaption>
    </figure>
  );
}
