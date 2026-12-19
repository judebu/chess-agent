"use client";

import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DIFFICULTY_SPECS } from "@/lib/engine-model";

type NodeKind = "MAX" | "MIN" | "LEAF";

type TreeNode = {
  id: string;
  label: string;
  kind: NodeKind;
  value?: number;
  children?: TreeNode[];
  // computed layout coordinates
  x: number;
  y: number;
  parentId?: string;
};

type Snapshot = {
  message: string;
  activeId: string | null;
  visited: Set<string>;
  pruned: Set<string>;
  values: Record<string, string>;
  bounds: Record<string, string>;
  optimalPath: Set<string>;
  visitedCount: number;
  prunedLeaves: number;
  result?: number;
};

const BASE_TREE_DEF = {
  id: "root",
  label: "MAX",
  kind: "MAX" as NodeKind,
  children: [
    {
      id: "A",
      label: "MIN",
      kind: "MIN" as NodeKind,
      children: [
        { id: "A1", label: "5", kind: "LEAF" as NodeKind, value: 5 },
        { id: "A2", label: "8", kind: "LEAF" as NodeKind, value: 8 },
      ],
    },
    {
      id: "B",
      label: "MIN",
      kind: "MIN" as NodeKind,
      children: [
        { id: "B1", label: "3", kind: "LEAF" as NodeKind, value: 3 },
        { id: "B2", label: "9", kind: "LEAF" as NodeKind, value: 9 },
      ],
    },
    {
      id: "C",
      label: "MIN",
      kind: "MIN" as NodeKind,
      children: [
        { id: "C1", label: "6", kind: "LEAF" as NodeKind, value: 6 },
        { id: "C2", label: "2", kind: "LEAF" as NodeKind, value: 2 },
      ],
    },
  ],
};

function layoutTree(def: typeof BASE_TREE_DEF, reverseOrder = false): TreeNode[] {
  const branches = reverseOrder ? [...def.children].reverse() : def.children;
  const nodes: TreeNode[] = [];
  const rootY = 46;
  const midY = 128;
  const leafY = 208;
  const rootX = 320;
  const midXs = [120, 320, 520];
  const leafOffsets = [-46, 46];

  nodes.push({ id: def.id, label: def.label, kind: def.kind, x: rootX, y: rootY });
  branches.forEach((b, bi) => {
    const mx = midXs[bi];
    nodes.push({ id: b.id, label: b.label, kind: b.kind, x: mx, y: midY, parentId: def.id });
    b.children.forEach((leaf, li) => {
      nodes.push({
        id: leaf.id,
        label: leaf.label,
        kind: leaf.kind,
        value: leaf.value,
        x: mx + leafOffsets[li],
        y: leafY,
        parentId: b.id,
      });
    });
  });
  return nodes;
}

function buildTrace(enablePruning: boolean, reverseOrder = false): Snapshot[] {
  const branches = reverseOrder ? [...BASE_TREE_DEF.children].reverse() : BASE_TREE_DEF.children;
  const frames: Snapshot[] = [];
  const visited = new Set<string>();
  const pruned = new Set<string>();
  const values: Record<string, string> = {};
  const bounds: Record<string, string> = {};
  let visitedCount = 0;
  let prunedLeaves = 0;

  const snap = (message: string, activeId: string | null, optimalPath = new Set<string>(), result?: number) => {
    frames.push({
      message,
      activeId,
      visited: new Set(visited),
      pruned: new Set(pruned),
      values: { ...values },
      bounds: { ...bounds },
      optimalPath,
      visitedCount,
      prunedLeaves,
      result,
    });
  };

  visited.add("root");
  visitedCount++;
  bounds.root = "α=−∞  β=+∞";
  snap("Start at the root (MAX). White seeks the highest guaranteed score across three replies.", "root");

  let alpha = -Infinity;
  const beta = Infinity;
  let bestRoot = -Infinity;
  let bestBranchId = branches[0].id;
  let bestLeafId = branches[0].children[0].id;

  for (const branch of branches) {
    visited.add(branch.id);
    visitedCount++;
    let branchBest = Infinity;
    let branchBestLeaf = branch.children[0].id;
    let localBeta = beta;
    bounds[branch.id] = `α=${alpha === -Infinity ? "−∞" : alpha}  β=+∞`;
    snap(`Explore branch ${branch.id} (MIN). Black tries to minimize the score here.`, branch.id);

    for (let li = 0; li < branch.children.length; li++) {
      const leaf = branch.children[li];
      visited.add(leaf.id);
      visitedCount++;
      values[leaf.id] = String(leaf.value);

      if (leaf.value < branchBest) {
        branchBest = leaf.value;
        branchBestLeaf = leaf.id;
      }
      localBeta = Math.min(localBeta, branchBest);
      bounds[branch.id] = `α=${alpha === -Infinity ? "−∞" : alpha}  β=${localBeta}`;
      values[branch.id] = `≤${branchBest}`;

      snap(
        `Evaluate leaf ${leaf.id} = ${leaf.value}. Branch ${branch.id} (MIN) is now at most ${branchBest}.`,
        leaf.id,
      );

      if (enablePruning && localBeta <= alpha && li < branch.children.length - 1) {
        for (let r = li + 1; r < branch.children.length; r++) {
          pruned.add(branch.children[r].id);
          prunedLeaves++;
        }
        snap(
          `Cutoff! Since β (${localBeta}) ≤ α (${alpha}), branch ${branch.id} cannot beat White’s guaranteed ${alpha}. Remaining leaf pruned.`,
          branch.id,
        );
        break;
      }
    }

    values[branch.id] = String(branchBest);
    if (branchBest > bestRoot) {
      bestRoot = branchBest;
      bestBranchId = branch.id;
      bestLeafId = branchBestLeaf;
    }
    alpha = Math.max(alpha, bestRoot);
    bounds.root = `α=${alpha}  β=+∞`;
    values.root = `≥${bestRoot}`;
    snap(
      `Branch ${branch.id} backs up ${branchBest}. Root (MAX) guarantees at least α = ${alpha}.`,
      "root",
    );
  }

  values.root = String(bestRoot);
  const opt = new Set<string>(["root", bestBranchId, bestLeafId]);
  snap(
    `Search complete. Optimal move selects branch ${bestBranchId} with minimax value ${bestRoot}. Visited ${visitedCount} nodes${prunedLeaves > 0 ? `, pruned ${prunedLeaves} leaf${prunedLeaves === 1 ? "" : "es"}` : ""}.`,
    null,
    opt,
    bestRoot,
  );

  return frames;
}

const TOTAL_LEAVES = 6;

export function PruningDemo() {
  const [pruning, setPruning] = useState(true);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [depthView, setDepthView] = useState(3);
  const [orderBestFirst, setOrderBestFirst] = useState(true);

  const nodes = useMemo(() => layoutTree(BASE_TREE_DEF, false), []);
  const frames = useMemo(() => buildTrace(pruning, false), [pruning]);
  const maxStep = frames.length - 1;
  const safeStep = Math.min(step, maxStep);
  const frame = frames[safeStep];

  // Move ordering comparison trace (exact counts for same tree under different child order)
  const orderedStats = useMemo(() => {
    const f = buildTrace(true, !orderBestFirst);
    return f[f.length - 1];
  }, [orderBestFirst]);

  const unprunedTotal = useMemo(() => {
    const f = buildTrace(false, false);
    return f[f.length - 1].visitedCount;
  }, []);

  useEffect(() => {
    if (!playing || safeStep >= maxStep) return;
    const timer = window.setTimeout(() => {
      setStep((s) => {
        const next = Math.min(maxStep, s + 1);
        if (next >= maxStep) setPlaying(false);
        return next;
      });
    }, 950 / speed);
    return () => window.clearTimeout(timer);
  }, [playing, safeStep, maxStep, speed]);

  const avoidedPct = Math.round(((unprunedTotal - frame.visitedCount) / unprunedTotal) * 100);
  const nodeById = useMemo(() => Object.fromEntries(nodes.map((n) => [n.id, n])), [nodes]);

  const depthLabels = [
    { d: 1, nodes: "~20", note: "Evaluates immediate legal replies only (no opponent response yet)." },
    { d: 2, nodes: "~400", note: "Includes Black’s immediate reply; Beginner stops here (150 ms cap)." },
    { d: 3, nodes: "~4k", note: "Sees simple two-move tactics before checking the static model." },
    { d: 4, nodes: "~6k–40k", note: "Intermediate cap (500 ms). Previous iterations seed move ordering." },
  ];

  return (
    <div className="search-demos">
      <figure className="edu-figure">
        <div className="figure-toolbar">
          <div className="segmented-control" role="group" aria-label="Search algorithm mode">
            <button
              type="button"
              className={pruning ? "is-active" : undefined}
              onClick={() => {
                setPruning(true);
                setPlaying(false);
                setStep(0);
              }}
            >
              Alpha-beta pruning
            </button>
            <button
              type="button"
              className={!pruning ? "is-active" : undefined}
              onClick={() => {
                setPruning(false);
                setPlaying(false);
                setStep(0);
              }}
            >
              Standard minimax
            </button>
          </div>
          <span className="meta">Step {safeStep + 1} / {frames.length}</span>
        </div>

        {/* Exact SVG hierarchical decision tree */}
        <div className="tree-svg-wrap">
          <svg
            viewBox="0 0 640 246"
            className="tree-svg"
            role="img"
            aria-label={`Interactive ${pruning ? "alpha-beta pruning" : "standard minimax"} search tree`}
          >
            {/* Edges */}
            {nodes
              .filter((n) => n.parentId)
              .map((node) => {
                const parent = nodeById[node.parentId!];
                const isPruned = frame.pruned.has(node.id);
                const isOptimal = frame.optimalPath.has(node.id) && frame.optimalPath.has(parent.id);
                const isActive = frame.activeId === node.id;
                return (
                  <line
                    key={`${parent.id}-${node.id}`}
                    x1={parent.x}
                    y1={parent.y + 18}
                    x2={node.x}
                    y2={node.y - 18}
                    className={[
                      "tree-edge",
                      isPruned ? "is-pruned" : "",
                      isOptimal ? "is-optimal" : "",
                      isActive ? "is-active" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  />
                );
              })}

            {/* Nodes */}
            {nodes.map((node) => {
              const isVisited = frame.visited.has(node.id);
              const isPruned = frame.pruned.has(node.id);
              const isActive = frame.activeId === node.id;
              const isOptimal = frame.optimalPath.has(node.id);
              const val = frame.values[node.id];
              const bound = frame.bounds[node.id];
              const w = node.kind === "LEAF" ? 64 : 84;
              const h = 38;
              const hasSecondLine = Boolean(val) || node.kind === "LEAF" || isPruned;

              return (
                <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx={5}
                    className={[
                      "tree-node-rect",
                      isPruned ? "is-pruned" : isOptimal ? "is-optimal" : isActive ? "is-active" : isVisited ? "is-visited" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  />
                  <text y={hasSecondLine ? -4 : 4} textAnchor="middle" className="tree-node-label">
                    {isPruned ? "PRUNED" : node.kind === "LEAF" ? `Leaf ${node.id}` : `${node.label} (${node.id})`}
                  </text>
                  {!isPruned && (val || node.kind === "LEAF") && (
                    <text y={11} textAnchor="middle" className="tree-node-value">
                      {val ?? "?"}
                    </text>
                  )}
                  {isPruned && (
                    <text y={11} textAnchor="middle" className="tree-node-pruned-x">
                      skipped
                    </text>
                  )}
                  {bound && (
                    <text y={-26} textAnchor="middle" className="tree-bound-text">
                      {bound}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Live status narration + counters */}
        <p className="tree-narration" aria-live="polite">{frame.message}</p>

        <div className="tree-metrics-strip">
          <div>
            <span>Nodes visited</span>
            <strong>{frame.visitedCount} / {unprunedTotal}</strong>
          </div>
          <div>
            <span>Leaves pruned</span>
            <strong>{frame.prunedLeaves} / {TOTAL_LEAVES}</strong>
          </div>
          <div>
            <span>Work avoided</span>
            <strong>{safeStep === maxStep ? `${Math.max(0, avoidedPct)}%` : "—"}</strong>
          </div>
          <div>
            <span>Minimax result</span>
            <strong>{frame.result ?? "…"}</strong>
          </div>
        </div>

        {/* Playback controls */}
        <div className="tree-playback-bar">
          <div className="tree-btn-group">
            <button
              type="button"
              className="secondary-button"
              onClick={() => { setPlaying(false); setStep(0); }}
              disabled={safeStep === 0}
            >
              <RotateCcw size={14} /> Reset
            </button>
            <button
              type="button"
              className="secondary-button"
              aria-label="Previous step"
              onClick={() => { setPlaying(false); setStep((s) => Math.max(0, s - 1)); }}
              disabled={safeStep === 0}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                if (safeStep >= maxStep) {
                  setStep(0);
                  setPlaying(true);
                } else {
                  setPlaying((p) => !p);
                }
              }}
            >
              {playing ? <><Pause size={14} /> Pause</> : <><Play size={14} /> {safeStep >= maxStep ? "Replay" : "Play"}</>}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => { setPlaying(false); setStep((s) => Math.min(maxStep, s + 1)); }}
              disabled={safeStep >= maxStep}
            >
              Next step <ChevronRight size={14} />
            </button>
          </div>

          <div className="speed-control" role="group" aria-label="Playback speed">
            {([0.5, 1, 2] as const).map((s) => (
              <button
                key={s}
                type="button"
                className={speed === s ? "is-active" : undefined}
                onClick={() => setSpeed(s)}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>

        <figcaption className="edu-figcaption">
          <strong>Figure 3.</strong> Toggle between standard minimax and alpha-beta pruning on the same game tree. Both algorithms always return the identical minimax value (5), while pruning skips branches that cannot improve the root guarantee.
        </figcaption>
      </figure>

      {/* Secondary interactive search cards: Iterative deepening & Move ordering + Transposition */}
      <div className="search-subgrid">
        <figure className="edu-subcard">
          <div className="subcard-head">
            <h4>Iterative deepening</h4>
            <span className="meta">Depth {depthView}</span>
          </div>
          <input
            type="range"
            min={1}
            max={4}
            step={1}
            value={depthView}
            aria-label="Iterative deepening search depth"
            onChange={(e) => setDepthView(Number(e.target.value))}
          />
          <div className="depth-track">
            {depthLabels.map((item) => (
              <div key={item.d} className={`depth-pip ${item.d <= depthView ? "is-done" : ""}`}>
                <span>d{item.d}</span>
              </div>
            ))}
          </div>
          <p className="subcard-note">
            <strong>{depthLabels[depthView - 1].nodes} nodes</strong> — {depthLabels[depthView - 1].note}
          </p>
          <div className="difficulty-mini-table">
            {DIFFICULTY_SPECS.map((s) => (
              <div key={s.id}>
                <span>{s.label}</span>
                <code>{s.timeCapMs >= 1000 ? `${s.timeCapMs / 1000}s` : `${s.timeCapMs} ms`} · d{s.depthCap}</code>
              </div>
            ))}
          </div>
          <figcaption className="subcard-cap">
            <strong>Figure 4.</strong> Real time &amp; depth caps from <code>EngineService.java</code>. Botfish replaces its chosen move only after completing an entire ply.
          </figcaption>
        </figure>

        <figure className="edu-subcard">
          <div className="subcard-head">
            <h4>Move ordering &amp; caching</h4>
            <button
              type="button"
              className="text-button"
              onClick={() => setOrderBestFirst((v) => !v)}
            >
              {orderBestFirst ? "Try reverse order" : "Try A→B→C order"}
            </button>
          </div>
          <div className="ordering-stats">
            <div>
              <span className="meta">Branch order</span>
              <strong>{orderBestFirst ? "A → B → C" : "C → B → A"}</strong>
            </div>
            <div>
              <span className="meta">Nodes visited</span>
              <strong>{orderedStats.visitedCount} / {unprunedTotal}</strong>
            </div>
            <div>
              <span className="meta">Leaves pruned</span>
              <strong>{orderedStats.prunedLeaves}</strong>
            </div>
          </div>

          <div className="transposition-diagram" aria-label="Transposition cache diagram">
            <div className="tp-row">
              <code>1. e4 e5 2. Nf3</code>
              <span aria-hidden="true">↘</span>
            </div>
            <div className="tp-hit">
              <strong>Same Zobrist hash</strong>
              <small>Cached in <code>utilities</code> / <code>bestMoves</code> (≤60,000 entries)</small>
            </div>
            <div className="tp-row">
              <code>1. Nf3 e5 2. e4</code>
              <span aria-hidden="true">↗</span>
            </div>
          </div>
          <figcaption className="subcard-cap">
            <strong>Figure 5.</strong> Ordering promising moves first maximizes alpha-beta cutoffs, while hash-keyed transposition caches reuse leaf evaluations across move orders.
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
