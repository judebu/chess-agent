"use client";

import { type Color } from "chess.js";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Clipboard,
  Download,
  Flag,
  MoreHorizontal,
  Plus,
  Repeat2,
  RotateCcw,
  Settings2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useGame } from "@/hooks/use-game";
import { colorName, materialBalance, replay } from "@/lib/chess";
import { DIFFICULTY_SPECS } from "@/lib/engine-model";
import type { Preferences } from "@/lib/preferences";
import { type SidePreference } from "@/types/engine";
import { Dialog } from "./dialog";
import { RightPanel } from "./engine-panel";
import { ChessGlyph, GameBoard, PlayerRow } from "./game-board";
import { useTheme } from "./providers";

export function Play() {
  const game = useGame();
  const { theme, setTheme } = useTheme();
  const reduceMotion = useReducedMotion();
  const [dialog, setDialog] = useState<"new" | "resign" | "settings" | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [boardKey, setBoardKey] = useState(0);
  const moreRef = useRef<HTMLDivElement>(null);

  const history = game.live.history({ verbose: true });
  const displayed = game.board.history({ verbose: true });
  const ply = game.viewPly ?? history.length;
  const result = game.gameResult;
  const bottomColor = game.orientation === "white" ? "w" : "b";
  const topColor: Color = bottomColor === "w" ? "b" : "w";
  const balance = materialBalance(game.board); // >0 favors white

  function player(color: Color) {
    const isEngine = color !== game.game.human;
    const otherColor = color === "w" ? "b" : "w";
    const advantage = color === "w" ? Math.max(0, balance) : Math.max(0, -balance);
    return (
      <PlayerRow
        name={isEngine ? "Botfish" : "You"}
        color={colorName(color)}
        isEngine={isEngine}
        active={!result && game.board.turn() === color}
        thinking={isEngine && game.thinking && game.viewPly === null}
        difficulty={isEngine ? game.game.difficulty : undefined}
        advantage={advantage}
        captured={displayed
          .filter((move) => move.color === color && move.captured)
          .map((move) => otherColor + move.captured?.toUpperCase())}
      />
    );
  }

  async function copyFen() {
    setMoreOpen(false);
    try {
      await navigator.clipboard.writeText(game.board.fen());
      setFeedback("FEN copied to clipboard");
    } catch {
      setFeedback("FEN: " + game.board.fen());
    }
  }

  function downloadPgn() {
    setMoreOpen(false);
    const board = replay(game.game.moves);
    board.setHeader("White", game.game.human === "w" ? "You" : "Botfish");
    board.setHeader("Black", game.game.human === "b" ? "You" : "Botfish");
    board.setHeader("Result", result?.pgn ?? "*");
    const file = URL.createObjectURL(new Blob([board.pgn()], { type: "application/x-chess-pgn" }));
    const anchor = document.createElement("a");
    anchor.href = file;
    anchor.download = "botfish.pgn";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(file), 1000);
    setFeedback("PGN downloaded");
  }

  // Close overflow menu on outside click / Escape
  useEffect(() => {
    if (!moreOpen) return;
    function onDown(event: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) {
        setMoreOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMoreOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  // Global keyboard shortcuts: Left/Right navigate history, f flips board
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (dialog) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.classList.contains("square-key"))
      ) {
        return;
      }
      if (event.key === "ArrowLeft" && ply > 0) {
        event.preventDefault();
        game.view(ply - 1);
      } else if (event.key === "ArrowRight" && ply < history.length) {
        event.preventDefault();
        game.view(ply + 1);
      } else if ((event.key === "f" || event.key === "F") && !event.metaKey && !event.ctrlKey && !event.altKey) {
        game.flip();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog, ply, history.length, game]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(""), 4500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const showCoordinates = game.preferences.showCoordinates !== false;
  const showLegalMoves = game.preferences.showLegalMoves !== false;

  return (
    <main className="play-page" id="main" aria-label="Play chess">
      <section className="board-stage" aria-label="Chessboard and controls">
        {/* Contextual banner only when relevant: game result, error, or reviewing past move */}
        {(result || game.error || game.viewPly !== null) && (
          <div
            className={`board-banner ${game.error ? "is-error" : result ? "is-result" : "is-review"}`}
            role={game.error ? "alert" : "status"}
          >
            {game.error ? (
              <>
                <span>{game.error}</span>
                <button type="button" className="text-button" onClick={game.retry}>Retry move</button>
              </>
            ) : result ? (
              <>
                <strong>{result.label}</strong>
                <span className="banner-sep" aria-hidden="true">·</span>
                <span>{result.reason}</span>
                <button type="button" className="text-button banner-action" onClick={() => setDialog("new")}>
                  New game
                </button>
              </>
            ) : (
              <>
                <span>{ply === 0 ? "Viewing the starting position" : `Viewing ply ${ply}`}</span>
                <button type="button" className="text-button banner-action" onClick={() => game.view(history.length)}>
                  Back to live
                </button>
              </>
            )}
          </div>
        )}

        <div className="player-line">{player(topColor)}</div>

        <GameBoard
          key={boardKey}
          board={game.board}
          orientation={game.orientation}
          canPlay={game.canPlay}
          onMove={game.makeMove}
          evaluation={game.evaluation?.evaluation}
          status={game.evaluation?.status}
          showCoordinates={showCoordinates}
          showLegalMoves={showLegalMoves}
        />

        <div className="player-line bottom-player-line">
          {player(bottomColor)}
          {!result && game.thinking && <ThinkingTime />}
        </div>

        {/* Compact horizontal game toolbar beneath the board */}
        <div className="game-toolbar" role="toolbar" aria-label="Game controls">
          <button
            type="button"
            className="primary-button toolbar-new"
            onClick={() => setDialog("new")}
          >
            <Plus size={15} />
            <span>New game</span>
          </button>

          <div className="toolbar-divider" aria-hidden="true" />

          <div className="toolbar-controls" role="group" aria-label="Board controls">
            <button
              type="button"
              className="tool-button"
              title="Undo last turn"
              aria-label="Undo last turn"
              disabled={!game.undoMoves}
              onClick={() => {
                game.undo();
                setBoardKey((key) => key + 1);
              }}
            >
              <RotateCcw size={15} />
              <span className="tool-label">Undo</span>
            </button>

            <button
              type="button"
              className="tool-button"
              onClick={game.flip}
              title="Flip board (F)"
              aria-label="Flip board"
            >
              <Repeat2 size={15} />
              <span className="tool-label">Flip</span>
            </button>

            <button
              type="button"
              className="tool-button"
              title={game.preferences.sound ? "Mute sound" : "Enable sound"}
              aria-label="Sound"
              aria-pressed={game.preferences.sound}
              onClick={game.toggleSound}
            >
              {game.preferences.sound ? <Volume2 size={15} /> : <VolumeX size={15} />}
              <span className="tool-label">Sound</span>
            </button>

            <button
              type="button"
              className="tool-button"
              title="Board & display settings"
              aria-label="Settings"
              onClick={() => setDialog("settings")}
            >
              <Settings2 size={15} />
              <span className="tool-label">Settings</span>
            </button>
          </div>

          <div className="toolbar-end">
            <button
              type="button"
              className="tool-button resign-tool-button"
              disabled={!!result}
              title="Resign game"
              aria-label="Resign"
              onClick={() => setDialog("resign")}
            >
              <Flag size={15} />
              <span className="tool-label">Resign</span>
            </button>

            <div className="toolbar-divider toolbar-end-divider" aria-hidden="true" />

            <div className="more-menu-wrap" ref={moreRef}>
              <button
                type="button"
                className="tool-button"
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                aria-label="More options"
                title="More options"
                onClick={() => setMoreOpen((open) => !open)}
              >
                <MoreHorizontal size={16} />
              </button>

              <AnimatePresence>
                {moreOpen && (
                  <motion.div
                    className="more-popover"
                    role="menu"
                    initial={reduceMotion ? false : { opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: reduceMotion ? 0 : 0.13 }}
                  >
                    <button type="button" role="menuitem" onClick={copyFen}>
                      <Clipboard size={14} /> Copy FEN
                    </button>
                    <button type="button" role="menuitem" onClick={downloadPgn}>
                      <Download size={14} /> Download PGN
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {feedback && (
          <p className="tool-feedback" role="status">
            {feedback}
          </p>
        )}
      </section>

      <RightPanel
        movesHistory={history}
        ply={ply}
        view={game.view}
        viewedMoves={game.viewedMoves}
        evaluation={game.evaluation}
        evaluationError={game.evaluationError}
        evalHistory={game.evalHistory}
        retryEvaluation={game.retryEvaluation}
        lastSearch={game.viewPly === null ? game.game.lastSearch : undefined}
        searchHistory={game.searchHistory}
        difficulty={game.game.difficulty}
        thinking={game.thinking}
      />

      {dialog === "new" && (
        <NewGameDialog
          defaults={game.preferences}
          close={() => setDialog(null)}
          start={(preferences) => {
            game.start(preferences);
            setBoardKey((key) => key + 1);
            setDialog(null);
          }}
        />
      )}

      {dialog === "settings" && (
        <Dialog
          title="Settings"
          subtitle="Saved locally in your browser"
          close={() => setDialog(null)}
        >
          <div className="settings-list">
            <label className="setting-row">
              <span>
                <strong>Appearance</strong>
                <small>Switch between warm paper light and obsidian dark</small>
              </span>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value === "dark" ? "dark" : "light")}
                aria-label="Theme"
              >
                <option value="light">Paper (Light)</option>
                <option value="dark">Obsidian (Dark)</option>
              </select>
            </label>

            <label className="setting-row">
              <span>
                <strong>Board coordinates</strong>
                <small>Show rank and file labels around the board</small>
              </span>
              <input
                type="checkbox"
                checked={showCoordinates}
                onChange={(e) =>
                  game.updatePreferences({ ...game.preferences, showCoordinates: e.target.checked })
                }
              />
            </label>

            <label className="setting-row">
              <span>
                <strong>Legal move indicators</strong>
                <small>Highlight valid destination squares when selecting a piece</small>
              </span>
              <input
                type="checkbox"
                checked={showLegalMoves}
                onChange={(e) =>
                  game.updatePreferences({ ...game.preferences, showLegalMoves: e.target.checked })
                }
              />
            </label>

            <label className="setting-row">
              <span>
                <strong>Move sound effects</strong>
                <small>Play subtle Web Audio clicks for moves and captures</small>
              </span>
              <input
                type="checkbox"
                checked={game.preferences.sound}
                onChange={() => game.toggleSound()}
              />
            </label>
          </div>
          <p className="settings-tip">
            Tip: Right-click and drag on the board to draw annotation arrows. Press <code>F</code> to flip the board, and <code>←</code> / <code>→</code> to step through moves.
          </p>
        </Dialog>
      )}

      {dialog === "resign" && (
        <Dialog title="Resign game?" close={() => setDialog(null)}>
          <p>You’ll concede the current game to Botfish.</p>
          <div className="dialog-actions">
            <button type="button" className="secondary-button" onClick={() => setDialog(null)}>
              Keep playing
            </button>
            <button
              type="button"
              className="danger-button"
              onClick={() => {
                game.resign();
                setDialog(null);
              }}
            >
              Resign game
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

function ThinkingTime() {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => setElapsed(performance.now() - start), 100);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <span className="meta thinking-time">
      {(elapsed / 1000).toFixed(1)}s
      {elapsed > 5500 && <span className="cold-start"> · Waking engine</span>}
    </span>
  );
}

function NewGameDialog({
  defaults,
  start,
  close,
}: {
  defaults: Preferences;
  start: (preferences: Preferences) => void;
  close: () => void;
}) {
  const [side, setSide] = useState(defaults.side);
  const [difficulty, setDifficulty] = useState(defaults.difficulty);
  const sides: SidePreference[] = ["white", "black", "random"];

  return (
    <Dialog
      title="New game"
      subtitle="Configure side and search budget"
      close={close}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          start({ ...defaults, side, difficulty });
        }}
      >
        <fieldset>
          <legend>Play as</legend>
          <div className="side-options">
            {sides.map((choice) => (
              <label key={choice}>
                <input
                  type="radio"
                  name="side"
                  value={choice}
                  checked={side === choice}
                  onChange={() => setSide(choice)}
                />
                {choice === "random" ? (
                  <Repeat2 size={20} />
                ) : (
                  <ChessGlyph code={choice === "white" ? "wK" : "bK"} />
                )}
                <span>{choice}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Difficulty (search budget)</legend>
          <div className="difficulty-cards">
            {DIFFICULTY_SPECS.map((spec) => (
              <label key={spec.id} className="difficulty-card">
                <input
                  type="radio"
                  name="difficulty"
                  value={spec.id}
                  checked={difficulty === spec.id}
                  onChange={() => setDifficulty(spec.id)}
                />
                <span className="difficulty-card-title">{spec.label}</span>
                <span className="difficulty-card-meta">
                  {spec.timeCapMs >= 1000 ? `${spec.timeCapMs / 1000}s` : `${spec.timeCapMs} ms`} · d{spec.depthCap}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="dialog-actions">
          <button type="button" className="secondary-button" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary-button">
            Start game
          </button>
        </div>
      </form>
    </Dialog>
  );
}
