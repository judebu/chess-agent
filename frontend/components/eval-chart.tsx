"use client";

import type { Move } from "chess.js";
import { useState } from "react";
import type { Evaluation } from "@/types/engine";

type DataPoint = {
  ply: number;
  label: string;
  value: number; // 0..1 expected score for White
};

export function EvalChart({
  moves,
  evalHistory,
  currentPly,
  onSelectPly,
}: {
  moves: Move[];
  evalHistory: Record<number, Evaluation>;
  currentPly: number;
  onSelectPly: (ply: number) => void;
}) {
  const [hovered, setHovered] = useState<DataPoint | null>(null);

  const points: DataPoint[] = [];
  for (let p = 0; p <= moves.length; p++) {
    const entry = evalHistory[p];
    if (!entry) continue;
    const label = p === 0
      ? "Start"
      : `${Math.ceil(p / 2)}.${p % 2 === 1 ? "" : "…"} ${moves[p - 1].san}`;
    points.push({ ply: p, label, value: entry.evaluation });
  }

  if (points.length === 0) {
    return (
      <div className="eval-chart-empty">
        <p>Waiting for recorded evaluations from the engine.</p>
      </div>
    );
  }

  const width = 320;
  const height = 132;
  const pad = { top: 14, right: 12, bottom: 20, left: 32 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const maxPly = Math.max(1, moves.length, points.at(-1)?.ply ?? 1);
  const xFor = (ply: number) => pad.left + (ply / maxPly) * innerW;
  const yFor = (val: number) => pad.top + (1 - Math.max(0, Math.min(1, val))) * innerH;
  const midY = yFor(0.5);

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${xFor(pt.ply).toFixed(1)} ${yFor(pt.value).toFixed(1)}`)
    .join(" ");

  // Separate fill above 50% (olive) and below 50% (red) using clip paths
  const areaPath =
    points.length > 1
      ? `${linePath} L ${xFor(points.at(-1)!.ply).toFixed(1)} ${midY.toFixed(1)} L ${xFor(points[0].ply).toFixed(1)} ${midY.toFixed(1)} Z`
      : "";

  const activePoint =
    hovered ?? points.find((p) => p.ply === currentPly) ?? null;

  return (
    <div className="eval-chart-wrap">
      <div className="eval-chart-header">
        <span className="section-eyebrow">Evaluation history</span>
        {activePoint ? (
          <span className="meta eval-chart-readout">
            {activePoint.label} · <strong>{(activePoint.value * 100).toFixed(1)}%</strong>
          </span>
        ) : (
          <span className="meta">White expected score</span>
        )}
      </div>

      <svg
        className="eval-chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Game evaluation history showing White’s expected score by ply"
        onMouseLeave={() => setHovered(null)}
      >
        <defs>
          <clipPath id="eval-above-mid">
            <rect x={pad.left} y={pad.top} width={innerW} height={midY - pad.top} />
          </clipPath>
          <clipPath id="eval-below-mid">
            <rect x={pad.left} y={midY} width={innerW} height={pad.top + innerH - midY} />
          </clipPath>
        </defs>

        {/* Horizontal reference lines */}
        <line x1={pad.left} y1={pad.top} x2={width - pad.right} y2={pad.top} className="chart-grid" />
        <line x1={pad.left} y1={midY} x2={width - pad.right} y2={midY} className="chart-midline" />
        <line x1={pad.left} y1={pad.top + innerH} x2={width - pad.right} y2={pad.top + innerH} className="chart-grid" />

        {/* Axis labels */}
        <text x={pad.left - 6} y={pad.top + 3} className="chart-axis" textAnchor="end">100</text>
        <text x={pad.left - 6} y={midY + 3} className="chart-axis" textAnchor="end">50</text>
        <text x={pad.left - 6} y={pad.top + innerH + 3} className="chart-axis" textAnchor="end">0</text>

        <text x={pad.left} y={height - 4} className="chart-axis" textAnchor="start">0</text>
        <text x={width - pad.right} y={height - 4} className="chart-axis" textAnchor="end">
          ply {maxPly}
        </text>

        {/* Area shading */}
        {areaPath && (
          <>
            <path d={areaPath} className="eval-area-white" clipPath="url(#eval-above-mid)" />
            <path d={areaPath} className="eval-area-black" clipPath="url(#eval-below-mid)" />
          </>
        )}

        {/* Main line */}
        {points.length > 1 && <path d={linePath} className="eval-line" />}

        {/* Active vertical guide */}
        {activePoint && (
          <line
            x1={xFor(activePoint.ply)}
            y1={pad.top}
            x2={xFor(activePoint.ply)}
            y2={pad.top + innerH}
            className="chart-guide"
          />
        )}

        {/* Interactive points */}
        {points.map((pt) => {
          const isCurrent = pt.ply === currentPly;
          const isHovered = hovered?.ply === pt.ply;
          return (
            <g
              key={pt.ply}
              className="chart-point-group"
              onMouseEnter={() => setHovered(pt)}
              onClick={() => onSelectPly(pt.ply)}
              role="button"
              tabIndex={0}
              aria-label={`Jump to ${pt.label}, White expected score ${(pt.value * 100).toFixed(1)}%`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectPly(pt.ply);
                }
              }}
            >
              <circle cx={xFor(pt.ply)} cy={yFor(pt.value)} r={10} fill="transparent" />
              <circle
                cx={xFor(pt.ply)}
                cy={yFor(pt.value)}
                r={isCurrent || isHovered ? 4 : 2.5}
                className={isCurrent ? "chart-dot is-current" : "chart-dot"}
              />
            </g>
          );
        })}
      </svg>

      {points.length < 2 && (
        <p className="eval-chart-note">Play additional moves to trace evaluation shifts across the game.</p>
      )}
    </div>
  );
}
