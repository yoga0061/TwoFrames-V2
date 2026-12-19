"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Crown, Dices, Shield, Sparkles, Swords } from "lucide-react";
import type { PlayZoneGame } from "@/types";
import { moveMiniLudoToken, rollMiniLudoDice } from "@/lib/arcadeGames";
import {
  getValidLudoTokenMoves,
  toLudoSharedRingIndex,
} from "@/lib/arcadeLogic";
import { arcadeSfx } from "@/lib/arcadeSound";

interface MiniLudoGameProps {
  game: PlayZoneGame;
  userId: string;
  userName: string;
  partnerId?: string;
  partnerName: string;
  onRematch: () => void;
}

interface Coord {
  x: number;
  y: number;
}

const CENTER = 210;
const RING_RADIUS = 148;
const SAFE_RING_INDICES = new Set([0, 8]);

function getRingCoord(ringIndex: number): Coord {
  const angle = ((-135 + ringIndex * 22.5) * Math.PI) / 180;
  return {
    x: CENTER + RING_RADIUS * Math.cos(angle),
    y: CENTER + RING_RADIUS * Math.sin(angle),
  };
}

// Compute coordinates for up to 4 tokens per player (-1 base, 0..15 shared ring, 16..18 stretch, 19 finish)
function getTokenBoardCoord(
  playerIndex: 0 | 1,
  step: number,
  tokenIdx: number
): Coord {
  if (step === -1) {
    // 2x2 grid inside each corner Base Bay (supports 2 or 4 tokens cleanly)
    const col = tokenIdx % 2;
    const row = Math.floor(tokenIdx / 2);
    if (playerIndex === 0) {
      return { x: 34 + col * 30, y: 26 + row * 24 };
    }
    return { x: 356 + col * 30, y: 364 + row * 24 };
  }

  if (step >= 0 && step <= 15) {
    const ringIdx = toLudoSharedRingIndex(playerIndex, step) ?? 0;
    return getRingCoord(ringIdx);
  }

  if (step >= 16 && step <= 18) {
    const stretchRadii = [108, 76, 44];
    const r = stretchRadii[step - 16];
    const angle = ((playerIndex === 0 ? -135 : 45) * Math.PI) / 180;
    return {
      x: CENTER + r * Math.cos(angle),
      y: CENTER + r * Math.sin(angle),
    };
  }

  const col = tokenIdx % 2;
  const row = Math.floor(tokenIdx / 2);
  return {
    x: CENTER + (playerIndex === 0 ? -16 : 8) + col * 9,
    y: CENTER - 6 + row * 12,
  };
}

function DicePipGraphic({
  value,
  rolling,
}: {
  value: number;
  rolling: boolean;
}) {
  const pipPositions: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const active = pipPositions[value] || [];

  return (
    <motion.div
      animate={
        rolling
          ? { rotate: [0, 90, 180, 270, 360], scale: [1, 1.15, 0.95, 1] }
          : { rotate: 0, scale: 1 }
      }
      transition={{ duration: 0.45 }}
      className="grid grid-cols-3 gap-1.5 rounded-xl border border-amber-400/50 bg-gradient-to-br from-amber-500/25 to-rose-500/20 p-2.5 shadow-inner"
    >
      {Array.from({ length: 9 }).map((_, idx) => (
        <span
          key={idx}
          className={`h-2.5 w-2.5 rounded-full transition ${
            active.includes(idx)
              ? "bg-amber-200 shadow-[0_0_8px_rgba(253,230,138,0.85)]"
              : "bg-transparent"
          }`}
        />
      ))}
    </motion.div>
  );
}

export function MiniLudoGame({
  game,
  userId,
  userName,
  partnerId,
  partnerName,
}: MiniLudoGameProps) {
  const ludo = game.miniLudo!;
  const [busy, setBusy] = useState(false);
  const [rollingAnim, setRollingAnim] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevEventRef = useRef(ludo.lastEvent);

  const opponent = ludo.mode === "multiplayer" && partnerId ? partnerId : "BOT";
  const oppName = ludo.mode === "solo" ? "TwoFrames Bot" : partnerName;
  const isMyTurn = game.status !== "completed" && ludo.currentTurnUid === userId;

  const myIndex: 0 | 1 = game.createdBy === userId ? 0 : 1;
  const oppIndex: 0 | 1 = myIndex === 0 ? 1 : 0;

  const myTokens = useMemo(
    () => ludo.tokens[userId] || [-1, -1, -1, -1],
    [ludo.tokens, userId]
  );
  const oppTokens = useMemo(
    () => ludo.tokens[opponent] || [-1, -1, -1, -1],
    [ludo.tokens, opponent]
  );

  const validMoves = useMemo(
    () =>
      isMyTurn && ludo.mustMove && ludo.lastRoll
        ? getValidLudoTokenMoves(myTokens, ludo.lastRoll)
        : [],
    [isMyTurn, ludo.mustMove, ludo.lastRoll, myTokens]
  );

  const isBumpEvent = Boolean(
    ludo.lastEvent && /bump/i.test(ludo.lastEvent)
  );

  useEffect(() => {
    if (prevEventRef.current !== ludo.lastEvent && ludo.lastEvent) {
      if (/bump/i.test(ludo.lastEvent)) {
        arcadeSfx.capture();
      }
    }
    prevEventRef.current = ludo.lastEvent;
  }, [ludo.lastEvent]);

  const handleRoll = async () => {
    if (busy || !isMyTurn || ludo.mustMove) return;
    arcadeSfx.dice();
    setRollingAnim(true);
    setBusy(true);
    setError(null);
    try {
      await rollMiniLudoDice({ gameId: game.id, userId, partnerId });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not roll dice.");
    } finally {
      setTimeout(() => setRollingAnim(false), 380);
      setBusy(false);
    }
  };

  const handleMove = async (tokenIdx: number) => {
    if (busy || !validMoves.includes(tokenIdx)) return;
    arcadeSfx.move();
    setBusy(true);
    setError(null);
    try {
      await moveMiniLudoToken({
        gameId: game.id,
        userId,
        userName,
        partnerId,
        tokenIndex: tokenIdx,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not move token.");
    } finally {
      setBusy(false);
    }
  };

  const formatPos = (pos: number) => {
    if (pos === -1) return "Base";
    if (pos === 19) return "HOME 👑";
    if (pos >= 16) return `Home ${pos - 15}/4`;
    return `Tile ${pos + 1}/16`;
  };

  const renderedTokens = useMemo(() => {
    const raw = [
      ...myTokens.map((step, idx) => ({
        id: `me-${idx}`,
        isMine: true,
        tokenIdx: idx,
        label: `Y${idx + 1}`,
        step,
        playerIndex: myIndex,
        coord: getTokenBoardCoord(myIndex, step, idx),
        movable: validMoves.includes(idx),
      })),
      ...oppTokens.map((step, idx) => ({
        id: `opp-${idx}`,
        isMine: false,
        tokenIdx: idx,
        label: `P${idx + 1}`,
        step,
        playerIndex: oppIndex,
        coord: getTokenBoardCoord(oppIndex, step, idx),
        movable: false,
      })),
    ];

    const counts = new Map<string, number>();
    return raw.map((t) => {
      const key = `${Math.round(t.coord.x)},${Math.round(t.coord.y)}`;
      const seen = counts.get(key) || 0;
      counts.set(key, seen + 1);
      const dx = seen === 0 ? 0 : seen === 1 ? -9 : seen === 2 ? 9 : 0;
      const dy = seen >= 2 ? 8 : 0;
      return {
        ...t,
        cx: t.coord.x + dx,
        cy: t.coord.y + dy,
      };
    });
  }, [myTokens, oppTokens, myIndex, oppIndex, validMoves]);

  const tokenProgressValue = (pos: number) => (pos === -1 ? 0 : pos + 1);
  const maxSteps = Math.max(myTokens.length, 1) * 20;
  const myTotalPct = Math.round(
    (myTokens.reduce((acc, p) => acc + tokenProgressValue(p), 0) / maxSteps) *
      100
  );
  const oppTotalPct = Math.round(
    (oppTokens.reduce((acc, p) => acc + tokenProgressValue(p), 0) / maxSteps) *
      100
  );

  const ringCoords = useMemo(
    () => Array.from({ length: 16 }, (_, i) => getRingCoord(i)),
    []
  );
  const myStretchCoords = useMemo(
    () => [16, 17, 18].map((s) => getTokenBoardCoord(myIndex, s, 0)),
    [myIndex]
  );
  const oppStretchCoords = useMemo(
    () => [16, 17, 18].map((s) => getTokenBoardCoord(oppIndex, s, 0)),
    [oppIndex]
  );

  return (
    <div className="space-y-4">
      {/* Live Action / Capture Callout */}
      <div
        className={`rounded-xl border px-3.5 py-2 text-xs flex items-center justify-between gap-2 ${
          isBumpEvent
            ? "border-amber-400/50 bg-amber-500/20 text-amber-100 font-bold"
            : "border-white/10 bg-black/25 text-white/75"
        }`}
      >
        <span className="flex items-center gap-2">
          {isBumpEvent && <Swords className="h-4 w-4 text-amber-300 shrink-0" />}
          {ludo.lastEvent || "Roll 1 or 6 to deploy a token onto the ring!"}
        </span>
        <span className="shrink-0 text-[10px] text-white/50">
          {myTokens.length} tokens each
        </span>
      </div>

      {/* Main Split: 2D Graphical Ludo Board + Race Chart & Dice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Graphical Ludo Board */}
        <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0d0718] p-3 sm:p-4">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/60">
              Graphical Ludo Ring (1–16)
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-300/85">
              <Shield className="h-3 w-3" /> ★ = Safe Square
            </span>
          </div>

          <div className="relative mx-auto w-full max-w-[390px] aspect-square">
            <svg
              viewBox="0 0 420 420"
              className="h-full w-full select-none overflow-visible"
              role="img"
              aria-label="Mini Ludo graphical board"
            >
              <defs>
                <radialGradient id="ludoGoalGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="#fb7185" stopOpacity="0.08" />
                </radialGradient>
              </defs>

              <circle
                cx={CENTER}
                cy={CENTER}
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="3"
                strokeDasharray="6 6"
              />

              {/* Player 0 Corner Base (Top-Left) */}
              <rect
                x="10"
                y="10"
                width="78"
                height="62"
                rx="16"
                fill={myIndex === 0 ? "rgba(244,63,94,0.18)" : "rgba(245,158,11,0.18)"}
                stroke={myIndex === 0 ? "rgba(251,113,133,0.5)" : "rgba(251,191,36,0.5)"}
                strokeWidth="1.5"
              />
              <text
                x="49"
                y="67"
                textAnchor="middle"
                className="fill-white/65 text-[8.5px] font-bold"
              >
                {myIndex === 0 ? "YOUR BASE" : "PARTNER BASE"}
              </text>
              <line
                x1="76"
                y1="66"
                x2={ringCoords[0].x}
                y2={ringCoords[0].y}
                stroke={myIndex === 0 ? "rgba(251,113,133,0.45)" : "rgba(251,191,36,0.45)"}
                strokeWidth="2"
                strokeDasharray="4 4"
              />

              {/* Player 1 Corner Base (Bottom-Right) */}
              <rect
                x="332"
                y="348"
                width="78"
                height="62"
                rx="16"
                fill={myIndex === 1 ? "rgba(244,63,94,0.18)" : "rgba(245,158,11,0.18)"}
                stroke={myIndex === 1 ? "rgba(251,113,133,0.5)" : "rgba(251,191,36,0.5)"}
                strokeWidth="1.5"
              />
              <text
                x="371"
                y="360"
                textAnchor="middle"
                className="fill-white/65 text-[8.5px] font-bold"
              >
                {myIndex === 1 ? "YOUR BASE" : "PARTNER BASE"}
              </text>
              <line
                x1="344"
                y1="354"
                x2={ringCoords[8].x}
                y2={ringCoords[8].y}
                stroke={myIndex === 1 ? "rgba(251,113,133,0.45)" : "rgba(251,191,36,0.45)"}
                strokeWidth="2"
                strokeDasharray="4 4"
              />

              {/* Colored Home Stretch Connectors */}
              <line
                x1={getRingCoord(toLudoSharedRingIndex(myIndex, 0) ?? 0).x}
                y1={getRingCoord(toLudoSharedRingIndex(myIndex, 0) ?? 0).y}
                x2={CENTER}
                y2={CENTER}
                stroke="rgba(251,113,133,0.35)"
                strokeWidth="4"
              />
              <line
                x1={getRingCoord(toLudoSharedRingIndex(oppIndex, 0) ?? 8).x}
                y1={getRingCoord(toLudoSharedRingIndex(oppIndex, 0) ?? 8).y}
                x2={CENTER}
                y2={CENTER}
                stroke="rgba(251,191,36,0.35)"
                strokeWidth="4"
              />

              {/* 16 Numbered Ring Squares */}
              {ringCoords.map((pt, idx) => {
                const isSafe = SAFE_RING_INDICES.has(idx);
                const isMyStart = idx === (myIndex === 0 ? 0 : 8);
                return (
                  <g key={`ring-${idx}`}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSafe ? 15 : 13}
                      fill={
                        isSafe
                          ? isMyStart
                            ? "rgba(244,63,94,0.3)"
                            : "rgba(245,158,11,0.3)"
                          : "rgba(255,255,255,0.08)"
                      }
                      stroke={
                        isSafe
                          ? isMyStart
                            ? "rgba(251,113,133,0.8)"
                            : "rgba(251,191,36,0.8)"
                          : "rgba(255,255,255,0.2)"
                      }
                      strokeWidth={isSafe ? 2 : 1.2}
                    />
                    <text
                      x={pt.x}
                      y={pt.y + 3}
                      textAnchor="middle"
                      className="fill-white/60 text-[8px] font-semibold pointer-events-none"
                    >
                      {isSafe ? "★" : idx + 1}
                    </text>
                  </g>
                );
              })}

              {/* Home Stretches */}
              {myStretchCoords.map((pt, i) => (
                <circle
                  key={`my-stretch-${i}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={12}
                  fill="rgba(244,63,94,0.24)"
                  stroke="rgba(251,113,133,0.7)"
                  strokeWidth="1.5"
                />
              ))}
              {oppStretchCoords.map((pt, i) => (
                <circle
                  key={`opp-stretch-${i}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={12}
                  fill="rgba(245,158,11,0.24)"
                  stroke="rgba(251,191,36,0.7)"
                  strokeWidth="1.5"
                />
              ))}

              {/* Center Goal */}
              <circle
                cx={CENTER}
                cy={CENTER}
                r={29}
                fill="url(#ludoGoalGlow)"
                stroke="rgba(251,191,36,0.8)"
                strokeWidth="2"
              />
              <text
                x={CENTER}
                y={CENTER + 4}
                textAnchor="middle"
                className="fill-amber-200 text-[10px] font-black pointer-events-none"
              >
                HOME
              </text>

              {/* Interactive Animated Tokens */}
              {renderedTokens.map((t) => (
                <motion.g
                  key={t.id}
                  initial={false}
                  animate={{ x: t.cx, y: t.cy }}
                  transition={{ type: "spring", stiffness: 250, damping: 21 }}
                  onClick={() => {
                    if (t.isMine && t.movable && !busy) {
                      handleMove(t.tokenIdx);
                    }
                  }}
                  className={
                    t.isMine && t.movable ? "cursor-pointer" : "cursor-default"
                  }
                >
                  {t.isMine && t.movable && (
                    <motion.circle
                      cx={0}
                      cy={0}
                      r={18}
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="2.5"
                      animate={{ r: [14, 20, 14], opacity: [0.95, 0.3, 0.95] }}
                      transition={{ duration: 1.1, repeat: Infinity }}
                    />
                  )}
                  <circle
                    cx={0}
                    cy={0}
                    r={11.5}
                    fill={t.isMine ? "#f43f5e" : "#f59e0b"}
                    stroke={
                      t.isMine && t.movable
                        ? "#fde68a"
                        : "rgba(255,255,255,0.88)"
                    }
                    strokeWidth={t.isMine && t.movable ? 2.5 : 1.5}
                  />
                  <text
                    x={0}
                    y={3.2}
                    textAnchor="middle"
                    className="fill-white text-[8.5px] font-black pointer-events-none"
                  >
                    {t.label}
                  </text>
                </motion.g>
              ))}
            </svg>
          </div>
        </div>

        {/* Race Graphic Chart + Interactive Token List + Dice */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-white/10 bg-black/30 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Race Progress Chart
              </div>
              <span className="text-[11px] text-white/60">
                You {myTotalPct}% vs {oppTotalPct}%
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                <motion.div
                  animate={{
                    width: `${
                      myTotalPct + oppTotalPct === 0
                        ? 50
                        : Math.round(
                            (myTotalPct / (myTotalPct + oppTotalPct)) * 100
                          )
                    }%`,
                  }}
                  className="bg-gradient-to-r from-rose-500 to-pink-400"
                />
                <div className="flex-1 bg-gradient-to-r from-amber-400 to-orange-500" />
              </div>
              <div className="flex justify-between text-[10px] text-white/50">
                <span>{userName}</span>
                <span>{oppName}</span>
              </div>
            </div>

            <div className="flex justify-between text-[9px] text-white/35 border-b border-white/10 pb-1">
              <span>Base</span>
              <span>Ring</span>
              <span>Stretch</span>
              <span className="inline-flex items-center gap-0.5 text-amber-300/75">
                <Crown className="h-2.5 w-2.5" /> Home
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 max-h-[250px] overflow-y-auto pr-0.5">
              {myTokens.map((pos, idx) => {
                const movable = validMoves.includes(idx);
                const pct = Math.round((tokenProgressValue(pos) / 20) * 100);
                return (
                  <button
                    key={`my-chart-${idx}`}
                    type="button"
                    disabled={!movable || busy}
                    onClick={() => handleMove(idx)}
                    className={`w-full text-left rounded-xl border p-2 transition ${
                      movable
                        ? "border-amber-400 bg-amber-500/20 shadow-[0_0_16px_rgba(251,191,36,0.28)] cursor-pointer"
                        : "border-rose-400/20 bg-rose-500/10 cursor-default"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-bold text-rose-200">
                        You Y{idx + 1}
                        {movable ? " • Tap!" : ""}
                      </span>
                      <span className="text-white/65">{formatPos(pos)}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-black/40 overflow-hidden">
                      <motion.div
                        animate={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-rose-500 to-pink-400"
                      />
                    </div>
                  </button>
                );
              })}

              {oppTokens.map((pos, idx) => {
                const pct = Math.round((tokenProgressValue(pos) / 20) * 100);
                return (
                  <div
                    key={`opp-chart-${idx}`}
                    className="rounded-xl border border-amber-400/20 bg-amber-500/10 p-2"
                  >
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-bold text-amber-200">
                        {oppName} P{idx + 1}
                      </span>
                      <span className="text-white/65">{formatPos(pos)}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-black/40 overflow-hidden">
                      <motion.div
                        animate={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-400"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Animated Dice Control */}
          <div className="rounded-2xl border border-white/10 bg-black/30 p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {ludo.lastRoll ? (
                <DicePipGraphic value={ludo.lastRoll} rolling={rollingAnim} />
              ) : (
                <motion.div
                  animate={rollingAnim ? { rotate: 360 } : { rotate: 0 }}
                  className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/40"
                >
                  <Dices className="h-6 w-6" />
                </motion.div>
              )}
              <div>
                <p className="text-xs font-bold text-white">
                  {ludo.lastRoll ? `Rolled a ${ludo.lastRoll}` : "Your Dice"}
                </p>
                <p className="text-[11px] text-white/55">
                  {ludo.mustMove
                    ? "Tap a glowing token to move"
                    : isMyTurn
                    ? "Tap Roll Dice to play"
                    : `Waiting for ${oppName}`}
                </p>
              </div>
            </div>

            {game.status !== "completed" && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                disabled={busy || !isMyTurn || ludo.mustMove}
                onClick={handleRoll}
                className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 px-4 py-3 text-xs font-bold text-white shadow-lg hover:opacity-95 disabled:opacity-45"
              >
                <Dices className="h-4 w-4" />
                {ludo.mustMove ? "Pick Token" : "Roll Dice"}
              </motion.button>
            )}
          </div>
        </div>
      </div>

      {error && <p className="text-center text-xs text-rose-400">{error}</p>}
    </div>
  );
}
