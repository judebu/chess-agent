import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight, Blocks, Cpu, Database, GitBranch, Layers3, Workflow } from "lucide-react";
import { PruningDemo } from "@/components/pruning-demo";

export const metadata: Metadata = { title: "How it works" };

const features = [
  ["Pawn material", "Pawn count difference × 100"],
  ["Knight material", "Knight count difference × 310"],
  ["Bishop material", "Bishop count difference × 335"],
  ["Rook material", "Rook count difference × 510"],
  ["Queen material", "Queen count difference × 950"],
  ["Piece placement", "Centralization, pawn advancement, development and early queen activity"],
  ["Pawn structure", "Passed pawn bonus with doubled and isolated pawn penalties"],
  ["Rook activity", "Open and semi-open files and rooks on the seventh rank"],
  ["King activity & safety", "Pawn shelter early, centralization and mating pressure late"],
  ["Bishop pair", "Bonus for a side with two or more bishops"],
  ["Tempo", "Small advantage for the side to move"],
];

const searchMethods = [
  ["Minimax", "White maximizes the score and Black minimizes it. The engine assigns special values to wins, losses and draws when a branch ends."],
  ["Alpha-beta pruning", "The search tracks the best guarantees for both sides and skips branches that cannot change the decision."],
  ["Iterative deepening", "The engine searches one ply at a time, increasing the depth while time remains. It keeps its choice from the last completed iteration."],
  ["Move ordering", "Previously preferred moves come first, followed by captures and promotions. Quiet moves are ordered by how much they move toward the center."],
  ["Transposition caches", "Position hashes index previously evaluated leaf scores and preferred moves. Both caches are bounded and live for one search."],
];

export default function HowItWorks() {
  return <main className="page-shell docs-page" id="main">
    <header className="docs-hero">
      <div><h1>How Chess AI works</h1>
        <p>A trained position evaluator and a time-bounded search decide which move to play.</p></div>
      <Link className="secondary-button" href="/">Play chess <ArrowRight size={15} /></Link>
    </header>
    <div className="docs-layout">
      <nav className="docs-nav" aria-label="On this page">
        <a href="#board-representation"><Layers3 size={15} /> Board representation</a>
        <a href="#model"><Cpu size={15} /> Machine learning model</a>
        <a href="#search"><GitBranch size={15} /> Adversarial search</a>
        <a href="#training"><Workflow size={15} /> Training</a>
        <a href="#architecture"><Blocks size={15} /> System architecture</a>
      </nav>
      <div className="docs-content">
        <section id="board-representation">
          <h2>Board representation</h2>
          <p>The Java engine reads chesslib’s bitboards and extracts 11 features. Most measure the difference between
            White and Black. The sensor scales each value by dividing it by 400 before passing it to the model.</p>
          <dl className="docs-features">{features.map(([name, description]) =>
            <div key={name}><dt>{name}</dt><dd>{description}</dd></div>)}</dl>
        </section>
        <section id="model">
          <h2>Machine learning model</h2>
          <p>The model is logistic regression with 11 weights and one bias. It multiplies each feature by its learned
            weight, adds the bias, then passes that sum through a sigmoid to produce a score between 0 and 1.</p>
          <Pipeline labels={["Chessboard", "11 features", "Weighted sum", "Sigmoid", "Expected score"]} />
          <p>Training targets are 1 for a White win, 0.5 for a draw and 0 for a Black win. A score of 65% is the model’s
            estimate of White’s expected game score. Estimating win probability would require separate calibration.</p>
        </section>
        <section id="search">
          <h2>Adversarial search</h2>
          <p>The engine looks ahead from the current position, scores the leaves with the trained model and backs those scores up the tree.</p>
          <PruningDemo />
          <dl className="methods">{searchMethods.map(([name, description]) =>
            <div key={name}><dt>{name}</dt><dd>{description}</dd></div>)}</dl>
        </section>
        <section id="training">
          <h2>Training</h2>
          <p>The reinforcement-learning loop gets feedback from completed games. Parallel workers play self-play and
            opponent games. During training, epsilon-greedy exploration sometimes selects a random legal move, starting
            at 10% and decreasing toward a 2% floor over successive cycles.</p>
          <Pipeline labels={["Parallel games", "Replay buffer", "Outcome targets", "Gradient update", "Checkpoint"]} />
          <p>Self-play pairs the current model with the previous snapshot. In opponent games, the first three cycles use a
            random agent. Later cycles sample from the random agent and an untrained search baseline. The replay buffer supplies examples for mini-batch gradient descent on
            cross-entropy. Each training cycle saves the fitted weights and can evaluate the snapshot against fixed opponents.</p>
        </section>
        <section id="architecture">
          <h2>System architecture</h2>
          <p>Next.js renders the interface and chess.js manages the game in the browser. Each REST request sends UCI
            move history so Spring Boot can reconstruct the position and validate every move before invoking search.</p>
          <div className="architecture">
            {([
              ["Next.js frontend", "Chessboard, local game state and history", Layers3],
              ["Spring Boot REST API", "Validates positions and limits concurrent work", Blocks],
              ["Java chess engine", "Replays moves and searches legal continuations", Cpu],
              ["Trained model", "params.model · logistic regression weights", Database],
            ] as const).map(([name, description, Icon], index) => {
              return <div className="architecture-step" key={name}>
                {index > 0 && <ArrowDown aria-hidden="true" size={15} className="architecture-arrow" />}
                <div><Icon size={18} /><span><strong>{name}</strong><small>{description}</small></span></div>
              </div>;
            })}
          </div>
          <p>The API returns a legal UCI move from the deepest completed search, measured counters, and a model score
            for the requested position. Each request owns its board and caches. The trained weights load once at startup.</p>
          <p><a className="text-button" href="/third-party-notices.txt">Third-party licenses and artwork credits</a></p>
        </section>
      </div>
    </div>
  </main>;
}

function Pipeline({ labels }: { labels: string[] }) {
  return <ol className="pipeline">{labels.map((label, index) =>
    <li key={label}>{index > 0 && <ArrowRight size={15} aria-hidden="true" />}<span>{label}</span></li>)}</ol>;
}
