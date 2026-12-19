import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminAuth,
  getAdminDb,
  isFirebaseAdminConfigured,
} from "@/lib/server/firebaseAdmin";
import {
  checkDistributedRateLimit,
  getClientIpKey,
} from "@/lib/server/security";
import { getLevelInfo } from "@/types/playzone";

interface AwardXpBody {
  coupleId?: string;
  action?: "game_complete" | "mystery_drop_open" | "daily_check_in";
  idempotencyKey?: string;
  gameId?: string;
  dropId?: string;
}

const AUTHORITATIVE_GAME_XP: Record<string, { win: number; play: number; coins: number }> = {
  tic_tac_toe: { win: 45, play: 25, coins: 30 },
  mini_ludo: { win: 70, play: 35, coins: 50 },
  couple_bingo: { win: 65, play: 35, coins: 45 },
  connect_four: { win: 60, play: 30, coins: 40 },
  rock_paper_scissors: { win: 50, play: 25, coins: 35 },
  word_guess: { win: 60, play: 25, coins: 40 },
  memory_match: { win: 65, play: 30, coins: 45 },
  dots_and_boxes: { win: 65, play: 30, coins: 45 },
};

export async function POST(req: NextRequest) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Firebase Admin SDK is not configured on the server." },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return NextResponse.json({ error: "Missing Authorization token." }, { status: 401 });
  }

  let uid: string;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: "Invalid Firebase ID token." }, { status: 401 });
  }

  const ipKey = getClientIpKey(req.headers);
  const rl = await checkDistributedRateLimit({
    key: `xp-award:${uid}:${ipKey}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many reward requests. Please wait before trying again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: AwardXpBody;
  try {
    body = (await req.json()) as AwardXpBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { coupleId, action, idempotencyKey, gameId, dropId } = body;
  if (
    typeof coupleId !== "string" ||
    !coupleId.trim() ||
    (action !== "game_complete" &&
      action !== "mystery_drop_open" &&
      action !== "daily_check_in") ||
    typeof idempotencyKey !== "string" ||
    !/^[a-zA-Z0-9:_-]{6,160}$/.test(idempotencyKey)
  ) {
    return NextResponse.json(
      { error: "Valid coupleId, action, and idempotencyKey are required." },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  const coupleSnap = await db.collection("couples").doc(coupleId).get();
  if (!coupleSnap.exists) {
    return NextResponse.json({ error: "Couple not found." }, { status: 404 });
  }
  const memberIds = (coupleSnap.data() as { memberIds?: string[] })?.memberIds || [];
  if (!memberIds.includes(uid)) {
    return NextResponse.json({ error: "Unauthorized couple membership." }, { status: 403 });
  }

  const idemRef = db.collection("playzone_idempotency").doc(idempotencyKey);
  const statsRef = db.collection("playzoneStats").doc(coupleId);

  try {
    const result = await db.runTransaction(async (tx) => {
      const idemSnap = await tx.get(idemRef);
      if (idemSnap.exists) {
        return { duplicate: true, xp: 0, coins: 0, leveledUpTo: null as number | null };
      }

      let awardXp = 0;
      let awardCoins = 0;
      let source = "PlayZone Activity";
      let incGames = false;
      let incDrops = false;
      let winnerId: string | null = null;

      if (action === "game_complete") {
        if (!gameId) throw new Error("BAD_REQUEST: gameId is required.");
        const gameRef = db.collection("playzoneGames").doc(gameId);
        const gameSnap = await tx.get(gameRef);
        if (!gameSnap.exists) throw new Error("NOT_FOUND: Game not found.");
        const game = gameSnap.data() as Record<string, unknown>;
        if (game.coupleId !== coupleId) throw new Error("FORBIDDEN: Couple mismatch.");
        const participants = (game.participants as string[]) || [];
        if (!participants.includes(uid)) throw new Error("FORBIDDEN: Not a participant.");
        if (game.status !== "completed") throw new Error("BAD_REQUEST: Match is not completed.");
        if (game.serverXpClaimed === true) {
          return { duplicate: true, xp: 0, coins: 0, leveledUpTo: null as number | null };
        }

        const gType = String(game.gameType || "");
        const table = AUTHORITATIVE_GAME_XP[gType] || { win: 40, play: 20, coins: 25 };
        const subKeyMap: Record<string, string> = {
          tic_tac_toe: "ticTacToe",
          mini_ludo: "miniLudo",
          couple_bingo: "coupleBingo",
          connect_four: "connectFour",
          rock_paper_scissors: "rockPaperScissors",
          word_guess: "wordGuess",
          memory_match: "memoryMatch",
          dots_and_boxes: "dotsAndBoxes",
        };
        const sub = (game[subKeyMap[gType]] as { winnerId?: string | null } | undefined) || {};
        const actualWinner = sub.winnerId || null;
        winnerId = actualWinner && actualWinner !== "tie" && actualWinner !== "BOT" ? actualWinner : null;
        const won = actualWinner === uid;
        awardXp = won ? table.win : table.play;
        awardCoins = won ? table.coins : Math.round(table.coins * 0.6);
        source = `${gType.replace(/_/g, " ")} Match`;
        incGames = true;

        tx.update(gameRef, {
          xpAwarded: true,
          serverXpClaimed: true,
          xpEarned: awardXp,
        });
      } else if (action === "mystery_drop_open") {
        if (!dropId) throw new Error("BAD_REQUEST: dropId is required.");
        const dropRef = db.collection("playzoneDrops").doc(dropId);
        const dropSnap = await tx.get(dropRef);
        if (!dropSnap.exists) throw new Error("NOT_FOUND: Drop not found.");
        const drop = dropSnap.data() as Record<string, unknown>;
        if (drop.coupleId !== coupleId) throw new Error("FORBIDDEN: Couple mismatch.");
        if (drop.openedBy && drop.openedBy !== uid) {
          throw new Error("FORBIDDEN: Drop already opened by partner.");
        }
        if (drop.serverRewardClaimed === true) {
          return { duplicate: true, xp: 0, coins: 0, leveledUpTo: null as number | null };
        }
        awardXp = Math.min(Math.max(Number(drop.bonusXp || 0), 0), 200);
        awardCoins = Math.min(Math.max(Number(drop.bonusCoins || 0), 0), 150);
        source = `Mystery Drop: ${String(drop.title || "Surprise")}`;
        incDrops = true;

        tx.update(dropRef, {
          opened: true,
          openedBy: uid,
          serverRewardClaimed: true,
          openedAt: FieldValue.serverTimestamp(),
        });
      } else {
        const today = new Date().toISOString().slice(0, 10);
        const statsCheck = await tx.get(statsRef);
        const checkIns =
          ((statsCheck.data()?.dailyCheckInDate as Record<string, string> | undefined) || {});
        if (checkIns[uid] === today) {
          return { duplicate: true, xp: 0, coins: 0, leveledUpTo: null as number | null };
        }
        awardXp = 25;
        awardCoins = 15;
        source = "Daily Check-In";
        tx.set(
          statsRef,
          {
            coupleId,
            dailyCheckInDate: { ...checkIns, [uid]: today },
          },
          { merge: true }
        );
      }

      const statsSnap = await tx.get(statsRef);
      const current = (statsSnap.data() as Record<string, unknown> | undefined) || {};
      const prevXp = Number(current.totalXp || 0);
      const nextXp = prevXp + awardXp;
      const nextCoins = Number(current.coins || 0) + awardCoins;
      const prevLevel = getLevelInfo(prevXp).current.level;
      const nextLevel = getLevelInfo(nextXp).current.level;
      const gamesPlayed = Number(current.gamesPlayed || 0) + (incGames ? 1 : 0);
      const dropsOpened = Number(current.dropsOpened || 0) + (incDrops ? 1 : 0);
      const memberXp = { ...((current.memberXp as Record<string, number>) || {}) };
      memberXp[uid] = (memberXp[uid] || 0) + awardXp;

      const gamesWon = { ...((current.gamesWon as Record<string, number>) || {}) };
      if (winnerId) {
        gamesWon[winnerId] = (gamesWon[winnerId] || 0) + 1;
      }

      const badges = new Set<string>((current.unlockedBadges as string[]) || []);
      if (gamesPlayed >= 1) badges.add("first_game");
      if (gamesPlayed >= 5) badges.add("five_games");
      if (dropsOpened >= 3) badges.add("treasure_hunter");
      if (nextLevel >= 5) badges.add("level_five");

      tx.set(
        statsRef,
        {
          coupleId,
          totalXp: nextXp,
          coins: nextCoins,
          memberXp,
          gamesPlayed,
          gamesWon,
          dropsOpened,
          unlockedBadges: Array.from(badges),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      tx.create(db.collection("playzoneXpLogs").doc(), {
        coupleId,
        userId: uid,
        amountXp: awardXp,
        amountCoins: awardCoins,
        source,
        idempotencyKey,
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.create(idemRef, {
        id: idempotencyKey,
        coupleId,
        userId: uid,
        action,
        xp: awardXp,
        coins: awardCoins,
        createdAt: FieldValue.serverTimestamp(),
      });

      return {
        duplicate: false,
        xp: awardXp,
        coins: awardCoins,
        leveledUpTo: nextLevel > prevLevel ? nextLevel : null,
      };
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to award XP.";
    if (msg.startsWith("BAD_REQUEST:")) {
      return NextResponse.json({ error: msg.slice(12).trim() }, { status: 400 });
    }
    if (msg.startsWith("NOT_FOUND:")) {
      return NextResponse.json({ error: msg.slice(10).trim() }, { status: 404 });
    }
    if (msg.startsWith("FORBIDDEN:")) {
      return NextResponse.json({ error: msg.slice(10).trim() }, { status: 403 });
    }
    return NextResponse.json({ error: "Server error awarding XP." }, { status: 500 });
  }
}
