"use client";

import { Chess, type Square } from "chess.js";
import { useMemo, useState } from "react";
import { defaultPieces } from "react-chessboard";
import { extractFeatures, SAMPLE_POSITIONS } from "@/lib/engine-model";

const FILES = "abcdefgh";
const RANKS = [7, 6, 5, 4, 3, 2, 1, 0];

export function ModelFeatures() {
  const [posIndex, setPosIndex] = useState(0); // Starting position default
  const [selectedFeatureIdx, setSelectedFeatureIdx] = useState(10); // Tempo highlights side to move (+10)

  const sample = SAMPLE_POSITIONS[posIndex];
  const breakdown = useMemo(() => extractFeatures(sample.fen), [sample.fen]);
  const grid = useMemo(() => new Chess(sample.fen).board(), [sample.fen]);
  const active = breakdown.features[selectedFeatureIdx];

  return (
    <figure className="edu-figure">
      <div className="figure-toolbar">
        <div className="segmented-control" role="group" aria-label="Sample chess positions">
          {SAMPLE_POSITIONS.map((pos, idx) => (
            <button
              key={pos.id}
              type="button"
              className={idx === posIndex ? "is-active" : undefined}
              onClick={() => setPosIndex(idx)}
            >
              {pos.label}
            </button>
          ))}
        </div>
        <span className="meta phase-readout">
          Phase {breakdown.phase}/24 · m = {breakdown.middleFactor.toFixed(2)}
        </span>
      </div>

      <div className="feature-explorer">
        {/* Mini visual chessboard with highlighted squares for the selected feature */}
        <div className="mini-board-col">
          <div className="mini-board" role="img" aria-label={`Sample position: ${sample.label}, highlighting ${active.name}`}>
            {RANKS.map((rank) =>
              Array.from({ length: 8 }, (_, file) => {
                const sq = `${FILES[file]}${rank + 1}` as Square;
                const isLight = (file + rank) % 2 === 1;
                const piece = grid[7 - rank][file];
                const tone = active.highlights[sq];
                const code = piece ? `${piece.color}${piece.type.toUpperCase()}` : null;
                const Piece = code ? defaultPieces[code] : null;
                return (
                  <div
                    key={sq}
                    className={`mini-sq ${isLight ? "is-light" : "is-dark"} ${tone ? `hl-${tone}` : ""}`}
                    title={sq}
                  >
                    {Piece && (
                      <span className="mini-piece">
                        <Piece />
                      </span>
                    )}
                    {file === 0 && <span className="mini-coord-rank">{rank + 1}</span>}
                    {rank === 0 && <span className="mini-coord-file">{FILES[file]}</span>}
                  </div>
                );
              }),
            )}
          </div>
          <div className="mini-board-legend">
            <span><i className="legend-dot is-pos" /> White advantage</span>
            <span><i className="legend-dot is-neg" /> Black / penalty</span>
            <span><i className="legend-dot is-neu" /> Structural square</span>
          </div>
          <p className="mini-board-caption">{sample.caption}</p>
        </div>

        {/* Selectable list of all 11 features */}
        <div className="feature-list-col">
          <div className="feature-picker" role="listbox" aria-label="Model features">
            {breakdown.features.map((feat) => {
              const isSelected = feat.index === selectedFeatureIdx;
              return (
                <button
                  key={feat.name}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`feature-picker-row ${isSelected ? "is-selected" : ""}`}
                  onClick={() => setSelectedFeatureIdx(feat.index)}
                >
                  <span className="fp-idx">{String(feat.index + 1).padStart(2, "0")}</span>
                  <span className="fp-name">{feat.name}</span>
                  <span className={`fp-val ${feat.raw > 0 ? "is-pos" : feat.raw < 0 ? "is-neg" : ""}`}>
                    {feat.raw >= 0 ? "+" : ""}{Math.round(feat.raw)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Detail inspector for selected feature */}
          <div className="feature-detail-card">
            <div className="fd-head">
              <h4>{active.name}</h4>
              <code className="fd-formula">{active.formula}</code>
            </div>
            <p className="fd-desc">{active.description}</p>
            <dl className="fd-metrics">
              <div>
                <dt>Raw score</dt>
                <dd>{active.raw >= 0 ? "+" : ""}{active.raw.toFixed(1)}</dd>
              </div>
              <div>
                <dt>Normalized (÷400)</dt>
                <dd>{active.normalized >= 0 ? "+" : ""}{active.normalized.toFixed(4)}</dd>
              </div>
              <div>
                <dt>Trained weight</dt>
                <dd>{active.weight.toFixed(5)}</dd>
              </div>
              <div>
                <dt>Contribution</dt>
                <dd>{active.contribution >= 0 ? "+" : ""}{active.contribution.toFixed(4)}</dd>
              </div>
            </dl>
            {active.notes.length > 0 && (
              <ul className="fd-notes">
                {active.notes.slice(0, 4).map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <figcaption className="edu-figcaption">
        <strong>Figure 1.</strong> Live client-side mirror of <code>BoardFeatures.java</code> and the checked-in weights from <code>params.model</code>. Every position is evaluated identically to the Java backend.
      </figcaption>
    </figure>
  );
}
