"use client";

import { type Chess, type Square } from "chess.js";
import { motion, useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";
import { Chessboard, defaultPieces, type ChessboardOptions } from "react-chessboard";
import { colorName, pieceNames, promotions, selectMove, type Promotion } from "@/lib/chess";
import { Dialog } from "./dialog";

const files = "abcdefgh";
const ranks = "87654321";

type BoardProps = {
  board: Chess;
  orientation: "white" | "black";
  canPlay: boolean;
  onMove: (uci: string) => boolean;
  evaluation?: number;
};

export function GameBoard({ board, orientation, canPlay, onMove, evaluation }: BoardProps) {
  const fen = board.fen();
  const reducedMotion = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{ square: Square; fen: string }>();
  const [focused, setFocused] = useState<Square>("e2");
  const [promotion, setPromotion] = useState<{ from: Square; to: Square; fen: string }>();
  const from = selection?.fen === fen && canPlay ? selection.square : undefined;
  const last = board.history({ verbose: true }).at(-1);
  const legal = from ? new Set(board.moves({ square: from, verbose: true }).map((move) => move.to)) : new Set();
  const activePromotion = promotion?.fen === fen && canPlay ? promotion : undefined;
  const whiteAtBottom = orientation === "white";
  const rankLabels = whiteAtBottom ? [...ranks] : [...ranks].reverse();
  const fileLabels = whiteAtBottom ? [...files] : [...files].reverse();

  function move(source: Square, target: Square) {
    if (!canPlay) return false;
    const candidate = selectMove(board, source, target);
    if (!candidate) return false;
    setSelection(undefined);
    if (candidate.kind === "promotion") {
      setPromotion({ from: source, to: target, fen });
      return false;
    }
    return onMove(candidate.uci);
  }

  function choose(square: Square) {
    if (!canPlay) return;
    if (from && legal.has(square)) {
      move(from, square);
    } else {
      setSelection(square !== from && board.get(square)?.color === board.turn() ? { square, fen } : undefined);
    }
  }

  function promote(piece: Promotion) {
    if (!activePromotion) return;
    onMove(activePromotion.from + activePromotion.to + piece);
    setPromotion(undefined);
  }

  const options: ChessboardOptions = {
    id: "game-board",
    position: fen,
    boardOrientation: orientation,
    allowDragging: canPlay && !activePromotion,
    canDragPiece: ({ piece }) => piece.pieceType.startsWith(board.turn()),
    allowDrawingArrows: false,
    showAnimations: !reducedMotion,
    animationDurationInMs: 170,
    darkSquareStyle: { backgroundColor: "var(--board-dark)" },
    lightSquareStyle: { backgroundColor: "var(--board-light)" },
    showNotation: false,
    onSquareClick: ({ square }) => choose(square as Square),
    onPieceDrag: ({ square }) => { if (square) setSelection({ square: square as Square, fen }); },
    onPieceDrop: ({ sourceSquare, targetSquare }) => !!targetSquare && move(sourceSquare as Square, targetSquare as Square),
    squareRenderer: ({ square, children }) => {
      const coord = square as Square;
      const piece = board.get(coord);
      const isCheck = !!piece && piece.type === "k" && piece.color === board.turn() && board.isCheck();
      const isLast = last?.from === coord || last?.to === coord;
      const legalHere = legal.has(coord);
      const label = `${coord}${piece ? `, ${colorName(piece.color)} ${pieceNames[piece.type]}` : ", empty"}${legalHere ? ", legal destination" : ""}`;
      return <div className={`board-square ${coord === from ? "selected" : ""} ${isLast ? "last-move" : ""} ${isCheck ? "in-check" : ""}`}>
        {children}
        {legalHere && <span className={`legal-target ${piece ? "capture-target" : ""}`} />}
        <button type="button" className="square-key" aria-label={label} aria-pressed={coord === from}
          tabIndex={coord === focused ? 0 : -1} onFocus={() => setFocused(coord)}
          onClick={(event) => { event.stopPropagation(); choose(coord); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") { setSelection(undefined); return; }
            const delta: Record<string, [number, number]> = {
              ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
            };
            if (!delta[event.key]) return;
            event.preventDefault();
            const [x, y] = delta[event.key];
            const direction = orientation === "white" ? 1 : -1;
            const file = files.indexOf(square[0]) + x * direction;
            const rank = Number(square[1]) + y * direction;
            if (file >= 0 && file < 8 && rank >= 1 && rank <= 8) {
              root.current?.querySelector<HTMLButtonElement>(`[data-square="${files[file]}${rank}"] button`)?.focus();
            }
          }} />
      </div>;
    },
  };

  return <div className="board-line">
    <div aria-hidden="true" className="board-ranks">{rankLabels.map((rank) => <span key={rank}>{rank}</span>)}</div>
    <div ref={root} className="board-frame" role="group" aria-label={`Chessboard, ${orientation} at the bottom`}>
      <Chessboard options={options} />
    </div>
    <div aria-hidden="true" className="board-files">{fileLabels.map((file) => <span key={file}>{file}</span>)}</div>
    <EvaluationBar value={evaluation} orientation={orientation} />
    {activePromotion && <Dialog title="Promote pawn" close={() => setPromotion(undefined)}>
      <div className="promotion-options">
        {promotions.map((piece) => <button key={piece} type="button" onClick={() => promote(piece)}
          aria-label={`Promote to ${pieceNames[piece]}`}>
          <ChessGlyph code={board.turn() + piece.toUpperCase()} />
          <span>{pieceNames[piece]}</span>
        </button>)}
      </div>
    </Dialog>}
  </div>;
}

function EvaluationBar({ value, orientation }: { value?: number; orientation: BoardProps["orientation"] }) {
  const reduceMotion = useReducedMotion();
  const percentage = value === undefined ? null : Math.round(value * 100);
  const reverse = orientation === "black";
  const description = percentage === null ? "Waiting for engine evaluation" : `White’s projected score ${percentage}%`;
  return <div className={`eval-bar ${reverse ? "eval-flipped" : ""}`} role="img" aria-label={description}
    title={`${description}. The model estimates White’s game score, with draws counted as half a point.`}>
    {percentage !== null && <>
      <motion.div className="eval-fill" initial={false} animate={{ height: `${(value ?? 0) * 100}%` }}
        transition={{ duration: reduceMotion ? 0 : 0.45, ease: "easeOut" }} />
      <span className="eval-percent">{percentage}%</span>
    </>}
  </div>;
}

export function ChessGlyph({ code }: { code: string }) {
  const Piece = defaultPieces[code];
  return Piece ? <span className="chess-glyph" aria-hidden="true"><Piece /></span> : null;
}

export function PlayerRow({ name, color, isEngine, difficulty, active, thinking, captured }: {
  name: string; color: string; isEngine: boolean; difficulty?: string; active: boolean;
  thinking?: boolean; captured: string[];
}) {
  return <div className={`player ${active ? "player-active" : ""}`} data-turn={active ? (isEngine ? "engine" : "human") : undefined}>
    <div className="player-icon"><ChessGlyph code={color === "White" ? "wK" : "bK"} /></div>
    <div className="player-details">
      <div className="player-name">{name}</div>
      <div className="player-description">
        {color}{difficulty && <> <span aria-hidden="true">·</span> {difficulty}</>}
      </div>
    </div>
    {captured.length > 0 && <div className="captures" role="img" aria-label={`Captured pieces: ${captured.map((code) =>
      pieceNames[code[1].toLowerCase() as keyof typeof pieceNames]).join(", ")}`}>
      {captured.map((code, i) => <ChessGlyph key={`${code}-${i}`} code={code} />)}
    </div>}
    {active && <span className="player-turn">
      <span className={`status-dot ${thinking ? "is-thinking" : ""}`} aria-hidden="true" />
      {thinking ? "Thinking" : "To move"}
    </span>}
  </div>;
}
