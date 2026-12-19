"use client";

import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, Sparkles, XCircle } from "lucide-react";
import type { PlayZoneGame } from "@/types";
import {
  flipMemoryMatchCard,
  resolveMemoryMismatch,
} from "@/lib/arcadeGames";
import { getOptimizedCloudinaryUrl } from "@/lib/utils";
import { arcadeSfx } from "@/lib/arcadeSound";

interface MemoryMatchGameProps {
  game: PlayZoneGame;
  userId: string;
  userName: string;
  partnerId?: string;
  partnerName: string;
  onRematch: () => void;
}

export function MemoryMatchGame({
  game,
  userId,
  userName,
  partnerId,
  partnerName,
}: MemoryMatchGameProps) {
  const mm = game.memoryMatch!;
  const [busy, setBusy] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [feedback, setFeedback] = useState<"match" | "mismatch" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mismatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevMatchedRef = useRef(
    mm.cards.filter((c) => Boolean(c.matchedBy)).length
  );

  useEffect(() => {
    if (game.status === "completed") return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [game.status]);

  // Play match chime when matched card count increases
  const matchedCount = mm.cards.filter((c) => Boolean(c.matchedBy)).length;
  useEffect(() => {
    if (matchedCount > prevMatchedRef.current) {
      arcadeSfx.match();
      const tShow = setTimeout(() => setFeedback("match"), 0);
      const tHide = setTimeout(() => setFeedback(null), 1100);
      prevMatchedRef.current = matchedCount;
      return () => {
        clearTimeout(tShow);
        clearTimeout(tHide);
      };
    }
    prevMatchedRef.current = matchedCount;
  }, [matchedCount]);

  useEffect(() => {
    if (mm.flippedIndices.length === 2) {
      const [i1, i2] = mm.flippedIndices;
      const c1 = mm.cards[i1];
      const c2 = mm.cards[i2];
      const isPair = c1 && c2 && c1.pairId === c2.pairId;
      if (!isPair) {
        arcadeSfx.mismatch();
      }
      const fbShow = setTimeout(() => setFeedback(isPair ? "match" : "mismatch"), 0);

      const canResolve = mm.mode === "solo" || mm.currentTurnUid === userId;
      if (!canResolve) {
        return () => clearTimeout(fbShow);
      }

      if (mismatchTimerRef.current) clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = setTimeout(() => {
        setFeedback(null);
        resolveMemoryMismatch(game.id, userId, partnerId).catch(() => {});
      }, 950);

      return () => {
        clearTimeout(fbShow);
        if (mismatchTimerRef.current) clearTimeout(mismatchTimerRef.current);
      };
    }
  }, [
    game.id,
    mm.flippedIndices,
    mm.cards,
    mm.currentTurnUid,
    mm.mode,
    userId,
    partnerId,
  ]);

  const handleFlip = async (index: number) => {
    if (busy || game.status === "completed") return;
    if (mm.flippedIndices.length >= 2) return;
    if (mm.mode === "multiplayer" && mm.currentTurnUid !== userId) {
      setError(`It's ${partnerName}'s turn right now!`);
      return;
    }
    const card = mm.cards[index];
    if (!card || card.matchedBy || mm.flippedIndices.includes(index)) return;

    arcadeSfx.click();
    setError(null);
    setBusy(true);
    try {
      await flipMemoryMatchCard({
        gameId: game.id,
        userId,
        userName,
        partnerId,
        cardIndex: index,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not flip card.");
    } finally {
      setBusy(false);
    }
  };

  const totalPairs = Math.floor(mm.cards.length / 2);
  const foundPairs = Math.floor(matchedCount / 2);
  const mins = Math.floor(elapsedSec / 60);
  const secs = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className="space-y-4">
      {/* Moves, Pairs Progress, Timer & Instant Match Feedback */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-bold text-white">
            Pairs:{" "}
            <span className="text-emerald-300">
              {foundPairs}/{totalPairs}
            </span>
          </span>
          <span className="text-white/55">Moves: {mm.moves}</span>
        </div>

        <div className="flex items-center gap-3">
          {feedback === "match" && (
            <motion.span
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-400/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200"
            >
              <CheckCircle2 className="h-3 w-3" /> Matched Pair!
            </motion.span>
          )}
          {feedback === "mismatch" && (
            <motion.span
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-400/35 px-2.5 py-0.5 text-[11px] font-bold text-rose-200"
            >
              <XCircle className="h-3 w-3" /> Not a pair
            </motion.span>
          )}
          <span className="inline-flex items-center gap-1 font-bold text-white/80">
            <Clock className="h-3.5 w-3.5 text-purple-300" />
            {mins}:{secs}
          </span>
        </div>
      </div>

      {/* 3D Animated Flip Card Grid */}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 max-w-lg mx-auto">
        {mm.cards.map((card, idx) => {
          const isMatched = Boolean(card.matchedBy);
          const isSelected = mm.flippedIndices.includes(idx);
          const isRevealed = isMatched || isSelected;
          const isMismatchedPair =
            !isMatched && isSelected && feedback === "mismatch";

          return (
            <div key={idx} className="perspective-[900px] aspect-square">
              <motion.button
                type="button"
                onClick={() => handleFlip(idx)}
                whileTap={!isRevealed ? { scale: 0.95 } : undefined}
                animate={{
                  rotateY: isRevealed ? 180 : 0,
                  x: isMismatchedPair ? [-4, 4, -4, 4, 0] : 0,
                }}
                transition={{ duration: 0.38 }}
                style={{ transformStyle: "preserve-3d" }}
                className="relative h-full w-full cursor-pointer"
              >
                {/* Ornate Card Back (Front before flip) */}
                <div
                  style={{ backfaceVisibility: "hidden" }}
                  className="absolute inset-0 rounded-2xl border border-rose-400/25 bg-gradient-to-br from-[#2a123e] via-[#1c0c2b] to-[#13081f] flex flex-col items-center justify-center gap-1 shadow-lg hover:border-rose-400/55 transition"
                >
                  <Sparkles className="h-5 w-5 text-rose-300/60" />
                  <span className="text-[9px] font-bold uppercase tracking-widest text-rose-200/45">
                    TwoFrames
                  </span>
                </div>

                {/* Revealed Card Face */}
                <div
                  style={{
                    backfaceVisibility: "hidden",
                    transform: "rotateY(180deg)",
                  }}
                  className={`absolute inset-0 rounded-2xl border-2 overflow-hidden flex flex-col items-center justify-center p-1.5 ${
                    isMatched
                      ? "border-emerald-400 bg-emerald-500/20 shadow-[0_0_20px_rgba(52,211,153,0.28)]"
                      : isMismatchedPair
                      ? "border-rose-400 bg-rose-500/20"
                      : "border-purple-400 bg-purple-500/25 shadow-[0_0_16px_rgba(192,132,252,0.25)]"
                  }`}
                >
                  {card.imageUrl ? (
                    <img
                      src={getOptimizedCloudinaryUrl(card.imageUrl, 300)}
                      alt={card.label}
                      className="h-full w-full rounded-xl object-cover"
                    />
                  ) : (
                    <>
                      <span className="text-3xl sm:text-4xl">{card.symbol}</span>
                      <span className="text-[10px] font-bold text-white/85 mt-1 truncate max-w-full">
                        {card.label}
                      </span>
                    </>
                  )}
                </div>
              </motion.button>
            </div>
          );
        })}
      </div>

      {error && <p className="text-center text-xs text-rose-400">{error}</p>}
    </div>
  );
}
