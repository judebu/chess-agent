"use client";

import { type Color } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { previousHumanTurn, replay, result } from "@/lib/chess";
import { evaluate, search } from "@/lib/engine";
import { defaults, readPreferences, savePreferences, type Preferences } from "@/lib/preferences";
import type { Evaluation, SearchReport } from "@/types/engine";

type SearchEntry = {
  ply: number;
  moves: string[];
  report: SearchReport;
};

type Session = {
  id: number;
  moves: string[];
  human: Color;
  difficulty: Preferences["difficulty"];
  resigned: boolean;
  lastSearch?: { moves: string[]; report: SearchReport };
  searchHistory: SearchEntry[];
};

let nextSessionId = 1;

function newSession(preferences: Preferences): Session {
  const human = preferences.side === "random" ? (Math.random() < 0.5 ? "w" : "b")
    : preferences.side === "white" ? "w" : "b";
  return {
    id: nextSessionId++,
    moves: [],
    human,
    difficulty: preferences.difficulty,
    resigned: false,
    searchHistory: [],
  };
}

export function useGame() {
  const [preferences, setPreferences] = useState(defaults);
  const [game, setGame] = useState(() => newSession(defaults));
  const [flipped, setFlipped] = useState(false);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [engineFailure, setEngineFailure] = useState<{ game: Session; message: string }>();
  const [positionEval, setPositionEval] = useState<{ moves: string[]; value?: Evaluation; error?: string }>();
  const [evalHistoryState, setEvalHistoryState] = useState<{ sessionId: number; byPly: Record<number, Evaluation> }>({
    sessionId: 0,
    byPly: {},
  });
  const [evalRetry, setEvalRetry] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const sound = useRef(defaults.sound);

  const live = useMemo(() => replay(game.moves), [game.moves]);
  const viewedMoves = useMemo(() => viewPly === null ? game.moves : game.moves.slice(0, viewPly), [game.moves, viewPly]);
  const currentPly = viewedMoves.length;
  const board = useMemo(() => viewPly === null ? live : replay(viewedMoves), [live, viewPly, viewedMoves]);
  const gameResult = useMemo(() => result(live, game.resigned, game.human), [live, game.resigned, game.human]);
  const aiTurn = !gameResult && live.turn() !== game.human;
  const error = engineFailure?.game === game ? engineFailure.message : undefined;
  const evaluation = positionEval?.moves === viewedMoves ? positionEval.value : undefined;
  const evaluationError = positionEval?.moves === viewedMoves ? positionEval.error : undefined;

  const evalHistory = useMemo(() => {
    if (evalHistoryState.sessionId !== game.id) return {} as Record<number, Evaluation>;
    const filtered: Record<number, Evaluation> = {};
    for (const [plyStr, val] of Object.entries(evalHistoryState.byPly)) {
      const p = Number(plyStr);
      if (p <= game.moves.length) filtered[p] = val;
    }
    return filtered;
  }, [evalHistoryState, game.id, game.moves.length]);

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
      setGame((current) => current === game ? {
        ...current,
        moves,
        lastSearch: { moves: game.moves, report },
        searchHistory: [...current.searchHistory, { ply: moves.length, moves: game.moves, report }],
      } : current);
      clickSound(audio.current, sound.current, false);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) {
        setEngineFailure({ game, message: reason instanceof Error ? reason.message : "Engine request failed." });
      }
    });
    return () => controller.abort();
  }, [aiTurn, game, retryCount]);

  useEffect(() => {
    const controller = new AbortController();
    const sessionId = game.id;
    const ply = currentPly;
    evaluate(viewedMoves, controller.signal).then((value) => {
      if (controller.signal.aborted) return;
      setPositionEval({ moves: viewedMoves, value });
      setEvalHistoryState((prev) => {
        const base = prev.sessionId === sessionId ? prev.byPly : {};
        return { sessionId, byPly: { ...base, [ply]: value } };
      });
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) {
        setPositionEval({
          moves: viewedMoves,
          error: reason instanceof Error ? reason.message : "Evaluation unavailable.",
        });
      }
    });
    return () => controller.abort();
  }, [viewedMoves, evalRetry, game.id, currentPly]);

  function updatePreferences(next: Preferences) {
    sound.current = next.sound;
    setPreferences(next);
    savePreferences(next);
  }

  function start(next: Preferences) {
    pending.current?.abort();
    const merged: Preferences = { ...preferences, ...next };
    updatePreferences(merged);
    const created = newSession(merged);
    setGame(created);
    setEvalHistoryState({ sessionId: created.id, byPly: {} });
    setFlipped(false);
    setViewPly(null);
  }

  const undoMoves = previousHumanTurn(game.moves, game.human);

  function undo() {
    if (!undoMoves) return;
    pending.current?.abort();
    setGame({
      ...game,
      moves: undoMoves,
      resigned: false,
      lastSearch: undefined,
      searchHistory: game.searchHistory.filter((entry) => entry.ply <= undoMoves.length),
    });
    setEvalHistoryState((prev) => {
      if (prev.sessionId !== game.id) return prev;
      const nextByPly: Record<number, Evaluation> = {};
      for (const [plyStr, val] of Object.entries(prev.byPly)) {
        if (Number(plyStr) <= undoMoves.length) nextByPly[Number(plyStr)] = val;
      }
      return { sessionId: game.id, byPly: nextByPly };
    });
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
    let played;
    try {
      const nextBoard = replay(moves);
      played = nextBoard.history({ verbose: true }).at(-1);
    } catch {
      return false;
    }
    if (sound.current) unlockAudio();
    clickSound(audio.current, sound.current, Boolean(played?.captured));
    setGame((current) => current === game ? { ...current, moves } : current);
    return true;
  }

  function toggleSound() {
    if (!preferences.sound) unlockAudio();
    updatePreferences({ ...preferences, sound: !preferences.sound });
  }

  return {
    game,
    preferences,
    updatePreferences,
    board,
    live,
    gameResult,
    canPlay,
    undoMoves,
    undo,
    start,
    resign,
    makeMove,
    orientation: (flipped ? game.human !== "w" : game.human === "w") ? "white" as const : "black" as const,
    flip: () => setFlipped(!flipped),
    toggleSound,
    error,
    thinking: aiTurn && !error,
    retry: () => { setEngineFailure(undefined); setRetryCount((count) => count + 1); },
    evaluation,
    evaluationError,
    evalHistory,
    searchHistory: game.searchHistory,
    retryEvaluation: () => { setPositionEval(undefined); setEvalRetry((count) => count + 1); },
    viewPly,
    viewedMoves,
    view: (ply: number) => setViewPly(ply >= game.moves.length ? null : Math.max(0, ply)),
  };
}

function clickSound(audio: AudioContext | null, enabled: boolean, isCapture: boolean) {
  if (!audio || !enabled || audio.state !== "running") return;
  const now = audio.currentTime;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.type = isCapture ? "sine" : "triangle";
  tone.frequency.setValueAtTime(isCapture ? 320 : 460, now);
  tone.frequency.exponentialRampToValueAtTime(isCapture ? 110 : 170, now + (isCapture ? 0.08 : 0.055));
  volume.gain.setValueAtTime(isCapture ? 0.14 : 0.09, now);
  volume.gain.exponentialRampToValueAtTime(0.001, now + (isCapture ? 0.09 : 0.07));
  tone.connect(volume).connect(audio.destination);
  tone.start(now);
  tone.stop(now + 0.1);
}
