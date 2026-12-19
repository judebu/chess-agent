import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ArchitectureDiagram } from "@/components/architecture-diagram";
import { HowItWorksShell } from "@/components/how-it-works-shell";
import { ModelFeatures } from "@/components/model-features";
import { PruningDemo } from "@/components/pruning-demo";
import { SigmoidLab } from "@/components/sigmoid-lab";
import { TrainingDiagram } from "@/components/training-diagram";

export const metadata: Metadata = { title: "How it works" };

const searchMethods = [
  {
    name: "Minimax",
    summary:
      "White maximizes the evaluation score and Black minimizes it. Checkmate receives a terminal utility of ±(100 − 0.01 · ply) so the engine prefers faster mates and slower losses; draws score 0.",
  },
  {
    name: "Alpha-beta pruning",
    summary:
      "Maintains lower (α) and upper (β) bounds along the recursion. Once β ≤ α, the remaining sibling moves cannot affect the root choice and are pruned without changing the exact minimax value.",
  },
  {
    name: "Iterative deepening",
    summary:
      "Searches depth 1, 2, 3, … sequentially until the cooperative time budget expires or the depth cap is reached. Only a fully completed iteration replaces the candidate move.",
  },
  {
    name: "Move ordering",
    summary:
      "Orders the previously cached best move first (priority 1,000,000), followed by captures and promotions scored by MVV-LVA, then quiet moves ranked by how much closer they bring the piece to the center.",
  },
  {
    name: "Transposition caches",
    summary:
      "Two request-local hash maps keyed by Zobrist position hash store evaluated leaf scores (utilities) and preferred ordering moves (bestMoves), each capped at 60,000 entries per search.",
  },
];

export default function HowItWorks() {
  return (
    <main className="page-shell docs-page" id="main">
      <header className="docs-hero">
        <div className="docs-hero-copy">
          <span className="docs-kicker">Technical Monograph</span>
          <h1>How Botfish works</h1>
          <p className="docs-lead">
            An interactive walkthrough of how the Botfish algorithm works: the bitboard feature extractor, logistic regression position evaluator, and time bounded adversarial search.
          </p>
        </div>
        <Link className="primary-button docs-cta" href="/">
          Play a game <ArrowRight size={15} />
        </Link>
      </header>

      <HowItWorksShell>
        <section id="board-representation" className="docs-section">
          <header className="section-head">
            <span className="section-num">Section 01</span>
            <h2>Board representation</h2>
          </header>
          <p className="prose">
            Before searching, Botfish transforms a chesslib bitboard position into <strong>11 numerical features</strong>. Five measure net material by piece type in centipawns. Six encode positional heuristics centralization, pawn structure, rook files, phase tapered king safety, the bishop pair, and tempo. Each raw feature is normalized before entering the regression model.
          </p>
          <ModelFeatures />
        </section>

        <section id="model" className="docs-section">
          <header className="section-head">
            <span className="section-num">Section 02</span>
            <h2>Machine learning model</h2>
          </header>
          <p className="prose">
            The position evaluator is a compact <strong>logistic regression model</strong> with 11 learned weights and 1 bias scalar, stored in <code>params.model</code>. It computes a weighted sum (the logit <code>z</code>) and passes it through the logistic sigmoid function to map the score onto <code>(0, 1)</code>.
          </p>

          <ol className="pipeline-strip" aria-label="Evaluation pipeline">
            <li><span>Chess position</span></li>
            <li><span>11 features</span></li>
            <li><span>Normalize ÷400</span></li>
            <li><span>w·x + b</span></li>
            <li><span>σ(z)</span></li>
            <li className="is-output"><span>Expected score</span></li>
          </ol>

          <p className="prose">
            During training, completed games receive outcome targets of <strong>1</strong> for a White win, <strong>0.5</strong> for a draw, and <strong>0</strong> for a Black win. Consequently, a readout like <code>65.0%</code> represents White’s <em>expected game score</em>—not a separately calibrated win probability.
          </p>

          <SigmoidLab />
        </section>

        <section id="search" className="docs-section">
          <header className="section-head">
            <span className="section-num">Section 03</span>
            <h2>Adversarial search</h2>
          </header>
          <p className="prose">
            A static evaluator sees only the current position. To uncover tactics, <code>ChessSearch.java</code> explores future plies with depth-limited minimax and scales leaf model scores to <code>[−99, +99]</code> so forced mates (<code>±100</code>) always dominate material heuristics.
          </p>

          <PruningDemo />

          <dl className="editorial-defs">
            {searchMethods.map((item) => (
              <div key={item.name}>
                <dt>{item.name}</dt>
                <dd>{item.summary}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="training" className="docs-section">
          <header className="section-head">
            <span className="section-num">Section 04</span>
            <h2>Training pipeline</h2>
          </header>
          <p className="prose">
            Botfish’s weights are trained offline through a parallel self-play and curriculum loop (<code>ParallelTrain.java</code> and <code>CurriculumTrainer.java</code>). During playouts, ε-greedy exploration injects random legal moves to broaden the replay buffer, decaying steadily across cycles down to a 2% floor.
          </p>
          <TrainingDiagram />
        </section>

        <section id="architecture" className="docs-section">
          <header className="section-head">
            <span className="section-num">Section 05</span>
            <h2>System architecture</h2>
          </header>
          <p className="prose">
            The browser owns live game state and renders the chessboard with <code>chess.js</code> and <code>react-chessboard</code>. Every move request sends the full UCI move history so the stateless Spring Boot API can replay, validate, and search without storing sessions or sharing mutable boards across concurrent requests.
          </p>
          <ArchitectureDiagram />
        </section>
      </HowItWorksShell>
    </main>
  );
}
