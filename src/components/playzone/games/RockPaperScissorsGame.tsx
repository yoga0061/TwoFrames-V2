"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, ShieldCheck } from "lucide-react";
import type { PlayZoneGame, RpsChoice } from "@/types";
import { submitRpsChoice } from "@/lib/arcadeGames";
import { arcadeSfx } from "@/lib/arcadeSound";

interface RockPaperScissorsGameProps {
  game: PlayZoneGame;
  userId: string;
  userName: string;
  partnerId?: string;
  partnerName: string;
  onRematch: () => void;
}

function RpsIllustration({ choice }: { choice: RpsChoice }) {
  if (choice === "rock") {
    return (
      <svg viewBox="0 0 80 80" className="h-16 w-16 sm:h-20 sm:w-20">
        <defs>
          <linearGradient id="rpsRock" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fda4af" />
            <stop offset="100%" stopColor="#e11d48" />
          </linearGradient>
        </defs>
        <path
          d="M22 46 C18 32, 28 20, 42 20 C54 20, 63 29, 61 44 C60 56, 48 62, 36 61 C26 60, 23 53, 22 46 Z"
          fill="url(#rpsRock)"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth="2.5"
        />
        <path
          d="M31 32 Q39 27 48 33"
          fill="none"
          stroke="rgba(255,255,255,0.65)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (choice === "paper") {
    return (
      <svg viewBox="0 0 80 80" className="h-16 w-16 sm:h-20 sm:w-20">
        <defs>
          <linearGradient id="rpsPaper" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6ee7b7" />
            <stop offset="100%" stopColor="#0d9488" />
          </linearGradient>
        </defs>
        <rect
          x="20"
          y="14"
          width="40"
          height="52"
          rx="8"
          fill="url(#rpsPaper)"
          stroke="rgba(255,255,255,0.6)"
          strokeWidth="2.5"
        />
        <line x1="28" y1="28" x2="52" y2="28" stroke="#ecfdf5" strokeWidth="3" strokeLinecap="round" />
        <line x1="28" y1="39" x2="52" y2="39" stroke="#ecfdf5" strokeWidth="3" strokeLinecap="round" />
        <line x1="28" y1="50" x2="44" y2="50" stroke="#ecfdf5" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 80" className="h-16 w-16 sm:h-20 sm:w-20">
      <circle cx="25" cy="54" r="9" fill="none" stroke="#fbbf24" strokeWidth="4" />
      <circle cx="55" cy="54" r="9" fill="none" stroke="#fbbf24" strokeWidth="4" />
      <line x1="29" y1="47" x2="53" y2="18" stroke="#fde68a" strokeWidth="5" strokeLinecap="round" />
      <line x1="51" y1="47" x2="27" y2="18" stroke="#fbbf24" strokeWidth="5" strokeLinecap="round" />
      <circle cx="40" cy="33" r="3" fill="#fff" />
    </svg>
  );
}

const CHOICES: {
  id: RpsChoice;
  label: string;
  beats: string;
  accent: string;
}[] = [
  {
    id: "rock",
    label: "Rock",
    beats: "Crushes Scissors",
    accent: "hover:border-rose-400/60 hover:bg-rose-500/15",
  },
  {
    id: "paper",
    label: "Paper",
    beats: "Covers Rock",
    accent: "hover:border-emerald-400/60 hover:bg-emerald-500/15",
  },
  {
    id: "scissors",
    label: "Scissors",
    beats: "Cuts Paper",
    accent: "hover:border-amber-400/60 hover:bg-amber-500/15",
  },
];

export function RockPaperScissorsGame({
  game,
  userId,
  userName,
  partnerId,
  partnerName,
}: RockPaperScissorsGameProps) {
  const rps = game.rockPaperScissors!;
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const prevHistoryLen = useRef(rps.history.length);

  const opponent = rps.mode === "multiplayer" && partnerId ? partnerId : "BOT";
  const oppName = rps.mode === "solo" ? "TwoFrames Bot" : partnerName;
  const myPending = rps.pendingChoices?.[userId];
  const oppLocked = Boolean(rps.pendingChoices?.[opponent]);
  const formatLabel =
    rps.targetWins >= 3 ? "Best of 5 (First to 3)" : "Best of 3 (First to 2)";

  // Dramatic 3-2-1 countdown animation whenever a new round finishes
  useEffect(() => {
    if (rps.history.length > prevHistoryLen.current) {
      prevHistoryLen.current = rps.history.length;
      const last = rps.history[rps.history.length - 1];
      let step = 3;
      const startTimer = setTimeout(() => {
        setCountdown(3);
        arcadeSfx.click();
      }, 0);
      const interval = setInterval(() => {
        step -= 1;
        if (step >= 1) {
          setCountdown(step);
          arcadeSfx.click();
        } else {
          clearInterval(interval);
          setCountdown(null);
          if (last.winnerId === userId) arcadeSfx.match();
          else if (last.winnerId !== "tie") arcadeSfx.mismatch();
        }
      }, 320);

      return () => {
        clearTimeout(startTimer);
        clearInterval(interval);
      };
    }
    prevHistoryLen.current = rps.history.length;
  }, [rps.history, userId]);

  const handleThrow = async (choice: RpsChoice) => {
    if (busy || myPending || game.status === "completed") return;
    arcadeSfx.move();
    setBusy(true);
    setError(null);
    try {
      await submitRpsChoice({
        gameId: game.id,
        userId,
        userName,
        partnerId,
        choice,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit choice.");
    } finally {
      setBusy(false);
    }
  };

  const latestRound =
    rps.history.length > 0 ? rps.history[rps.history.length - 1] : null;

  return (
    <div className="space-y-5">
      {/* Match Format & Secret Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-2.5 text-xs">
        <span className="font-bold text-emerald-200">{formatLabel}</span>
        <span className="text-white/60">
          {game.status === "completed"
            ? "Match Complete"
            : oppLocked
            ? `${oppName} locked in secretly!`
            : "Choices stay hidden until both reveal"}
        </span>
      </div>

      {/* Countdown / Simultaneous Reveal Stage */}
      <AnimatePresence mode="wait">
        {countdown !== null ? (
          <motion.div
            key={`cd-${countdown}`}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1.1, opacity: 1 }}
            exit={{ scale: 1.4, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="rounded-3xl border border-amber-400/40 bg-gradient-to-br from-amber-500/20 to-rose-500/15 py-12 text-center"
          >
            <p className="text-xs font-bold uppercase tracking-widest text-amber-200">
              Revealing Both Picks...
            </p>
            <p className="mt-2 text-6xl font-black text-white">{countdown}</p>
          </motion.div>
        ) : latestRound ? (
          <motion.div
            key={`rev-${latestRound.round}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-white/15 bg-black/35 p-4"
          >
            <div className="grid grid-cols-3 items-center text-center gap-2">
              <div className="flex flex-col items-center gap-1">
                <span className="text-[11px] font-bold text-rose-200">{userName}</span>
                <RpsIllustration choice={latestRound.choices[userId]} />
                <span className="text-xs font-black uppercase text-white">
                  {latestRound.choices[userId]}
                </span>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/45 block">
                  Round {latestRound.round}
                </span>
                <span
                  className={`inline-block rounded-full px-3 py-1 text-xs font-black ${
                    latestRound.winnerId === "tie"
                      ? "bg-white/10 text-white/75"
                      : latestRound.winnerId === userId
                      ? "bg-emerald-500/25 text-emerald-300 border border-emerald-400/40"
                      : "bg-rose-500/20 text-rose-200 border border-rose-400/40"
                  }`}
                >
                  {latestRound.winnerId === "tie"
                    ? "Tie Round!"
                    : latestRound.winnerId === userId
                    ? "You Won Round!"
                    : `${oppName} Won`}
                </span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <span className="text-[11px] font-bold text-amber-200">{oppName}</span>
                <RpsIllustration choice={latestRound.choices[opponent]} />
                <span className="text-xs font-black uppercase text-white">
                  {latestRound.choices[opponent]}
                </span>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Throw Selection Stage */}
      {game.status !== "completed" && countdown === null && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4 text-center">
          {myPending ? (
            <div className="space-y-3 py-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/40 bg-emerald-500/15">
                <Lock className="h-7 w-7 text-emerald-300" />
              </div>
              <p className="text-sm font-black text-white">
                Secret Throw Locked: {myPending.toUpperCase()}
              </p>
              <p className="text-xs text-white/55">
                Hidden safely! Waiting for {oppName} to pick...
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center gap-2 text-xs text-white/75">
                <ShieldCheck className="h-4 w-4 text-emerald-300" />
                <span>
                  {oppLocked
                    ? `${oppName} is ready! Tap your choice to reveal Round ${rps.currentRound}`
                    : `Round ${rps.currentRound} — Pick your throw below:`}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto">
                {CHOICES.map((c) => (
                  <motion.button
                    key={c.id}
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.93 }}
                    disabled={busy}
                    onClick={() => handleThrow(c.id)}
                    className={`rounded-2xl border border-white/15 bg-black/30 py-4 px-2 sm:px-3 flex flex-col items-center gap-2 transition cursor-pointer ${c.accent}`}
                  >
                    <RpsIllustration choice={c.id} />
                    <span className="text-sm font-black text-white">{c.label}</span>
                    <span className="text-[10px] text-white/55">{c.beats}</span>
                  </motion.button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Round History */}
      {rps.history.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-white/45">
            All Round Reveals
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {rps.history.map((h) => (
              <div
                key={h.round}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 flex items-center justify-between text-xs"
              >
                <span className="text-white/50">R{h.round}</span>
                <span className="font-bold text-white uppercase">
                  {h.choices[userId]} vs {h.choices[opponent]}
                </span>
                <span
                  className={`font-bold ${
                    h.winnerId === userId
                      ? "text-emerald-300"
                      : h.winnerId === "tie"
                      ? "text-white/60"
                      : "text-amber-300"
                  }`}
                >
                  {h.winnerId === "tie"
                    ? "Tie"
                    : h.winnerId === userId
                    ? "You"
                    : oppName}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && <p className="text-center text-xs text-rose-400">{error}</p>}
    </div>
  );
}
