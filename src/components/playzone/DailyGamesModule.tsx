"use client";

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Flame,
  Gamepad2,
  HelpCircle,
  Play,
  Send,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";
import {
  ARCADE_GAMES,
  WORD_GUESS_CATEGORIES,
  type DailyMemory,
  type GameMode,
  type GameType,
  type PlayZoneGame,
  type PlayZoneStats,
  type WordGuessCategory,
} from "@/types";
import {
  createConnectFourGame,
  createCoupleBingoGame,
  createDotsAndBoxesGame,
  createMemoryMatchGame,
  createMiniLudoGame,
  createRpsGame,
  createTicTacToeGame,
  createWordGuessGame,
} from "@/lib/arcadeGames";
import { calculateArcadeStats, getGameWinnerId } from "@/lib/arcadeLogic";
import { formatTimestamp } from "@/lib/utils";
import { ArcadeGameIllustration } from "./ArcadeIllustrations";
import { GameRoomShell } from "./GameRoomShell";
import { GameTutorialModal } from "./GameTutorialModal";
import { arcadeSfx } from "@/lib/arcadeSound";
import { TicTacToeGame } from "./games/TicTacToeGame";
import { MiniLudoGame } from "./games/MiniLudoGame";
import { CoupleBingoGame } from "./games/CoupleBingoGame";
import { ConnectFourGame } from "./games/ConnectFourGame";
import { RockPaperScissorsGame } from "./games/RockPaperScissorsGame";
import { WordGuessGame } from "./games/WordGuessGame";
import { MemoryMatchGame } from "./games/MemoryMatchGame";
import { DotsAndBoxesGame } from "./games/DotsAndBoxesGame";

interface DailyGamesModuleProps {
  coupleId: string;
  userId: string;
  userName: string;
  partnerId?: string;
  partnerName: string;
  memberCount: number;
  memories: DailyMemory[];
  games: PlayZoneGame[];
  stats: PlayZoneStats;
  initialGameType?: GameType | null;
  initialGameId?: string | null;
}

export function DailyGamesModule({
  coupleId,
  userId,
  userName,
  partnerId,
  partnerName,
  memories,
  games,
  initialGameId,
}: DailyGamesModuleProps) {
  const [selectedGameId, setSelectedGameId] = useState<string | null>(
    initialGameId ?? null
  );
  const [creatingType, setCreatingType] = useState<GameType | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Optional setup modals & arcade options
  const [wordSetupOpen, setWordSetupOpen] = useState(false);
  const [secretWordInput, setSecretWordInput] = useState("");
  const [secretClueInput, setSecretClueInput] = useState("");
  const [wordCategory, setWordCategory] = useState<WordGuessCategory>("love");
  const [rpsFormat, setRpsFormat] = useState<2 | 3>(2);
  const [memoryTheme, setMemoryTheme] = useState<"romantic" | "memories">("romantic");
  const [previewTutorialType, setPreviewTutorialType] = useState<GameType | null>(null);

  const activeGame = useMemo(() => {
    if (!selectedGameId) return null;
    return games.find((g) => g.id === selectedGameId) ?? null;
  }, [games, selectedGameId]);

  const arcadeStats = useMemo(
    () => calculateArcadeStats(games, userId, partnerId),
    [games, userId, partnerId]
  );

  const activeRooms = useMemo(
    () => games.filter((g) => g.status !== "completed"),
    [games]
  );

  const recentMatches = useMemo(
    () => games.filter((g) => g.status === "completed").slice(0, 10),
    [games]
  );

  const hasPhotoDeck = memories.length >= 4;

  const launchGame = async (gameType: GameType, mode: GameMode) => {
    if (mode === "multiplayer" && !partnerId) {
      setError("Connect with your partner first to send a multiplayer invite!");
      return;
    }

    if (gameType === "word_guess" && mode === "multiplayer" && !wordSetupOpen) {
      setWordSetupOpen(true);
      return;
    }

    setError(null);
    setCreatingType(gameType);
    try {
      let id = "";
      switch (gameType) {
        case "tic_tac_toe":
          id = await createTicTacToeGame({
            coupleId,
            creatorId: userId,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
        case "mini_ludo":
          id = await createMiniLudoGame({
            coupleId,
            creatorId: userId,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
        case "couple_bingo":
          id = await createCoupleBingoGame({
            coupleId,
            creatorId: userId,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
        case "connect_four":
          id = await createConnectFourGame({
            coupleId,
            creatorId: userId,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
        case "rock_paper_scissors":
          id = await createRpsGame({
            coupleId,
            creatorId: userId,
            creatorName: userName,
            partnerId,
            mode,
            targetWins: rpsFormat,
          });
          break;
        case "word_guess":
          id = await createWordGuessGame({
            coupleId,
            creatorId: userId,
            creatorName: userName,
            partnerId,
            mode,
            category: wordCategory,
          });
          break;
        case "memory_match":
          id = await createMemoryMatchGame({
            coupleId,
            creatorId: userId,
            creatorName: userName,
            partnerId,
            mode,
            deckTheme: memoryTheme,
            memories,
          });
          break;
        case "dots_and_boxes":
          id = await createDotsAndBoxesGame({
            coupleId,
            creatorId: userId,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
      }
      if (id) setSelectedGameId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not launch game.");
    } finally {
      setCreatingType(null);
    }
  };

  const handleSubmitPartnerWord = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatingType("word_guess");
    try {
      const id = await createWordGuessGame({
        coupleId,
        creatorId: userId,
        creatorName: userName,
        partnerId,
        mode: "multiplayer",
        category: wordCategory,
        customWord: secretWordInput,
        customClue: secretClueInput,
      });
      setSecretWordInput("");
      setSecretClueInput("");
      setWordSetupOpen(false);
      setSelectedGameId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enter a valid 5-letter word.");
    } finally {
      setCreatingType(null);
    }
  };

  const handleRematch = async (game: PlayZoneGame) => {
    const mode: GameMode =
      game.participants.length >= 2 && partnerId ? "multiplayer" : "solo";
    await launchGame(game.gameType, mode);
  };

  // ── Active Match Room View (Unified Graphical Shell) ──
  if (activeGame) {
    return (
      <GameRoomShell
        game={activeGame}
        userId={userId}
        userName={userName}
        partnerName={partnerName}
        onExit={() => {
          arcadeSfx.click();
          setSelectedGameId(null);
        }}
        onRematch={() => {
          arcadeSfx.click();
          handleRematch(activeGame);
        }}
      >
        {activeGame.gameType === "tic_tac_toe" && activeGame.ticTacToe && (
          <TicTacToeGame
            game={activeGame}
            userId={userId}
            userName={userName}
            partnerId={partnerId}
            partnerName={partnerName}
            onRematch={() => handleRematch(activeGame)}
          />
        )}
        {activeGame.gameType === "mini_ludo" && activeGame.miniLudo && (
          <MiniLudoGame
            game={activeGame}
            userId={userId}
            userName={userName}
            partnerId={partnerId}
            partnerName={partnerName}
            onRematch={() => handleRematch(activeGame)}
          />
        )}
        {activeGame.gameType === "couple_bingo" && activeGame.coupleBingo && (
          <CoupleBingoGame
            game={activeGame}
            userId={userId}
            userName={userName}
            partnerId={partnerId}
            partnerName={partnerName}
            onRematch={() => handleRematch(activeGame)}
          />
        )}
        {activeGame.gameType === "connect_four" && activeGame.connectFour && (
          <ConnectFourGame
            game={activeGame}
            userId={userId}
            userName={userName}
            partnerId={partnerId}
            partnerName={partnerName}
            onRematch={() => handleRematch(activeGame)}
          />
        )}
        {activeGame.gameType === "rock_paper_scissors" &&
          activeGame.rockPaperScissors && (
            <RockPaperScissorsGame
              game={activeGame}
              userId={userId}
              userName={userName}
              partnerId={partnerId}
              partnerName={partnerName}
              onRematch={() => handleRematch(activeGame)}
            />
          )}
        {activeGame.gameType === "word_guess" && activeGame.wordGuess && (
          <WordGuessGame
            game={activeGame}
            userId={userId}
            userName={userName}
            partnerName={partnerName}
            onRematch={() => handleRematch(activeGame)}
          />
        )}
        {activeGame.gameType === "memory_match" && activeGame.memoryMatch && (
          <MemoryMatchGame
            game={activeGame}
            userId={userId}
            userName={userName}
            partnerId={partnerId}
            partnerName={partnerName}
            onRematch={() => handleRematch(activeGame)}
          />
        )}
        {activeGame.gameType === "dots_and_boxes" && activeGame.dotsAndBoxes && (
          <DotsAndBoxesGame
            game={activeGame}
            userId={userId}
            userName={userName}
            partnerId={partnerId}
            partnerName={partnerName}
            onRematch={() => handleRematch(activeGame)}
          />
        )}
      </GameRoomShell>
    );
  }

  // ── Couple Mini Games Arcade Lobby ──
  return (
    <div className="space-y-6">
      {/* Arcade Stats & Streak Strip */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-white">
                Couple Mini Games Arcade
              </h2>
              <p className="text-xs text-white/50">
                8 classic multiplayer games — challenge {partnerName} or play solo.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full lg:w-auto">
            <div className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2 text-center">
              <span className="text-[10px] uppercase font-bold text-white/40 block">
                Matches
              </span>
              <span className="text-sm font-black text-white">
                {arcadeStats.totalPlayed}
              </span>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2 text-center">
              <span className="text-[10px] uppercase font-bold text-white/40 block">
                Your W-L-D
              </span>
              <span className="text-sm font-black text-emerald-300">
                {arcadeStats.myWins}-{arcadeStats.myLosses}-{arcadeStats.draws}
              </span>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2 text-center">
              <span className="text-[10px] uppercase font-bold text-white/40 block">
                {partnerName} Wins
              </span>
              <span className="text-sm font-black text-purple-300">
                {arcadeStats.partnerWins}
              </span>
            </div>
            <div className="rounded-xl border border-orange-400/25 bg-orange-500/10 px-3.5 py-2 text-center">
              <span className="text-[10px] uppercase font-bold text-orange-200/70 flex items-center justify-center gap-1">
                <Flame className="h-3 w-3 text-orange-400" /> Streak
              </span>
              <span className="text-sm font-black text-white">
                {arcadeStats.gamingStreakDays}d
              </span>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Active Multiplayer Rooms waiting or in progress */}
      {activeRooms.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            Live Match Rooms ({activeRooms.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeRooms.slice(0, 6).map((room) => {
              const meta = ARCADE_GAMES.find((m) => m.id === room.gameType);
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setSelectedGameId(room.id)}
                  className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-left hover:bg-amber-500/15 transition flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {meta?.name || room.gameType}
                    </p>
                    <p className="text-[11px] text-white/55">
                      {room.participants.length >= 2 ? `vs ${partnerName}` : "Solo"} •{" "}
                      {formatTimestamp(room.updatedAt, "MMM d, h:mm a")}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-black">
                    Resume →
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 8-Game Arcade Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {ARCADE_GAMES.map((meta) => {
          const isBusy = creatingType === meta.id;
          return (
            <div
              key={meta.id}
              className={`rounded-2xl border ${meta.accentBorder} bg-gradient-to-br ${meta.gradient} p-4 backdrop-blur-xl flex flex-col justify-between gap-4`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <ArcadeGameIllustration gameType={meta.id} />
                  <div className="text-right flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          arcadeSfx.click();
                          setPreviewTutorialType(meta.id);
                        }}
                        title={`How to play ${meta.name}`}
                        aria-label={`How to play ${meta.name}`}
                        className="rounded-full bg-white/10 hover:bg-white/20 p-1 text-white/75 transition"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                      </button>
                      <span className="inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-white/80">
                        {meta.players}
                      </span>
                    </div>
                    <span className="block text-[10px] font-semibold text-amber-300">
                      {meta.xpReward}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-black text-white">{meta.name}</h3>
                  <p className="text-xs text-white/60 mt-1 leading-relaxed">
                    {meta.description}
                  </p>
                </div>

                {meta.id === "rock_paper_scissors" && (
                  <div className="flex gap-1.5">
                    {([2, 3] as const).map((wins) => (
                      <button
                        key={wins}
                        type="button"
                        onClick={() => setRpsFormat(wins)}
                        className={`flex-1 rounded-lg py-1 text-[10px] font-bold border ${
                          rpsFormat === wins
                            ? "border-emerald-400 bg-emerald-500/30 text-white"
                            : "border-white/10 bg-black/20 text-white/55"
                        }`}
                      >
                        {wins === 2 ? "Best of 3" : "Best of 5"}
                      </button>
                    ))}
                  </div>
                )}

                {meta.id === "word_guess" && (
                  <div className="flex flex-wrap gap-1">
                    {WORD_GUESS_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setWordCategory(cat.id)}
                        className={`rounded-lg px-2 py-0.5 text-[10px] font-bold border ${
                          wordCategory === cat.id
                            ? "border-indigo-400 bg-indigo-500/35 text-white"
                            : "border-white/10 bg-black/20 text-white/55"
                        }`}
                      >
                        {cat.emoji} {cat.label.split(" ")[0]}
                      </button>
                    ))}
                  </div>
                )}

                {meta.id === "memory_match" && hasPhotoDeck && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMemoryTheme("romantic")}
                      className={`flex-1 rounded-lg py-1 text-[10px] font-bold border ${
                        memoryTheme === "romantic"
                          ? "border-purple-400 bg-purple-500/30 text-white"
                          : "border-white/10 bg-black/20 text-white/50"
                      }`}
                    >
                      Symbols
                    </button>
                    <button
                      type="button"
                      onClick={() => setMemoryTheme("memories")}
                      className={`flex-1 rounded-lg py-1 text-[10px] font-bold border ${
                        memoryTheme === "memories"
                          ? "border-rose-400 bg-rose-500/30 text-white"
                          : "border-white/10 bg-black/20 text-white/50"
                      }`}
                    >
                      Our Photos
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => launchGame(meta.id, "solo")}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 py-2 text-xs font-bold text-white transition disabled:opacity-45"
                >
                  <Play className="h-3.5 w-3.5" />
                  Play Now
                </button>
                <button
                  type="button"
                  disabled={isBusy || !partnerId}
                  onClick={() => launchGame(meta.id, "multiplayer")}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 hover:opacity-95 py-2 text-xs font-bold text-white transition disabled:opacity-40"
                >
                  <Users className="h-3.5 w-3.5" />
                  Invite
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Matches History */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-white/50 flex items-center gap-1.5">
          <Trophy className="h-3.5 w-3.5 text-amber-400" />
          Recent Matches ({recentMatches.length})
        </h3>

        {recentMatches.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-white/40">
            No completed Arcade matches yet. Pick any of the 8 games above to start your streak!
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {recentMatches.map((m) => {
              const meta = ARCADE_GAMES.find((a) => a.id === m.gameType);
              const winner = getGameWinnerId(m);
              const resultLabel =
                winner === "tie"
                  ? "Draw"
                  : winner === userId
                  ? "You Won 🏆"
                  : winner === "BOT"
                  ? "Bot Won"
                  : `${partnerName} Won`;

              return (
                <div
                  key={m.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      {meta?.name || m.gameType}
                    </p>
                    <p className="text-[11px] text-white/50 mt-0.5">
                      {resultLabel} •{" "}
                      {formatTimestamp(m.completedAt ?? m.updatedAt, "MMM d, h:mm a")}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedGameId(m.id)}
                      className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-white/75 hover:bg-white/10"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRematch(m)}
                      className="rounded-xl bg-rose-500/20 px-3 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30"
                    >
                      Rematch
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Partner Word Guess Challenge Modal */}
      <AnimatePresence>
        {wordSetupOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          >
            <motion.form
              initial={{ scale: 0.92, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onSubmit={handleSubmitPartnerWord}
              className="relative w-full max-w-md rounded-3xl border border-indigo-400/35 bg-[#120a24] p-6 space-y-4 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setWordSetupOpen(false)}
                className="absolute right-4 top-4 rounded-full p-1 text-white/40 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>

              <div>
                <h3 className="text-lg font-black text-white">
                  Challenge {partnerName} to Word Guess
                </h3>
                <p className="text-xs text-white/55 mt-1">
                  Set a secret 5-letter word and optional hint for {partnerName} to solve.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-white/60 mb-1">
                    5-Letter Secret Word
                  </label>
                  <input
                    type="text"
                    maxLength={5}
                    required
                    value={secretWordInput}
                    onChange={(e) =>
                      setSecretWordInput(
                        e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase()
                      )
                    }
                    placeholder="e.g. HEART"
                    className="w-full rounded-xl border border-white/15 bg-black/35 px-4 py-2.5 text-sm font-mono uppercase tracking-widest text-white focus:border-indigo-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-white/60 mb-1">
                    Optional Clue
                  </label>
                  <input
                    type="text"
                    value={secretClueInput}
                    onChange={(e) => setSecretClueInput(e.target.value)}
                    placeholder="e.g. Where we went on our first date"
                    className="w-full rounded-xl border border-white/15 bg-black/35 px-4 py-2.5 text-sm text-white focus:border-indigo-400 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingType === "word_guess" || secretWordInput.length !== 5}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 py-3 text-sm font-bold text-white disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
                Send Secret Word Challenge
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Lobby Quick-Preview Visual Tutorial Modal */}
      {previewTutorialType && (
        <GameTutorialModal
          gameType={previewTutorialType}
          open={Boolean(previewTutorialType)}
          onStart={() => {
            const target = previewTutorialType;
            setPreviewTutorialType(null);
            launchGame(target, partnerId ? "multiplayer" : "solo");
          }}
          onSkip={() => setPreviewTutorialType(null)}
        />
      )}
    </div>
  );
}
