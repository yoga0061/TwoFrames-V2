import {
  collection,
  doc,
  addDoc,
  getDoc,
  setDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  writeBatch,
  getDocs,
  limit,
  type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseDb } from "./firebase";
import { uploadToCloudinary } from "./cloudinary";
import { dispatchPartnerNotificationViaApi } from "./notifications/fcmClient";
import { getTodayDateString, toSafeMillis } from "./utils";
import {
  ARCADE_GAME_TYPES,
  DAILY_MYSTERY_REWARDS,
  PLAYZONE_LEVELS,
  getLevelInfo,
  type AppNotification,
  type CatalogReward,
  type DropRarity,
  type DropRewardType,
  type DropUnlockCondition,
  type NotificationCategory,
  type NotificationType,
  type PlayZoneDrop,
  type PlayZoneGame,
  type PlayZoneReward,
  type PlayZoneStats,
  type PlayZoneTab,
  type PlayZoneXpLog,
  type GameType,
} from "@/types";

// ── Notifications ──
export async function createNotification(input: {
  coupleId: string;
  recipientId: string;
  senderId: string;
  type: NotificationType;
  title: string;
  body: string;
  category?: NotificationCategory;
  deepLink?: string;
  linkTab?: PlayZoneTab;
  gameType?: GameType;
  gameId?: string;
  roomId?: string;
}): Promise<void> {
  const db = getFirebaseDb();
  if (input.recipientId !== "all" && input.recipientId !== input.senderId) {
    const triggerMap = {
      game_invite: "game_invite",
      game_turn: "game_turn",
      game_result: "game_result",
      mystery_drop: "mystery_drop_sent",
      reward_redeemed: "reward_redeemed",
      level_up: "level_up",
      chat_message: "partner_future_message",
      room_invite: "partner_future_message",
      room_joined: "partner_future_message",
      message_reply: "partner_future_message",
      room_game_invite: "game_invite",
    } as const;

    const apiRes = await dispatchPartnerNotificationViaApi({
      coupleId: input.coupleId,
      recipientId: input.recipientId,
      triggerCondition: triggerMap[input.type],
      deepLink: input.deepLink,
      linkTab: input.linkTab,
      gameType: input.gameType,
      gameId: input.gameId,
      customTitle: input.title,
      customBody: input.body,
    });
    if (apiRes.ok) {
      return;
    }
  }

  await addDoc(collection(db, "notifications"), {
    coupleId: input.coupleId,
    recipientId: input.recipientId,
    senderId: input.senderId,
    type: input.type,
    title: input.title,
    body: input.body,
    ...(input.category ? { category: input.category } : {}),
    ...(input.deepLink ? { deepLink: input.deepLink } : {}),
    ...(input.roomId ? { roomId: input.roomId } : {}),
    linkTab: input.linkTab ?? "games",
    gameType: input.gameType ?? null,
    gameId: input.gameId ?? null,
    read: false,
    createdAt: serverTimestamp(),
  });
}

export function subscribeToNotifications(
  coupleId: string,
  userId: string,
  callback: (items: AppNotification[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const personalQ = query(
    collection(db, "notifications"),
    where("coupleId", "==", coupleId),
    where("recipientId", "==", userId)
  );
  const coupleAllQ = query(
    collection(db, "notifications"),
    where("coupleId", "==", coupleId),
    where("recipientId", "==", "all")
  );

  let personalItems: AppNotification[] = [];
  let allItems: AppNotification[] = [];

  const emitMerged = () => {
    const mergedMap = new Map<string, AppNotification>();
    [...personalItems, ...allItems].forEach((n) => mergedMap.set(n.id, n));
    const sorted = Array.from(mergedMap.values())
      .sort((a, b) => toSafeMillis(b.createdAt) - toSafeMillis(a.createdAt))
      .slice(0, 50);
    callback(sorted);
  };

  const handleErr = (err: Error) => {
    if (process.env.NODE_ENV !== "production") {
      console.warn("Notifications subscription warning:", err);
    }
    onError?.(err);
  };

  const unsubPersonal = onSnapshot(
    personalQ,
    (snap) => {
      personalItems = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AppNotification);
      emitMerged();
    },
    handleErr
  );

  const unsubAll = onSnapshot(
    coupleAllQ,
    (snap) => {
      allItems = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AppNotification);
      emitMerged();
    },
    handleErr
  );

  return () => {
    unsubPersonal();
    unsubAll();
  };
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await updateDoc(doc(getFirebaseDb(), "notifications", notificationId), {
    read: true,
  });
}

export async function markAllNotificationsRead(
  coupleId: string,
  userId: string
): Promise<void> {
  const db = getFirebaseDb();
  const [personalSnap, allSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, "notifications"),
        where("coupleId", "==", coupleId),
        where("recipientId", "==", userId)
      )
    ),
    getDocs(
      query(
        collection(db, "notifications"),
        where("coupleId", "==", coupleId),
        where("recipientId", "==", "all")
      )
    ),
  ]);

  const batch = writeBatch(db);
  let count = 0;

  [...personalSnap.docs, ...allSnap.docs].forEach((d) => {
    const data = d.data() as AppNotification;
    if (!data.read) {
      batch.update(d.ref, { read: true });
      count++;
    }
  });

  if (count > 0) {
    await batch.commit();
  }
}

export async function checkPlayZonePermissions(
  coupleId: string,
  userId: string
): Promise<{
  ready: boolean;
  deniedCollections: string[];
}> {
  const db = getFirebaseDb();
  const checks: { name: string; run: () => Promise<unknown> }[] = [
    {
      name: "playzoneGames",
      run: () =>
        getDocs(query(collection(db, "playzoneGames"), where("coupleId", "==", coupleId), limit(1))),
    },
    {
      name: "playzoneStats",
      run: () => getDoc(doc(db, "playzoneStats", coupleId)),
    },
    {
      name: "playzoneDrops",
      run: () =>
        getDocs(query(collection(db, "playzoneDrops"), where("coupleId", "==", coupleId), limit(1))),
    },
    {
      name: "playzoneRewards",
      run: () =>
        getDocs(query(collection(db, "playzoneRewards"), where("coupleId", "==", coupleId), limit(1))),
    },
    {
      name: "playzoneXpLogs",
      run: () =>
        getDocs(query(collection(db, "playzoneXpLogs"), where("coupleId", "==", coupleId), limit(1))),
    },
    {
      name: "notifications",
      run: () =>
        getDocs(
          query(
            collection(db, "notifications"),
            where("coupleId", "==", coupleId),
            where("recipientId", "==", userId),
            limit(1)
          )
        ),
    },
  ];

  const deniedCollections: string[] = [];
  await Promise.all(
    checks.map(async (c) => {
      try {
        await c.run();
      } catch (err) {
        const code = (err as { code?: string })?.code || "";
        const msg = err instanceof Error ? err.message : "";
        if (
          code === "permission-denied" ||
          msg.toLowerCase().includes("missing or insufficient permissions")
        ) {
          deniedCollections.push(c.name);
        }
      }
    })
  );

  return {
    ready: deniedCollections.length === 0,
    deniedCollections,
  };
}

// ── PlayZone Stats & XP Engine ──
function createDefaultStats(coupleId: string): PlayZoneStats {
  return {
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
    updatedAt: Timestamp.now(),
  };
}

export async function ensurePlayZoneStats(coupleId: string): Promise<PlayZoneStats> {
  const db = getFirebaseDb();
  const ref = doc(db, "playzoneStats", coupleId);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return snap.data() as PlayZoneStats;
  }
  const initial = createDefaultStats(coupleId);
  await setDoc(ref, { ...initial, updatedAt: serverTimestamp() });
  return initial;
}

export function subscribeToPlayZoneStats(
  coupleId: string,
  callback: (stats: PlayZoneStats) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  return onSnapshot(
    doc(db, "playzoneStats", coupleId),
    (snap) => {
      if (snap.exists()) {
        callback(snap.data() as PlayZoneStats);
      } else {
        callback(createDefaultStats(coupleId));
      }
    },
    (err) => {
      if (process.env.NODE_ENV !== "production") {
        console.warn("PlayZone stats subscription warning:", err);
      }
      onError?.(err);
    }
  );
}

export function subscribeToXpLogs(
  coupleId: string,
  callback: (logs: PlayZoneXpLog[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(collection(db, "playzoneXpLogs"), where("coupleId", "==", coupleId));

  return onSnapshot(
    q,
    (snap) => {
      const logs = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as PlayZoneXpLog)
        .sort((a, b) => toSafeMillis(b.createdAt) - toSafeMillis(a.createdAt))
        .slice(0, 30);
      callback(logs);
    },
    (err) => {
      if (process.env.NODE_ENV !== "production") {
        console.warn("XP logs subscription warning:", err);
      }
      onError?.(err);
    }
  );
}

export async function awardCoupleXp(params: {
  coupleId: string;
  userId: string;
  xp: number;
  coins: number;
  source: string;
  incrementGamesPlayed?: boolean;
  winnerId?: string | null;
  incrementDropsOpened?: boolean;
  badgeCandidates?: string[];
  reactionMsCandidate?: number;
}): Promise<{ leveledUpTo: number | null }> {
  const db = getFirebaseDb();
  const statsRef = doc(db, "playzoneStats", params.coupleId);

  let leveledUpTo: number | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(statsRef);
    const current: PlayZoneStats = snap.exists()
      ? (snap.data() as PlayZoneStats)
      : createDefaultStats(params.coupleId);

    const prevLevel = getLevelInfo(current.totalXp || 0).current.level;
    const nextTotalXp = (current.totalXp || 0) + params.xp;
    const nextCoins = (current.coins || 0) + params.coins;
    const nextLevel = getLevelInfo(nextTotalXp).current.level;

    if (nextLevel > prevLevel) {
      leveledUpTo = nextLevel;
    }

    const memberXp = { ...(current.memberXp || {}) };
    memberXp[params.userId] = (memberXp[params.userId] || 0) + params.xp;

    const gamesPlayed = (current.gamesPlayed || 0) + (params.incrementGamesPlayed ? 1 : 0);
    const dropsOpened = (current.dropsOpened || 0) + (params.incrementDropsOpened ? 1 : 0);

    const gamesWon = { ...(current.gamesWon || {}) };
    if (params.winnerId && params.winnerId !== "tie") {
      gamesWon[params.winnerId] = (gamesWon[params.winnerId] || 0) + 1;
    }

    const bestReactionMs = { ...(current.bestReactionMs || {}) };
    if (
      typeof params.reactionMsCandidate === "number" &&
      params.reactionMsCandidate > 0
    ) {
      const prevBest = bestReactionMs[params.userId];
      if (!prevBest || params.reactionMsCandidate < prevBest) {
        bestReactionMs[params.userId] = params.reactionMsCandidate;
      }
    }

    const badges = new Set<string>(current.unlockedBadges || []);
    (params.badgeCandidates || []).forEach((b) => badges.add(b));
    if (gamesPlayed >= 1) badges.add("first_game");
    if (gamesPlayed >= 5) badges.add("five_games");
    if (dropsOpened >= 3) badges.add("treasure_hunter");
    if (nextLevel >= 5) badges.add("level_five");

    tx.set(
      statsRef,
      {
        ...current,
        coupleId: params.coupleId,
        totalXp: nextTotalXp,
        coins: nextCoins,
        memberXp,
        gamesPlayed,
        gamesWon,
        dropsOpened,
        bestReactionMs,
        unlockedBadges: Array.from(badges),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  await addDoc(collection(db, "playzoneXpLogs"), {
    coupleId: params.coupleId,
    userId: params.userId,
    amountXp: params.xp,
    amountCoins: params.coins,
    source: params.source,
    createdAt: serverTimestamp(),
  });

  if (leveledUpTo !== null) {
    const levelTier = PLAYZONE_LEVELS.find((l) => l.level === leveledUpTo);
    await createNotification({
      coupleId: params.coupleId,
      recipientId: "all",
      senderId: params.userId,
      type: "level_up",
      title: `Couple Level ${leveledUpTo} Unlocked!`,
      body: `You leveled up to ${levelTier?.title ?? `Level ${leveledUpTo}`}! Keep playing together.`,
      linkTab: "rewards",
    });
  }

  return { leveledUpTo };
}

export async function claimDailyCheckIn(
  coupleId: string,
  userId: string
): Promise<{ xp: number; coins: number }> {
  const db = getFirebaseDb();
  const statsRef = doc(db, "playzoneStats", coupleId);
  const today = getTodayDateString();

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(statsRef);
    const current: PlayZoneStats = snap.exists()
      ? (snap.data() as PlayZoneStats)
      : createDefaultStats(coupleId);

    const checkIns = { ...(current.dailyCheckInDate || {}) };
    if (checkIns[userId] === today) {
      throw new Error("You already claimed today's PlayZone check-in!");
    }
    checkIns[userId] = today;

    tx.set(
      statsRef,
      {
        ...current,
        coupleId,
        dailyCheckInDate: checkIns,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  await awardCoupleXp({
    coupleId,
    userId,
    xp: 25,
    coins: 20,
    source: "Daily PlayZone Check-In",
  });

  return { xp: 25, coins: 20 };
}

// ── PlayZone Games Subscriptions ──
export function subscribeToPlayZoneGames(
  coupleId: string,
  callback: (games: PlayZoneGame[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(collection(db, "playzoneGames"), where("coupleId", "==", coupleId));

  return onSnapshot(
    q,
    (snap) => {
      const games = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as PlayZoneGame)
        .filter((g) => ARCADE_GAME_TYPES.includes(g.gameType))
        .sort((a, b) => toSafeMillis(b.updatedAt) - toSafeMillis(a.updatedAt))
        .slice(0, 50);
      callback(games);
    },
    (err) => {
      if (process.env.NODE_ENV !== "production") {
        console.warn("PlayZone games subscription warning:", err);
      }
      onError?.(err);
    }
  );
}

// ── Mystery Drops ──
export function subscribeToDrops(
  coupleId: string,
  callback: (drops: PlayZoneDrop[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(collection(db, "playzoneDrops"), where("coupleId", "==", coupleId));

  return onSnapshot(
    q,
    (snap) => {
      const drops = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as PlayZoneDrop)
        .sort((a, b) => toSafeMillis(b.createdAt) - toSafeMillis(a.createdAt));
      callback(drops);
    },
    (err) => {
      if (process.env.NODE_ENV !== "production") {
        console.warn("PlayZone drops subscription warning:", err);
      }
      onError?.(err);
    }
  );
}

export async function claimDailyMysteryDrop(
  coupleId: string,
  userId: string
): Promise<string> {
  const db = getFirebaseDb();
  const statsRef = doc(db, "playzoneStats", coupleId);
  const today = getTodayDateString();

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(statsRef);
    const current: PlayZoneStats = snap.exists()
      ? (snap.data() as PlayZoneStats)
      : createDefaultStats(coupleId);

    const claimed = { ...(current.dailyDropClaimedDate || {}) };
    if (claimed[userId] === today) {
      throw new Error("You already spawned today's Mystery Chest!");
    }
    claimed[userId] = today;

    tx.set(
      statsRef,
      {
        ...current,
        coupleId,
        dailyDropClaimedDate: claimed,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  const pick =
    DAILY_MYSTERY_REWARDS[Math.floor(Math.random() * DAILY_MYSTERY_REWARDS.length)];

  const dropRef = await addDoc(collection(db, "playzoneDrops"), {
    coupleId,
    type: "daily_chest",
    senderId: "system",
    recipientId: "both",
    title: pick.title,
    clue: pick.clue,
    rarity: pick.rarity,
    rewardType: pick.rewardType,
    secretContent: pick.secretContent,
    secretImageUrl: null,
    bonusXp: pick.bonusXp,
    bonusCoins: pick.bonusCoins,
    unlockCondition: "instant",
    unlockAt: null,
    opened: false,
    openedBy: null,
    openedAt: null,
    createdAt: serverTimestamp(),
  });

  return dropRef.id;
}

export async function createPartnerMysteryDrop(params: {
  coupleId: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  title: string;
  clue: string;
  rarity: DropRarity;
  rewardType: DropRewardType;
  secretContent: string;
  imageFile?: File | null;
  unlockCondition: DropUnlockCondition;
  unlockAt?: Date | null;
}): Promise<string> {
  const db = getFirebaseDb();
  let secretImageUrl: string | null = null;
  if (params.imageFile) {
    secretImageUrl = await uploadToCloudinary(params.imageFile);
  }

  const bonusMap: Record<DropRarity, { xp: number; coins: number }> = {
    sweet: { xp: 30, coins: 20 },
    spark: { xp: 50, coins: 35 },
    rare: { xp: 75, coins: 50 },
    mythic: { xp: 120, coins: 80 },
  };
  const bonus = bonusMap[params.rarity];

  const dropRef = await addDoc(collection(db, "playzoneDrops"), {
    coupleId: params.coupleId,
    type: "partner_surprise",
    senderId: params.senderId,
    recipientId: params.recipientId,
    title: params.title.trim(),
    clue: params.clue.trim(),
    rarity: params.rarity,
    rewardType: params.rewardType,
    secretContent: params.secretContent.trim(),
    secretImageUrl,
    bonusXp: bonus.xp,
    bonusCoins: bonus.coins,
    unlockCondition: params.unlockCondition,
    unlockAt: params.unlockAt ? Timestamp.fromDate(params.unlockAt) : null,
    opened: false,
    openedBy: null,
    openedAt: null,
    createdAt: serverTimestamp(),
  });

  if (params.recipientId && params.recipientId !== params.senderId) {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: params.recipientId,
      senderId: params.senderId,
      type: "mystery_drop",
      title: "New Mystery Drop Arrived!",
      body: `${params.senderName} dropped a ${params.rarity.toUpperCase()} Mystery Box: "${params.title.trim()}"`,
      linkTab: "drops",
    });
  }

  return dropRef.id;
}

export async function openMysteryDrop(params: {
  dropId: string;
  coupleId: string;
  userId: string;
  userName: string;
  stats: PlayZoneStats;
}): Promise<PlayZoneDrop> {
  const db = getFirebaseDb();
  const dropRef = doc(db, "playzoneDrops", params.dropId);
  let openedDrop!: PlayZoneDrop;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(dropRef);
    if (!snap.exists()) throw new Error("Mystery Drop not found");

    const drop = { id: snap.id, ...snap.data() } as PlayZoneDrop;
    if (drop.opened) {
      throw new Error("This Mystery Drop has already been opened!");
    }

    if (drop.unlockCondition === "play_game" && (params.stats.gamesPlayed || 0) < 1) {
      throw new Error("Play at least 1 Daily Game to unlock this Mystery Drop!");
    }
    if (drop.unlockCondition === "time_locked" && drop.unlockAt) {
      const unlockMs = toSafeMillis(drop.unlockAt);
      if (Date.now() < unlockMs) {
        throw new Error("This Mystery Drop is still time-locked!");
      }
    }

    tx.update(dropRef, {
      opened: true,
      openedBy: params.userId,
      openedAt: serverTimestamp(),
    });

    openedDrop = {
      ...drop,
      opened: true,
      openedBy: params.userId,
      openedAt: Timestamp.now(),
    };
  });

  await awardCoupleXp({
    coupleId: params.coupleId,
    userId: params.userId,
    xp: openedDrop.bonusXp,
    coins: openedDrop.bonusCoins,
    source: `Mystery Drop: ${openedDrop.title}`,
    incrementDropsOpened: true,
  });

  if (
    openedDrop.senderId !== "system" &&
    openedDrop.senderId !== params.userId
  ) {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: openedDrop.senderId,
      senderId: params.userId,
      type: "mystery_drop",
      title: "Mystery Drop Opened!",
      body: `${params.userName} just unboxed "${openedDrop.title}"!`,
      linkTab: "drops",
    });
  }

  return openedDrop;
}

// ── XP & Rewards ──
export function subscribeToRewards(
  coupleId: string,
  callback: (rewards: PlayZoneReward[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(collection(db, "playzoneRewards"), where("coupleId", "==", coupleId));

  return onSnapshot(
    q,
    (snap) => {
      const rewards = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as PlayZoneReward)
        .sort((a, b) => toSafeMillis(b.createdAt) - toSafeMillis(a.createdAt));
      callback(rewards);
    },
    (err) => {
      if (process.env.NODE_ENV !== "production") {
        console.warn("Rewards subscription warning:", err);
      }
      onError?.(err);
    }
  );
}

export async function redeemCatalogReward(params: {
  coupleId: string;
  userId: string;
  userName: string;
  partnerId?: string;
  reward: CatalogReward;
}): Promise<void> {
  const db = getFirebaseDb();
  const statsRef = doc(db, "playzoneStats", params.coupleId);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(statsRef);
    const current: PlayZoneStats = snap.exists()
      ? (snap.data() as PlayZoneStats)
      : createDefaultStats(params.coupleId);

    if ((current.coins || 0) < params.reward.costCoins) {
      throw new Error(`Not enough Love Coins! Need ${params.reward.costCoins} coins.`);
    }

    tx.update(statsRef, {
      coins: (current.coins || 0) - params.reward.costCoins,
      updatedAt: serverTimestamp(),
    });
  });

  await addDoc(collection(db, "playzoneRewards"), {
    coupleId: params.coupleId,
    rewardId: params.reward.rewardId,
    title: params.reward.title,
    description: params.reward.description,
    emoji: params.reward.emoji,
    costCoins: params.reward.costCoins,
    kind: "catalog",
    redeemedBy: params.userId,
    status: "redeemed",
    createdBy: params.userId,
    redeemedAt: serverTimestamp(),
    fulfilledAt: null,
    createdAt: serverTimestamp(),
  });

  if (params.partnerId && params.partnerId !== params.userId) {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: params.partnerId,
      senderId: params.userId,
      type: "reward_redeemed",
      title: "Love Coupon Redeemed!",
      body: `${params.userName} redeemed "${params.reward.title}" ${params.reward.emoji}`,
      linkTab: "rewards",
    });
  }
}

export async function createCustomReward(params: {
  coupleId: string;
  userId: string;
  title: string;
  description: string;
  emoji: string;
  costCoins: number;
}): Promise<void> {
  const db = getFirebaseDb();
  await addDoc(collection(db, "playzoneRewards"), {
    coupleId: params.coupleId,
    rewardId: `custom_${Date.now()}`,
    title: params.title.trim(),
    description: params.description.trim(),
    emoji: params.emoji || "🎁",
    costCoins: Math.max(10, Math.round(params.costCoins)),
    kind: "custom",
    redeemedBy: null,
    status: "available",
    createdBy: params.userId,
    redeemedAt: null,
    fulfilledAt: null,
    createdAt: serverTimestamp(),
  });
}

export async function redeemCustomReward(params: {
  coupleId: string;
  rewardDocId: string;
  userId: string;
  userName: string;
  partnerId?: string;
}): Promise<void> {
  const db = getFirebaseDb();
  const statsRef = doc(db, "playzoneStats", params.coupleId);
  const rewardRef = doc(db, "playzoneRewards", params.rewardDocId);
  let title = "Custom Reward";
  let emoji = "🎁";

  await runTransaction(db, async (tx) => {
    const [statsSnap, rewardSnap] = await Promise.all([
      tx.get(statsRef),
      tx.get(rewardRef),
    ]);
    if (!rewardSnap.exists()) throw new Error("Reward not found");
    const reward = rewardSnap.data() as PlayZoneReward;
    if (reward.status !== "available") throw new Error("Reward already redeemed!");

    const current: PlayZoneStats = statsSnap.exists()
      ? (statsSnap.data() as PlayZoneStats)
      : createDefaultStats(params.coupleId);

    if ((current.coins || 0) < reward.costCoins) {
      throw new Error(`Need ${reward.costCoins} Love Coins to redeem.`);
    }

    title = reward.title;
    emoji = reward.emoji;

    tx.update(statsRef, {
      coins: (current.coins || 0) - reward.costCoins,
      updatedAt: serverTimestamp(),
    });
    tx.update(rewardRef, {
      status: "redeemed",
      redeemedBy: params.userId,
      redeemedAt: serverTimestamp(),
    });
  });

  if (params.partnerId && params.partnerId !== params.userId) {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: params.partnerId,
      senderId: params.userId,
      type: "reward_redeemed",
      title: "Custom Coupon Redeemed!",
      body: `${params.userName} redeemed "${title}" ${emoji}`,
      linkTab: "rewards",
    });
  }
}

export async function fulfillReward(rewardDocId: string): Promise<void> {
  await updateDoc(doc(getFirebaseDb(), "playzoneRewards", rewardDocId), {
    status: "fulfilled",
    fulfilledAt: serverTimestamp(),
  });
}
