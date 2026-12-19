"use client";

import { type Chess, type Square } from "chess.js";
import { motion, useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";
import { Chessboard, defaultArrowOptions, defaultPieces, type ChessboardOptions } from "react-chessboard";
import { colorName, pieceNames, promotions, selectMove, sortCaptured, type Promotion } from "@/lib/chess";
import type { PositionStatus } from "@/types/engine";
import { Dialog } from "./dialog";

const files = "abcdefgh";
const ranks = "87654321";

type BoardProps = {
  board: Chess;
  orientation: "white" | "black";
  canPlay: boolean;
  onMove: (uci: string) => boolean;
  evaluation?: number;
  status?: PositionStatus;
  showCoordinates?: boolean;
  showLegalMoves?: boolean;
};

export function GameBoard({
  board,
  orientation,
  canPlay,
  onMove,
  evaluation,
  status,
  showCoordinates = true,
  showLegalMoves = true,
}: BoardProps) {
  const fen = board.fen();
  const reducedMotion = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{ square: Square; fen: string }>();
  const [focused, setFocused] = useState<Square>("e2");
  const [promotion, setPromotion] = useState<{ from: Square; to: Square; fen: string }>();

  const from = selection?.fen === fen && canPlay ? selection.square : undefined;
  const last = board.history({ verbose: true }).at(-1);
  const legal = from ? new Set(board.moves({ square: from, verbose: true }).map((m) => m.to)) : new Set<Square>();
  const activePromotion = promotion?.fen === fen && canPlay ? promotion : undefined;
  const whiteAtBottom = orientation === "white";
  const rankLabels = whiteAtBottom ? [...ranks] : [...ranks].reverse();
  const fileLabels = whiteAtBottom ? [...files] : [...files].reverse();
  const isMate = board.isCheckmate();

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
    allowAutoScroll: false,
    dragActivationDistance: 3,
    canDragPiece: ({ piece }) => piece.pieceType.startsWith(board.turn()),
    allowDrawingArrows: true,
    clearArrowsOnClick: true,
    clearArrowsOnPositionChange: true,
    arrowOptions: {
      ...defaultArrowOptions,
      colors: {
        default: "#315C46",
        shift: "#A32D2D",
        ctrl: "#36506E",
        alt: "#8B6D2E",
        meta: "#36506E",
      },
      opacity: 0.78,
      activeOpacity: 0.9,
    },
    showAnimations: !reducedMotion,
    animationDurationInMs: 165,
    darkSquareStyle: { backgroundColor: "var(--board-dark)" },
    lightSquareStyle: { backgroundColor: "var(--board-light)" },
    dropSquareStyle: {
      boxShadow: "inset 0 0 0 3px rgba(250, 249, 244, 0.78)",
    },
    draggingPieceGhostStyle: { opacity: 0.25 },
    showNotation: false,
    onSquareClick: ({ square }) => choose(square as Square),
    onPieceDrag: ({ square }) => {
      if (square) setSelection({ square: square as Square, fen });
    },
    onPieceDrop: ({ sourceSquare, targetSquare }) =>
      !!targetSquare && move(sourceSquare as Square, targetSquare as Square),
    squareRenderer: ({ square, children }) => {
      const coord = square as Square;
      const piece = board.get(coord);
      const isCheck = !!piece && piece.type === "k" && piece.color === board.turn() && board.isCheck();
      const isLast = last?.from === coord || last?.to === coord;
      const legalHere = legal.has(coord);
      const label = `${coord}${piece ? `, ${colorName(piece.color)} ${pieceNames[piece.type]}` : ", empty"}${legalHere ? ", legal destination" : ""}`;
      return (
        <div
          className={[
            "board-square",
            coord === from ? "selected" : "",
            isLast ? "last-move" : "",
            isCheck ? (isMate ? "in-checkmate" : "in-check") : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {children}
          {showLegalMoves && legalHere && (
            <span className={`legal-target ${piece ? "capture-target" : ""}`} aria-hidden="true" />
          )}
          <button
            type="button"
            className="square-key"
            aria-label={label}
            aria-pressed={coord === from}
            tabIndex={coord === focused ? 0 : -1}
            onFocus={() => setFocused(coord)}
            onClick={(event) => {
              event.stopPropagation();
              choose(coord);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setSelection(undefined);
                return;
              }
              const delta: Record<string, [number, number]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, 1],
                ArrowDown: [0, -1],
              };
              if (!delta[event.key]) return;
              event.preventDefault();
              const [x, y] = delta[event.key];
              const direction = orientation === "white" ? 1 : -1;
              const file = files.indexOf(square[0]) + x * direction;
              const rank = Number(square[1]) + y * direction;
              if (file >= 0 && file < 8 && rank >= 1 && rank <= 8) {
                root.current
                  ?.querySelector<HTMLButtonElement>(`[data-square="${files[file]}${rank}"] button`)
                  ?.focus();
              }
            }}
          />
        </div>
      );
    },
  };

  return (
    <div className={`board-line ${showCoordinates ? "" : "no-coordinates"}`}>
      {showCoordinates && (
        <div aria-hidden="true" className="board-ranks">
          {rankLabels.map((rank) => (
            <span key={rank}>{rank}</span>
          ))}
        </div>
      )}
      <div
        ref={root}
        className="board-frame"
        role="group"
        aria-label={`Chessboard, ${orientation} at the bottom`}
      >
        <Chessboard options={options} />
      </div>
      {showCoordinates && (
        <div aria-hidden="true" className="board-files">
          {fileLabels.map((file) => (
            <span key={file}>{file}</span>
          ))}
        </div>
      )}
      <EvaluationBar
        value={evaluation}
        orientation={orientation}
        board={board}
        status={status}
      />
      {activePromotion && (
        <Dialog title="Promote pawn" subtitle="Choose a replacement piece" close={() => setPromotion(undefined)}>
          <div className="promotion-options">
            {promotions.map((piece) => (
              <button
                key={piece}
                type="button"
                className="promotion-option"
                onClick={() => promote(piece)}
                aria-label={`Promote to ${pieceNames[piece]}`}
              >
                <ChessGlyph code={board.turn() + piece.toUpperCase()} />
                <span>{pieceNames[piece]}</span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}

function EvaluationBar({
  value,
  orientation,
  board,
  status,
}: {
  value?: number;
  orientation: BoardProps["orientation"];
  board: Chess;
  status?: PositionStatus;
}) {
  const reduceMotion = useReducedMotion();
  const reverse = orientation === "black";

  let fillFraction: number | null = value ?? null;
  let readout = value === undefined ? "—" : `${Math.round(value * 100)}`;
  let description =
    value === undefined
      ? "Waiting for engine evaluation"
      : `White’s expected game score ${(value * 100).toFixed(1)}%`;

  if (board.isCheckmate() || status === "checkmate") {
    const whiteWon = board.turn() === "b";
    fillFraction = whiteWon ? 1 : 0;
    readout = whiteWon ? "1–0" : "0–1";
    description = whiteWon ? "Checkmate: White wins" : "Checkmate: Black wins";
  } else if (
    board.isStalemate() ||
    board.isInsufficientMaterial() ||
    board.isDrawByFiftyMoves() ||
    status === "stalemate" ||
    status === "insufficient_material" ||
    status === "threefold_repetition" ||
    status === "fifty_move_rule"
  ) {
    fillFraction = 0.5;
    readout = "½";
    description = "Drawn position";
  }

  return (
    <div
      className={`eval-bar ${reverse ? "eval-flipped" : ""}`}
      role="img"
      aria-label={description}
      title={`${description}. Expected score treats a win as 1, a draw as 0.5, and a loss as 0.`}
    >
      {fillFraction !== null && (
        <motion.div
          className="eval-fill"
          initial={false}
          animate={{ height: `${Math.max(0, Math.min(100, fillFraction * 100))}%` }}
          transition={{ duration: reduceMotion ? 0 : 0.34, ease: [0.22, 1, 0.36, 1] }}
        />
      )}
      <span className="eval-percent" aria-hidden="true">
        {readout}
      </span>
    </div>
  );
}

export function ChessGlyph({ code }: { code: string }) {
  const Piece = defaultPieces[code];
  return Piece ? (
    <span className="chess-glyph" aria-hidden="true">
      <Piece />
    </span>
  ) : null;
}

export function PlayerRow({
  name,
  color,
  isEngine,
  difficulty,
  active,
  thinking,
  captured,
  advantage = 0,
}: {
  name: string;
  color: string;
  isEngine: boolean;
  difficulty?: string;
  active: boolean;
  thinking?: boolean;
  captured: string[];
  advantage?: number;
}) {
  const sorted = sortCaptured(captured);
  return (
    <div
      className={`player ${active ? "player-active" : ""}`}
      data-turn={active ? (isEngine ? "engine" : "human") : undefined}
    >
      <div className={`player-swatch ${color === "White" ? "is-white" : "is-black"}`} aria-hidden="true">
        <ChessGlyph code={color === "White" ? "wK" : "bK"} />
      </div>

      <div className="player-details">
        <div className="player-name-row">
          <span className="player-name">{name}</span>
          {difficulty && <span className="player-tier">{difficulty}</span>}
        </div>
        <div className="player-meta-row">
          <span className="player-color-label">{color}</span>
          {sorted.length > 0 && (
            <div
              className="captures"
              role="img"
              aria-label={`Captured pieces: ${sorted
                .map((code) => pieceNames[code[1].toLowerCase() as keyof typeof pieceNames])
                .join(", ")}`}
            >
              {sorted.map((code, i) => (
                <ChessGlyph key={`${code}-${i}`} code={code} />
              ))}
            </div>
          )}
          {advantage > 0 && (
            <span className="material-adv" aria-label={`Material advantage plus ${advantage}`}>
              +{advantage}
            </span>
          )}
        </div>
      </div>

      {active && (
        <div className={`player-turn-pill ${thinking ? "is-thinking-pill" : ""}`}>
          <span className={`status-dot ${thinking ? "is-thinking" : ""}`} aria-hidden="true" />
          <span>{thinking ? "Thinking…" : "To move"}</span>
        </div>
      )}
    </div>
  );
}
