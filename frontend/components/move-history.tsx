"use client";

import type { Move } from "chess.js";
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";

export function MoveHistory({
  moves,
  ply,
  view,
}: {
  moves: Move[];
  ply: number;
  view: (ply: number) => void;
}) {
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scroll = list.current;
    if (!scroll) return;
    if (ply === moves.length) {
      scroll.scrollTop = scroll.scrollHeight;
      return;
    }
    const selected = scroll.querySelector<HTMLElement>("[aria-current='step']");
    if (!selected) {
      scroll.scrollTop = 0;
      return;
    }
    const offset = selected.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
    const headingHeight = scroll.querySelector("thead")?.offsetHeight ?? 0;
    if (offset < headingHeight || offset + selected.offsetHeight > scroll.clientHeight) {
      scroll.scrollTop += offset - headingHeight;
    }
  }, [moves.length, ply]);

  const actions = [
    { Icon: ChevronFirst, label: "Starting position", target: 0, disabled: ply === 0 },
    { Icon: ChevronLeft, label: "Previous move", target: ply - 1, disabled: ply === 0 },
    { Icon: ChevronRight, label: "Next move", target: ply + 1, disabled: ply === moves.length },
    { Icon: ChevronLast, label: "Latest move", target: moves.length, disabled: ply === moves.length },
  ];

  return (
    <section className="history-panel" aria-label="Move history">
      <div className="history-meta-bar">
        <span className="section-eyebrow">Notation</span>
        <span className="meta">
          {moves.length} {moves.length === 1 ? "ply" : "plies"}
        </span>
      </div>

      <div ref={list} className="move-list">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span aria-hidden="true">#</span>
                <span className="sr-only">Move number</span>
              </th>
              <th scope="col">
                <span className="move-side">
                  <span className="side-marker" data-side="white" aria-hidden="true" />
                  White
                </span>
              </th>
              <th scope="col">
                <span className="move-side">
                  <span className="side-marker" data-side="black" aria-hidden="true" />
                  Black
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {moves.length === 0 && (
              <tr>
                <td colSpan={3} className="empty-moves">
                  <p className="empty-title">No moves played yet</p>
                  <p className="empty-hint">Move a piece on the board to begin recording the game.</p>
                </td>
              </tr>
            )}
            {Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}.</th>
                {[0, 1].map((side) => {
                  const index = i * 2 + side;
                  const move = moves[index];
                  return (
                    <td key={side}>
                      {move && (
                        <button
                          type="button"
                          aria-current={ply === index + 1 ? "step" : undefined}
                          onClick={() => view(index + 1)}
                          aria-label={`Move ${i + 1}, ${side ? "Black" : "White"}: ${move.san}`}
                        >
                          {move.san}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="history-actions" role="group" aria-label="Move navigation">
        {actions.map(({ Icon, label, target, disabled }) => (
          <button
            type="button"
            className="icon-button"
            title={label}
            aria-label={label}
            disabled={disabled}
            key={label}
            onClick={() => view(target)}
          >
            <Icon size={16} />
          </button>
        ))}
      </div>
    </section>
  );
}
