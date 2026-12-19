"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { PlayZoneGame } from "@/types";
import { makeTicTacToeMove } from "@/lib/arcadeGames";
import { arcadeSfx } from "@/lib/arcadeSound";

interface TicTacToeGameProps {
  game: PlayZoneGame;
  userId: string;
  userName: string;
  partnerId?: string;
  partnerName: string;
  onRematch: () => void;
}

// Center coordinates (percentage-aligned in 300x300 SVG) for each of the 9 cells
const CELL_CENTERS: Record<number, { x: number; y: number }> = {
  0: { x: 50, y: 50 },
  1: { x: 150, y: 50 },
  2: { x: 250, y: 50 },
  3: { x: 50, y: 150 },
  4: { x: 150, y: 150 },
  5: { x: 250, y: 150 },
  6: { x: 50, y: 250 },
  7: { x: 150, y: 250 },
  8: { x: 250, y: 250 },
};

export function TicTacToeGame({
  game,
  userId,
  userName,
  partnerId,
  partnerName,
}: TicTacToeGameProps) {
  const ttt = game.ticTacToe!;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMyTurn = game.status !== "completed" && ttt.currentTurnUid === userId;
  const oppLabel = ttt.mode === "solo" ? "TwoFrames Bot" : partnerName;
  const mySymbol = ttt.symbols[userId] || "X";
  const movesCount = ttt.board.filter(Boolean).length;

  const handleCellClick = async (idx: number) => {
    if (busy || game.status === "completed" || ttt.board[idx] !== null) return;
    if (!isMyTurn) {
      setError(`Waiting for ${oppLabel}'s move!`);
      return;
    }
    arcadeSfx.move();
    setBusy(true);
    setError(null);
    try {
      await makeTicTacToeMove({
        gameId: game.id,
        userId,
        userName,
        partnerId,
        cellIndex: idx,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not play move.");
    } finally {
      setBusy(false);
    }
  };

  const winStart = ttt.winningLine ? CELL_CENTERS[ttt.winningLine[0]] : null;
  const winEnd = ttt.winningLine ? CELL_CENTERS[ttt.winningLine[2]] : null;

  return (
    <div className="space-y-4">
      <div className="text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3.5 py-1 text-[11px] font-semibold text-white/75">
          {game.status === "completed"
            ? ttt.winnerId === "tie"
              ? "All squares filled — draw!"
              : "Winning 3-in-a-row connected!"
            : movesCount === 0 && isMyTurn
            ? `First Move: Tap any glowing square below to place your ${mySymbol}`
            : isMyTurn
            ? `Your turn — tap any open square to place ${mySymbol}`
            : `Waiting for ${oppLabel} to place ${mySymbol === "X" ? "O" : "X"}...`}
        </span>
      </div>

      {/* Animated SVG + Grid Board */}
      <div className="relative mx-auto w-full max-w-[300px] sm:max-w-[330px] aspect-square rounded-3xl border border-white/15 bg-[#0c0718] p-3 shadow-2xl">
        <div className="grid h-full w-full grid-cols-3 gap-2.5">
          {ttt.board.map((cell, idx) => {
            const isWinCell = ttt.winningLine?.includes(idx);
            const symbol = cell
              ? ttt.symbols[cell] || (cell === "BOT" ? "O" : "X")
              : null;
            const canTap = !busy && !cell && isMyTurn && game.status !== "completed";

            return (
              <motion.button
                key={idx}
                type="button"
                whileTap={canTap ? { scale: 0.92 } : undefined}
                disabled={busy || Boolean(cell) || game.status === "completed"}
                onClick={() => handleCellClick(idx)}
                aria-label={`Square ${idx + 1}${symbol ? ` (${symbol})` : ""}`}
                className={`group relative rounded-2xl border flex items-center justify-center transition ${
                  isWinCell
                    ? "border-emerald-400 bg-emerald-500/20 shadow-[0_0_24px_rgba(52,211,153,0.3)]"
                    : cell
                    ? "border-white/15 bg-white/[0.05]"
                    : canTap
                    ? "border-rose-400/25 bg-white/[0.03] hover:border-rose-400/60 hover:bg-rose-500/10 cursor-pointer"
                    : "border-white/10 bg-white/[0.02]"
                }`}
              >
                {symbol === "X" && (
                  <svg viewBox="0 0 64 64" className="h-12 w-12 sm:h-14 sm:w-14">
                    <motion.line
                      x1="16"
                      y1="16"
                      x2="48"
                      y2="48"
                      stroke="#fb7185"
                      strokeWidth="7"
                      strokeLinecap="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.2 }}
                    />
                    <motion.line
                      x1="48"
                      y1="16"
                      x2="16"
                      y2="48"
                      stroke="#fb7185"
                      strokeWidth="7"
                      strokeLinecap="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.2, delay: 0.08 }}
                    />
                  </svg>
                )}

                {symbol === "O" && (
                  <svg viewBox="0 0 64 64" className="h-12 w-12 sm:h-14 sm:w-14">
                    <motion.circle
                      cx="32"
                      cy="32"
                      r="17"
                      fill="none"
                      stroke="#c084fc"
                      strokeWidth="7"
                      strokeLinecap="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.28 }}
                    />
                  </svg>
                )}

                {!symbol && canTap && (
                  <span className="text-xl font-black text-white/10 group-hover:text-white/30 transition">
                    {mySymbol}
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>

        {/* Animated Winning Laser Strike Overlay */}
        {winStart && winEnd && (
          <svg
            viewBox="0 0 300 300"
            className="pointer-events-none absolute inset-0 h-full w-full p-3"
          >
            <motion.line
              x1={winStart.x}
              y1={winStart.y}
              x2={winEnd.x}
              y2={winEnd.y}
              stroke="#34d399"
              strokeWidth="8"
              strokeLinecap="round"
              initial={{ pathLength: 0, opacity: 0.4 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.4 }}
            />
          </svg>
        )}
      </div>

      {error && <p className="text-center text-xs text-rose-400">{error}</p>}
    </div>
  );
}
