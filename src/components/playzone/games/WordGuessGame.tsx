"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Clock, Delete, Lightbulb, Lock, Send } from "lucide-react";
import { WORD_GUESS_CATEGORIES, type PlayZoneGame } from "@/types";
import { submitWordGuessAttempt } from "@/lib/arcadeGames";
import { evaluateWordGuess } from "@/lib/arcadeLogic";
import { arcadeSfx } from "@/lib/arcadeSound";

interface WordGuessGameProps {
  game: PlayZoneGame;
  userId: string;
  userName: string;
  partnerName: string;
  onRematch: () => void;
}

const KEY_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["Z", "X", "C", "V", "B", "N", "M"],
];

export function WordGuessGame({
  game,
  userId,
  userName,
  partnerName,
}: WordGuessGameProps) {
  const wg = game.wordGuess!;
  const [currentGuess, setCurrentGuess] = useState("");
  const [showHint, setShowHint] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isGuesser = wg.guesserId === userId;
  const catMeta =
    WORD_GUESS_CATEGORIES.find((c) => c.id === (wg.category || "love")) ||
    WORD_GUESS_CATEGORIES[0];

  // Live solve timer while game is active
  useEffect(() => {
    if (game.status === "completed") return;
    const t = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [game.status]);

  const submitGuess = useCallback(
    async (wordToSubmit?: string) => {
      const val = (wordToSubmit ?? currentGuess)
        .replace(/[^a-zA-Z]/g, "")
        .toUpperCase();
      if (val.length !== 5 || busy || game.status === "completed" || !isGuesser) {
        if (val.length !== 5 && isGuesser) {
          arcadeSfx.mismatch();
          setError("Enter all 5 letters before submitting.");
        }
        return;
      }
      arcadeSfx.move();
      setBusy(true);
      setError(null);
      try {
        await submitWordGuessAttempt({
          gameId: game.id,
          userId,
          userName,
          guess: val,
        });
        setCurrentGuess("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not submit word.");
      } finally {
        setBusy(false);
      }
    },
    [currentGuess, busy, game.status, game.id, isGuesser, userId, userName]
  );

  // Support physical keyboard input alongside touch buttons
  useEffect(() => {
    if (!isGuesser || game.status === "completed") return;
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }
      if (/^[a-zA-Z]$/.test(e.key)) {
        setCurrentGuess((prev) =>
          prev.length < 5 ? prev + e.key.toUpperCase() : prev
        );
      } else if (e.key === "Backspace") {
        setCurrentGuess((prev) => prev.slice(0, -1));
      } else if (e.key === "Enter") {
        submitGuess();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isGuesser, game.status, submitGuess]);

  const keyColors: Record<string, "correct" | "present" | "absent"> = {};
  wg.guesses.forEach((g) => {
    const evals = evaluateWordGuess(wg.secretWord, g);
    g.split("").forEach((ch, idx) => {
      const state = evals[idx];
      const prev = keyColors[ch];
      if (state === "correct") keyColors[ch] = "correct";
      else if (state === "present" && prev !== "correct")
        keyColors[ch] = "present";
      else if (!prev) keyColors[ch] = "absent";
    });
  });

  const remaining = Math.max(0, wg.maxAttempts - wg.guesses.length);
  const mins = Math.floor(elapsedSec / 60);
  const secs = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className="space-y-4">
      {/* Category Illustration + Timer + Remaining Attempts */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
        <div className="sm:col-span-7 rounded-2xl border border-indigo-400/30 bg-indigo-500/15 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/30 text-2xl border border-indigo-400/25">
              {catMeta.emoji}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-200/75 block">
                {catMeta.label} •{" "}
                {wg.setterId === "SYSTEM"
                  ? "System Puzzle"
                  : `From ${wg.setterId === userId ? "You" : partnerName}`}
              </span>
              {showHint ? (
                <p className="text-xs font-bold text-white truncate">
                  {wg.clue || "5-letter secret word"}
                </p>
              ) : (
                <p className="text-xs text-white/50 italic">Hint hidden</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              arcadeSfx.click();
              setShowHint((s) => !s);
            }}
            className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-amber-400/30 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            {showHint ? "Hide" : "Hint"}
          </button>
        </div>

        <div className="sm:col-span-5 rounded-2xl border border-white/10 bg-black/30 p-3.5 flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase text-white/45 block">
              Tries Left
            </span>
            <div className="flex items-center gap-1 mt-1">
              {Array.from({ length: wg.maxAttempts }).map((_, i) => (
                <span
                  key={i}
                  className={`h-2.5 w-3.5 rounded-sm ${
                    i < remaining ? "bg-indigo-400" : "bg-white/10"
                  }`}
                />
              ))}
            </div>
          </div>
          <div className="text-right">
            <span className="text-[10px] font-bold uppercase text-white/45 block">
              Timer
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-black text-white">
              <Clock className="h-3.5 w-3.5 text-indigo-300" />
              {mins}:{secs}
            </span>
          </div>
        </div>
      </div>

      {/* 6x5 Animated Letter Board */}
      <div className="mx-auto max-w-[300px] space-y-2">
        {Array.from({ length: wg.maxAttempts }).map((_, rowIdx) => {
          const pastGuess = wg.guesses[rowIdx];
          const isActiveRow =
            rowIdx === wg.guesses.length &&
            game.status !== "completed" &&
            isGuesser;
          const letters = pastGuess
            ? pastGuess.split("")
            : isActiveRow
            ? currentGuess.padEnd(5, " ").split("")
            : Array(5).fill("");
          const evals = pastGuess
            ? evaluateWordGuess(wg.secretWord, pastGuess)
            : null;

          return (
            <div key={rowIdx} className="grid grid-cols-5 gap-2">
              {letters.map((ch, colIdx) => {
                const state = evals?.[colIdx];
                return (
                  <motion.div
                    key={`${rowIdx}-${colIdx}`}
                    initial={false}
                    animate={
                      state
                        ? { rotateX: [90, 0], scale: [0.95, 1] }
                        : isActiveRow && ch.trim()
                        ? { scale: [1, 1.08, 1] }
                        : { scale: 1 }
                    }
                    transition={{
                      duration: 0.28,
                      delay: state ? colIdx * 0.06 : 0,
                    }}
                    className={`aspect-square rounded-xl border-2 flex items-center justify-center text-lg font-black uppercase ${
                      state === "correct"
                        ? "border-emerald-400 bg-emerald-500/35 text-white shadow-[0_0_12px_rgba(52,211,153,0.3)]"
                        : state === "present"
                        ? "border-amber-400 bg-amber-500/30 text-amber-100"
                        : state === "absent"
                        ? "border-white/10 bg-white/5 text-white/35"
                        : isActiveRow && ch.trim()
                        ? "border-indigo-400 bg-indigo-500/20 text-white"
                        : isActiveRow
                        ? "border-white/20 bg-black/35 text-white"
                        : "border-white/10 bg-black/25 text-white/60"
                    }`}
                  >
                    {ch.trim()}
                  </motion.div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Color Legend */}
      <div className="flex flex-wrap justify-center gap-3 text-[10px] text-white/60">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Right Spot
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Wrong Spot
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-white/15" /> Not in Word
        </span>
      </div>

      {/* Controls */}
      {game.status === "completed" ? (
        <div className="rounded-xl border border-indigo-400/30 bg-indigo-500/15 p-3 text-center text-xs font-bold text-white">
          Secret Word:{" "}
          <span className="font-mono tracking-widest text-emerald-300">
            {wg.secretWord}
          </span>
        </div>
      ) : !isGuesser ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-center text-xs text-white/65 flex items-center justify-center gap-2">
          <Lock className="h-4 w-4 text-indigo-300" />
          Watching {partnerName} guess your secret word ({wg.guesses.length}/
          {wg.maxAttempts} tries used)...
        </div>
      ) : (
        <div className="space-y-3">
          {/* Tactile On-Screen Keyboard */}
          <div className="space-y-1.5 max-w-md mx-auto">
            {KEY_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="flex justify-center gap-1">
                {rIdx === 2 && (
                  <button
                    type="button"
                    disabled={busy || currentGuess.length !== 5}
                    onClick={() => submitGuess()}
                    className="h-10 px-2.5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-600 text-[10px] font-black text-white flex items-center gap-1 disabled:opacity-40"
                  >
                    <Send className="h-3 w-3" />
                    GO
                  </button>
                )}

                {row.map((letter) => {
                  const status = keyColors[letter];
                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => {
                        arcadeSfx.click();
                        setCurrentGuess((prev) =>
                          prev.length < 5 ? prev + letter : prev
                        );
                      }}
                      className={`h-10 min-w-[27px] sm:min-w-[34px] rounded-lg text-xs font-bold transition ${
                        status === "correct"
                          ? "bg-emerald-500/45 text-white border border-emerald-400"
                          : status === "present"
                          ? "bg-amber-500/40 text-amber-100 border border-amber-400"
                          : status === "absent"
                          ? "bg-white/5 text-white/25 border border-white/5"
                          : "bg-white/10 text-white hover:bg-white/20 border border-white/10"
                      }`}
                    >
                      {letter}
                    </button>
                  );
                })}

                {rIdx === 2 && (
                  <button
                    type="button"
                    aria-label="Backspace"
                    onClick={() => {
                      arcadeSfx.click();
                      setCurrentGuess((prev) => prev.slice(0, -1));
                    }}
                    className="h-10 px-2.5 rounded-lg bg-white/10 border border-white/10 text-white hover:bg-white/20 flex items-center"
                  >
                    <Delete className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {error && <p className="text-center text-xs text-rose-400">{error}</p>}
    </div>
  );
}
