"use client";

import type { Move } from "chess.js";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ScanSearch } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { variationSan } from "@/lib/chess";
import { search } from "@/lib/engine";
import type { Difficulty, Evaluation, SearchReport } from "@/types/engine";
import { EvalChart } from "./eval-chart";
import { MoveHistory } from "./move-history";

const number = new Intl.NumberFormat("en-US");

const metricRows = [
  { label: "Search depth", key: "searchDepth", tip: "Deepest fully completed search iteration, measured in plies." },
  { label: "Nodes searched", key: "nodesSearched", tip: "Total visited search-tree nodes, including partial iterations." },
  { label: "Positions evaluated", key: "positionsEvaluated", tip: "Leaf positions scored by the logistic model after cache misses." },
  { label: "Thinking time", key: "thinkingTimeMs", tip: "Elapsed wall-clock time spent inside the Java search." },
  { label: "Nodes / second", key: "nodesPerSecond", tip: "Visited nodes divided by elapsed search time." },
  { label: "Alpha-beta cutoffs", key: "alphaBetaCutoffs", tip: "Subtrees pruned once a move guaranteed no better outcome." },
  { label: "Transposition hits", key: "transpositionHits", tip: "Successful hash-table lookups of cached scores or ordering moves." },
] as const;

export type PanelTab = "moves" | "analysis" | "engine";

export type SearchEntry = {
  ply: number;
  moves: string[];
  report: SearchReport;
};

export function RightPanel({
  movesHistory,
  ply,
  view,
  viewedMoves,
  evaluation,
  evaluationError,
  evalHistory,
  retryEvaluation,
  lastSearch,
  searchHistory,
  difficulty,
  thinking,
}: {
  movesHistory: Move[];
  ply: number;
  view: (ply: number) => void;
  viewedMoves: string[];
  evaluation?: Evaluation;
  evaluationError?: string;
  evalHistory: Record<number, Evaluation>;
  retryEvaluation: () => void;
  lastSearch?: { moves: string[]; report: SearchReport };
  searchHistory: SearchEntry[];
  difficulty: Difficulty;
  thinking: boolean;
}) {
  const [tab, setTab] = useState<PanelTab>("moves");
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [report, setReport] = useState<{ moves: string[]; data?: SearchReport; error?: string }>();
  const [request, setRequest] = useState<string[]>();
  const job = useRef<AbortController | null>(null);
  const reduceMotion = useReducedMotion();

  const selected = report?.moves === viewedMoves ? report : undefined;
  const active = request === viewedMoves && !selected;

  useEffect(() => () => job.current?.abort(), [viewedMoves]);

  const runAnalysis = async () => {
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    setReport(undefined);
    setRequest(viewedMoves);
    try {
      const data = await search(viewedMoves, difficulty, controller.signal);
      if (!controller.signal.aborted) setReport({ moves: viewedMoves, data });
    } catch (reason) {
      if (!controller.signal.aborted) {
        setReport({ moves: viewedMoves, error: reason instanceof Error ? reason.message : "Analysis unavailable." });
      }
    }
  };

  const prevEval = ply > 0 ? evalHistory[ply - 1]?.evaluation : undefined;
  const evalDelta =
    evaluation && prevEval !== undefined ? (evaluation.evaluation - prevEval) * 100 : null;

  const stats = selected?.data ?? lastSearch?.report;
  const statsSourceMoves = selected?.data ? viewedMoves : (lastSearch?.moves ?? []);
  const line = stats ? variationSan(statsSourceMoves, stats.principalVariation) : [];
  const percent = evaluation ? `${(evaluation.evaluation * 100).toFixed(1)}%` : "—";
  const maxContribution = Math.max(
    0.001,
    ...(evaluation?.features.map((f) => Math.abs(f.contribution)) ?? []),
  );

  const tabs: Array<{ id: PanelTab; label: string }> = [
    { id: "moves", label: "Moves" },
    { id: "analysis", label: "Analysis" },
    { id: "engine", label: "Engine" },
  ];

  return (
    <aside className="scoresheet" aria-label="Move history, analysis, and engine telemetry">
      {/* Persistent compact score summary so expected score is always legible */}
      <div className="score-summary">
        <div className="score-summary-main">
          <span className="score-label">White’s expected score</span>
          <div className="score-readout-row">
            <span className="score-value" data-testid="expected-score">{percent}</span>
            {evalDelta !== null && Math.abs(evalDelta) >= 0.05 && (
              <span
                className={`eval-delta ${evalDelta > 0 ? "is-up" : "is-down"}`}
                title="Change from previous recorded ply"
              >
                {evalDelta > 0 ? "+" : ""}
                {evalDelta.toFixed(1)}
              </span>
            )}
          </div>
        </div>
        <span
          className="score-caption"
          title="Training assigns 1 to White wins, 0.5 to draws, and 0 to Black wins. This is an uncalibrated expected game score, not win probability."
        >
          {evaluation ? "Model estimate" : evaluationError ? "Unavailable" : "Evaluating…"}
        </span>
      </div>

      {evaluationError && (
        <div className="inline-error" role="alert">
          <span>{evaluationError}</span>
          <button type="button" className="text-button" onClick={retryEvaluation}>Retry score</button>
        </div>
      )}

      {/* Animated tab strip */}
      <div className="panel-tabs" role="tablist" aria-label="Workspace panels">
        {tabs.map((item) => {
          const isSelected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={isSelected}
              aria-controls={`tabpanel-${item.id}`}
              className={`panel-tab ${isSelected ? "is-active" : ""}`}
              onClick={() => setTab(item.id)}
            >
              <span>{item.label}</span>
              {isSelected && (
                <motion.span
                  layoutId="panel-tab-indicator"
                  className="panel-tab-indicator"
                  aria-hidden="true"
                  transition={
                    reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 460, damping: 36 }
                  }
                />
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {tab === "moves" && (
          <motion.div
            key="moves"
            id="tabpanel-moves"
            role="tabpanel"
            aria-labelledby="tab-moves"
            className="panel-body"
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -3 }}
            transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <MoveHistory moves={movesHistory} ply={ply} view={view} />
            <div className="moves-footer-strip">
              <button
                type="button"
                className="subtle-button"
                onClick={() => {
                  setTab("analysis");
                  setAnalysisOpen(true);
                }}
              >
                <ScanSearch size={14} /> Inspect position
              </button>
              {line.length > 0 && (
                <div className="pv-compact">
                  <span className="section-eyebrow">Best line</span>
                  <code>{line.slice(0, 5).join(" ")}</code>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {tab === "analysis" && (
          <motion.div
            key="analysis"
            id="tabpanel-analysis"
            role="tabpanel"
            aria-labelledby="tab-analysis"
            className="panel-body analysis-tab"
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -3 }}
            transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <EvalChart
              moves={movesHistory}
              evalHistory={evalHistory}
              currentPly={ply}
              onSelectPly={view}
            />

            <div className="analysis-action-row">
              <button
                type="button"
                className="secondary-button"
                disabled={active || thinking || (!!evaluation && evaluation.status !== "playing")}
                onClick={() => {
                  setAnalysisOpen(true);
                  void runAnalysis();
                }}
              >
                <ScanSearch size={14} /> {active ? "Searching…" : "Find best move"}
              </button>
              {selected?.data && (
                <span className="analysis-best">
                  {line[0] ? (
                    <>Best <strong>{line[0]}</strong></>
                  ) : (
                    "Terminal position"
                  )}
                </span>
              )}
            </div>

            {selected?.error && <p className="inline-error" role="alert">{selected.error}</p>}
            {selected?.data && line.length > 0 && (
              <div className="principal-line">
                <span className="section-eyebrow">Principal variation</span>
                <code>{line.join("  ")}</code>
              </div>
            )}

            <p className="score-disclaimer">
              Expected score treats a win as 1, draw as 0.5, and loss as 0 — it is not a calibrated win probability.
            </p>

            {evaluation && (
              <div className={`feature-panel ${analysisOpen ? "is-expanded" : ""}`}>
                <div className="feature-heading">
                  <h3>Feature contributions</h3>
                  <span className="meta">w · x (pre-sigmoid)</span>
                </div>
                <ul>
                  {evaluation.features.map((feature) => (
                    <li
                      key={feature.name}
                      title={`Normalized value ${feature.value.toFixed(4)} × weight ${feature.weight.toFixed(6)}`}
                    >
                      <span className="feature-name">{feature.name}</span>
                      <div className="contribution-track" aria-hidden="true">
                        <div
                          className={feature.contribution < 0 ? "negative" : "positive"}
                          style={{ width: `${(Math.abs(feature.contribution) / maxContribution) * 50}%` }}
                        />
                      </div>
                      <code>{feature.contribution >= 0 ? "+" : ""}{feature.contribution.toFixed(3)}</code>
                    </li>
                  ))}
                </ul>
                <div className="feature-total">
                  <span>Bias <code>{evaluation.bias.toFixed(6)}</code></span>
                  <span>Logit <code>{evaluation.logit.toFixed(4)}</code></span>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {tab === "engine" && (
          <motion.div
            key="engine"
            id="tabpanel-engine"
            role="tabpanel"
            aria-labelledby="tab-engine"
            className="panel-body engine-tab"
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -3 }}
            transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="engine-status-strip">
              <span className="section-eyebrow">
                {thinking
                  ? "Search in progress"
                  : stats
                  ? `Search telemetry · ${difficulty}`
                  : "Awaiting first search"}
              </span>
              {thinking && <span className="meta">No partial counters</span>}
            </div>

            <dl className="metric-list">
              {metricRows.map(({ key, label, tip }) => (
                <div key={key} title={tip} className="metric-row">
                  <dt aria-description={tip}>{label}</dt>
                  <dd>
                    {stats && !thinking
                      ? key === "thinkingTimeMs"
                        ? `${number.format(Math.round(stats[key]))} ms`
                        : number.format(stats[key])
                      : "—"}
                  </dd>
                </div>
              ))}
            </dl>

            {stats && !thinking && line.length > 0 && (
              <div className="principal-line">
                <span className="section-eyebrow">Principal variation</span>
                <code>{line.join("  ")}</code>
              </div>
            )}

            {searchHistory.length >= 2 && (
              <div className="telemetry-sparklines">
                <MiniSparkline
                  label="Nodes per search"
                  values={searchHistory.map((s) => s.report.nodesSearched)}
                  format={(v) => number.format(Math.round(v))}
                />
                <MiniSparkline
                  label="Search speed (NPS)"
                  values={searchHistory.map((s) => s.report.nodesPerSecond)}
                  format={(v) => number.format(Math.round(v))}
                />
              </div>
            )}

            {searchHistory.length === 0 && (
              <p className="engine-empty-note">
                Make a move to inspect Botfish’s measured depth, node count, alpha-beta cutoffs, and transposition cache hits.
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}

function MiniSparkline({
  label,
  values,
  format,
}: {
  label: string;
  values: number[];
  format: (v: number) => string;
}) {
  const width = 280;
  const height = 42;
  const pad = 4;
  const max = Math.max(1, ...values);
  const stepX = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const d = values
    .map((val, i) => {
      const x = pad + i * stepX;
      const y = height - pad - (val / max) * (height - pad * 2);
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="sparkline-card">
      <div className="sparkline-header">
        <span>{label}</span>
        <code>{format(values.at(-1) ?? 0)}</code>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="sparkline-svg" aria-hidden="true">
        <path d={d} className="sparkline-path" />
      </svg>
    </div>
  );
}
