"use client";

import { Clipboard, Download, Flag, Plus, RotateCcw, Repeat2, Volume2, VolumeX } from "lucide-react";
import { type Color } from "chess.js";
import { useEffect, useState } from "react";
import { useGame } from "@/hooks/use-game";
import { colorName, replay } from "@/lib/chess";
import type { Preferences } from "@/lib/preferences";
import { difficulties, type SidePreference } from "@/types/engine";
import { Dialog } from "./dialog";
import { EnginePanel } from "./engine-panel";
import { ChessGlyph, GameBoard, PlayerRow } from "./game-board";
import { MoveHistory } from "./move-history";

export function Play() {
  const game = useGame();
  const [dialog, setDialog] = useState<"new" | "resign" | null>(null);
  const [feedback, setFeedback] = useState("");
  const [boardKey, setBoardKey] = useState(0);
  const history = game.live.history({ verbose: true });
  const displayed = game.board.history({ verbose: true });
  const ply = game.viewPly ?? history.length;
  const result = game.gameResult;
  const bottomColor = game.orientation === "white" ? "w" : "b";

  function player(color: Color) {
    const isEngine = color !== game.game.human;
    const otherColor = color === "w" ? "b" : "w";
    return <PlayerRow name={isEngine ? "Botfish" : "You"} color={colorName(color)} isEngine={isEngine}
      active={!result && game.board.turn() === color} thinking={isEngine && game.thinking && game.viewPly === null}
      difficulty={isEngine ? game.game.difficulty : undefined}
      captured={displayed.filter((move) => move.color === color && move.captured)
        .map((move) => otherColor + move.captured?.toUpperCase())} />;
  }

  async function copyFen() {
    try {
      await navigator.clipboard.writeText(game.board.fen());
      setFeedback("FEN copied");
    } catch {
      setFeedback("Clipboard unavailable. FEN: " + game.board.fen());
    }
  }

  function downloadPgn() {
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
  }

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(""), 6000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  return <main className="play-page" id="main" aria-labelledby="play-title">
    <h1 id="play-title" className="workspace-title">Play chess</h1>
    <section className="board-stage" aria-label="Game board">
      <div className={`game-status ${game.error ? "has-error" : ""}`}
        data-turn={result || game.error ? undefined : game.live.turn() === game.game.human ? "human" : "engine"}>
        <span className={`status-dot ${game.thinking ? "is-thinking" : ""}`} aria-hidden="true" />
        <div className="status-label" role="status">{result ? result.label : game.error ? "Engine unavailable" :
          game.thinking ? "Botfish is thinking" : game.live.isCheck() ? "Your turn · Check" : "Your turn"}</div>
        {result && <span className="meta">{result.reason}</span>}
        {!result && game.thinking && <ThinkingTime />}
      </div>
      {game.error && <div className="game-message" role="alert">
        <p>{game.error}</p><button type="button" className="text-button" onClick={game.retry}>Retry move</button></div>}
      {game.viewPly !== null && <div className="game-message">
        <p>{ply === 0 ? "Viewing the starting position" : `Viewing ply ${ply}`}</p>
        <button type="button" className="text-button" onClick={() => game.view(history.length)}>Back to live</button></div>}
      <div className="player-line">{player(bottomColor === "w" ? "b" : "w")}</div>
      <GameBoard key={boardKey} board={game.board} orientation={game.orientation} canPlay={game.canPlay}
        onMove={game.makeMove} evaluation={game.evaluation?.evaluation} />
      <div className="player-line">{player(bottomColor)}</div>
    </section>
    <section className="command-rail" aria-label="Game commands">
      <button type="button" className="primary-button new-game" onClick={() => setDialog("new")}><Plus size={17} /> New game</button>
      <div className="board-toolbar" role="group" aria-label="Board controls">
        <button type="button" className="tool-button" title="Undo last turn" aria-label="Undo last turn" disabled={!game.undoMoves} onClick={() => {
          game.undo();
          setBoardKey((key) => key + 1);
        }}><RotateCcw size={15} /> <span>Undo</span></button>
        <button type="button" className="tool-button" onClick={game.flip} title="Flip board" aria-label="Flip board"><Repeat2 size={16} /> <span>Flip</span></button>
        <button type="button" className="tool-button" title={game.preferences.sound ? "Mute sound" : "Enable sound"}
          aria-label="Sound" aria-pressed={game.preferences.sound} onClick={game.toggleSound}>
          {game.preferences.sound ? <Volume2 size={16} /> : <VolumeX size={16} />} <span>Sound</span></button>
      </div>
      <div className="board-toolbar file-toolbar" role="group" aria-label="Game files">
        <button type="button" className="tool-button" aria-label="Copy FEN" title="Copy displayed position as FEN"
          onClick={copyFen}><Clipboard size={15} /> <span>Copy FEN</span></button>
        <button type="button" className="tool-button" aria-label="Download PGN" title="Download live game as PGN"
          onClick={downloadPgn}><Download size={15} /> <span>Download PGN</span></button>
      </div>
      <button type="button" className="tool-button resign-button" disabled={!!result} onClick={() => setDialog("resign")}
        title="Resign" aria-label="Resign"><Flag size={15} /> <span>Resign</span></button>
      {feedback && <p className="tool-feedback" role="status">{feedback}</p>}
    </section>
    <aside className="scoresheet" aria-label="Move history and engine analysis">
      <MoveHistory moves={history} ply={ply} view={game.view} />
      <EnginePanel moves={game.viewedMoves} evaluation={game.evaluation} evaluationError={game.evaluationError}
        retryEvaluation={game.retryEvaluation} lastSearch={game.viewPly === null ? game.game.lastSearch : undefined}
        difficulty={game.game.difficulty} thinking={game.thinking} />
    </aside>
    {dialog === "new" && <NewGame defaults={game.preferences} close={() => setDialog(null)} start={(preferences) => {
      game.start(preferences);
      setBoardKey((key) => key + 1);
      setDialog(null);
    }} />}
    {dialog === "resign" && <Dialog title="Resign game?" close={() => setDialog(null)}>
      <p>You’ll concede the game to Botfish.</p>
      <div className="dialog-actions">
        <button type="button" className="secondary-button" onClick={() => setDialog(null)}>Keep playing</button>
        <button type="button" className="danger-button" onClick={() => { game.resign(); setDialog(null); }}>Resign game</button>
      </div>
    </Dialog>}
  </main>;
}

function ThinkingTime() {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => setElapsed(performance.now() - start), 100);
    return () => window.clearInterval(timer);
  }, []);
  return <span className="meta thinking-time">{(elapsed / 1000).toFixed(1)} s
    {elapsed > 5500 && <span className="cold-start"> · Engine may be waking up</span>}</span>;
}

function NewGame({ defaults, start, close }: {
  defaults: Preferences; start: (preferences: Preferences) => void; close: () => void;
}) {
  const [side, setSide] = useState(defaults.side);
  const [difficulty, setDifficulty] = useState(defaults.difficulty);
  const sides: SidePreference[] = ["white", "black", "random"];
  return <Dialog title="New game" close={close}>
    <form onSubmit={(event) => { event.preventDefault(); start({ ...defaults, side, difficulty }); }}>
      <fieldset>
        <legend>Play as</legend>
        <div className="side-options">
          {sides.map((choice) => <label key={choice}>
            <input type="radio" name="side" value={choice} checked={side === choice} onChange={() => setSide(choice)} />
            {choice === "random" ? <Repeat2 size={20} /> : <ChessGlyph code={choice === "white" ? "wK" : "bK"} />}
            <span>{choice}</span>
          </label>)}
        </div>
      </fieldset>
      <fieldset>
        <legend>Difficulty</legend>
        <div className="difficulty-options">
          {difficulties.map((choice) => <label key={choice}>
            <input type="radio" name="difficulty" value={choice} checked={difficulty === choice} onChange={() => setDifficulty(choice)} />
            <span>{choice}</span>
          </label>)}
        </div>
      </fieldset>
      <div className="dialog-actions">
        <button type="button" className="secondary-button" onClick={close}>Cancel</button>
        <button type="submit" className="primary-button">Start game</button>
      </div>
    </form>
  </Dialog>;
}
