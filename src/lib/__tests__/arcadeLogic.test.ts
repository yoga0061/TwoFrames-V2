import test from "node:test";
import assert from "node:assert/strict";
import {
  checkTicTacToeWinner,
  pickTicTacToeBotMove,
  applyLudoMove,
  getValidLudoTokenMoves,
  generateBingoCard,
  checkBingoWinner,
  dropConnectFourDisc,
  checkConnectFourWinner,
  pickConnectFourBotCol,
  resolveRpsRound,
  evaluateWordGuess,
  applyDotsAndBoxesMove,
  pickDotsAndBoxesBotMove,
  getGameWinnerId,
  calculateArcadeStats,
} from "../arcadeLogic.ts";
import type { PlayZoneGame } from "../../types/playzone.ts";

test("Tic Tac Toe detects row/diag wins, ties, and bot winning/blocking move", () => {
  assert.deepEqual(
    checkTicTacToeWinner(["u1", "u1", "u1", null, "u2", null, null, "u2", null]),
    { winner: "u1", line: [0, 1, 2] }
  );
  assert.deepEqual(
    checkTicTacToeWinner(["u1", "u2", "u1", "u1", "u2", "u2", "u2", "u1", "u1"]),
    { winner: "tie", line: null }
  );

  // Bot takes immediate winning square
  const winBoard = ["BOT", "BOT", null, "u1", "u1", null, null, null, null];
  assert.equal(pickTicTacToeBotMove(winBoard, "BOT", "u1"), 2);

  // Bot blocks human immediate win
  const blockBoard = ["u1", null, "u1", null, "BOT", null, null, null, null];
  assert.equal(pickTicTacToeBotMove(blockBoard, "BOT", "u1"), 1);
});

test("Mini Ludo validates deployment, bumping, bonus turns, and home victory", () => {
  assert.deepEqual(getValidLudoTokenMoves([-1, -1], 4), []);
  assert.deepEqual(getValidLudoTokenMoves([-1, -1], 6), [0, 1]);
  assert.deepEqual(getValidLudoTokenMoves([17, 19], 3), []);
  assert.deepEqual(getValidLudoTokenMoves([17, 19], 2), [0]);

  // Deploy from base on 6 grants bonusTurn
  const deploy = applyLudoMove({
    playerTokens: [-1, -1],
    opponentTokens: [-1, -1],
    playerIndex: 0,
    tokenIndex: 0,
    roll: 6,
  });
  assert.deepEqual(deploy.nextPlayerTokens, [0, -1]);
  assert.equal(deploy.bonusTurn, true);
  assert.equal(deploy.won, false);

  // Player 0 moves onto shared ring square 10 where Player 1 (step 2 -> ring 2+8=10) sits -> bump!
  const bump = applyLudoMove({
    playerTokens: [6, -1],
    opponentTokens: [2, 10],
    playerIndex: 0,
    tokenIndex: 0,
    roll: 4,
  });
  assert.deepEqual(bump.nextPlayerTokens, [10, -1]);
  assert.deepEqual(bump.nextOpponentTokens, [-1, 10]);
  assert.equal(bump.bumpedOpponent, true);
  assert.equal(bump.bonusTurn, true);

  // Final token reaches 19 -> won
  const finish = applyLudoMove({
    playerTokens: [19, 16],
    opponentTokens: [1, 2],
    playerIndex: 0,
    tokenIndex: 1,
    roll: 3,
  });
  assert.deepEqual(finish.nextPlayerTokens, [19, 19]);
  assert.equal(finish.reachedHome, true);
  assert.equal(finish.won, true);
});

test("Couple Bingo generates 5x5 card with centered FREE LOVE and checks rows/cols/diags", () => {
  const card = generateBingoCard();
  assert.equal(card.length, 25);
  assert.equal(card[12], "m_free");
  assert.equal(new Set(card).size, 25);

  assert.equal(checkBingoWinner([12, 0, 1, 2, 3]), null);
  assert.deepEqual(checkBingoWinner([12, 0, 6, 18, 24]), [0, 6, 12, 18, 24]);
  assert.deepEqual(checkBingoWinner([5, 6, 7, 8, 9]), [5, 6, 7, 8, 9]);
});

test("Connect Four drops discs with gravity, detects 4-in-a-row, and picks blocking col", () => {
  const board: (string | null)[] = Array(42).fill(null);
  let cur = board;
  for (let i = 0; i < 4; i++) {
    const res = dropConnectFourDisc(cur, 3, "u1");
    assert.ok(res);
    cur = res.nextBoard;
  }
  const win = checkConnectFourWinner(cur);
  assert.equal(win.winner, "u1");
  assert.equal(win.cells?.length, 4);

  // Bot blocks horizontal threat on bottom row
  const threat: (string | null)[] = Array(42).fill(null);
  threat[35] = "u1";
  threat[36] = "u1";
  threat[37] = "u1";
  assert.equal(pickConnectFourBotCol(threat, "BOT", "u1"), 3); // col 3 wins/blocks (38 = row 5 col 3)
});

test("Rock Paper Scissors resolves rounds accurately", () => {
  assert.equal(resolveRpsRound("rock", "scissors"), "a");
  assert.equal(resolveRpsRound("paper", "rock"), "a");
  assert.equal(resolveRpsRound("scissors", "paper"), "a");
  assert.equal(resolveRpsRound("rock", "paper"), "b");
  assert.equal(resolveRpsRound("scissors", "scissors"), "tie");
});

test("Word Guess evaluates exact, present, and duplicate-letter absences cleanly", () => {
  assert.deepEqual(evaluateWordGuess("HEART", "HEART"), [
    "correct",
    "correct",
    "correct",
    "correct",
    "correct",
  ]);
  // Secret "SMILE" has one 'E'. Guess "EERIE": index 0 E -> present, index 1 E -> absent, index 4 E -> absent? Wait: index 4 matches secret[4] === 'E'! So index 4 is 'correct', consuming the only 'E'!
  assert.deepEqual(evaluateWordGuess("SMILE", "EERIE"), [
    "absent",
    "absent",
    "absent",
    "present",
    "correct",
  ]);
});

test("Dots and Boxes claims completed boxes, awards bonus turn, and bot completes 3-sided box", () => {
  // Complete box 0 (top-left): h0 (top), h3 (bottom), v0 (left), v1 (right)
  const h = Array(12).fill(null);
  const v = Array(12).fill(null);
  const boxes = Array(9).fill(null);
  h[0] = "u1";
  h[3] = "u1";
  v[0] = "u1";

  const botPick = pickDotsAndBoxesBotMove(h, v, boxes, "BOT");
  assert.deepEqual(botPick, { edgeType: "v", edgeIndex: 1 });

  const move = applyDotsAndBoxesMove({
    hEdges: h,
    vEdges: v,
    boxes,
    edgeType: "v",
    edgeIndex: 1,
    playerId: "u2",
  });
  assert.equal(move.newlyClaimedCount, 1);
  assert.equal(move.nextBoxes[0], "u2");
});

test("calculateArcadeStats computes W/L/D and consecutive daily gaming streak while ignoring non-arcade docs", () => {
  const now = Date.now();
  const mkTs = (offsetDays: number) => ({
    toMillis: () => now - offsetDays * 86400000,
  });

  const games = [
    {
      id: "g1",
      coupleId: "c1",
      gameType: "tic_tac_toe",
      status: "completed",
      createdBy: "u1",
      participants: ["u1", "u2"],
      ticTacToe: { winnerId: "u1" },
      completedAt: mkTs(0),
    },
    {
      id: "g2",
      coupleId: "c1",
      gameType: "connect_four",
      status: "completed",
      createdBy: "u1",
      participants: ["u1", "u2"],
      connectFour: { winnerId: "u2" },
      completedAt: mkTs(1),
    },
    {
      id: "g3",
      coupleId: "c1",
      gameType: "dots_and_boxes",
      status: "completed",
      createdBy: "u1",
      participants: ["u1", "u2"],
      dotsAndBoxes: { winnerId: "tie" },
      completedAt: mkTs(2),
    },
    {
      id: "g_legacy",
      coupleId: "c1",
      gameType: "who_knows_whom",
      status: "completed",
      createdBy: "u1",
      participants: ["u1", "u2"],
      completedAt: mkTs(0),
    },
  ] as unknown as PlayZoneGame[];

  assert.equal(getGameWinnerId(games[0]), "u1");
  const stats = calculateArcadeStats(games, "u1", "u2");
  assert.deepEqual(stats, {
    totalPlayed: 3,
    myWins: 1,
    myLosses: 1,
    draws: 1,
    partnerWins: 1,
    gamingStreakDays: 3,
  });
});
