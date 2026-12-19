"use client";

import { useMemo, useState } from "react";
import { MODEL_BIAS, MODEL_WEIGHTS, sigmoid } from "@/lib/engine-model";

type SliderDef = {
  id: string;
  label: string;
  weightIndex: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  defaultRaw: number;
};

const SLIDERS: SliderDef[] = [
  { id: "pawns", label: "Pawn difference", weightIndex: 0, min: -400, max: 400, step: 100, unit: "cp", defaultRaw: 100 },
  { id: "minors", label: "Bishop / Knight diff.", weightIndex: 2, min: -670, max: 670, step: 335, unit: "cp", defaultRaw: 0 },
  { id: "placement", label: "Piece placement", weightIndex: 5, min: -160, max: 160, step: 10, unit: "cp", defaultRaw: 40 },
  { id: "structure", label: "Pawn structure", weightIndex: 6, min: -120, max: 160, step: 10, unit: "cp", defaultRaw: 20 },
  { id: "king", label: "King safety / activity", weightIndex: 8, min: -120, max: 120, step: 10, unit: "cp", defaultRaw: 15 },
  { id: "tempo", label: "Side to move (tempo)", weightIndex: 10, min: -10, max: 10, step: 20, unit: "cp", defaultRaw: 10 },
];

export function SigmoidLab() {
  const [rawValues, setRawValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(SLIDERS.map((s) => [s.id, s.defaultRaw])),
  );

  const calculation = useMemo(() => {
    const terms = SLIDERS.map((s) => {
      const raw = rawValues[s.id] ?? 0;
      const normalized = raw / 400;
      const weight = MODEL_WEIGHTS[s.weightIndex];
      const contribution = normalized * weight;
      return { ...s, raw, normalized, weight, contribution };
    });
    const logit = MODEL_BIAS + terms.reduce((sum, t) => sum + t.contribution, 0);
    const score = sigmoid(logit);
    return { terms, logit, score };
  }, [rawValues]);

  // Sigmoid SVG coordinates
  const width = 420;
  const height = 224;
  const pad = { top: 20, right: 20, bottom: 44, left: 42 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const zMin = -4;
  const zMax = 4;

  const xFor = (z: number) => pad.left + ((Math.max(zMin, Math.min(zMax, z)) - zMin) / (zMax - zMin)) * innerW;
  const yFor = (p: number) => pad.top + (1 - p) * innerH;

  const curvePath = (() => {
    const steps = 80;
    const parts: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const z = zMin + (i / steps) * (zMax - zMin);
      parts.push(`${i === 0 ? "M" : "L"} ${xFor(z).toFixed(1)} ${yFor(sigmoid(z)).toFixed(1)}`);
    }
    return parts.join(" ");
  })();

  const clampedZ = Math.max(zMin, Math.min(zMax, calculation.logit));
  const dotX = xFor(clampedZ);
  const dotY = yFor(calculation.score);
  const maxAbs = Math.max(0.1, ...calculation.terms.map((t) => Math.abs(t.contribution)));

  return (
    <figure className="edu-figure">
      <div className="sigmoid-lab-grid">
        {/* Left: controls */}
        <div className="sigmoid-controls">
          <div className="sigmoid-controls-head">
            <span className="section-eyebrow">Interactive inputs (illustrative)</span>
            <button
              type="button"
              className="text-button"
              onClick={() => setRawValues(Object.fromEntries(SLIDERS.map((s) => [s.id, 0])))}
            >
              Reset to equal
            </button>
          </div>
          {SLIDERS.map((s) => {
            const val = rawValues[s.id] ?? 0;
            return (
              <div key={s.id} className="lab-slider">
                <div className="lab-slider-label">
                  <label htmlFor={`slider-${s.id}`}>{s.label}</label>
                  <code>{val >= 0 ? "+" : ""}{val} {s.unit}</code>
                </div>
                <input
                  id={`slider-${s.id}`}
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={val}
                  onChange={(e) =>
                    setRawValues((prev) => ({ ...prev, [s.id]: Number(e.target.value) }))
                  }
                />
              </div>
            );
          })}

          <div className="lab-formula-box">
            <code>
              z = {MODEL_BIAS.toFixed(4)} + Σ(w<sub>i</sub>·x<sub>i</sub>) ={" "}
              <strong>{calculation.logit >= 0 ? "+" : ""}{calculation.logit.toFixed(3)}</strong>
            </code>
            <code>
              σ(z) = 1 / (1 + e<sup>−z</sup>) ={" "}
              <strong className="score-accent">{(calculation.score * 100).toFixed(1)}%</strong>
            </code>
          </div>
        </div>

        {/* Right: sigmoid curve + contributions */}
        <div className="sigmoid-visual">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="sigmoid-svg"
            role="img"
            aria-label={`Sigmoid curve mapping logit ${calculation.logit.toFixed(2)} to expected score ${(calculation.score * 100).toFixed(1)}%`}
          >
            {/* Grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((p) => (
              <g key={p}>
                <line
                  x1={pad.left}
                  y1={yFor(p)}
                  x2={width - pad.right}
                  y2={yFor(p)}
                  className={p === 0.5 ? "chart-midline" : "chart-grid"}
                />
                <text x={pad.left - 8} y={yFor(p) + 3.5} className="chart-axis" textAnchor="end">
                  {p.toFixed(2)}
                </text>
              </g>
            ))}

            {/* Vertical z = 0 line */}
            <line x1={xFor(0)} y1={pad.top} x2={xFor(0)} y2={pad.top + innerH} className="chart-grid" />
            {[-4, -2, 0, 2, 4].map((z) => (
              <text key={z} x={xFor(z)} y={height - 20} className="chart-axis" textAnchor="middle">
                {z > 0 ? `+${z}` : z}
              </text>
            ))}

            {/* Axis captions */}
            <text x={pad.left + innerW / 2} y={height - 4} className="chart-axis-title" textAnchor="middle">
              weighted sum (logit z)
            </text>

            {/* Curve */}
            <path d={curvePath} className="sigmoid-curve" />

            {/* Drop lines from current point */}
            <line x1={dotX} y1={dotY} x2={dotX} y2={pad.top + innerH} className="chart-guide-accent" />
            <line x1={pad.left} y1={dotY} x2={dotX} y2={dotY} className="chart-guide-accent" />

            {/* Active marker */}
            <circle cx={dotX} cy={dotY} r={5.5} className="sigmoid-dot" />
            <text
              x={clampedZ > -0.5 ? dotX - 11 : dotX + 11}
              y={dotY < pad.top + 22 ? dotY + 18 : dotY - 11}
              textAnchor={clampedZ > -0.5 ? "end" : "start"}
              className="sigmoid-callout"
            >
              {(calculation.score * 100).toFixed(1)}%
            </text>
          </svg>

          <div className="lab-contrib-list">
            {calculation.terms.map((t) => (
              <div key={t.id} className="lab-contrib-row">
                <span className="lc-name">{t.label}</span>
                <div className="contribution-track" aria-hidden="true">
                  <div
                    className={t.contribution < 0 ? "negative" : "positive"}
                    style={{ width: `${(Math.abs(t.contribution) / maxAbs) * 50}%` }}
                  />
                </div>
                <code>{t.contribution >= 0 ? "+" : ""}{t.contribution.toFixed(3)}</code>
              </div>
            ))}
          </div>
        </div>
      </div>

      <figcaption className="edu-figcaption">
        <strong>Figure 2.</strong> Illustrative weighted-sum calculator using the actual trained weights from <code>params.model</code> (all near 1.000) and bias <code>{MODEL_BIAS.toExponential(3)}</code>. Notice how scaling by 400 keeps typical pawn advantages in the linear middle of the sigmoid.
      </figcaption>
    </figure>
  );
}
