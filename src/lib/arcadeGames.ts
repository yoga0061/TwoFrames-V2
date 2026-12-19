import {
  collection,
  doc,
  addDoc,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { getFirebaseDb } from "./firebase";
import { awardCoupleXp, createNotification } from "./playzone";
import {
  applyDotsAndBoxesMove,
  applyLudoMove,
  checkBingoWinner,
  checkConnectFourWinner,
  checkTicTacToeWinner,
  dropConnectFourDisc,
  generateBingoCard,
  getValidLudoTokenMoves,
  pickConnectFourBotCol,
  pickDotsAndBoxesBotMove,
  pickTicTacToeBotMove,
  resolveRpsRound,
  shuffleCopy,
} from "./arcadeLogic";
import {
  BINGO_MOMENTS,
  MEMORY_MATCH_SYMBOLS,
  WORD_GUESS_BANK,
  type GameMode,
  type MemoryCardItem,
  type PlayZoneGame,
  type RpsChoice,
  type WordGuessCategory,
} from "@/types/playzone";
import type { DailyMemory } from "@/types";

// Helper to award XP once per completed match (guarded by game.xpAwarded inside tx)
async function awardMatchXpOnce(params: {
  coupleId: string;
  userId: string;
  xp: number;
  coins: number;
  source: string;
  winnerId: string | null;
  badgeCandidates?: string[];
}): Promise<void> {
  await awardCoupleXp({
    coupleId: params.coupleId,
    userId: params.userId,
    xp: params.xp,
    coins: params.coins,
    source: params.source,
    incrementGamesPlayed: true,
    winnerId:
      params.winnerId && params.winnerId !== "tie" && params.winnerId !== "BOT"
        ? params.winnerId
        : null,
    badgeCandidates: params.badgeCandidates,
  });
}

// ── 1. Tic Tac Toe ──
export async function createTicTacToeGame(params: {
  coupleId: string;
  creatorId: string;
  creatorName: string;
  partnerId?: string;
  mode: GameMode;
}): Promise<string> {
  const db = getFirebaseDb();
  const opponent = params.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
  const participants = opponent === "BOT" ? [params.creatorId] : [params.creatorId, opponent];

  const ref = await addDoc(collection(db, "playzoneGames"), {
    coupleId: params.coupleId,
    gameType: "tic_tac_toe",
    status: "in_progress",
    createdBy: params.creatorId,
    participants,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    xpAwarded: false,
    ticTacToe: {
      mode: opponent === "BOT" ? "solo" : "multiplayer",
      board: Array(9).fill(null),
      symbols: { [params.creatorId]: "X", [opponent]: "O" },
      currentTurnUid: params.creatorId,
      winningLine: null,
      winnerId: null,
    },
  });

  if (opponent !== "BOT") {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: opponent,
      senderId: params.creatorId,
      type: "game_invite",
      title: "Tic Tac Toe Match!",
      body: `${params.creatorName} challenged you to Tic Tac Toe!`,
      linkTab: "games",
      gameType: "tic_tac_toe",
      gameId: ref.id,
    });
  }
  return ref.id;
}

export async function makeTicTacToeMove(params: {
  gameId: string;
  userId: string;
  userName: string;
  partnerId?: string;
  cellIndex: number;
}): Promise<void> {
  const db = getFirebaseDb();
  const gameRef = doc(db, "playzoneGames", params.gameId);

  let completedInfo: {
    coupleId: string;
    winnerId: string | null;
    xp: number;
  } | null = null;
  let notifyTurnPartner: string | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Match not found");
    const game = snap.data() as PlayZoneGame;
    const ttt = game.ticTacToe;
    if (!ttt || game.status === "completed") return;
    if (ttt.currentTurnUid !== params.userId) {
      throw new Error("Wait for your partner's turn!");
    }
    if (ttt.board[params.cellIndex] !== null) return;

    let nextBoard = [...ttt.board];
    nextBoard[params.cellIndex] = params.userId;

    let check = checkTicTacToeWinner(nextBoard);
    const opponent =
      ttt.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
    let nextTurn = opponent;

    // If solo vs BOT and match isn't over, play BOT reply immediately
    if (ttt.mode === "solo" && !check.winner) {
      const botIdx = pickTicTacToeBotMove(nextBoard, "BOT", params.userId);
      if (botIdx !== -1) {
        nextBoard = [...nextBoard];
        nextBoard[botIdx] = "BOT";
        check = checkTicTacToeWinner(nextBoard);
      }
      nextTurn = params.userId;
    }

    const isDone = Boolean(check.winner);
    const shouldAward = isDone && !game.xpAwarded;
    const xp = check.winner === params.userId ? 45 : 25;

    if (shouldAward) {
      completedInfo = {
        coupleId: game.coupleId,
        winnerId: check.winner,
        xp,
      };
    } else if (!isDone && ttt.mode === "multiplayer" && opponent !== "BOT") {
      notifyTurnPartner = opponent;
    }

    tx.update(gameRef, {
      status: isDone ? "completed" : "in_progress",
      completedAt: isDone ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
      xpAwarded: game.xpAwarded || shouldAward,
      xpEarned: shouldAward ? xp : game.xpEarned ?? null,
      ticTacToe: {
        ...ttt,
        board: nextBoard,
        currentTurnUid: isDone ? ttt.currentTurnUid : nextTurn,
        winningLine: check.line,
        winnerId: check.winner,
      },
    });
  });

  if (completedInfo) {
    const info = completedInfo as {
      coupleId: string;
      winnerId: string | null;
      xp: number;
    };
    await awardMatchXpOnce({
      coupleId: info.coupleId,
      userId: params.userId,
      xp: info.xp,
      coins: Math.round(info.xp * 0.7),
      source: "Tic Tac Toe Match",
      winnerId: info.winnerId,
    });
    if (params.partnerId && params.partnerId !== params.userId) {
      await createNotification({
        coupleId: info.coupleId,
        recipientId: params.partnerId,
        senderId: params.userId,
        type: "game_result",
        title: "Tic Tac Toe Finished!",
        body:
          info.winnerId === "tie"
            ? `Tic Tac Toe ended in a draw!`
            : `${params.userName} finished the Tic Tac Toe match!`,
        linkTab: "games",
        gameType: "tic_tac_toe",
        gameId: params.gameId,
      });
    }
  } else if (notifyTurnPartner) {
    const snap = await runTransaction(db, async (tx) => tx.get(gameRef));
    const coupleId = (snap.data() as PlayZoneGame)?.coupleId;
    if (coupleId) {
      await createNotification({
        coupleId,
        recipientId: notifyTurnPartner,
        senderId: params.userId,
        type: "game_turn",
        title: "Your Turn in Tic Tac Toe!",
        body: `${params.userName} placed their mark.`,
        linkTab: "games",
        gameType: "tic_tac_toe",
        gameId: params.gameId,
      });
    }
  }
}

// ── 2. Mini Ludo ──
export async function createMiniLudoGame(params: {
  coupleId: string;
  creatorId: string;
  creatorName: string;
  partnerId?: string;
  mode: GameMode;
}): Promise<string> {
  const db = getFirebaseDb();
  const opponent = params.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
  const participants = opponent === "BOT" ? [params.creatorId] : [params.creatorId, opponent];

  const ref = await addDoc(collection(db, "playzoneGames"), {
    coupleId: params.coupleId,
    gameType: "mini_ludo",
    status: "in_progress",
    createdBy: params.creatorId,
    participants,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    xpAwarded: false,
    miniLudo: {
      mode: opponent === "BOT" ? "solo" : "multiplayer",
      tokens: {
        [params.creatorId]: [-1, -1, -1, -1],
        [opponent]: [-1, -1, -1, -1],
      },
      currentTurnUid: params.creatorId,
      lastRoll: null,
      mustMove: false,
      lastEvent: "Roll 1 or 6 to deploy any of your 4 tokens!",
      winnerId: null,
    },
  });

  if (opponent !== "BOT") {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: opponent,
      senderId: params.creatorId,
      type: "game_invite",
      title: "Mini Ludo Race!",
      body: `${params.creatorName} opened a Mini Ludo board. Roll the dice!`,
      linkTab: "games",
      gameType: "mini_ludo",
      gameId: ref.id,
    });
  }
  return ref.id;
}

export async function rollMiniLudoDice(params: {
  gameId: string;
  userId: string;
  partnerId?: string;
}): Promise<number> {
  const db = getFirebaseDb();
  const gameRef = doc(db, "playzoneGames", params.gameId);
  const roll = 1 + Math.floor(Math.random() * 6);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Match not found");
    const game = snap.data() as PlayZoneGame;
    const ludo = game.miniLudo;
    if (!ludo || game.status === "completed") return;
    if (ludo.currentTurnUid !== params.userId) {
      throw new Error("Wait for your turn!");
    }
    if (ludo.mustMove) return;

    const myTokens = ludo.tokens[params.userId] || [-1, -1];
    const validMoves = getValidLudoTokenMoves(myTokens, roll);
    const opponent =
      ludo.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";

    if (validMoves.length > 0) {
      tx.update(gameRef, {
        updatedAt: serverTimestamp(),
        miniLudo: {
          ...ludo,
          lastRoll: roll,
          mustMove: true,
          lastEvent: `Rolled a ${roll}! Pick a glowing token to move.`,
        },
      });
      return;
    }

    // No valid move: pass turn (or run BOT turn if solo)
    if (ludo.mode === "solo") {
      let botTokens = [...(ludo.tokens["BOT"] || [-1, -1])];
      let humanTokens = [...myTokens];
      const botRoll = 1 + Math.floor(Math.random() * 6);
      const botValid = getValidLudoTokenMoves(botTokens, botRoll);
      let eventMsg = `You rolled ${roll} (no moves). Bot rolled ${botRoll}.`;
      let botWon = false;

      if (botValid.length > 0) {
        const moveRes = applyLudoMove({
          playerTokens: botTokens,
          opponentTokens: humanTokens,
          playerIndex: 1,
          tokenIndex: botValid[0],
          roll: botRoll,
        });
        botTokens = moveRes.nextPlayerTokens;
        humanTokens = moveRes.nextOpponentTokens;
        botWon = moveRes.won;
        eventMsg = moveRes.bumpedOpponent
          ? `You rolled ${roll}. Bot rolled ${botRoll} and bumped your token!`
          : `You rolled ${roll}. Bot rolled ${botRoll} and moved.`;
      }

      tx.update(gameRef, {
        status: botWon ? "completed" : "in_progress",
        completedAt: botWon ? serverTimestamp() : null,
        updatedAt: serverTimestamp(),
        miniLudo: {
          ...ludo,
          tokens: { [params.userId]: humanTokens, BOT: botTokens },
          currentTurnUid: params.userId,
          lastRoll: roll,
          mustMove: false,
          lastEvent: eventMsg,
          winnerId: botWon ? "BOT" : null,
        },
      });
    } else {
      tx.update(gameRef, {
        updatedAt: serverTimestamp(),
        miniLudo: {
          ...ludo,
          currentTurnUid: opponent,
          lastRoll: roll,
          mustMove: false,
          lastEvent: `Rolled ${roll} — no valid moves, turn passed.`,
        },
      });
    }
  });

  return roll;
}

export async function moveMiniLudoToken(params: {
  gameId: string;
  userId: string;
  userName: string;
  partnerId?: string;
  tokenIndex: number;
}): Promise<void> {
  const db = getFirebaseDb();
  const gameRef = doc(db, "playzoneGames", params.gameId);

  let completedInfo: { coupleId: string; winnerId: string | null } | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Match not found");
    const game = snap.data() as PlayZoneGame;
    const ludo = game.miniLudo;
    if (!ludo || game.status === "completed" || !ludo.mustMove || !ludo.lastRoll) {
      return;
    }
    if (ludo.currentTurnUid !== params.userId) return;

    const opponent =
      ludo.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
    const pIndex: 0 | 1 = game.createdBy === params.userId ? 0 : 1;
    const myTokens = ludo.tokens[params.userId] || [-1, -1];
    const oppTokens = ludo.tokens[opponent] || [-1, -1];

    const valid = getValidLudoTokenMoves(myTokens, ludo.lastRoll);
    if (!valid.includes(params.tokenIndex)) return;

    const moveRes = applyLudoMove({
      playerTokens: myTokens,
      opponentTokens: oppTokens,
      playerIndex: pIndex,
      tokenIndex: params.tokenIndex,
      roll: ludo.lastRoll,
    });

    let nextMy = moveRes.nextPlayerTokens;
    let nextOpp = moveRes.nextOpponentTokens;
    let winnerId: string | null = moveRes.won ? params.userId : null;
    let nextTurn = moveRes.bonusTurn ? params.userId : opponent;
    let eventMsg = moveRes.bumpedOpponent
      ? `Nice bump! Bonus roll earned!`
      : moveRes.reachedHome
      ? `Token reached home! Bonus roll earned!`
      : moveRes.bonusTurn
      ? `Rolled a 6 — bonus roll!`
      : `${params.userName} moved a token.`;

    // If solo vs BOT and turn passes to BOT, auto-play BOT turn
    if (!winnerId && ludo.mode === "solo" && nextTurn === "BOT") {
      const botRoll = 1 + Math.floor(Math.random() * 6);
      const botValid = getValidLudoTokenMoves(nextOpp, botRoll);
      if (botValid.length > 0) {
        const botRes = applyLudoMove({
          playerTokens: nextOpp,
          opponentTokens: nextMy,
          playerIndex: 1,
          tokenIndex: botValid[0],
          roll: botRoll,
        });
        nextOpp = botRes.nextPlayerTokens;
        nextMy = botRes.nextOpponentTokens;
        if (botRes.won) winnerId = "BOT";
        eventMsg = `Bot rolled ${botRoll}${botRes.bumpedOpponent ? " and bumped your token!" : "."}`;
      } else {
        eventMsg = `Bot rolled ${botRoll} (no moves). Your turn!`;
      }
      nextTurn = params.userId;
    }

    const isDone = Boolean(winnerId);
    const shouldAward = isDone && !game.xpAwarded;
    if (shouldAward) {
      completedInfo = { coupleId: game.coupleId, winnerId };
    }

    tx.update(gameRef, {
      status: isDone ? "completed" : "in_progress",
      completedAt: isDone ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
      xpAwarded: game.xpAwarded || shouldAward,
      xpEarned: shouldAward ? 70 : game.xpEarned ?? null,
      miniLudo: {
        ...ludo,
        tokens: { [params.userId]: nextMy, [opponent]: nextOpp },
        currentTurnUid: isDone ? params.userId : nextTurn,
        lastRoll: null,
        mustMove: false,
        lastEvent: eventMsg,
        winnerId,
      },
    });
  });

  if (completedInfo) {
    const info = completedInfo as { coupleId: string; winnerId: string | null };
    await awardMatchXpOnce({
      coupleId: info.coupleId,
      userId: params.userId,
      xp: info.winnerId === params.userId ? 70 : 35,
      coins: 50,
      source: "Mini Ludo Match",
      winnerId: info.winnerId,
      badgeCandidates: info.winnerId === params.userId ? ["bingo_star"] : [],
    });
  }
}

// ── 3. Couple Bingo ──
export async function createCoupleBingoGame(params: {
  coupleId: string;
  creatorId: string;
  creatorName: string;
  partnerId?: string;
  mode: GameMode;
}): Promise<string> {
  const db = getFirebaseDb();
  const opponent = params.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
  const participants = opponent === "BOT" ? [params.creatorId] : [params.creatorId, opponent];

  const allMoments = shuffleCopy(
    BINGO_MOMENTS.filter((m) => m.id !== "m_free").map((m) => m.id)
  );

  const cards: Record<string, string[]> = {
    [params.creatorId]: generateBingoCard(),
    [opponent]: generateBingoCard(),
  };

  const ref = await addDoc(collection(db, "playzoneGames"), {
    coupleId: params.coupleId,
    gameType: "couple_bingo",
    status: "in_progress",
    createdBy: params.creatorId,
    participants,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    xpAwarded: false,
    coupleBingo: {
      mode: opponent === "BOT" ? "solo" : "multiplayer",
      cards,
      marked: { [params.creatorId]: [12], [opponent]: [12] }, // center FREE LOVE pre-marked
      drawnMoments: ["m_free"],
      remainingMoments: allMoments,
      currentTurnUid: params.creatorId,
      winnerId: null,
    },
  });

  if (opponent !== "BOT") {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: opponent,
      senderId: params.creatorId,
      type: "game_invite",
      title: "Couple Bingo Card Ready!",
      body: `${params.creatorName} started a Couple Bingo match!`,
      linkTab: "games",
      gameType: "couple_bingo",
      gameId: ref.id,
    });
  }
  return ref.id;
}

export async function drawBingoMoment(params: {
  gameId: string;
  userId: string;
  partnerId?: string;
}): Promise<string | null> {
  const db = getFirebaseDb();
  const gameRef = doc(db, "playzoneGames", params.gameId);

  let drawnId: string | null = null;
  let completedInfo: { coupleId: string; winnerId: string | null } | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Bingo game not found");
    const game = snap.data() as PlayZoneGame;
    const bingo = game.coupleBingo;
    if (!bingo || game.status === "completed") return;
    if (bingo.remainingMoments.length === 0) return;
    if (bingo.mode === "multiplayer" && bingo.currentTurnUid !== params.userId) {
      throw new Error("Wait for your partner to draw the next moment!");
    }

    const [nextMoment, ...rest] = bingo.remainingMoments;
    drawnId = nextMoment;
    const nextDrawn = [...bingo.drawnMoments, nextMoment];
    const opponent =
      bingo.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";

    // Auto-mark matching tiles on both cards so live multiplayer stays snappy
    const nextMarked: Record<string, number[]> = { ...bingo.marked };
    let winnerId: string | null = null;

    Object.entries(bingo.cards).forEach(([pid, card]) => {
      const idx = card.indexOf(nextMoment);
      const currentSet = new Set(nextMarked[pid] || [12]);
      if (idx !== -1) currentSet.add(idx);
      const arr = Array.from(currentSet);
      nextMarked[pid] = arr;
      if (!winnerId && checkBingoWinner(arr)) {
        winnerId = pid;
      }
    });

    if (!winnerId && rest.length === 0) {
      winnerId = "tie";
    }

    const isDone = Boolean(winnerId);
    const shouldAward = isDone && !game.xpAwarded;
    if (shouldAward) {
      completedInfo = { coupleId: game.coupleId, winnerId };
    }

    tx.update(gameRef, {
      status: isDone ? "completed" : "in_progress",
      completedAt: isDone ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
      xpAwarded: game.xpAwarded || shouldAward,
      xpEarned: shouldAward ? 65 : game.xpEarned ?? null,
      coupleBingo: {
        ...bingo,
        drawnMoments: nextDrawn,
        remainingMoments: rest,
        marked: nextMarked,
        currentTurnUid: bingo.mode === "multiplayer" ? opponent : params.userId,
        winnerId,
      },
    });
  });

  if (completedInfo) {
    const info = completedInfo as { coupleId: string; winnerId: string | null };
    await awardMatchXpOnce({
      coupleId: info.coupleId,
      userId: params.userId,
      xp: 65,
      coins: 45,
      source: "Couple Bingo Match",
      winnerId: info.winnerId,
      badgeCandidates: ["bingo_star"],
    });
  }

  return drawnId;
}

// ── 4. Connect Four ──
export async function createConnectFourGame(params: {
  coupleId: string;
  creatorId: string;
  creatorName: string;
  partnerId?: string;
  mode: GameMode;
}): Promise<string> {
  const db = getFirebaseDb();
  const opponent = params.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
  const participants = opponent === "BOT" ? [params.creatorId] : [params.creatorId, opponent];

  const ref = await addDoc(collection(db, "playzoneGames"), {
    coupleId: params.coupleId,
    gameType: "connect_four",
    status: "in_progress",
    createdBy: params.creatorId,
    participants,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    xpAwarded: false,
    connectFour: {
      mode: opponent === "BOT" ? "solo" : "multiplayer",
      board: Array(42).fill(null),
      colors: { [params.creatorId]: "rose", [opponent]: "amber" },
      currentTurnUid: params.creatorId,
      winningCells: null,
      winnerId: null,
    },
  });

  if (opponent !== "BOT") {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: opponent,
      senderId: params.creatorId,
      type: "game_invite",
      title: "Connect Four Match!",
      body: `${params.creatorName} invited you to Connect Four!`,
      linkTab: "games",
      gameType: "connect_four",
      gameId: ref.id,
    });
  }
  return ref.id;
}

export async function dropConnectFourMove(params: {
  gameId: string;
  userId: string;
  userName: string;
  partnerId?: string;
  col: number;
}): Promise<void> {
  const db = getFirebaseDb();
  const gameRef = doc(db, "playzoneGames", params.gameId);

  let completedInfo: { coupleId: string; winnerId: string | null; xp: number } | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Match not found");
    const game = snap.data() as PlayZoneGame;
    const c4 = game.connectFour;
    if (!c4 || game.status === "completed") return;
    if (c4.currentTurnUid !== params.userId) {
      throw new Error("Wait for your partner's turn!");
    }

    const dropRes = dropConnectFourDisc(c4.board, params.col, params.userId);
    if (!dropRes) return;

    let nextBoard = dropRes.nextBoard;
    let check = checkConnectFourWinner(nextBoard);
    const opponent =
      c4.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
    let nextTurn = opponent;

    if (c4.mode === "solo" && !check.winner) {
      const botCol = pickConnectFourBotCol(nextBoard, "BOT", params.userId);
      if (botCol !== -1) {
        const botDrop = dropConnectFourDisc(nextBoard, botCol, "BOT");
        if (botDrop) {
          nextBoard = botDrop.nextBoard;
          check = checkConnectFourWinner(nextBoard);
        }
      }
      nextTurn = params.userId;
    }

    const isDone = Boolean(check.winner);
    const shouldAward = isDone && !game.xpAwarded;
    const xp = check.winner === params.userId ? 60 : 30;
    if (shouldAward) {
      completedInfo = { coupleId: game.coupleId, winnerId: check.winner, xp };
    }

    tx.update(gameRef, {
      status: isDone ? "completed" : "in_progress",
      completedAt: isDone ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
      xpAwarded: game.xpAwarded || shouldAward,
      xpEarned: shouldAward ? xp : game.xpEarned ?? null,
      connectFour: {
        ...c4,
        board: nextBoard,
        currentTurnUid: isDone ? c4.currentTurnUid : nextTurn,
        winningCells: check.cells,
        winnerId: check.winner,
      },
    });
  });

  if (completedInfo) {
    const info = completedInfo as {
      coupleId: string;
      winnerId: string | null;
      xp: number;
    };
    await awardMatchXpOnce({
      coupleId: info.coupleId,
      userId: params.userId,
      xp: info.xp,
      coins: Math.round(info.xp * 0.7),
      source: "Connect Four Match",
      winnerId: info.winnerId,
      badgeCandidates: info.winnerId === params.userId ? ["strategist"] : [],
    });
  }
}

// ── 5. Rock Paper Scissors ──
export async function createRpsGame(params: {
  coupleId: string;
  creatorId: string;
  creatorName: string;
  partnerId?: string;
  mode: GameMode;
  targetWins?: 2 | 3;
}): Promise<string> {
  const db = getFirebaseDb();
  const opponent = params.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
  const participants = opponent === "BOT" ? [params.creatorId] : [params.creatorId, opponent];
  const targetWins = params.targetWins ?? 2;

  const ref = await addDoc(collection(db, "playzoneGames"), {
    coupleId: params.coupleId,
    gameType: "rock_paper_scissors",
    status: "in_progress",
    createdBy: params.creatorId,
    participants,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    xpAwarded: false,
    rockPaperScissors: {
      mode: opponent === "BOT" ? "solo" : "multiplayer",
      targetWins,
      currentRound: 1,
      pendingChoices: {},
      scores: { [params.creatorId]: 0, [opponent]: 0 },
      history: [],
      winnerId: null,
    },
  });

  if (opponent !== "BOT") {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: opponent,
      senderId: params.creatorId,
      type: "game_invite",
      title: "Rock Paper Scissors!",
      body: `${params.creatorName} wants a Best-of-3 Rock Paper Scissors showdown!`,
      linkTab: "games",
      gameType: "rock_paper_scissors",
      gameId: ref.id,
    });
  }
  return ref.id;
}

export async function submitRpsChoice(params: {
  gameId: string;
  userId: string;
  userName: string;
  partnerId?: string;
  choice: RpsChoice;
}): Promise<void> {
  const db = getFirebaseDb();
  const gameRef = doc(db, "playzoneGames", params.gameId);

  let completedInfo: { coupleId: string; winnerId: string | null; xp: number } | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Match not found");
    const game = snap.data() as PlayZoneGame;
    const rps = game.rockPaperScissors;
    if (!rps || game.status === "completed") return;
    if (rps.pendingChoices[params.userId]) return; // already locked for this round

    const opponent =
      rps.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
    const nextPending: Record<string, RpsChoice> = {
      ...rps.pendingChoices,
      [params.userId]: params.choice,
    };

    if (rps.mode === "solo") {
      const options: RpsChoice[] = ["rock", "paper", "scissors"];
      nextPending["BOT"] = options[Math.floor(Math.random() * 3)];
    }

    const oppChoice = nextPending[opponent];
    if (!oppChoice) {
      // Wait for partner's throw
      tx.update(gameRef, {
        updatedAt: serverTimestamp(),
        rockPaperScissors: {
          ...rps,
          pendingChoices: nextPending,
        },
      });
      return;
    }

    const outcome = resolveRpsRound(nextPending[params.userId], oppChoice);
    const roundWinner =
      outcome === "a" ? params.userId : outcome === "b" ? opponent : "tie";

    const nextScores = { ...rps.scores };
    if (roundWinner !== "tie") {
      nextScores[roundWinner] = (nextScores[roundWinner] || 0) + 1;
    }

    const nextHistory = [
      ...rps.history,
      {
        round: rps.currentRound,
        choices: { ...nextPending },
        winnerId: roundWinner,
      },
    ];

    let matchWinner: string | null = null;
    if ((nextScores[params.userId] || 0) >= rps.targetWins) {
      matchWinner = params.userId;
    } else if ((nextScores[opponent] || 0) >= rps.targetWins) {
      matchWinner = opponent;
    }

    const isDone = Boolean(matchWinner);
    const shouldAward = isDone && !game.xpAwarded;
    const xp = matchWinner === params.userId ? 50 : 30;
    if (shouldAward) {
      completedInfo = { coupleId: game.coupleId, winnerId: matchWinner, xp };
    }

    tx.update(gameRef, {
      status: isDone ? "completed" : "in_progress",
      completedAt: isDone ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
      xpAwarded: game.xpAwarded || shouldAward,
      xpEarned: shouldAward ? xp : game.xpEarned ?? null,
      rockPaperScissors: {
        ...rps,
        currentRound: isDone ? rps.currentRound : rps.currentRound + 1,
        pendingChoices: {},
        scores: nextScores,
        history: nextHistory,
        winnerId: matchWinner,
      },
    });
  });

  if (completedInfo) {
    const info = completedInfo as {
      coupleId: string;
      winnerId: string | null;
      xp: number;
    };
    await awardMatchXpOnce({
      coupleId: info.coupleId,
      userId: params.userId,
      xp: info.xp,
      coins: 35,
      source: "Rock Paper Scissors Match",
      winnerId: info.winnerId,
    });
  }
}

// ── 6. Word Guess Challenge ──
export async function createWordGuessGame(params: {
  coupleId: string;
  creatorId: string;
  creatorName: string;
  partnerId?: string;
  mode: GameMode;
  category?: WordGuessCategory;
  customWord?: string;
  customClue?: string;
}): Promise<string> {
  const db = getFirebaseDb();
  const isCustomChallenge =
    params.mode === "multiplayer" &&
    Boolean(params.partnerId) &&
    Boolean(params.customWord);

  let secretWord = "";
  let clue = "";
  let category: WordGuessCategory = params.category || "love";
  if (isCustomChallenge && params.customWord) {
    const clean = params.customWord.replace(/[^a-zA-Z]/g, "").toUpperCase();
    if (clean.length !== 5) {
      throw new Error("Secret word must be exactly 5 letters.");
    }
    secretWord = clean;
    clue = params.customClue?.trim() || `Set secretly by ${params.creatorName}`;
    category = params.category || "love";
  } else {
    const pool = params.category
      ? WORD_GUESS_BANK.filter((w) => w.category === params.category)
      : WORD_GUESS_BANK;
    const list = pool.length > 0 ? pool : WORD_GUESS_BANK;
    const pick = list[Math.floor(Math.random() * list.length)];
    secretWord = pick.word;
    clue = pick.clue;
    category = pick.category;
  }

  const guesserId = isCustomChallenge && params.partnerId ? params.partnerId : params.creatorId;
  const setterId = isCustomChallenge ? params.creatorId : "SYSTEM";
  const participants =
    isCustomChallenge && params.partnerId
      ? [params.creatorId, params.partnerId]
      : [params.creatorId];

  const ref = await addDoc(collection(db, "playzoneGames"), {
    coupleId: params.coupleId,
    gameType: "word_guess",
    status: "in_progress",
    createdBy: params.creatorId,
    participants,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    xpAwarded: false,
    wordGuess: {
      mode: isCustomChallenge ? "multiplayer" : "solo",
      setterId,
      guesserId,
      secretWord,
      category,
      clue,
      guesses: [],
      maxAttempts: 6,
      winnerId: null,
    },
  });

  if (isCustomChallenge && params.partnerId) {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: params.partnerId,
      senderId: params.creatorId,
      type: "game_invite",
      title: "Word Guess Challenge!",
      body: `${params.creatorName} set a secret 5-letter word for you! Clue: "${clue}"`,
      linkTab: "games",
      gameType: "word_guess",
      gameId: ref.id,
    });
  }
  return ref.id;
}

export async function submitWordGuessAttempt(params: {
  gameId: string;
  userId: string;
  userName: string;
  guess: string;
}): Promise<void> {
  const db = getFirebaseDb();
  const gameRef = doc(db, "playzoneGames", params.gameId);
  const clean = params.guess.replace(/[^a-zA-Z]/g, "").toUpperCase();
  if (clean.length !== 5) {
    throw new Error("Enter a 5-letter word.");
  }

  let completedInfo: { coupleId: string; winnerId: string | null; xp: number; solved: boolean } | null =
    null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Word game not found");
    const game = snap.data() as PlayZoneGame;
    const wg = game.wordGuess;
    if (!wg || game.status === "completed") return;
    if (wg.guesserId !== params.userId) {
      throw new Error("Only the challenger can guess this secret word.");
    }
    if (wg.guesses.length >= wg.maxAttempts) return;

    const nextGuesses = [...wg.guesses, clean];
    const solved = clean === wg.secretWord;
    const outOfTries = !solved && nextGuesses.length >= wg.maxAttempts;
    const isDone = solved || outOfTries;
    const winnerId = solved
      ? wg.guesserId
      : outOfTries
      ? wg.setterId === "SYSTEM"
        ? "BOT"
        : wg.setterId
      : null;

    const shouldAward = isDone && !game.xpAwarded;
    const xp = solved ? Math.max(35, 70 - nextGuesses.length * 5) : 20;
    if (shouldAward) {
      completedInfo = { coupleId: game.coupleId, winnerId, xp, solved };
    }

    tx.update(gameRef, {
      status: isDone ? "completed" : "in_progress",
      completedAt: isDone ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
      xpAwarded: game.xpAwarded || shouldAward,
      xpEarned: shouldAward ? xp : game.xpEarned ?? null,
      wordGuess: {
        ...wg,
        guesses: nextGuesses,
        winnerId,
      },
    });
  });

  if (completedInfo) {
    const info = completedInfo as {
      coupleId: string;
      winnerId: string | null;
      xp: number;
      solved: boolean;
    };
    await awardMatchXpOnce({
      coupleId: info.coupleId,
      userId: params.userId,
      xp: info.xp,
      coins: Math.round(info.xp * 0.7),
      source: "Word Guess Challenge",
      winnerId: info.winnerId,
      badgeCandidates: info.solved ? ["word_master"] : [],
    });
  }
}

// ── 7. Memory Match ──
export async function createMemoryMatchGame(params: {
  coupleId: string;
  creatorId: string;
  creatorName: string;
  partnerId?: string;
  mode: GameMode;
  deckTheme: "romantic" | "memories";
  memories?: DailyMemory[];
}): Promise<string> {
  const db = getFirebaseDb();
  let basePairs: { pairId: string; label: string; symbol: string; imageUrl?: string }[] = [];

  if (params.deckTheme === "memories" && params.memories && params.memories.length >= 4) {
    basePairs = params.memories.slice(0, 6).map((m, idx) => ({
      pairId: `mem_${m.id}`,
      label: m.caption || `Memory #${idx + 1}`,
      symbol: "📸",
      imageUrl: m.imageUrl,
    }));
  } else {
    basePairs = MEMORY_MATCH_SYMBOLS.slice(0, 6);
  }

  const doubled = [...basePairs, ...basePairs];
  const shuffled = shuffleCopy(doubled).map((item, index): MemoryCardItem => ({
    index,
    pairId: item.pairId,
    label: item.label,
    symbol: item.symbol,
    ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
    matchedBy: null,
  }));

  const isMulti = params.mode === "multiplayer" && Boolean(params.partnerId);
  const scores: Record<string, number> = { [params.creatorId]: 0 };
  const participants = [params.creatorId];
  if (isMulti && params.partnerId) {
    scores[params.partnerId] = 0;
    participants.push(params.partnerId);
  }

  const ref = await addDoc(collection(db, "playzoneGames"), {
    coupleId: params.coupleId,
    gameType: "memory_match",
    status: "in_progress",
    createdBy: params.creatorId,
    participants,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    xpAwarded: false,
    memoryMatch: {
      mode: isMulti ? "multiplayer" : "solo",
      deckTheme: basePairs[0]?.imageUrl ? "memories" : "romantic",
      cards: shuffled,
      flippedIndices: [],
      currentTurnUid: params.creatorId,
      scores,
      moves: 0,
      winnerId: null,
    },
  });

  if (isMulti && params.partnerId) {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: params.partnerId,
      senderId: params.creatorId,
      type: "game_invite",
      title: "Memory Match Started!",
      body: `${params.creatorName} opened a Memory Match board. Join & take turns!`,
      linkTab: "games",
      gameType: "memory_match",
      gameId: ref.id,
    });
  }
  return ref.id;
}

export async function flipMemoryMatchCard(params: {
  gameId: string;
  userId: string;
  userName: string;
  partnerId?: string;
  cardIndex: number;
}): Promise<void> {
  const db = getFirebaseDb();
  const gameRef = doc(db, "playzoneGames", params.gameId);
  let completedInfo: { coupleId: string; winnerId: string | null } | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Game not found");
    const game = snap.data() as PlayZoneGame;
    const mm = game.memoryMatch;
    if (!mm || game.status === "completed") return;
    if (mm.mode === "multiplayer" && mm.currentTurnUid !== params.userId) {
      throw new Error("Wait for your partner's turn!");
    }
    if (mm.flippedIndices.length >= 2) return;

    const card = mm.cards[params.cardIndex];
    if (!card || card.matchedBy || mm.flippedIndices.includes(params.cardIndex)) return;

    const nextFlipped = [...mm.flippedIndices, params.cardIndex];
    if (nextFlipped.length < 2) {
      tx.update(gameRef, {
        updatedAt: serverTimestamp(),
        memoryMatch: { ...mm, flippedIndices: nextFlipped },
      });
      return;
    }

    const [idxA, idxB] = nextFlipped;
    const isMatch = mm.cards[idxA].pairId === mm.cards[idxB].pairId;
    const nextMoves = (mm.moves || 0) + 1;

    if (isMatch) {
      const nextCards = mm.cards.map((c, idx) =>
        idx === idxA || idx === idxB ? { ...c, matchedBy: params.userId } : c
      );
      const nextScores = {
        ...mm.scores,
        [params.userId]: (mm.scores[params.userId] || 0) + 1,
      };
      const allMatched = nextCards.every((c) => Boolean(c.matchedBy));
      let winnerId: string | null = null;
      if (allMatched) {
        const entries = Object.entries(nextScores).sort((a, b) => b[1] - a[1]);
        winnerId =
          entries.length >= 2 && entries[0][1] === entries[1][1]
            ? "tie"
            : entries[0]?.[0] ?? params.userId;
      }

      const shouldAward = allMatched && !game.xpAwarded;
      if (shouldAward) {
        completedInfo = { coupleId: game.coupleId, winnerId };
      }

      tx.update(gameRef, {
        status: allMatched ? "completed" : "in_progress",
        completedAt: allMatched ? serverTimestamp() : null,
        updatedAt: serverTimestamp(),
        xpAwarded: game.xpAwarded || shouldAward,
        xpEarned: shouldAward ? 65 : game.xpEarned ?? null,
        memoryMatch: {
          ...mm,
          cards: nextCards,
          flippedIndices: [],
          scores: nextScores,
          moves: nextMoves,
          currentTurnUid: params.userId,
          winnerId,
        },
      });
    } else {
      tx.update(gameRef, {
        updatedAt: serverTimestamp(),
        memoryMatch: { ...mm, flippedIndices: nextFlipped, moves: nextMoves },
      });
    }
  });

  if (completedInfo) {
    const info = completedInfo as { coupleId: string; winnerId: string | null };
    await awardMatchXpOnce({
      coupleId: info.coupleId,
      userId: params.userId,
      xp: 65,
      coins: 45,
      source: "Memory Match Completed",
      winnerId: info.winnerId,
      badgeCandidates: ["memory_ace"],
    });
  }
}

export async function resolveMemoryMismatch(
  gameId: string,
  currentUid: string,
  partnerId?: string
): Promise<void> {
  const db = getFirebaseDb();
  const gameRef = doc(db, "playzoneGames", gameId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) return;
    const game = snap.data() as PlayZoneGame;
    const mm = game.memoryMatch;
    if (!mm || mm.flippedIndices.length < 2) return;
    const nextTurnUid =
      mm.mode === "multiplayer" && partnerId && mm.currentTurnUid === currentUid
        ? partnerId
        : mm.currentTurnUid;
    tx.update(gameRef, {
      updatedAt: serverTimestamp(),
      memoryMatch: { ...mm, flippedIndices: [], currentTurnUid: nextTurnUid },
    });
  });
}

// ── 8. Dots and Boxes ──
export async function createDotsAndBoxesGame(params: {
  coupleId: string;
  creatorId: string;
  creatorName: string;
  partnerId?: string;
  mode: GameMode;
}): Promise<string> {
  const db = getFirebaseDb();
  const opponent = params.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
  const participants = opponent === "BOT" ? [params.creatorId] : [params.creatorId, opponent];

  const ref = await addDoc(collection(db, "playzoneGames"), {
    coupleId: params.coupleId,
    gameType: "dots_and_boxes",
    status: "in_progress",
    createdBy: params.creatorId,
    participants,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    xpAwarded: false,
    dotsAndBoxes: {
      mode: opponent === "BOT" ? "solo" : "multiplayer",
      hEdges: Array(12).fill(null),
      vEdges: Array(12).fill(null),
      boxes: Array(9).fill(null),
      scores: { [params.creatorId]: 0, [opponent]: 0 },
      currentTurnUid: params.creatorId,
      winnerId: null,
    },
  });

  if (opponent !== "BOT") {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: opponent,
      senderId: params.creatorId,
      type: "game_invite",
      title: "Dots and Boxes!",
      body: `${params.creatorName} challenged you to Dots and Boxes!`,
      linkTab: "games",
      gameType: "dots_and_boxes",
      gameId: ref.id,
    });
  }
  return ref.id;
}

export async function makeDotsAndBoxesMove(params: {
  gameId: string;
  userId: string;
  partnerId?: string;
  edgeType: "h" | "v";
  edgeIndex: number;
}): Promise<void> {
  const db = getFirebaseDb();
  const gameRef = doc(db, "playzoneGames", params.gameId);

  let completedInfo: { coupleId: string; winnerId: string | null; xp: number } | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Match not found");
    const game = snap.data() as PlayZoneGame;
    const dbx = game.dotsAndBoxes;
    if (!dbx || game.status === "completed") return;
    if (dbx.currentTurnUid !== params.userId) {
      throw new Error("Wait for your partner's turn!");
    }

    const existing =
      params.edgeType === "h"
        ? dbx.hEdges[params.edgeIndex]
        : dbx.vEdges[params.edgeIndex];
    if (existing !== null) return;

    let res = applyDotsAndBoxesMove({
      hEdges: dbx.hEdges,
      vEdges: dbx.vEdges,
      boxes: dbx.boxes,
      edgeType: params.edgeType,
      edgeIndex: params.edgeIndex,
      playerId: params.userId,
    });

    const nextScores = {
      ...dbx.scores,
      [params.userId]: (dbx.scores[params.userId] || 0) + res.newlyClaimedCount,
    };

    const opponent =
      dbx.mode === "multiplayer" && params.partnerId ? params.partnerId : "BOT";
    let nextTurn = res.newlyClaimedCount > 0 ? params.userId : opponent;

    // Solo mode BOT turns until BOT stops claiming boxes or board completes
    if (dbx.mode === "solo" && nextTurn === "BOT") {
      while (!res.nextBoxes.every((b) => b !== null)) {
        const botMove = pickDotsAndBoxesBotMove(
          res.nextH,
          res.nextV,
          res.nextBoxes,
          "BOT"
        );
        if (!botMove) break;
        res = applyDotsAndBoxesMove({
          hEdges: res.nextH,
          vEdges: res.nextV,
          boxes: res.nextBoxes,
          ...botMove,
          playerId: "BOT",
        });
        nextScores["BOT"] = (nextScores["BOT"] || 0) + res.newlyClaimedCount;
        if (res.newlyClaimedCount === 0) break;
      }
      nextTurn = params.userId;
    }

    const isDone = res.nextBoxes.every((b) => b !== null);
    let winnerId: string | null = null;
    if (isDone) {
      const myScore = nextScores[params.userId] || 0;
      const oppScore = nextScores[opponent] || 0;
      winnerId = myScore === oppScore ? "tie" : myScore > oppScore ? params.userId : opponent;
    }

    const shouldAward = isDone && !game.xpAwarded;
    const xp = winnerId === params.userId ? 65 : 35;
    if (shouldAward) {
      completedInfo = { coupleId: game.coupleId, winnerId, xp };
    }

    tx.update(gameRef, {
      status: isDone ? "completed" : "in_progress",
      completedAt: isDone ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
      xpAwarded: game.xpAwarded || shouldAward,
      xpEarned: shouldAward ? xp : game.xpEarned ?? null,
      dotsAndBoxes: {
        ...dbx,
        hEdges: res.nextH,
        vEdges: res.nextV,
        boxes: res.nextBoxes,
        scores: nextScores,
        currentTurnUid: isDone ? params.userId : nextTurn,
        winnerId,
      },
    });
  });

  if (completedInfo) {
    const info = completedInfo as {
      coupleId: string;
      winnerId: string | null;
      xp: number;
    };
    await awardMatchXpOnce({
      coupleId: info.coupleId,
      userId: params.userId,
      xp: info.xp,
      coins: Math.round(info.xp * 0.7),
      source: "Dots and Boxes Match",
      winnerId: info.winnerId,
      badgeCandidates: info.winnerId === params.userId ? ["strategist"] : [],
    });
  }
}
