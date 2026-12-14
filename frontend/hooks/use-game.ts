"use client";

import { type Color } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { previousHumanTurn, replay, result } from "@/lib/chess";
import { evaluate, search } from "@/lib/engine";
import { defaults, readPreferences, savePreferences, type Preferences } from "@/lib/preferences";
import type { Evaluation, SearchReport } from "@/types/engine";

type Session = {
  moves: string[];
  human: Color;
  difficulty: Preferences["difficulty"];
  resigned: boolean;
  lastSearch?: { moves: string[]; report: SearchReport };
};

function newSession(preferences: Preferences): Session {
  const human = preferences.side === "random" ? (Math.random() < 0.5 ? "w" : "b")
    : preferences.side === "white" ? "w" : "b";
  return { moves: [], human, difficulty: preferences.difficulty, resigned: false };
}

export function useGame() {
  const [preferences, setPreferences] = useState(defaults);
  const [game, setGame] = useState(() => newSession(defaults));
  const [flipped, setFlipped] = useState(false);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [engineFailure, setEngineFailure] = useState<{ game: Session; message: string }>();
  const [positionEval, setPositionEval] = useState<{ moves: string[]; value?: Evaluation; error?: string }>();
  const [evalRetry, setEvalRetry] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const sound = useRef(false);
  const live = useMemo(() => replay(game.moves), [game.moves]);
  const viewedMoves = useMemo(() => viewPly === null ? game.moves : game.moves.slice(0, viewPly), [game.moves, viewPly]);
  const board = useMemo(() => viewPly === null ? live : replay(viewedMoves), [live, viewPly, viewedMoves]);
  const gameResult = useMemo(() => result(live, game.resigned, game.human), [live, game.resigned, game.human]);
  const aiTurn = !gameResult && live.turn() !== game.human;
  const error = engineFailure?.game === game ? engineFailure.message : undefined;
  const evaluation = positionEval?.moves === viewedMoves ? positionEval.value : undefined;
  const evaluationError = positionEval?.moves === viewedMoves ? positionEval.error : undefined;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = readPreferences();
      sound.current = stored.sound;
      setPreferences(stored);
      setGame((current) => current.moves.length === 0 && !current.resigned
        && current.human === "w" && current.difficulty === defaults.difficulty ? newSession(stored) : current);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!aiTurn) return;
    const controller = new AbortController();
    pending.current = controller;
    search(game.moves, game.difficulty, controller.signal).then((report) => {
      if (controller.signal.aborted) return;
      if (!report.move) throw new Error("The engine found no legal move in this position.");
      const moves = [...game.moves, report.move];
      replay(moves);
      setGame((current) => current === game ? { ...current, moves, lastSearch: { moves: game.moves, report } } : current);
      clickSound(audio.current, sound.current);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) {
        setEngineFailure({ game, message: reason instanceof Error ? reason.message : "Engine request failed." });
      }
    });
    return () => controller.abort();
  }, [aiTurn, game, retryCount]);

  useEffect(() => {
    const controller = new AbortController();
    evaluate(viewedMoves, controller.signal).then((value) => {
      if (!controller.signal.aborted) setPositionEval({ moves: viewedMoves, value });
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setPositionEval({ moves: viewedMoves,
        error: reason instanceof Error ? reason.message : "Evaluation unavailable." });
    });
    return () => controller.abort();
  }, [viewedMoves, evalRetry]);

  function updatePreferences(next: Preferences) {
    sound.current = next.sound;
    setPreferences(next);
    savePreferences(next);
  }

  function start(next: Preferences) {
    pending.current?.abort();
    updatePreferences(next);
    setGame(newSession(next));
    setFlipped(false);
    setViewPly(null);
  }

  const undoMoves = previousHumanTurn(game.moves, game.human);

  function undo() {
    if (!undoMoves) return;
    pending.current?.abort();
    setGame({ ...game, moves: undoMoves, resigned: false, lastSearch: undefined });
    setViewPly(null);
  }

  function resign() {
    pending.current?.abort();
    setGame({ ...game, resigned: true });
    setViewPly(null);
  }

  function unlockAudio() {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume().catch(() => {});
    } catch { /* Web Audio is optional. */ }
  }

  const canPlay = !aiTurn && !gameResult && viewPly === null;

  function makeMove(uci: string) {
    if (!canPlay) return false;
    const moves = [...game.moves, uci];
    try { replay(moves); } catch { return false; }
    if (sound.current) unlockAudio();
    clickSound(audio.current, sound.current);
    setGame((current) => current === game ? { ...current, moves } : current);
    return true;
  }

  function toggleSound() {
    if (!preferences.sound) unlockAudio();
    updatePreferences({ ...preferences, sound: !preferences.sound });
  }

  return {
    game, preferences, board, live, gameResult, canPlay, undoMoves, undo, start, resign, makeMove,
    orientation: (flipped ? game.human !== "w" : game.human === "w") ? "white" as const : "black" as const,
    flip: () => setFlipped(!flipped), toggleSound, error, thinking: aiTurn && !error,
    retry: () => { setEngineFailure(undefined); setRetryCount((count) => count + 1); },
    evaluation, evaluationError,
    retryEvaluation: () => { setPositionEval(undefined); setEvalRetry((count) => count + 1); },
    viewPly, viewedMoves, view: (ply: number) => setViewPly(ply >= game.moves.length ? null : Math.max(0, ply)),
  };
}

function clickSound(audio: AudioContext | null, enabled: boolean) {
  if (!audio || !enabled || audio.state !== "running") return;
  const now = audio.currentTime;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(460, now);
  tone.frequency.exponentialRampToValueAtTime(170, now + 0.055);
  volume.gain.setValueAtTime(0.10, now);
  volume.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
  tone.connect(volume).connect(audio.destination);
  tone.start(now);
  tone.stop(now + 0.075);
}
