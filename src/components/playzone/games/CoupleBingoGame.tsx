"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Sparkles } from "lucide-react";
import { BINGO_MOMENTS, type PlayZoneGame } from "@/types";
import { drawBingoMoment } from "@/lib/arcadeGames";
import { checkBingoWinner } from "@/lib/arcadeLogic";
import { arcadeSfx } from "@/lib/arcadeSound";

interface CoupleBingoGameProps {
  game: PlayZoneGame;
  userId: string;
  userName: string;
  partnerId?: string;
  partnerName: string;
  onRematch: () => void;
}

export function CoupleBingoGame({
  game,
  userId,
  userName,
  partnerId,
  partnerName,
}: CoupleBingoGameProps) {
  const bingo = game.coupleBingo!;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const opponent = bingo.mode === "solo" ? "BOT" : partnerId || "BOT";
  const oppName = bingo.mode === "solo" ? "TwoFrames Bot" : partnerName;
  const isMyTurn =
    game.status !== "completed" &&
    (bingo.mode === "solo" || bingo.currentTurnUid === userId);

  const myCard = bingo.cards[userId] || [];
  const myMarkedList = bingo.marked[userId] || [12];
  const oppMarkedList = bingo.marked[opponent] || [12];
  const myMarked = new Set(myMarkedList);
  const winLine = checkBingoWinner(myMarkedList);

  const lastDrawnId = bingo.drawnMoments[bingo.drawnMoments.length - 1];
  const lastMoment = BINGO_MOMENTS.find((m) => m.id === lastDrawnId);

  const handleDraw = async () => {
    if (busy || !isMyTurn) return;
    arcadeSfx.dice();
    setBusy(true);
    setError(null);
    try {
      await drawBingoMoment({ gameId: game.id, userId, partnerId });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not draw moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Animated Caller Drum + Player Progress Comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
        <motion.div
          key={lastDrawnId}
          initial={{ scale: 0.94, opacity: 0.6 }}
          animate={{ scale: 1, opacity: 1 }}
          className="sm:col-span-6 rounded-2xl border border-fuchsia-400/35 bg-gradient-to-br from-fuchsia-500/20 to-purple-500/10 p-3.5 flex items-center gap-3"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-black/35 text-2xl shadow-inner border border-fuchsia-400/30">
            {lastMoment?.emoji || "💖"}
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-200/75 block">
              Call #{bingo.drawnMoments.length}
            </span>
            <p className="text-sm font-black text-white truncate">
              {lastMoment?.label || "FREE LOVE"}
            </p>
            <p className="text-[10px] text-white/55">
              Matching tiles on both cards auto-stamp!
            </p>
          </div>
        </motion.div>

        <div className="sm:col-span-6 rounded-2xl border border-white/10 bg-black/30 p-3.5 space-y-2 flex flex-col justify-center">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-rose-200">{userName}</span>
            <span className="text-white/70">{myMarkedList.length} / 25</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <motion.div
              animate={{ width: `${Math.round((myMarkedList.length / 25) * 100)}%` }}
              className="h-full bg-gradient-to-r from-rose-500 to-fuchsia-400"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] pt-1">
            <span className="font-bold text-amber-200">{oppName}</span>
            <span className="text-white/70">{oppMarkedList.length} / 25</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <motion.div
              animate={{ width: `${Math.round((oppMarkedList.length / 25) * 100)}%` }}
              className="h-full bg-gradient-to-r from-amber-400 to-orange-400"
            />
          </div>
        </div>
      </div>

      {/* B-I-N-G-O Header + 5x5 Couple Card */}
      <div className="rounded-2xl border border-white/10 bg-[#0d0718] p-3 space-y-2">
        <div className="grid grid-cols-5 gap-1.5 text-center">
          {["B", "I", "N", "G", "O"].map((letter) => (
            <div
              key={letter}
              className="rounded-lg bg-gradient-to-b from-fuchsia-500/25 to-purple-500/10 py-1 text-xs font-black tracking-widest text-fuchsia-200 border border-fuchsia-400/20"
            >
              {letter}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {myCard.map((momentId, idx) => {
            const info = BINGO_MOMENTS.find((m) => m.id === momentId);
            const isMarked = myMarked.has(idx);
            const isLatest = momentId === lastDrawnId;
            const inWinLine = winLine?.includes(idx);

            return (
              <motion.div
                key={`${momentId}_${idx}`}
                initial={false}
                animate={
                  inWinLine
                    ? { scale: [1, 1.05, 1] }
                    : isLatest
                    ? { scale: [0.92, 1.04, 1] }
                    : { scale: 1 }
                }
                transition={{ duration: 0.3 }}
                className={`relative rounded-xl border p-1.5 sm:p-2 text-center flex flex-col items-center justify-center min-h-[64px] sm:min-h-[72px] transition ${
                  inWinLine
                    ? "border-emerald-400 bg-emerald-500/25 shadow-[0_0_16px_rgba(52,211,153,0.3)]"
                    : isMarked
                    ? "border-fuchsia-400/55 bg-fuchsia-500/20"
                    : "border-white/10 bg-white/[0.03]"
                }`}
              >
                <span className="absolute top-1 left-1.5 text-[8px] font-bold text-white/30">
                  {idx + 1}
                </span>
                {isMarked && (
                  <span className="absolute top-1 right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-400 text-[9px] text-black font-black">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
                <span className="text-lg sm:text-xl">{info?.emoji || "💕"}</span>
                <span className="text-[9px] sm:text-[10px] font-semibold text-white/85 leading-tight mt-1 line-clamp-2">
                  {info?.label || "Moment"}
                </span>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Draw Action + Called Moments History */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-white/45 mr-1">
            Called ({bingo.drawnMoments.length}/{BINGO_MOMENTS.length}):
          </span>
          {bingo.drawnMoments.slice(-6).map((id, i) => {
            const m = BINGO_MOMENTS.find((item) => item.id === id);
            return (
              <span
                key={`${id}-${i}`}
                className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-white/75"
              >
                {m?.emoji} {m?.label}
              </span>
            );
          })}
        </div>

        {game.status !== "completed" && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={busy || !isMyTurn}
            onClick={handleDraw}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-purple-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg hover:opacity-95 disabled:opacity-45"
          >
            <Sparkles className="h-4 w-4" />
            {isMyTurn ? "Draw Couple Moment" : `Waiting for ${oppName}`}
          </motion.button>
        )}
      </div>

      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}
