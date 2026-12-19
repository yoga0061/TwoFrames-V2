"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  ArrowLeft,
  HelpCircle,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { ARCADE_GAMES, type PlayZoneGame } from "@/types";
import { getGameWinnerId } from "@/lib/arcadeLogic";
import { arcadeSfx, isArcadeMuted, setArcadeMuted } from "@/lib/arcadeSound";
import { GAME_TUTORIALS, GameTutorialModal } from "./GameTutorialModal";

const tutorialStorageKey = (gameType: string) =>
  `twoframes_tutorial_seen_${gameType}`;

interface GameRoomShellProps {
  game: PlayZoneGame;
  userId: string;
  userName: string;
  partnerName: string;
  onExit: () => void;
  onRematch: () => void;
  children: React.ReactNode;
}

function deriveShellPlayersInfo(
  game: PlayZoneGame,
  userId: string,
  userName: string,
  partnerName: string
): {
  myScoreLabel: string;
  oppScoreLabel: string;
  turnText: string;
  isMyTurn: boolean;
} {
  const opp = game.participants?.length >= 2 ? "partner" : "BOT";
  const oppLabel = opp === "BOT" ? "TwoFrames Bot" : partnerName;

  switch (game.gameType) {
    case "tic_tac_toe": {
      const p = game.ticTacToe;
      const mySym = p?.symbols?.[userId] || "X";
      const oppSym = mySym === "X" ? "O" : "X";
      const isMyTurn = game.status !== "completed" && p?.currentTurnUid === userId;
      return {
        myScoreLabel: `Symbol ${mySym}`,
        oppScoreLabel: `Symbol ${oppSym}`,
        turnText: isMyTurn ? `${userName}'s Turn` : `${oppLabel}'s Turn`,
        isMyTurn,
      };
    }
    case "mini_ludo": {
      const p = game.miniLudo;
      const myHome = (p?.tokens?.[userId] || []).filter((s) => s === 19).length;
      const myTotal = (p?.tokens?.[userId] || []).length || 4;
      const oppKey = p?.mode === "multiplayer" ? game.participants.find((id) => id !== userId) || opp : "BOT";
      const oppHome = (p?.tokens?.[oppKey] || []).filter((s) => s === 19).length;
      const oppTotal = (p?.tokens?.[oppKey] || []).length || 4;
      const isMyTurn = game.status !== "completed" && p?.currentTurnUid === userId;
      return {
        myScoreLabel: `${myHome}/${myTotal} Home`,
        oppScoreLabel: `${oppHome}/${oppTotal} Home`,
        turnText: isMyTurn ? `${userName}'s Turn` : `${oppLabel}'s Turn`,
        isMyTurn,
      };
    }
    case "couple_bingo": {
      const p = game.coupleBingo;
      const myMarks = (p?.marked?.[userId] || [12]).length;
      const oppKey = p?.mode === "multiplayer" ? game.participants.find((id) => id !== userId) || opp : "BOT";
      const oppMarks = (p?.marked?.[oppKey] || [12]).length;
      const isMyTurn =
        game.status !== "completed" &&
        (p?.mode === "solo" || p?.currentTurnUid === userId);
      return {
        myScoreLabel: `${myMarks}/25 Marks`,
        oppScoreLabel: `${oppMarks}/25 Marks`,
        turnText: isMyTurn ? "Draw Moment" : `${oppLabel}'s Turn`,
        isMyTurn,
      };
    }
    case "connect_four": {
      const p = game.connectFour;
      const myDiscs = (p?.board || []).filter((c) => c === userId).length;
      const oppDiscs = (p?.board || []).filter((c) => c && c !== userId).length;
      const isMyTurn = game.status !== "completed" && p?.currentTurnUid === userId;
      return {
        myScoreLabel: `${myDiscs} Discs`,
        oppScoreLabel: `${oppDiscs} Discs`,
        turnText: isMyTurn ? "Drop Disc" : `${oppLabel}'s Turn`,
        isMyTurn,
      };
    }
    case "rock_paper_scissors": {
      const p = game.rockPaperScissors;
      const oppKey = p?.mode === "multiplayer" ? game.participants.find((id) => id !== userId) || opp : "BOT";
      const locked = Boolean(p?.pendingChoices?.[userId]);
      return {
        myScoreLabel: `${p?.scores?.[userId] || 0} Wins`,
        oppScoreLabel: `${p?.scores?.[oppKey] || 0} Wins`,
        turnText: locked ? "Waiting Reveal" : `Round ${p?.currentRound || 1}`,
        isMyTurn: game.status !== "completed" && !locked,
      };
    }
    case "word_guess": {
      const p = game.wordGuess;
      const isGuesser = p?.guesserId === userId;
      return {
        myScoreLabel: isGuesser
          ? `${p?.guesses?.length || 0}/${p?.maxAttempts || 6} Tries`
          : "Secret Setter",
        oppScoreLabel: isGuesser ? "Clue Master" : `${p?.guesses?.length || 0}/${p?.maxAttempts || 6} Tries`,
        turnText: isGuesser ? "Guess Word" : `Watching ${partnerName}`,
        isMyTurn: game.status !== "completed" && isGuesser,
      };
    }
    case "memory_match": {
      const p = game.memoryMatch;
      const oppKey = p?.mode === "multiplayer" ? game.participants.find((id) => id !== userId) || opp : "BOT";
      const isMyTurn =
        game.status !== "completed" &&
        (p?.mode === "solo" || p?.currentTurnUid === userId);
      return {
        myScoreLabel: `${p?.scores?.[userId] || 0} Pairs`,
        oppScoreLabel: `${p?.scores?.[oppKey] || 0} Pairs`,
        turnText: isMyTurn ? "Flip Cards" : `${oppLabel}'s Turn`,
        isMyTurn,
      };
    }
    case "dots_and_boxes": {
      const p = game.dotsAndBoxes;
      const oppKey = p?.mode === "multiplayer" ? game.participants.find((id) => id !== userId) || opp : "BOT";
      const isMyTurn = game.status !== "completed" && p?.currentTurnUid === userId;
      return {
        myScoreLabel: `${p?.scores?.[userId] || 0} Boxes`,
        oppScoreLabel: `${p?.scores?.[oppKey] || 0} Boxes`,
        turnText: isMyTurn ? "Draw Line" : `${oppLabel}'s Turn`,
        isMyTurn,
      };
    }
  }
}

export function GameRoomShell({
  game,
  userId,
  userName,
  partnerName,
  onExit,
  onRematch,
  children,
}: GameRoomShellProps) {
  const meta = ARCADE_GAMES.find((m) => m.id === game.gameType);
  const tutorial = GAME_TUTORIALS[game.gameType];
  const isMulti = game.participants?.length >= 2;
  const oppDisplayName = isMulti ? partnerName : "TwoFrames Bot";

  const [muted, setMuted] = useState(() => isArcadeMuted());
  const [paused, setPaused] = useState(false);
  const [online, setOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const prevStatusRef = useRef(game.status);

  // Show first-time interactive visual tutorial once per game type
  useEffect(() => {
    if (typeof window === "undefined") return;
    const seen = localStorage.getItem(tutorialStorageKey(game.gameType)) === "1";
    if (!seen && game.status !== "completed") {
      const t = setTimeout(() => setTutorialOpen(true), 220);
      return () => clearTimeout(t);
    }
  }, [game.gameType, game.status]);

  // Monitor browser online/offline state for connection status pill
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Play win/loss sound once when live match transitions to completed
  const winnerId = game.status === "completed" ? getGameWinnerId(game) : null;
  useEffect(() => {
    if (prevStatusRef.current !== "completed" && game.status === "completed") {
      if (winnerId === userId || winnerId === "tie") {
        arcadeSfx.win();
      } else if (winnerId) {
        arcadeSfx.lose();
      }
    }
    prevStatusRef.current = game.status;
  }, [game.status, winnerId, userId]);

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setArcadeMuted(next);
    if (!next) arcadeSfx.click();
  };

  const closeTutorial = () => {
    if (typeof window !== "undefined") {
      localStorage.setItem(tutorialStorageKey(game.gameType), "1");
    }
    arcadeSfx.click();
    setTutorialOpen(false);
  };

  const info = deriveShellPlayersInfo(game, userId, userName, partnerName);

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
        {/* ── TOP SECTION: Game Title, Players, Scores, Turn, Connection ── */}
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4 sm:p-5 backdrop-blur-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/10 transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Exit
              </button>
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  {meta?.name || "Couple Match"}
                </h3>
                <p className="text-[11px] text-white/50 flex items-center gap-1.5">
                  <Lock className="h-3 w-3 text-rose-400" />
                  {isMulti
                    ? `Private Couple Room • vs ${partnerName}`
                    : "Solo Arcade Match"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                  online
                    ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-400/35 bg-rose-500/15 text-rose-300"
                }`}
              >
                {online ? (
                  <Wifi className="h-3 w-3" />
                ) : (
                  <WifiOff className="h-3 w-3" />
                )}
                {online ? "Live Sync" : "Reconnecting..."}
              </span>

              <button
                type="button"
                onClick={onRematch}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10"
              >
                <RotateCcw className="h-3 w-3" />
                Rematch
              </button>
            </div>
          </div>

          {/* Player 1 vs Player 2 Scoreboard & Turn Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-2.5">
            <div
              className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 transition ${
                info.isMyTurn && game.status !== "completed"
                  ? "border-rose-400/60 bg-rose-500/15 shadow-[0_0_20px_rgba(244,63,94,0.18)]"
                  : "border-white/10 bg-black/25"
              }`}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-pink-600 text-xs font-black text-white">
                {userName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{userName}</p>
                <p className="text-[11px] text-rose-200/80 font-semibold">
                  {info.myScoreLabel}
                </p>
              </div>
            </div>

            <div className="flex justify-center">
              {game.status === "completed" ? (
                <motion.div
                  initial={{ scale: 0.9 }}
                  animate={{ scale: 1 }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-4 py-1.5 text-xs font-black text-emerald-200"
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-300" />
                  {winnerId === "tie"
                    ? "Draw Match!"
                    : winnerId === userId
                    ? "You Won!"
                    : `${oppDisplayName} Won`}
                </motion.div>
              ) : (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-black ${
                    info.isMyTurn
                      ? "border border-amber-400/45 bg-amber-500/20 text-amber-200"
                      : "border border-white/10 bg-white/5 text-white/60"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  {info.turnText}
                </span>
              )}
            </div>

            <div
              className={`flex items-center justify-end gap-2.5 rounded-2xl border px-3.5 py-2.5 transition ${
                !info.isMyTurn && game.status !== "completed"
                  ? "border-amber-400/60 bg-amber-500/15 shadow-[0_0_20px_rgba(251,191,36,0.16)]"
                  : "border-white/10 bg-black/25"
              }`}
            >
              <div className="min-w-0 flex-1 text-right">
                <p className="text-xs font-bold text-white truncate">
                  {oppDisplayName}
                </p>
                <p className="text-[11px] text-amber-200/80 font-semibold">
                  {info.oppScoreLabel}
                </p>
              </div>
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-500 to-orange-600 text-xs font-black text-white">
                {oppDisplayName.slice(0, 1).toUpperCase()}
              </div>
            </div>
          </div>
        </div>

        {/* ── CENTER SECTION: Interactive Game Board + Pause/Win Overlays ── */}
        <div className="relative rounded-3xl border border-white/10 bg-white/[0.04] p-4 sm:p-6 backdrop-blur-xl overflow-hidden">
          {game.status === "completed" && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              className={`mb-5 rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                winnerId === userId
                  ? "border-emerald-400/40 bg-gradient-to-r from-emerald-500/20 to-teal-500/10"
                  : winnerId === "tie"
                  ? "border-amber-400/40 bg-gradient-to-r from-amber-500/20 to-purple-500/10"
                  : "border-rose-400/35 bg-gradient-to-r from-rose-500/15 to-purple-500/10"
              }`}
            >
              <div className="flex items-center gap-3">
                <motion.div
                  animate={{ rotate: [0, -10, 10, 0], scale: [1, 1.15, 1] }}
                  transition={{ duration: 0.7 }}
                  className="flex h-10 w-10 items-center justify-center rounded-2xl bg-black/30 text-amber-300"
                >
                  <Trophy className="h-5 w-5" />
                </motion.div>
                <div>
                  <p className="text-sm font-black text-white">
                    {winnerId === "tie"
                      ? "Friendly Draw! Well played both of you."
                      : winnerId === userId
                      ? `Victory! You won ${meta?.name}!`
                      : `${oppDisplayName} took this round!`}
                  </p>
                  <p className="text-xs text-white/65">
                    {game.xpEarned
                      ? `+${game.xpEarned} Couple XP earned & synced`
                      : "Match completed & saved to history"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onRematch}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 px-4 py-2 text-xs font-bold text-white shadow-lg"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Play Again
              </button>
            </motion.div>
          )}

          {children}

          <AnimatePresence>
            {paused && game.status !== "completed" && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0d0618]/90 backdrop-blur-md p-6 text-center space-y-4"
              >
                <Pause className="h-10 w-10 text-amber-300" />
                <div>
                  <h4 className="text-lg font-black text-white">Match Paused</h4>
                  <p className="text-xs text-white/60 mt-1">
                    Take a quick breather — your live room stays synced.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    arcadeSfx.click();
                    setPaused(false);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg"
                >
                  <Play className="h-4 w-4" />
                  Resume Game
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── BOTTOM SECTION: Short Tip + How to Play, Sound, Pause, Exit ── */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-white/65 max-w-md">
            <span className="font-bold text-rose-300">Tip: </span>
            {tutorial.objective}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                arcadeSfx.click();
                setTutorialOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-3 py-1.5 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25 transition"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              How to Play
            </button>

            <button
              type="button"
              onClick={toggleSound}
              aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10 transition"
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 text-white/50" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
              )}
              {muted ? "Muted" : "Sound"}
            </button>

            {game.status !== "completed" && (
              <button
                type="button"
                onClick={() => {
                  arcadeSfx.click();
                  setPaused((p) => !p);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10 transition"
              >
                {paused ? (
                  <Play className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Pause className="h-3.5 w-3.5 text-amber-300" />
                )}
                {paused ? "Resume" : "Pause"}
              </button>
            )}
          </div>
        </div>

        <GameTutorialModal
          gameType={game.gameType}
          open={tutorialOpen}
          onStart={closeTutorial}
          onSkip={closeTutorial}
        />
      </div>
    </MotionConfig>
  );
}
