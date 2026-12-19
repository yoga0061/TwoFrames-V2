"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Award,
  Bell,
  Coins,
  Gamepad2,
  Gift,
  HeartHandshake,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  getPartnerProfile,
  subscribeToCouple,
  subscribeToMemories,
} from "@/lib/firestore";
import {
  checkPlayZonePermissions,
  ensurePlayZoneStats,
  subscribeToDrops,
  subscribeToNotifications,
  subscribeToPlayZoneGames,
  subscribeToPlayZoneStats,
  subscribeToRewards,
  subscribeToXpLogs,
} from "@/lib/playzone";
import {
  getLevelInfo,
  type AppNotification,
  type Couple,
  type DailyMemory,
  type GameType,
  type PlayZoneDrop,
  type PlayZoneGame,
  type PlayZoneReward,
  type PlayZoneStats,
  type PlayZoneTab,
  type PlayZoneXpLog,
  type UserProfile,
} from "@/types";
import { DailyGamesModule } from "./DailyGamesModule";
import { MysteryDropsModule } from "./MysteryDropsModule";
import { XpRewardsModule } from "./XpRewardsModule";
import { NotificationsModule } from "./NotificationsModule";

const TABS: { id: PlayZoneTab; label: string; icon: typeof Gamepad2 }[] = [
  { id: "games", label: "Daily Games", icon: Gamepad2 },
  { id: "drops", label: "Mystery Drops", icon: Gift },
  { id: "rewards", label: "XP & Rewards", icon: Award },
  { id: "notifications", label: "Notifications", icon: Bell },
];

const EMPTY_FALLBACK_STATS = (coupleId: string): PlayZoneStats => ({
  coupleId,
  totalXp: 0,
  coins: 0,
  memberXp: {},
  gamesPlayed: 0,
  gamesWon: {},
  dropsOpened: 0,
  bestReactionMs: {},
  unlockedBadges: [],
  dailyCheckInDate: {},
  dailyDropClaimedDate: {},
  updatedAt: null as never,
});

function formatPlayZoneError(err: Error): string {
  const code = (err as { code?: string })?.code || "";
  const msg = err.message || "";
  if (
    code === "permission-denied" ||
    msg.toLowerCase().includes("missing or insufficient permissions")
  ) {
    return "PlayZone permissions are not enabled yet. Please publish the latest Firestore rules in Firebase Console and click Retry.";
  }
  if (
    code === "unavailable" ||
    msg.toLowerCase().includes("offline") ||
    msg.toLowerCase().includes("network")
  ) {
    return "Network connection unavailable. Check your internet connection and try again.";
  }
  return "Unable to load PlayZone right now. Please try again.";
}

export function PlayZoneHub() {
  const { user, profile, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();

  const paramTab = searchParams.get("tab") as PlayZoneTab | null;
  const paramGameType = searchParams.get("gameType") as GameType | null;
  const paramGameId = searchParams.get("gameId");

  const searchKey = searchParams.toString();
  const [navOverride, setNavOverride] = useState<{
    searchKey: string;
    tab: PlayZoneTab;
    gameType: GameType | null;
    gameId: string | null;
  } | null>(null);

  const validParamTab =
    paramTab && ["games", "drops", "rewards", "notifications"].includes(paramTab)
      ? paramTab
      : "games";

  const activeTab: PlayZoneTab =
    navOverride?.searchKey === searchKey ? navOverride.tab : validParamTab;
  const targetGameType: GameType | null =
    navOverride?.searchKey === searchKey ? navOverride.gameType : paramGameType;
  const targetGameId: string | null =
    navOverride?.searchKey === searchKey ? navOverride.gameId : paramGameId;

  const setActiveTab = (tab: PlayZoneTab) => {
    setNavOverride({
      searchKey,
      tab,
      gameType: targetGameType,
      gameId: targetGameId,
    });
  };

  const [couple, setCouple] = useState<Couple | null>(null);
  const [partner, setPartner] = useState<UserProfile | null>(null);
  const [memories, setMemories] = useState<DailyMemory[]>([]);
  const [games, setGames] = useState<PlayZoneGame[]>([]);
  const [drops, setDrops] = useState<PlayZoneDrop[]>([]);
  const [stats, setStats] = useState<PlayZoneStats | null>(null);
  const [rewards, setRewards] = useState<PlayZoneReward[]>([]);
  const [xpLogs, setXpLogs] = useState<PlayZoneXpLog[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [optionalWarning, setOptionalWarning] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const handleRetry = () => {
    setLoadError(null);
    setOptionalWarning(null);
    setLoading(true);
    setRetryNonce((n) => n + 1);
  };

  const uid = user?.uid ?? null;
  const coupleId = profile?.coupleId ?? null;

  useEffect(() => {
    if (authLoading) return;
    if (!uid || !coupleId) {
      const stopTimer = setTimeout(() => setLoading(false), 0);
      return () => clearTimeout(stopTimer);
    }

    let isMounted = true;
    let gamesResolved = false;

    // Timeout guard so PlayZone never hangs indefinitely if offline/stalled
    const timeoutId = setTimeout(() => {
      if (!isMounted || gamesResolved) return;
      setLoadError(
        "Loading PlayZone timed out. Please check your network connection and retry."
      );
      setLoading(false);
    }, 10000);

    ensurePlayZoneStats(coupleId).catch((err) => {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[PlayZone] ensurePlayZoneStats warning:", err);
      }
    });

    getPartnerProfile(coupleId, uid)
      .then((p) => {
        if (isMounted) setPartner(p);
      })
      .catch((err) => {
        if (process.env.NODE_ENV !== "production") {
          console.warn("[PlayZone] getPartnerProfile warning:", err);
        }
      });

    const unsubCouple = subscribeToCouple(coupleId, (c) => {
      if (isMounted) setCouple(c);
    });

    const unsubMemories = subscribeToMemories(
      coupleId,
      (m) => {
        if (isMounted) setMemories(m);
      },
      20
    );

    const unsubGames = subscribeToPlayZoneGames(
      coupleId,
      (nextGames) => {
        if (!isMounted) return;
        gamesResolved = true;
        clearTimeout(timeoutId);
        setGames(nextGames);
        setLoadError(null);
        setLoading(false);
      },
      (err) => {
        if (!isMounted) return;
        gamesResolved = true;
        clearTimeout(timeoutId);
        if (process.env.NODE_ENV !== "production") {
          console.error("[PlayZone] Games listener error:", err);
        }
        // Keep loading=true until permission diagnostics finish so the UI never flickers open
        checkPlayZonePermissions(coupleId, uid)
          .then((diag) => {
            if (!isMounted) return;
            if (!diag.ready && diag.deniedCollections.length > 0) {
              setLoadError(
                `PlayZone permissions are not published for: ${diag.deniedCollections.join(", ")}. Publish firebase/firestore.rules in Firebase Console and click Retry.`
              );
            } else {
              setLoadError(formatPlayZoneError(err));
            }
            setLoading(false);
          })
          .catch(() => {
            if (!isMounted) return;
            setLoadError(formatPlayZoneError(err));
            setLoading(false);
          });
      }
    );

    const unsubStats = subscribeToPlayZoneStats(
      coupleId,
      (nextStats) => {
        if (!isMounted) return;
        setStats(nextStats);
      },
      (err) => {
        if (!isMounted) return;
        if (process.env.NODE_ENV !== "production") {
          console.warn("[PlayZone] Stats listener error:", err);
        }
        setStats((prev) => prev ?? EMPTY_FALLBACK_STATS(coupleId));
        setOptionalWarning(formatPlayZoneError(err));
      }
    );

    const unsubDrops = subscribeToDrops(
      coupleId,
      (nextDrops) => {
        if (isMounted) setDrops(nextDrops);
      },
      (err) => {
        if (isMounted) {
          setOptionalWarning((prev) => prev ?? formatPlayZoneError(err));
        }
      }
    );

    const unsubRewards = subscribeToRewards(
      coupleId,
      (nextRewards) => {
        if (isMounted) setRewards(nextRewards);
      },
      (err) => {
        if (isMounted) {
          setOptionalWarning((prev) => prev ?? formatPlayZoneError(err));
        }
      }
    );

    const unsubLogs = subscribeToXpLogs(
      coupleId,
      (nextLogs) => {
        if (isMounted) setXpLogs(nextLogs);
      },
      (err) => {
        if (isMounted && process.env.NODE_ENV !== "production") {
          console.warn("[PlayZone] XP logs optional error:", err);
        }
      }
    );

    const unsubNotifs = subscribeToNotifications(
      coupleId,
      uid,
      (nextNotifs) => {
        if (isMounted) setNotifications(nextNotifs);
      },
      (err) => {
        if (isMounted && process.env.NODE_ENV !== "production") {
          console.warn("[PlayZone] Notifications optional error:", err);
        }
      }
    );

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
      unsubCouple();
      unsubMemories();
      unsubGames();
      unsubDrops();
      unsubStats();
      unsubRewards();
      unsubLogs();
      unsubNotifs();
    };
  }, [authLoading, coupleId, uid, retryNonce]);

  const tabBadges = useMemo(() => {
    if (!user) return { games: 0, drops: 0, rewards: 0, notifications: 0 };

    const pendingGames = games.filter((g) => {
      if (g.status === "completed") return false;
      switch (g.gameType) {
        case "tic_tac_toe":
          return g.ticTacToe?.currentTurnUid === user.uid;
        case "mini_ludo":
          return g.miniLudo?.currentTurnUid === user.uid;
        case "couple_bingo":
          return g.coupleBingo?.currentTurnUid === user.uid;
        case "connect_four":
          return g.connectFour?.currentTurnUid === user.uid;
        case "rock_paper_scissors":
          return !g.rockPaperScissors?.pendingChoices?.[user.uid];
        case "word_guess":
          return g.wordGuess?.guesserId === user.uid;
        case "memory_match":
          return g.memoryMatch?.currentTurnUid === user.uid;
        case "dots_and_boxes":
          return g.dotsAndBoxes?.currentTurnUid === user.uid;
        default:
          return false;
      }
    }).length;

    const unopenedDrops = drops.filter(
      (d) =>
        !d.opened &&
        (d.recipientId === "both" || d.recipientId === user.uid)
    ).length;

    const unreadNotifs = notifications.filter((n) => !n.read).length;

    return {
      games: pendingGames,
      drops: unopenedDrops,
      rewards: 0,
      notifications: unreadNotifs,
    };
  }, [games, drops, notifications, user]);

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-rose-400" />
        <p className="text-xs font-bold uppercase tracking-widest text-white/40">
          Loading PlayZone...
        </p>
      </div>
    );
  }

  if (!user || !profile?.coupleId) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8 backdrop-blur-xl space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
            <HeartHandshake className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-white">Connect With Your Partner</h2>
          <p className="text-xs text-white/60">
            PlayZone games, Mystery Drops, and Couple XP unlock as soon as you link your TwoFrames couple room.
          </p>
          <Link
            href="/connect"
            className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg"
          >
            Connect Partner →
          </Link>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-3xl border border-rose-400/30 bg-rose-500/10 p-8 backdrop-blur-xl space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-white">PlayZone Couldn&apos;t Load</h2>
          <p className="text-xs text-white/75 leading-relaxed">{loadError}</p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg hover:opacity-95 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/10 transition"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const effectiveStats = stats ?? EMPTY_FALLBACK_STATS(profile.coupleId);
  const levelInfo = getLevelInfo(effectiveStats.totalXp || 0);
  const partnerName = partner?.name || "Partner";
  const memberCount = couple?.memberIds?.length || 1;

  const handleNavigateTarget = (
    tab: PlayZoneTab,
    gameType?: GameType,
    gameId?: string
  ) => {
    setNavOverride({
      searchKey,
      tab,
      gameType: gameType ?? targetGameType,
      gameId: gameId ?? targetGameId,
    });
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      {optionalWarning && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <span>{optionalWarning}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="shrink-0 font-bold underline hover:text-white"
          >
            Retry
          </button>
        </div>
      )}

      {/* PlayZone Hero Banner */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-r from-[#210935]/90 via-[#140722]/95 to-[#260922]/90 p-6 md:p-8 backdrop-blur-xl shadow-2xl"
      >
        <div className="pointer-events-none absolute -top-12 -right-12 h-48 w-48 rounded-full bg-rose-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-12 h-48 w-48 rounded-full bg-purple-500/15 blur-3xl" />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-500/15 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-rose-300 mb-3">
              <Sparkles className="h-3 w-3" />
              Interactive Couple Ecosystem
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
              PLAYZONE — YOUR SHARED WORLD OF FUN.
            </h1>
            <p className="mt-1.5 text-sm text-white/60">
              Challenge {partnerName}, unbox Mystery Drops, level up together, and redeem Love Coupons.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300 block">
                Level {levelInfo.current.level} {levelInfo.current.badge}
              </span>
              <span className="text-sm font-black text-white">
                {effectiveStats.totalXp || 0} XP
              </span>
            </div>

            <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2">
              <Coins className="h-4 w-4 text-amber-300" />
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/70 block">
                  Coins
                </span>
                <span className="text-sm font-black text-amber-200">
                  {effectiveStats.coins || 0}
                </span>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* 4-Module Tab Navigation */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const badge = tabBadges[tab.id];

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-bold transition ${
                active
                  ? "border-rose-400/50 bg-gradient-to-r from-rose-500/25 to-purple-500/25 text-white shadow-lg"
                  : "border-white/10 bg-white/[0.04] text-white/60 hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? "text-rose-300" : "text-white/50"}`} />
              <span>{tab.label}</span>
              {badge > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Module Content */}
      {activeTab === "games" && (
        <DailyGamesModule
          coupleId={profile.coupleId}
          userId={user.uid}
          userName={profile.name}
          partnerId={partner?.uid}
          partnerName={partnerName}
          memberCount={memberCount}
          memories={memories}
          games={games}
          stats={effectiveStats}
          initialGameType={targetGameType}
          initialGameId={targetGameId}
        />
      )}

      {activeTab === "drops" && (
        <MysteryDropsModule
          coupleId={profile.coupleId}
          userId={user.uid}
          userName={profile.name}
          partnerId={partner?.uid}
          partnerName={partnerName}
          drops={drops}
          stats={effectiveStats}
        />
      )}

      {activeTab === "rewards" && (
        <XpRewardsModule
          coupleId={profile.coupleId}
          userId={user.uid}
          userName={profile.name}
          partnerId={partner?.uid}
          partnerName={partnerName}
          stats={effectiveStats}
          rewards={rewards}
          xpLogs={xpLogs}
        />
      )}

      {activeTab === "notifications" && (
        <NotificationsModule
          coupleId={profile.coupleId}
          userId={user.uid}
          notifications={notifications}
          onNavigateTarget={handleNavigateTarget}
        />
      )}
    </div>
  );
}
