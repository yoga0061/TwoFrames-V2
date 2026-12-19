"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Award,
  Coins,
  Sparkles,
  CheckCircle2,
  Plus,
  History,
  Crown,
  Gift,
} from "lucide-react";
import {
  PLAYZONE_BADGES,
  REWARD_CATALOG,
  getLevelInfo,
  type CatalogReward,
  type PlayZoneReward,
  type PlayZoneStats,
  type PlayZoneXpLog,
} from "@/types";
import {
  claimDailyCheckIn,
  createCustomReward,
  fulfillReward,
  redeemCatalogReward,
  redeemCustomReward,
} from "@/lib/playzone";
import { formatTimestamp, getTodayDateString } from "@/lib/utils";

interface XpRewardsModuleProps {
  coupleId: string;
  userId: string;
  userName: string;
  partnerId?: string;
  partnerName: string;
  stats: PlayZoneStats;
  rewards: PlayZoneReward[];
  xpLogs: PlayZoneXpLog[];
}

export function XpRewardsModule({
  coupleId,
  userId,
  userName,
  partnerId,
  partnerName,
  stats,
  rewards,
  xpLogs,
}: XpRewardsModuleProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customDesc, setCustomDesc] = useState("");
  const [customEmoji, setCustomEmoji] = useState("💝");
  const [customCost, setCustomCost] = useState("80");

  const levelInfo = getLevelInfo(stats.totalXp || 0);
  const today = getTodayDateString();
  const checkedInToday = stats.dailyCheckInDate?.[userId] === today;

  const customAvailable = rewards.filter(
    (r) => r.kind === "custom" && r.status === "available"
  );
  const redeemedVouchers = rewards.filter((r) => r.status !== "available");

  const handleCheckIn = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await claimDailyCheckIn(coupleId, userId);
      setMessage(`Daily check-in claimed! +${res.xp} XP & +${res.coins} Love Coins.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check in.");
    } finally {
      setBusy(false);
    }
  };

  const handleRedeemCatalog = async (reward: CatalogReward) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await redeemCatalogReward({
        coupleId,
        userId,
        userName,
        partnerId,
        reward,
      });
      setMessage(`Redeemed "${reward.title}"! ${partnerName} has been notified.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not redeem reward.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createCustomReward({
        coupleId,
        userId,
        title: customTitle,
        description: customDesc || "A custom couple reward created in PlayZone.",
        emoji: customEmoji || "💝",
        costCoins: Number(customCost) || 80,
      });
      setCustomTitle("");
      setCustomDesc("");
      setShowCustomForm(false);
      setMessage("Custom Love Coupon added to your shop!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create reward.");
    } finally {
      setBusy(false);
    }
  };

  const handleRedeemCustom = async (rewardDocId: string) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await redeemCustomReward({
        coupleId,
        rewardDocId,
        userId,
        userName,
        partnerId,
      });
      setMessage("Custom reward redeemed!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not redeem custom reward.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Level & Coins Hero Card */}
      <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-rose-500/15 via-white/[0.04] to-purple-500/15 p-6 backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3.5">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${levelInfo.current.gradient} text-2xl shadow-lg`}
            >
              {levelInfo.current.badge}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-300">
                  Couple Level {levelInfo.current.level}
                </span>
                <Crown className="h-3.5 w-3.5 text-amber-300" />
              </div>
              <h3 className="text-xl font-black text-white">{levelInfo.current.title}</h3>
              <p className="text-xs text-white/50">
                {stats.totalXp || 0} Total XP • {stats.gamesPlayed || 0} Games Played
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/15 px-4 py-2.5">
              <Coins className="h-5 w-5 text-amber-300" />
              <div>
                <span className="block text-[10px] font-bold uppercase text-amber-200/70">
                  Love Coins
                </span>
                <span className="text-base font-black text-amber-200">
                  {stats.coins || 0}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={busy || checkedInToday}
              onClick={handleCheckIn}
              className="rounded-2xl bg-gradient-to-r from-rose-500 to-purple-600 px-4 py-3 text-xs font-bold text-white shadow-lg hover:opacity-95 disabled:opacity-45 transition"
            >
              {checkedInToday ? "Checked In Today ✓" : "Daily Check-In (+25 XP)"}
            </button>
          </div>
        </div>

        {/* XP Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-white/60">
            <span>Progress to {levelInfo.next ? `Level ${levelInfo.next.level} (${levelInfo.next.title})` : "Max Level"}</span>
            <span className="font-mono font-bold text-white">{levelInfo.progressPct}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-black/40 overflow-hidden border border-white/5">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${levelInfo.progressPct}%` }}
              className={`h-full bg-gradient-to-r ${levelInfo.current.gradient}`}
            />
          </div>
        </div>

        {/* Partner XP Contribution Split */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-xs text-white/60">{userName} XP</span>
            <span className="text-sm font-bold text-white">
              {stats.memberXp?.[userId] || 0}
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-xs text-white/60">{partnerName} XP</span>
            <span className="text-sm font-bold text-white">
              {partnerId ? stats.memberXp?.[partnerId] || 0 : 0}
            </span>
          </div>
        </div>

        {message && <p className="mt-3 text-xs font-medium text-emerald-300">{message}</p>}
        {error && <p className="mt-3 text-xs font-medium text-rose-400">{error}</p>}
      </div>

      {/* Collectible Badges */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
          <Award className="h-4 w-4 text-amber-400" />
          Couple Achievements ({stats.unlockedBadges?.length || 0}/{PLAYZONE_BADGES.length})
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {PLAYZONE_BADGES.map((badge) => {
            const unlocked = stats.unlockedBadges?.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`rounded-2xl border p-3.5 transition ${
                  unlocked
                    ? "border-amber-400/35 bg-amber-500/10"
                    : "border-white/5 bg-white/[0.02] opacity-50"
                }`}
              >
                <div className="text-2xl mb-1.5">{badge.emoji}</div>
                <p className="text-xs font-bold text-white">{badge.name}</p>
                <p className="text-[11px] text-white/50 mt-0.5 leading-snug">
                  {badge.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Love Coupon Shop */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
            <Gift className="h-4 w-4 text-rose-400" />
            Love Coupon Shop
          </h4>
          <button
            type="button"
            onClick={() => setShowCustomForm((v) => !v)}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10"
          >
            <Plus className="h-3.5 w-3.5 text-rose-400" />
            Add Custom Coupon
          </button>
        </div>

        {showCustomForm && (
          <form
            onSubmit={handleCreateCustom}
            className="rounded-2xl border border-rose-400/25 bg-white/[0.04] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Coupon Title (e.g. Boba Run)"
                required
                className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white focus:outline-none"
              />
              <input
                type="text"
                value={customEmoji}
                onChange={(e) => setCustomEmoji(e.target.value)}
                placeholder="Emoji"
                className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white focus:outline-none"
              />
              <input
                type="number"
                min={10}
                value={customCost}
                onChange={(e) => setCustomCost(e.target.value)}
                placeholder="Coin Cost"
                className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={customDesc}
              onChange={(e) => setCustomDesc(e.target.value)}
              placeholder="Short description..."
              className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-400"
            >
              Save Custom Coupon
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {customAvailable.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-purple-400/30 bg-purple-500/10 p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-2xl">{r.emoji}</span>
                  <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                    {r.costCoins} Coins
                  </span>
                </div>
                <h5 className="text-sm font-bold text-white">{r.title}</h5>
                <p className="text-xs text-white/60 mt-1">{r.description}</p>
              </div>
              <button
                type="button"
                disabled={busy || (stats.coins || 0) < r.costCoins}
                onClick={() => handleRedeemCustom(r.id)}
                className="w-full rounded-xl bg-purple-500/30 hover:bg-purple-500/45 py-2 text-xs font-bold text-white disabled:opacity-40 transition"
              >
                Redeem Coupon
              </button>
            </div>
          ))}

          {REWARD_CATALOG.map((item) => (
            <div
              key={item.rewardId}
              className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-2xl">{item.emoji}</span>
                  <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                    {item.costCoins} Coins
                  </span>
                </div>
                <h5 className="text-sm font-bold text-white">{item.title}</h5>
                <p className="text-xs text-white/55 mt-1">{item.description}</p>
              </div>
              <button
                type="button"
                disabled={busy || (stats.coins || 0) < item.costCoins}
                onClick={() => handleRedeemCatalog(item)}
                className="w-full rounded-xl bg-white/10 hover:bg-rose-500/30 py-2 text-xs font-bold text-white disabled:opacity-40 transition"
              >
                {(stats.coins || 0) < item.costCoins ? "Need More Coins" : "Redeem Coupon"}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Active & Fulfilled Vouchers */}
      {redeemedVouchers.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Redeemed Vouchers ({redeemedVouchers.length})
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {redeemedVouchers.map((v) => (
              <div
                key={v.id}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{v.emoji}</span>
                  <div>
                    <p className="text-sm font-bold text-white">{v.title}</p>
                    <p className="text-[11px] text-white/45">
                      Redeemed by {v.redeemedBy === userId ? userName : partnerName}
                    </p>
                  </div>
                </div>
                {v.status === "fulfilled" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> Fulfilled
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => fulfillReward(v.id)}
                    className="rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 px-3 py-1.5 text-xs font-bold text-emerald-200"
                  >
                    Mark Fulfilled
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* XP Activity Ledger */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-white/40 flex items-center gap-1.5">
          <History className="h-3.5 w-3.5" />
          Recent XP & Coin Activity
        </h4>
        {xpLogs.length === 0 ? (
          <p className="text-xs text-white/40">Play any game or check in to start earning XP!</p>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] divide-y divide-white/5">
            {xpLogs.slice(0, 10).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between px-4 py-2.5 text-xs"
              >
                <div>
                  <span className="font-medium text-white">{log.source}</span>
                  <span className="ml-2 text-white/40">
                    by {log.userId === userId ? userName : partnerName} •{" "}
                    {formatTimestamp(log.createdAt, "MMM d, h:mm a")}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono font-bold">
                  <span className="text-emerald-300">+{log.amountXp} XP</span>
                  <span className="text-amber-300">+{log.amountCoins}c</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
