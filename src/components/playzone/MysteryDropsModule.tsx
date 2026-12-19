"use client";

import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Gift,
  Sparkles,
  Lock,
  Unlock,
  Send,
  Image as ImageIcon,
  X,
  Clock,
  Gamepad2,
} from "lucide-react";
import type {
  DropRarity,
  DropRewardType,
  DropUnlockCondition,
  PlayZoneDrop,
  PlayZoneStats,
} from "@/types";
import {
  claimDailyMysteryDrop,
  createPartnerMysteryDrop,
  openMysteryDrop,
} from "@/lib/playzone";
import { formatTimestamp, getTodayDateString, toSafeMillis } from "@/lib/utils";

interface MysteryDropsModuleProps {
  coupleId: string;
  userId: string;
  userName: string;
  partnerId?: string;
  partnerName: string;
  drops: PlayZoneDrop[];
  stats: PlayZoneStats;
}

const RARITY_STYLES: Record<
  DropRarity,
  { label: string; border: string; badge: string; glow: string }
> = {
  sweet: {
    label: "Sweet",
    border: "border-pink-400/30 bg-pink-500/10",
    badge: "bg-pink-500/20 text-pink-200",
    glow: "shadow-pink-500/10",
  },
  spark: {
    label: "Spark",
    border: "border-amber-400/35 bg-amber-500/10",
    badge: "bg-amber-500/20 text-amber-200",
    glow: "shadow-amber-500/15",
  },
  rare: {
    label: "Rare",
    border: "border-purple-400/40 bg-purple-500/15",
    badge: "bg-purple-500/25 text-purple-200",
    glow: "shadow-purple-500/20",
  },
  mythic: {
    label: "Mythic Love",
    border: "border-rose-400/50 bg-gradient-to-br from-rose-500/20 via-amber-500/10 to-purple-500/20",
    badge: "bg-gradient-to-r from-rose-500 to-amber-500 text-white",
    glow: "shadow-rose-500/25",
  },
};

export function MysteryDropsModule({
  coupleId,
  userId,
  userName,
  partnerId,
  partnerName,
  drops,
  stats,
}: MysteryDropsModuleProps) {
  const [showCreator, setShowCreator] = useState(false);
  const [title, setTitle] = useState("");
  const [clue, setClue] = useState("");
  const [rarity, setRarity] = useState<DropRarity>("spark");
  const [rewardType, setRewardType] = useState<DropRewardType>("love_note");
  const [secretContent, setSecretContent] = useState("");
  const [unlockCondition, setUnlockCondition] = useState<DropUnlockCondition>("instant");
  const [unlockHours, setUnlockHours] = useState("2");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unboxedDrop, setUnboxedDrop] = useState<PlayZoneDrop | null>(null);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const sync = setTimeout(() => setNowMs(Date.now()), 0);
    const interval = setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      clearTimeout(sync);
      clearInterval(interval);
    };
  }, []);

  const today = getTodayDateString();
  const dailyClaimed = stats.dailyDropClaimedDate?.[userId] === today;

  const unopenedDrops = useMemo(
    () =>
      drops.filter(
        (d) =>
          !d.opened &&
          (d.recipientId === "both" ||
            d.recipientId === userId ||
            d.senderId === userId)
      ),
    [drops, userId]
  );

  const openedDrops = useMemo(
    () => drops.filter((d) => d.opened).slice(0, 12),
    [drops]
  );

  const handleClaimDaily = async () => {
    setBusy(true);
    setError(null);
    try {
      await claimDailyMysteryDrop(coupleId, userId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not claim daily chest.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !secretContent.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const unlockAt =
        unlockCondition === "time_locked"
          ? new Date(Date.now() + Math.max(1, Number(unlockHours) || 1) * 3600 * 1000)
          : null;

      await createPartnerMysteryDrop({
        coupleId,
        senderId: userId,
        senderName: userName,
        recipientId: partnerId || userId,
        title,
        clue: clue || "A secret surprise from your partner!",
        rarity,
        rewardType,
        secretContent,
        imageFile,
        unlockCondition,
        unlockAt,
      });

      setTitle("");
      setClue("");
      setSecretContent("");
      setImageFile(null);
      setShowCreator(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send Mystery Drop.");
    } finally {
      setBusy(false);
    }
  };

  const handleOpenDrop = async (drop: PlayZoneDrop) => {
    setBusy(true);
    setError(null);
    try {
      const opened = await openMysteryDrop({
        dropId: drop.id,
        coupleId,
        userId,
        userName,
        stats,
      });
      setUnboxedDrop(opened);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open drop.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Daily Drop & Partner Creator Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-amber-500/15 via-white/[0.04] to-rose-500/10 p-5 backdrop-blur-xl flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider mb-1">
              <Sparkles className="h-4 w-4" />
              Daily Lucky Chest
            </div>
            <h3 className="text-lg font-black text-white">
              Spawn Today&apos;s Mystery Drop
            </h3>
            <p className="text-xs text-white/60 mt-1">
              Summon one free Mystery Chest every day containing XP bursts, Love Coins, and playful couple dares.
            </p>
          </div>
          <button
            type="button"
            disabled={busy || dailyClaimed}
            onClick={handleClaimDaily}
            className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 py-2.5 px-4 text-sm font-bold text-white shadow-lg shadow-amber-500/20 hover:opacity-95 disabled:opacity-45 transition"
          >
            {dailyClaimed ? "Today's Chest Spawned ✓" : "Spawn Daily Mystery Chest"}
          </button>
        </div>

        <div className="rounded-2xl border border-purple-400/25 bg-gradient-to-br from-purple-500/15 via-white/[0.04] to-pink-500/10 p-5 backdrop-blur-xl flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-purple-300 text-xs font-bold uppercase tracking-wider mb-1">
              <Gift className="h-4 w-4" />
              Surprise {partnerName}
            </div>
            <h3 className="text-lg font-black text-white">
              Craft a Custom Mystery Drop
            </h3>
            <p className="text-xs text-white/60 mt-1">
              Hide a secret note, date dare, or photo clue inside a locked box with bonus XP & Coins.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreator((v) => !v)}
            className="w-full rounded-xl border border-purple-400/40 bg-purple-500/25 py-2.5 px-4 text-sm font-bold text-purple-100 hover:bg-purple-500/35 transition"
          >
            {showCreator ? "Close Drop Studio" : "Create Partner Surprise"}
          </button>
        </div>
      </div>

      {/* Drop Creator Form */}
      <AnimatePresence>
        {showCreator && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleCreateDrop}
            className="overflow-hidden rounded-2xl border border-purple-400/30 bg-white/[0.05] p-5 backdrop-blur-xl space-y-4"
          >
            <h4 className="text-sm font-bold text-white">Mystery Drop Studio</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Box Title (e.g. Midnight Secret)"
                required
                className="rounded-xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none"
              />
              <input
                type="text"
                value={clue}
                onChange={(e) => setClue(e.target.value)}
                placeholder="Public Clue shown before opening"
                className="rounded-xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={rarity}
                onChange={(e) => setRarity(e.target.value as DropRarity)}
                className="rounded-xl border border-white/15 bg-[#120a1f] px-3 py-2.5 text-sm text-white focus:outline-none"
              >
                <option value="sweet">Sweet (+30 XP)</option>
                <option value="spark">Spark (+50 XP)</option>
                <option value="rare">Rare (+75 XP)</option>
                <option value="mythic">Mythic Love (+120 XP)</option>
              </select>

              <select
                value={rewardType}
                onChange={(e) => setRewardType(e.target.value as DropRewardType)}
                className="rounded-xl border border-white/15 bg-[#120a1f] px-3 py-2.5 text-sm text-white focus:outline-none"
              >
                <option value="love_note">Secret Love Note</option>
                <option value="date_dare">Playful Date Dare</option>
                <option value="coupon">Surprise Treat</option>
                <option value="photo_memory">Photo Surprise</option>
              </select>

              <select
                value={unlockCondition}
                onChange={(e) => setUnlockCondition(e.target.value as DropUnlockCondition)}
                className="rounded-xl border border-white/15 bg-[#120a1f] px-3 py-2.5 text-sm text-white focus:outline-none"
              >
                <option value="instant">Unlock: Instant</option>
                <option value="play_game">Unlock: Play 1+ Game</option>
                <option value="time_locked">Unlock: Time Delay</option>
              </select>
            </div>

            {unlockCondition === "time_locked" && (
              <div className="flex items-center gap-2 text-xs text-white/70">
                <Clock className="h-4 w-4 text-purple-300" />
                <span>Unlock after</span>
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={unlockHours}
                  onChange={(e) => setUnlockHours(e.target.value)}
                  className="w-20 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-white"
                />
                <span>hours</span>
              </div>
            )}

            <textarea
              rows={3}
              value={secretContent}
              onChange={(e) => setSecretContent(e.target.value)}
              placeholder="Write the hidden message, dare, or prize revealed when unboxed..."
              required
              className="w-full rounded-xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 cursor-pointer rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white/80 hover:bg-white/10">
                <ImageIcon className="h-4 w-4 text-rose-400" />
                <span>{imageFile ? imageFile.name : "Attach Secret Photo (optional)"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                />
              </label>

              <button
                type="submit"
                disabled={busy || !title.trim() || !secretContent.trim()}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 to-rose-500 px-5 py-2.5 text-sm font-bold text-white hover:opacity-95 disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
                Drop Mystery Box
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Unopened Mystery Chests */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 text-amber-400" />
          Sealed Mystery Drops ({unopenedDrops.length})
        </h4>
        {unopenedDrops.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-white/40">
            No sealed drops waiting right now. Spawn your Daily Lucky Chest or craft one for {partnerName}!
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {unopenedDrops.map((drop) => {
              const style = RARITY_STYLES[drop.rarity] || RARITY_STYLES.sweet;
              const isSender = drop.senderId === userId && drop.recipientId !== userId;
              const timeLocked =
                drop.unlockCondition === "time_locked" &&
                drop.unlockAt &&
                nowMs > 0 &&
                nowMs < toSafeMillis(drop.unlockAt);
              const gameLocked =
                drop.unlockCondition === "play_game" && (stats.gamesPlayed || 0) < 1;

              return (
                <motion.div
                  key={drop.id}
                  whileHover={{ y: -2 }}
                  className={`rounded-2xl border p-4 backdrop-blur-xl shadow-lg flex flex-col justify-between gap-4 ${style.border} ${style.glow}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${style.badge}`}>
                        {style.label}
                      </span>
                      <span className="text-[11px] font-mono text-amber-300">
                        +{drop.bonusXp} XP
                      </span>
                    </div>
                    <h5 className="text-base font-bold text-white">{drop.title}</h5>
                    <p className="text-xs text-white/60 mt-1 italic">&ldquo;{drop.clue}&rdquo;</p>
                    <p className="text-[10px] text-white/40 mt-2">
                      From: {drop.senderId === "system" ? "TwoFrames Vault" : drop.senderId === userId ? "You" : partnerName}
                    </p>
                  </div>

                  {isSender ? (
                    <div className="rounded-xl bg-black/30 px-3 py-2 text-center text-[11px] text-white/50">
                      Waiting for {partnerName} to unbox
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || Boolean(timeLocked) || gameLocked}
                      onClick={() => handleOpenDrop(drop)}
                      className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 py-2.5 text-xs font-bold text-white transition disabled:opacity-45"
                    >
                      {timeLocked ? (
                        <>
                          <Clock className="h-3.5 w-3.5" />
                          Unlocks {formatTimestamp(drop.unlockAt, "MMM d, h:mm a")}
                        </>
                      ) : gameLocked ? (
                        <>
                          <Gamepad2 className="h-3.5 w-3.5" />
                          Play 1 Game to Unlock
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3.5 w-3.5 text-amber-300" />
                          Unbox Mystery Drop
                        </>
                      )}
                    </button>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Opened Drops History */}
      {openedDrops.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-white/40">
            Unboxed Collection ({openedDrops.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {openedDrops.map((drop) => (
              <div
                key={drop.id}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">{drop.title}</span>
                  <span className="text-[11px] text-emerald-300 font-semibold">
                    +{drop.bonusXp} XP • +{drop.bonusCoins} Coins
                  </span>
                </div>
                <p className="text-xs text-white/75">{drop.secretContent}</p>
                {drop.secretImageUrl && (
                  <img
                    src={drop.secretImageUrl}
                    alt={drop.title}
                    className="mt-2 h-36 w-full rounded-xl object-cover border border-white/10"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unboxing Modal */}
      <AnimatePresence>
        {unboxedDrop && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.85, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-md rounded-3xl border border-amber-400/40 bg-[#140a24] p-6 text-center shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setUnboxedDrop(null)}
                className="absolute right-4 top-4 rounded-full p-1 text-white/40 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-rose-500 text-3xl shadow-lg shadow-amber-500/30">
                🎁
              </div>
              <span className="inline-block rounded-full bg-amber-500/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                {RARITY_STYLES[unboxedDrop.rarity]?.label ?? "Mystery"} Drop Unlocked
              </span>
              <h3 className="text-xl font-black text-white">{unboxedDrop.title}</h3>
              <p className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/90">
                {unboxedDrop.secretContent}
              </p>

              {unboxedDrop.secretImageUrl && (
                <img
                  src={unboxedDrop.secretImageUrl}
                  alt={unboxedDrop.title}
                  className="mt-3 max-h-56 w-full rounded-2xl object-cover border border-white/10"
                />
              )}

              <div className="mt-4 flex items-center justify-center gap-4 text-sm font-bold text-emerald-300">
                <span>+{unboxedDrop.bonusXp} XP</span>
                <span>•</span>
                <span className="text-amber-300">+{unboxedDrop.bonusCoins} Love Coins</span>
              </div>

              <button
                type="button"
                onClick={() => setUnboxedDrop(null)}
                className="mt-5 w-full rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 py-2.5 text-sm font-bold text-white"
              >
                Awesome!
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
