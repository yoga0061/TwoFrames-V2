"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowDown } from "lucide-react";
import type { PlayZoneGame } from "@/types";
import { dropConnectFourMove } from "@/lib/arcadeGames";
import { C4_COLS, C4_ROWS } from "@/lib/arcadeLogic";
import { arcadeSfx } from "@/lib/arcadeSound";

interface ConnectFourGameProps {
  game: PlayZoneGame;
  userId: string;
  userName: string;
  partnerId?: string;
  partnerName: string;
  onRematch: () => void;
}

export function ConnectFourGame({
  game,
  userId,
  userName,
  partnerId,
  partnerName,
}: ConnectFourGameProps) {
  const c4 = game.connectFour!;
  const [busy, setBusy] = useState(false);
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isMyTurn = game.status !== "completed" && c4.currentTurnUid === userId;
  const oppLabel = c4.mode === "solo" ? "TwoFrames Bot" : partnerName;
  const myColor = c4.colors[userId] || "rose";

  const handleColumnClick = async (col: number) => {
    if (busy || game.status === "completed" || c4.board[col] !== null) return;
    if (!isMyTurn) {
      setError(`Waiting for ${oppLabel}'s turn!`);
      return;
    }
    arcadeSfx.drop();
    setBusy(true);
    setError(null);
    try {
      await dropConnectFourMove({
        gameId: game.id,
        userId,
        userName,
        partnerId,
        col,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not drop disc.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-500/15 px-3 py-1 font-bold text-rose-200">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              myColor === "rose" ? "bg-rose-400" : "bg-amber-400"
            }`}
          />
          {userName}
        </span>
        <span className="text-white/50">
          {game.status === "completed"
            ? "Connect 4 Match Complete"
            : isMyTurn
            ? "Tap any open column to drop your disc"
            : `Waiting for ${oppLabel}...`}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/15 px-3 py-1 font-bold text-amber-200">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              myColor === "rose" ? "bg-amber-400" : "bg-rose-400"
            }`}
          />
          {oppLabel}
        </span>
      </div>

      {/* 7x6 Graphic Arcade Cabinet */}
      <div className="mx-auto max-w-md rounded-3xl border border-cyan-400/30 bg-gradient-to-b from-[#0b1936] to-[#081022] p-3 sm:p-4 shadow-2xl">
        {/* Column Drop Selector Strip with Floating Preview Disc */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2.5">
          {Array.from({ length: C4_COLS }).map((_, col) => {
            const full = c4.board[col] !== null;
            const selectable =
              !busy && !full && isMyTurn && game.status !== "completed";
            const activeHover = hoverCol === col && selectable;
            return (
              <button
                key={col}
                type="button"
                disabled={!selectable}
                onMouseEnter={() => setHoverCol(col)}
                onMouseLeave={() => setHoverCol(null)}
                onClick={() => handleColumnClick(col)}
                aria-label={`Drop in column ${col + 1}`}
                className={`h-9 rounded-xl border flex items-center justify-center transition ${
                  activeHover
                    ? "border-cyan-400 bg-cyan-500/20"
                    : selectable
                    ? "border-white/15 bg-white/[0.06] hover:bg-cyan-500/15"
                    : "border-transparent bg-white/[0.02] opacity-30"
                }`}
              >
                {activeHover ? (
                  <span
                    className={`h-5 w-5 rounded-full shadow-md ${
                      myColor === "rose"
                        ? "bg-gradient-to-br from-rose-400 to-pink-600"
                        : "bg-gradient-to-br from-amber-300 to-orange-500"
                    }`}
                  />
                ) : (
                  <ArrowDown className="h-3.5 w-3.5 text-cyan-200" />
                )}
              </button>
            );
          })}
        </div>

        {/* 7x6 Disc Grid */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2 rounded-2xl bg-[#050a16] p-2 border border-white/10">
          {Array.from({ length: C4_ROWS * C4_COLS }).map((_, idx) => {
            const owner = c4.board[idx];
            const isWin = c4.winningCells?.includes(idx);
            const row = Math.floor(idx / C4_COLS);
            const col = idx % C4_COLS;
            const full = c4.board[col] !== null;
            const color = owner
              ? c4.colors[owner] || (owner === "BOT" ? "amber" : "rose")
              : null;

            return (
              <button
                key={idx}
                type="button"
                disabled={busy || !isMyTurn || game.status === "completed" || full}
                onMouseEnter={() => setHoverCol(col)}
                onMouseLeave={() => setHoverCol(null)}
                onClick={() => handleColumnClick(col)}
                aria-label={`Row ${row + 1} Column ${col + 1}`}
                className={`aspect-square rounded-full border p-1 transition ${
                  isWin
                    ? "border-emerald-300 ring-2 ring-emerald-400 bg-emerald-500/15"
                    : hoverCol === col && !full && isMyTurn
                    ? "border-cyan-400/50 bg-[#0b162d]"
                    : "border-white/10 bg-[#080f20]"
                }`}
              >
                {color && (
                  <motion.div
                    initial={{ y: -(row + 1) * 44, scale: 0.85 }}
                    animate={{ y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 260, damping: 20 }}
                    className={`h-full w-full rounded-full ${
                      color === "rose"
                        ? "bg-gradient-to-br from-rose-300 via-rose-500 to-pink-700 shadow-[inset_0_-3px_6px_rgba(0,0,0,0.4),0_0_12px_rgba(244,63,94,0.45)]"
                        : "bg-gradient-to-br from-amber-200 via-amber-400 to-orange-600 shadow-[inset_0_-3px_6px_rgba(0,0,0,0.4),0_0_12px_rgba(251,191,36,0.45)]"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {error && <p className="text-center text-xs text-rose-400">{error}</p>}
    </div>
  );
}
