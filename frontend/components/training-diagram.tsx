"use client";

import { useState } from "react";

/**
 * Exact exploration decay formula from `CurriculumTrainer.java`:
 *   epsilon(cycle) = max(0.02, 0.10 / (1 + cycle))
 */
function epsilonAt(cycle: number): number {
  return Math.max(0.02, 0.10 / (1 + cycle));
}

export function TrainingDiagram() {
  const [cycle, setCycle] = useState(3);
  const eps = epsilonAt(cycle);
  const isBaselineActive = cycle >= 3;

  const width = 420;
  const height = 160;
  const pad = { top: 16, right: 16, bottom: 28, left: 40 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const maxCycle = 10;

  const xFor = (c: number) => pad.left + (c / maxCycle) * innerW;
  const yFor = (e: number) => pad.top + (1 - e / 0.12) * innerH;

  const path = Array.from({ length: maxCycle + 1 }, (_, c) =>
    `${c === 0 ? "M" : "L"} ${xFor(c).toFixed(1)} ${yFor(epsilonAt(c)).toFixed(1)}`,
  ).join(" ");

  return (
    <figure className="edu-figure">
      <div className="training-grid">
        <div className="training-visual">
          <div className="training-head">
            <span className="section-eyebrow">Exploration schedule (ε-greedy)</span>
            <span className="meta">Cycle {cycle} · ε = {(eps * 100).toFixed(1)}%</span>
          </div>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="training-svg"
            role="img"
            aria-label="Epsilon-greedy exploration rate decay across training cycles"
          >
            {/* Reference lines */}
            {[0.02, 0.06, 0.10].map((v) => (
              <g key={v}>
                <line x1={pad.left} y1={yFor(v)} x2={width - pad.right} y2={yFor(v)} className={v === 0.02 ? "chart-midline" : "chart-grid"} />
                <text x={pad.left - 6} y={yFor(v) + 3} className="chart-axis" textAnchor="end">
                  {Math.round(v * 100)}%
                </text>
              </g>
            ))}
            {[0, 2, 4, 6, 8, 10].map((c) => (
              <text key={c} x={xFor(c)} y={height - 8} className="chart-axis" textAnchor="middle">
                {c}
              </text>
            ))}
            {/* Curriculum threshold line at cycle 3 */}
            <line x1={xFor(3)} y1={pad.top} x2={xFor(3)} y2={pad.top + innerH} className="curriculum-threshold" />
            <text x={xFor(3) + 5} y={pad.top + 10} className="chart-axis-note">
              baseline added
            </text>

            <path d={path} className="sigmoid-curve" />
            <circle cx={xFor(cycle)} cy={yFor(eps)} r={5} className="sigmoid-dot" />
          </svg>

          <div className="lab-slider">
            <div className="lab-slider-label">
              <label htmlFor="cycle-slider">Inspect training cycle</label>
              <code>cycle = {cycle}</code>
            </div>
            <input
              id="cycle-slider"
              type="range"
              min={0}
              max={10}
              step={1}
              value={cycle}
              onChange={(e) => setCycle(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="training-details">
          <div className="curriculum-phase-card">
            <span className="section-eyebrow">Active opponent pool</span>
            <p>
              {isBaselineActive
                ? "Self-play (current vs previous snapshot) plus random agent and an untrained minimax search baseline."
                : "Self-play (current vs previous snapshot) plus a random legal-move opponent (cycles 0–2)."}
            </p>
          </div>
          <ol className="training-steps-list">
            <li><strong>Parallel playouts</strong> — workers alternate colors across self-play and opponent games.</li>
            <li><strong>Replay buffer</strong> — stores labeled positions (1 = White win, 0.5 = draw, 0 = Black win).</li>
            <li><strong>Gradient update</strong> — mini-batch SGD on binary cross-entropy loss.</li>
            <li><strong>Checkpointing</strong> — writes weights and bias in matrix format for <code>params.model</code>.</li>
          </ol>
        </div>
      </div>
      <figcaption className="edu-figcaption">
        <strong>Figure 6.</strong> Exact exploration decay formula <code>ε = max(0.02, 0.10 / (1 + cycle))</code> from <code>CurriculumTrainer.java</code>. Historical training win-rate logs are not included in this repository, so no synthetic performance curve is plotted.
      </figcaption>
    </figure>
  );
}
