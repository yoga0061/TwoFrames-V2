"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import type { PlayZoneGame } from "@/types";
import { makeDotsAndBoxesMove } from "@/lib/arcadeGames";
import { arcadeSfx } from "@/lib/arcadeSound";

interface DotsAndBoxesGameProps {
  game: PlayZoneGame;
  userId: string;
  userName: string;
  partnerId?: string;
  partnerName: string;
  onRematch: () => void;
}

export function DotsAndBoxesGame({
  game,
  userId,
  userName,
  partnerId,
  partnerName,
}: DotsAndBoxesGameProps) {
  const dbx = game.dotsAndBoxes!;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevBoxesClaimed = useRef(dbx.boxes.filter(Boolean).length);

  const oppName = dbx.mode === "solo" ? "TwoFrames Bot" : partnerName;
  const isMyTurn = game.status !== "completed" && dbx.currentTurnUid === userId;

  const claimedTotal = dbx.boxes.filter(Boolean).length;
  useEffect(() => {
    if (claimedTotal > prevBoxesClaimed.current) {
      arcadeSfx.capture();
    }
    prevBoxesClaimed.current = claimedTotal;
  }, [claimedTotal]);

  const handleEdgeClick = async (edgeType: "h" | "v", edgeIndex: number) => {
    if (busy || game.status === "completed") return;
    if (!isMyTurn) {
      setError(`Waiting for ${oppName}'s turn!`);
      return;
    }
    const existing =
      edgeType === "h" ? dbx.hEdges[edgeIndex] : dbx.vEdges[edgeIndex];
    if (existing !== null) return;

    arcadeSfx.move();
    setBusy(true);
    setError(null);
    try {
      await makeDotsAndBoxesMove({
        gameId: game.id,
        userId,
        partnerId,
        edgeType,
        edgeIndex,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not draw line.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3.5 py-1 text-[11px] font-semibold text-white/75">
          <Sparkles className="h-3.5 w-3.5 text-orange-300" />
          {game.status === "completed"
            ? "All 9 boxes claimed!"
            : isMyTurn
            ? "Tap any dashed line to draw — closing a box gives a bonus turn!"
            : `Waiting for ${oppName} to draw a line...`}
        </span>
      </div>

      {/* Interactive 4x4 Dot Grid -> 3x3 Boxes */}
      <div className="mx-auto w-fit rounded-3xl border border-white/15 bg-[#0b0714] p-5 sm:p-6 shadow-2xl">
        {[0, 1, 2, 3].map((row) => (
          <div key={row}>
            {/* Dots + Horizontal Edges */}
            <div className="flex items-center">
              {[0, 1, 2, 3].map((col) => {
                const hIdx = row * 3 + col;
                const hOwner = col < 3 ? dbx.hEdges[hIdx] : undefined;
                const canDraw =
                  !busy && !hOwner && isMyTurn && game.status !== "completed";

                return (
                  <div key={col} className="flex items-center">
                    <div className="h-4 w-4 rounded-full bg-gradient-to-br from-white to-white/70 shadow-[0_0_8px_rgba(255,255,255,0.45)] z-10" />
                    {col < 3 && (
                      <motion.button
                        type="button"
                        aria-label={`Horizontal edge ${row}-${col}`}
                        whileTap={canDraw ? { scale: 0.94 } : undefined}
                        disabled={
                          busy ||
                          Boolean(hOwner) ||
                          !isMyTurn ||
                          game.status === "completed"
                        }
                        onClick={() => handleEdgeClick("h", hIdx)}
                        className="group relative h-6 w-14 sm:w-20 flex items-center justify-center px-0.5 cursor-pointer disabled:cursor-default"
                      >
                        <span
                          className={`h-2.5 w-full rounded-full transition-all ${
                            hOwner === userId
                              ? "bg-rose-400 shadow-[0_0_12px_rgba(251,113,133,0.7)]"
                              : hOwner
                              ? "bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.7)]"
                              : canDraw
                              ? "border border-dashed border-white/30 bg-white/5 group-hover:bg-rose-400/45 group-hover:border-rose-300"
                              : "border border-dashed border-white/15 bg-transparent"
                          }`}
                        />
                      </motion.button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Vertical Edges + Boxes */}
            {row < 3 && (
              <div className="flex items-center">
                {[0, 1, 2, 3].map((col) => {
                  const vIdx = row * 4 + col;
                  const vOwner = dbx.vEdges[vIdx];
                  const canDraw =
                    !busy && !vOwner && isMyTurn && game.status !== "completed";
                  const boxIdx = row * 3 + col;
                  const boxOwner = col < 3 ? dbx.boxes[boxIdx] : undefined;

                  return (
                    <div key={col} className="flex items-center">
                      <motion.button
                        type="button"
                        aria-label={`Vertical edge ${row}-${col}`}
                        whileTap={canDraw ? { scale: 0.94 } : undefined}
                        disabled={
                          busy ||
                          Boolean(vOwner) ||
                          !isMyTurn ||
                          game.status === "completed"
                        }
                        onClick={() => handleEdgeClick("v", vIdx)}
                        className="group relative w-4 h-14 sm:h-20 flex items-center justify-center py-0.5 cursor-pointer disabled:cursor-default"
                      >
                        <span
                          className={`w-2.5 h-full rounded-full transition-all ${
                            vOwner === userId
                              ? "bg-rose-400 shadow-[0_0_12px_rgba(251,113,133,0.7)]"
                              : vOwner
                              ? "bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.7)]"
                              : canDraw
                              ? "border border-dashed border-white/30 bg-white/5 group-hover:bg-rose-400/45 group-hover:border-rose-300"
                              : "border border-dashed border-white/15 bg-transparent"
                          }`}
                        />
                      </motion.button>

                      {col < 3 && (
                        <motion.div
                          initial={false}
                          animate={
                            boxOwner ? { scale: [0.82, 1.05, 1] } : { scale: 1 }
                          }
                          transition={{ duration: 0.25 }}
                          className={`w-14 sm:w-20 h-14 sm:h-20 rounded-xl flex flex-col items-center justify-center font-black transition ${
                            boxOwner === userId
                              ? "bg-rose-500/25 text-rose-200 border border-rose-400/50 shadow-inner"
                              : boxOwner
                              ? "bg-amber-500/25 text-amber-200 border border-amber-400/50 shadow-inner"
                              : "bg-white/[0.015]"
                          }`}
                        >
                          {boxOwner ? (
                            <>
                              <span className="text-base">
                                {boxOwner === userId
                                  ? userName.slice(0, 1).toUpperCase()
                                  : oppName.slice(0, 1).toUpperCase()}
                              </span>
                              <span className="text-[9px] font-semibold opacity-75">
                                {boxOwner === userId ? "You" : oppName.split(" ")[0]}
                              </span>
                            </>
                          ) : null}
                        </motion.div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {error && <p className="text-center text-xs text-rose-400">{error}</p>}
    </div>
  );
}
