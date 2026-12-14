"use client";

import { Activity, ArrowUpRight, ScanSearch } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { variationSan } from "@/lib/chess";
import { search } from "@/lib/engine";
import type { Difficulty, Evaluation, SearchReport } from "@/types/engine";

const number = new Intl.NumberFormat("en-US");
const metricRows = [
  { label: "Search depth", key: "searchDepth", tip: "Deepest complete search, measured in half-moves." },
  { label: "Nodes searched", key: "nodesSearched", tip: "Visited tree nodes, including repeated positions and partial iterations." },
  { label: "Positions evaluated", key: "positionsEvaluated", tip: "Leaf positions scored by the trained model after cache misses." },
  { label: "Thinking time", key: "thinkingTimeMs", tip: "Elapsed time spent inside the Java search." },
  { label: "Nodes / second", key: "nodesPerSecond", tip: "Visited nodes divided by search time." },
  { label: "Alpha-beta cutoffs", key: "alphaBetaCutoffs", tip: "Branches pruned when they could no longer improve a choice." },
  { label: "Cache hits", key: "transpositionHits", tip: "Successful lookups of a cached leaf score or ordering move." },
] as const;

export function EnginePanel({ evaluation, evaluationError, retryEvaluation, lastSearch, thinking, moves, difficulty }: {
  evaluation?: Evaluation;
  evaluationError?: string;
  retryEvaluation: () => void;
  lastSearch?: { moves: string[]; report: SearchReport };
  thinking: boolean;
  moves: string[];
  difficulty: Difficulty;
}) {
  const [analysis, setAnalysis] = useState(false);
  const [report, setReport] = useState<{ moves: string[]; data?: SearchReport; error?: string }>();
  const [request, setRequest] = useState<string[]>();
  const job = useRef<AbortController | null>(null);
  const selected = report?.moves === moves ? report : undefined;
  const active = request === moves && !selected;

  useEffect(() => () => job.current?.abort(), [moves]);
  const run = async () => {
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    setReport(undefined);
    setRequest(moves);
    try {
      const data = await search(moves, difficulty, controller.signal);
      if (!controller.signal.aborted) setReport({ moves, data });
    } catch (reason) {
      if (!controller.signal.aborted) setReport({ moves, error: reason instanceof Error ? reason.message : "Analysis unavailable." });
    }
  };

  const stats = analysis ? selected?.data : lastSearch?.report;
  const line = stats && variationSan(analysis ? moves : (lastSearch?.moves ?? []), stats.principalVariation);
  const percent = evaluation && `${(evaluation.evaluation * 100).toFixed(1)}%`;
  const maximum = Math.max(0.001, ...(evaluation?.features.map((feature) => Math.abs(feature.contribution)) ?? []));

  return <section className="panel engine-panel" aria-labelledby="engine-title">
    <div className="panel-heading">
      <h2 id="engine-title"><Activity size={16} /> Engine</h2>
      <button type="button" className="subtle-button" aria-pressed={analysis} onClick={() => {
        if (analysis) {
          job.current?.abort();
          setRequest(undefined);
        }
        setAnalysis(!analysis);
      }}><ScanSearch size={14} /> Analysis</button>
    </div>
    <div className="score">
      <div><div className="score-label">White expected score</div>
        <div className="score-value" data-testid="expected-score">{percent ?? "—"}</div></div>
      <div className="score-caption" title="For the training target, a white win is 1, a draw is 0.5, and a loss is 0.">
        <ArrowUpRight size={13} /> {evaluation ? "Model estimate" : evaluationError ? "Score unavailable" : "Waiting for score"}
      </div>
    </div>
    {evaluationError && <div className="inline-error"><span>{evaluationError}</span>
      <button type="button" className="text-button" onClick={retryEvaluation}>Retry score</button></div>}
    {analysis ? <div className="analysis-tools">
      <button type="button" className="secondary-button" disabled={active || thinking || (!!evaluation && evaluation.status !== "playing")}
        onClick={run}><ScanSearch size={15} /> {active ? "Analyzing…" : "Find best move"}</button>
      {selected?.error && <p className="inline-error" role="alert">{selected.error}</p>}
      {selected?.data && <p className="analysis-best">{line?.[0] ? <>Best move <strong>{line[0]}</strong></> : "Terminal position"}</p>}
    </div> : <div className="stats-caption">Last engine search</div>}
    <dl className="metric-grid">
      {metricRows.map(({ key, label, tip }) => <div key={key} title={tip}>
        <dt aria-description={tip}>{label}</dt>
        <dd>{stats ? key === "thinkingTimeMs" ? `${number.format(Math.round(stats[key]))} ms` : number.format(stats[key]) : "—"}</dd>
      </div>)}
    </dl>
    {line && line.length > 0 && <div className="principal-line"><span>Principal variation</span><code>{line.join("  ")}</code></div>}
    {analysis && evaluation && <div className="feature-panel">
      <h3>Feature contributions</h3>
      <p>Value × weight, measured before the sigmoid. Negative terms favor Black.</p>
      <ul>
        {evaluation.features.map((feature) => <li key={feature.name}
          title={`Feature ${feature.value.toFixed(4)} × weight ${feature.weight.toFixed(6)}`}>
          <span>{feature.name}</span>
          <div className="contribution-track" aria-hidden="true">
            <div className={feature.contribution < 0 ? "negative" : "positive"}
              style={{ width: `${Math.abs(feature.contribution) / maximum * 50}%` }} />
          </div>
          <code>{feature.contribution.toFixed(3)}</code>
        </li>)}
      </ul>
      <div className="feature-total"><span>Bias <code>{evaluation.bias.toFixed(6)}</code></span>
        <span>Weighted sum <code>{evaluation.logit.toFixed(4)}</code></span></div>
    </div>}
  </section>;
}
