import type {
  GameType,
  PlayZoneGame,
  RpsChoice,
} from "@/types/playzone";

const ARCADE_GAME_TYPE_SET = new Set<GameType>([
  "tic_tac_toe",
  "mini_ludo",
  "couple_bingo",
  "connect_four",
  "rock_paper_scissors",
  "word_guess",
  "memory_match",
  "dots_and_boxes",
]);

const DEFAULT_BINGO_MOMENT_IDS = [
  "m_drive",
  "m_coffee",
  "m_hoodie",
  "m_movie",
  "m_rain",
  "m_song",
  "m_meme",
  "m_cook",
  "m_sunset",
  "m_photo",
  "m_walk",
  "m_icecream",
  "m_call",
  "m_note",
  "m_dance",
  "m_stargaze",
  "m_pizza",
  "m_nap",
  "m_gift",
  "m_beach",
  "m_boba",
  "m_flowers",
  "m_cheer",
  "m_game",
  "m_breakfast",
  "m_playlist",
];

// ── 1. Tic Tac Toe ──
const TTT_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function checkTicTacToeWinner(board: (string | null)[]): {
  winner: string | "tie" | null;
  line: number[] | null;
} {
  for (const line of TTT_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: "tie", line: null };
  }
  return { winner: null, line: null };
}

export function pickTicTacToeBotMove(
  board: (string | null)[],
  botId: string,
  humanId: string
): number {
  const empty = board
    .map((v, idx) => (v === null ? idx : -1))
    .filter((i) => i !== -1);
  if (empty.length === 0) return -1;

  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = botId;
    if (checkTicTacToeWinner(copy).winner === botId) return idx;
  }
  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = humanId;
    if (checkTicTacToeWinner(copy).winner === humanId) return idx;
  }
  if (board[4] === null) return 4;
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
  return empty[Math.floor(Math.random() * empty.length)];
}

// ── 2. Mini Ludo ──
export function toLudoSharedRingIndex(
  playerIndex: 0 | 1,
  step: number
): number | null {
  if (step < 0 || step > 15) return null;
  return (step + playerIndex * 8) % 16;
}

export function getValidLudoTokenMoves(tokens: number[], roll: number): number[] {
  const valid: number[] = [];
  tokens.forEach((pos, idx) => {
    if (pos === 19) return;
    if (pos === -1) {
      if (roll === 6 || roll === 1) valid.push(idx);
      return;
    }
    if (pos + roll <= 19) {
      valid.push(idx);
    }
  });
  return valid;
}

export function applyLudoMove(params: {
  playerTokens: number[];
  opponentTokens: number[];
  playerIndex: 0 | 1;
  tokenIndex: number;
  roll: number;
}): {
  nextPlayerTokens: number[];
  nextOpponentTokens: number[];
  bumpedOpponent: boolean;
  reachedHome: boolean;
  bonusTurn: boolean;
  won: boolean;
} {
  const nextPlayerTokens = [...params.playerTokens];
  const nextOpponentTokens = [...params.opponentTokens];
  const currentPos = nextPlayerTokens[params.tokenIndex];

  let newPos = currentPos;
  if (currentPos === -1 && (params.roll === 6 || params.roll === 1)) {
    newPos = 0;
  } else if (currentPos >= 0 && currentPos + params.roll <= 19) {
    newPos = currentPos + params.roll;
  }
  nextPlayerTokens[params.tokenIndex] = newPos;

  let bumpedOpponent = false;
  const myRing = toLudoSharedRingIndex(params.playerIndex, newPos);
  const opponentIndex: 0 | 1 = params.playerIndex === 0 ? 1 : 0;
  // Safe shared tiles are the two entry squares (0 and 8)
  if (myRing !== null && myRing !== 0 && myRing !== 8) {
    nextOpponentTokens.forEach((oppStep, idx) => {
      const oppRing = toLudoSharedRingIndex(opponentIndex, oppStep);
      if (oppRing === myRing) {
        nextOpponentTokens[idx] = -1;
        bumpedOpponent = true;
      }
    });
  }

  const reachedHome = newPos === 19 && currentPos !== 19;
  const won = nextPlayerTokens.every((p) => p === 19);
  const bonusTurn = !won && (params.roll === 6 || bumpedOpponent || reachedHome);

  return {
    nextPlayerTokens,
    nextOpponentTokens,
    bumpedOpponent,
    reachedHome,
    bonusTurn,
    won,
  };
}

// ── 3. Couple Bingo ──
const BINGO_WIN_LINES: number[][] = [
  // Rows
  [0, 1, 2, 3, 4],
  [5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24],
  // Cols
  [0, 5, 10, 15, 20],
  [1, 6, 11, 16, 21],
  [2, 7, 12, 17, 22],
  [3, 8, 13, 18, 23],
  [4, 9, 14, 19, 24],
  // Diagonals
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
];

export function shuffleCopy<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateBingoCard(momentIds?: string[]): string[] {
  const source = momentIds ?? DEFAULT_BINGO_MOMENT_IDS;
  const pool = shuffleCopy(source.filter((id) => id !== "m_free")).slice(
    0,
    24
  );
  pool.splice(12, 0, "m_free"); // Center tile is always FREE LOVE
  return pool;
}

export function checkBingoWinner(markedIndices: number[]): number[] | null {
  const set = new Set(markedIndices);
  for (const line of BINGO_WIN_LINES) {
    if (line.every((idx) => set.has(idx))) {
      return line;
    }
  }
  return null;
}

// ── 4. Connect Four ──
export const C4_ROWS = 6;
export const C4_COLS = 7;

export function dropConnectFourDisc(
  board: (string | null)[],
  col: number,
  playerId: string
): { nextBoard: (string | null)[]; row: number } | null {
  if (col < 0 || col >= C4_COLS) return null;
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    const idx = r * C4_COLS + col;
    if (board[idx] === null) {
      const nextBoard = [...board];
      nextBoard[idx] = playerId;
      return { nextBoard, row: r };
    }
  }
  return null;
}

export function checkConnectFourWinner(board: (string | null)[]): {
  winner: string | "tie" | null;
  cells: number[] | null;
} {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      const player = board[r * C4_COLS + c];
      if (!player) continue;

      for (const [dr, dc] of dirs) {
        const cells = [r * C4_COLS + c];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (
            nr < 0 ||
            nr >= C4_ROWS ||
            nc < 0 ||
            nc >= C4_COLS ||
            board[nr * C4_COLS + nc] !== player
          ) {
            break;
          }
          cells.push(nr * C4_COLS + nc);
        }
        if (cells.length === 4) {
          return { winner: player, cells };
        }
      }
    }
  }

  if (board.every((cell) => cell !== null)) {
    return { winner: "tie", cells: null };
  }
  return { winner: null, cells: null };
}

export function pickConnectFourBotCol(
  board: (string | null)[],
  botId: string,
  humanId: string
): number {
  const validCols: number[] = [];
  for (let c = 0; c < C4_COLS; c++) {
    if (board[c] === null) validCols.push(c);
  }
  if (validCols.length === 0) return -1;

  for (const col of validCols) {
    const res = dropConnectFourDisc(board, col, botId);
    if (res && checkConnectFourWinner(res.nextBoard).winner === botId) return col;
  }
  for (const col of validCols) {
    const res = dropConnectFourDisc(board, col, humanId);
    if (res && checkConnectFourWinner(res.nextBoard).winner === humanId) return col;
  }
  if (validCols.includes(3)) return 3;
  return validCols[Math.floor(Math.random() * validCols.length)];
}

// ── 5. Rock Paper Scissors ──
export function resolveRpsRound(
  choiceA: RpsChoice,
  choiceB: RpsChoice
): "a" | "b" | "tie" {
  if (choiceA === choiceB) return "tie";
  if (
    (choiceA === "rock" && choiceB === "scissors") ||
    (choiceA === "paper" && choiceB === "rock") ||
    (choiceA === "scissors" && choiceB === "paper")
  ) {
    return "a";
  }
  return "b";
}

// ── 6. Word Guess Challenge ──
export type LetterEval = "correct" | "present" | "absent";

export function evaluateWordGuess(
  secretWord: string,
  guess: string
): LetterEval[] {
  const secret = secretWord.toUpperCase().split("");
  const attempt = guess.toUpperCase().split("");
  const result: LetterEval[] = Array(secret.length).fill("absent");
  const remainingCounts: Record<string, number> = {};

  secret.forEach((ch, i) => {
    if (attempt[i] === ch) {
      result[i] = "correct";
    } else {
      remainingCounts[ch] = (remainingCounts[ch] || 0) + 1;
    }
  });

  attempt.forEach((ch, i) => {
    if (result[i] === "correct") return;
    if (remainingCounts[ch] && remainingCounts[ch] > 0) {
      result[i] = "present";
      remainingCounts[ch]--;
    }
  });

  return result;
}

// ── 8. Dots and Boxes (4x4 dots -> 3x3 boxes) ──
function getBoxEdgeState(
  hEdges: (string | null)[],
  vEdges: (string | null)[],
  boxRow: number,
  boxCol: number
): number {
  let count = 0;
  if (hEdges[boxRow * 3 + boxCol]) count++;
  if (hEdges[(boxRow + 1) * 3 + boxCol]) count++;
  if (vEdges[boxRow * 4 + boxCol]) count++;
  if (vEdges[boxRow * 4 + (boxCol + 1)]) count++;
  return count;
}

export function applyDotsAndBoxesMove(params: {
  hEdges: (string | null)[];
  vEdges: (string | null)[];
  boxes: (string | null)[];
  edgeType: "h" | "v";
  edgeIndex: number;
  playerId: string;
}): {
  nextH: (string | null)[];
  nextV: (string | null)[];
  nextBoxes: (string | null)[];
  newlyClaimedCount: number;
} {
  const nextH = [...params.hEdges];
  const nextV = [...params.vEdges];
  const nextBoxes = [...params.boxes];

  if (params.edgeType === "h") {
    nextH[params.edgeIndex] = params.playerId;
  } else {
    nextV[params.edgeIndex] = params.playerId;
  }

  let newlyClaimedCount = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const boxIdx = r * 3 + c;
      if (nextBoxes[boxIdx] === null && getBoxEdgeState(nextH, nextV, r, c) === 4) {
        nextBoxes[boxIdx] = params.playerId;
        newlyClaimedCount++;
      }
    }
  }

  return { nextH, nextV, nextBoxes, newlyClaimedCount };
}

export function pickDotsAndBoxesBotMove(
  hEdges: (string | null)[],
  vEdges: (string | null)[],
  boxes: (string | null)[],
  botId: string
): { edgeType: "h" | "v"; edgeIndex: number } | null {
  const candidates: { edgeType: "h" | "v"; edgeIndex: number }[] = [];
  hEdges.forEach((v, idx) => {
    if (!v) candidates.push({ edgeType: "h", edgeIndex: idx });
  });
  vEdges.forEach((v, idx) => {
    if (!v) candidates.push({ edgeType: "v", edgeIndex: idx });
  });
  if (candidates.length === 0) return null;

  // 1. Prefer an edge that completes a box
  for (const cand of candidates) {
    const sim = applyDotsAndBoxesMove({
      hEdges,
      vEdges,
      boxes,
      ...cand,
      playerId: botId,
    });
    if (sim.newlyClaimedCount > 0) return cand;
  }

  // 2. Otherwise avoid creating a 3-sided box for the opponent if possible
  const safe = candidates.filter((cand) => {
    const sim = applyDotsAndBoxesMove({
      hEdges,
      vEdges,
      boxes,
      ...cand,
      playerId: botId,
    });
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (
          sim.nextBoxes[r * 3 + c] === null &&
          getBoxEdgeState(sim.nextH, sim.nextV, r, c) === 3
        ) {
          return false;
        }
      }
    }
    return true;
  });

  const pool = safe.length > 0 ? safe : candidates;
  return pool[Math.floor(Math.random() * pool.length)];
}

// ── Gaming Statistics & Streak ──
export function getGameWinnerId(game: PlayZoneGame): string | null {
  switch (game.gameType) {
    case "tic_tac_toe":
      return game.ticTacToe?.winnerId ?? null;
    case "mini_ludo":
      return game.miniLudo?.winnerId ?? null;
    case "couple_bingo":
      return game.coupleBingo?.winnerId ?? null;
    case "connect_four":
      return game.connectFour?.winnerId ?? null;
    case "rock_paper_scissors":
      return game.rockPaperScissors?.winnerId ?? null;
    case "word_guess":
      return game.wordGuess?.winnerId ?? null;
    case "memory_match":
      return game.memoryMatch?.winnerId ?? null;
    case "dots_and_boxes":
      return game.dotsAndBoxes?.winnerId ?? null;
    default:
      return null;
  }
}

export function calculateArcadeStats(
  games: PlayZoneGame[],
  userId: string,
  partnerId?: string
): {
  totalPlayed: number;
  myWins: number;
  myLosses: number;
  draws: number;
  partnerWins: number;
  gamingStreakDays: number;
} {
  const arcadeCompleted = games.filter(
    (g) => ARCADE_GAME_TYPE_SET.has(g.gameType) && g.status === "completed"
  );

  let myWins = 0;
  let myLosses = 0;
  let draws = 0;
  let partnerWins = 0;
  const activeDateKeys = new Set<string>();

  arcadeCompleted.forEach((g) => {
    const winner = getGameWinnerId(g);
    if (winner === "tie") {
      draws++;
    } else if (winner === userId) {
      myWins++;
    } else if (winner) {
      myLosses++;
      if (partnerId && winner === partnerId) {
        partnerWins++;
      }
    }

    const ts = g.completedAt ?? g.updatedAt ?? g.createdAt;
    const ms =
      ts && typeof (ts as { toMillis?: () => number }).toMillis === "function"
        ? (ts as { toMillis: () => number }).toMillis()
        : 0;
    if (ms > 0) {
      activeDateKeys.add(new Date(ms).toISOString().slice(0, 10));
    }
  });

  // Compute consecutive daily gaming streak up to today or yesterday
  const todayKey = new Date().toISOString().slice(0, 10);
  const yesterdayKey = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  let streak = 0;
  let cursorMs: number | null = activeDateKeys.has(todayKey)
    ? Date.now()
    : activeDateKeys.has(yesterdayKey)
    ? Date.now() - 86400000
    : null;

  while (cursorMs !== null) {
    const key = new Date(cursorMs).toISOString().slice(0, 10);
    if (!activeDateKeys.has(key)) break;
    streak++;
    cursorMs -= 86400000;
  }

  return {
    totalPlayed: arcadeCompleted.length,
    myWins,
    myLosses,
    draws,
    partnerWins,
    gamingStreakDays: streak,
  };
}
