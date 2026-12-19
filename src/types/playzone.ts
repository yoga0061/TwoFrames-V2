import { Timestamp } from "firebase/firestore";
import type {
  EngagementTrigger,
  NotificationCategory,
  NotificationPriority,
} from "./notifications";

export type PlayZoneTab = "games" | "drops" | "rewards" | "notifications";

export type GameType =
  | "tic_tac_toe"
  | "mini_ludo"
  | "couple_bingo"
  | "connect_four"
  | "rock_paper_scissors"
  | "word_guess"
  | "memory_match"
  | "dots_and_boxes";

export const ARCADE_GAME_TYPES: GameType[] = [
  "tic_tac_toe",
  "mini_ludo",
  "couple_bingo",
  "connect_four",
  "rock_paper_scissors",
  "word_guess",
  "memory_match",
  "dots_and_boxes",
];

export type GameStatus = "waiting_partner" | "in_progress" | "completed";
export type GameMode = "multiplayer" | "solo";

// ── 1. Tic Tac Toe ──
export interface TicTacToePayload {
  mode: GameMode;
  board: (string | null)[]; // 9 cells storing uid or "BOT"
  symbols: Record<string, "X" | "O">;
  currentTurnUid: string;
  winningLine?: number[] | null;
  winnerId?: string | null; // uid, "BOT", or "tie"
}

// ── 2. Mini Ludo ──
// 2 tokens per player. Position: -1 = home base, 0..15 = shared track, 16..19 = home stretch (19 = finished)
export interface MiniLudoPayload {
  mode: GameMode;
  tokens: Record<string, number[]>; // uid (or "BOT") -> [pos0, pos1]
  currentTurnUid: string;
  lastRoll: number | null;
  mustMove: boolean;
  lastEvent?: string;
  winnerId?: string | null;
}

// ── 3. Couple Bingo ──
export interface CoupleBingoPayload {
  mode: GameMode;
  cards: Record<string, string[]>; // uid (or "BOT") -> 25 moment IDs
  marked: Record<string, number[]>; // uid (or "BOT") -> marked indices [0..24]
  drawnMoments: string[];
  remainingMoments: string[];
  currentTurnUid: string;
  winnerId?: string | null;
}

// ── 4. Connect Four ──
// 6 rows x 7 cols = 42 cells (row-major: row * 7 + col)
export interface ConnectFourPayload {
  mode: GameMode;
  board: (string | null)[];
  colors: Record<string, "rose" | "amber">;
  currentTurnUid: string;
  winningCells?: number[] | null;
  winnerId?: string | null;
}

// ── 5. Rock Paper Scissors ──
export type RpsChoice = "rock" | "paper" | "scissors";

export interface RpsRoundRecord {
  round: number;
  choices: Record<string, RpsChoice>;
  winnerId: string | "tie";
}

export interface RockPaperScissorsPayload {
  mode: GameMode;
  targetWins: number; // e.g., 2 (best of 3)
  currentRound: number;
  pendingChoices: Record<string, RpsChoice>;
  scores: Record<string, number>;
  history: RpsRoundRecord[];
  winnerId?: string | null;
}

// ── 6. Word Guess Challenge ──
export type WordGuessCategory =
  | "love"
  | "movies"
  | "food"
  | "animals"
  | "general";

export interface WordGuessPayload {
  mode: GameMode;
  setterId: string; // uid or "SYSTEM"
  guesserId: string;
  secretWord: string; // 5 uppercase letters
  category?: WordGuessCategory;
  clue?: string;
  guesses: string[]; // up to 6 guesses
  maxAttempts: number;
  winnerId?: string | null; // guesserId if solved, setterId if failed
}

// ── 7. Memory Match ──
export interface MemoryCardItem {
  index: number;
  pairId: string;
  label: string;
  symbol: string;
  imageUrl?: string;
  matchedBy?: string | null;
}

export interface MemoryMatchPayload {
  mode: GameMode;
  deckTheme: "romantic" | "memories";
  cards: MemoryCardItem[];
  flippedIndices: number[];
  currentTurnUid: string;
  scores: Record<string, number>;
  moves: number;
  winnerId?: string | null;
}

// ── 8. Dots and Boxes ──
// 4x4 dots = 3x3 boxes (9 boxes).
// Horizontal edges: 4 rows * 3 cols = 12 edges (indices 0..11)
// Vertical edges: 3 rows * 4 cols = 12 edges (indices 0..11)
export interface DotsAndBoxesPayload {
  mode: GameMode;
  hEdges: (string | null)[]; // 12
  vEdges: (string | null)[]; // 12
  boxes: (string | null)[]; // 9
  scores: Record<string, number>;
  currentTurnUid: string;
  winnerId?: string | null;
}

export interface PlayZoneGame {
  id: string;
  coupleId: string;
  gameType: GameType;
  status: GameStatus;
  createdBy: string;
  participants: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
  completedAt?: Timestamp | null;
  xpAwarded?: boolean;
  xpEarned?: number;
  ticTacToe?: TicTacToePayload;
  miniLudo?: MiniLudoPayload;
  coupleBingo?: CoupleBingoPayload;
  connectFour?: ConnectFourPayload;
  rockPaperScissors?: RockPaperScissorsPayload;
  wordGuess?: WordGuessPayload;
  memoryMatch?: MemoryMatchPayload;
  dotsAndBoxes?: DotsAndBoxesPayload;
}

export type DropType = "daily_chest" | "partner_surprise" | "milestone_drop";
export type DropRarity = "sweet" | "spark" | "rare" | "mythic";
export type DropRewardType =
  | "xp_boost"
  | "love_note"
  | "date_dare"
  | "coupon"
  | "photo_memory";
export type DropUnlockCondition = "instant" | "play_game" | "time_locked";

export interface PlayZoneDrop {
  id: string;
  coupleId: string;
  type: DropType;
  senderId: string;
  recipientId: string;
  title: string;
  clue: string;
  rarity: DropRarity;
  rewardType: DropRewardType;
  secretContent: string;
  secretImageUrl?: string | null;
  bonusXp: number;
  bonusCoins: number;
  unlockCondition: DropUnlockCondition;
  unlockAt?: Timestamp | null;
  opened: boolean;
  openedBy?: string | null;
  openedAt?: Timestamp | null;
  createdAt: Timestamp;
}

export interface PlayZoneStats {
  coupleId: string;
  totalXp: number;
  coins: number;
  memberXp: Record<string, number>;
  gamesPlayed: number;
  gamesWon: Record<string, number>;
  dropsOpened: number;
  bestReactionMs: Record<string, number>;
  unlockedBadges: string[];
  dailyCheckInDate: Record<string, string>;
  dailyDropClaimedDate?: Record<string, string>;
  updatedAt: Timestamp;
}

export interface PlayZoneReward {
  id: string;
  coupleId: string;
  rewardId: string;
  title: string;
  description: string;
  emoji: string;
  costCoins: number;
  kind: "catalog" | "custom";
  redeemedBy?: string | null;
  status: "available" | "redeemed" | "fulfilled";
  createdBy: string;
  redeemedAt?: Timestamp | null;
  fulfilledAt?: Timestamp | null;
  createdAt: Timestamp;
}

export interface PlayZoneXpLog {
  id: string;
  coupleId: string;
  userId: string;
  amountXp: number;
  amountCoins: number;
  source: string;
  createdAt: Timestamp;
}

export type NotificationType =
  | "game_invite"
  | "game_turn"
  | "game_result"
  | "mystery_drop"
  | "reward_redeemed"
  | "level_up"
  | "chat_message"
  | "room_invite"
  | "room_joined"
  | "message_reply"
  | "room_game_invite";

export interface AppNotification {
  id: string;
  coupleId: string;
  recipientId: string;
  senderId: string;
  type: NotificationType;
  title: string;
  body: string;
  category?: NotificationCategory;
  triggerCondition?: EngagementTrigger;
  deepLink?: string;
  priority?: NotificationPriority;
  templateId?: string;
  icon?: string;
  privateTitle?: string;
  privateBody?: string;
  linkTab?: PlayZoneTab;
  gameType?: GameType;
  gameId?: string;
  roomId?: string;
  read: boolean;
  createdAt: Timestamp;
}

// ── Arcade Catalog Metadata ──
export interface ArcadeGameMeta {
  id: GameType;
  name: string;
  description: string;
  players: string;
  xpReward: string;
  gradient: string;
  accentBorder: string;
}

export const ARCADE_GAMES: ArcadeGameMeta[] = [
  {
    id: "tic_tac_toe",
    name: "Tic Tac Toe",
    description: "Classic 3×3 X-and-O duel with instant turn sync and rematches.",
    players: "1–2 Players",
    xpReward: "Up to 45 XP",
    gradient: "from-rose-500/20 to-pink-500/10",
    accentBorder: "border-rose-400/30",
  },
  {
    id: "mini_ludo",
    name: "Mini Ludo",
    description: "Roll the dice, bump your partner's tokens, and race both pieces home.",
    players: "1–2 Players",
    xpReward: "Up to 70 XP",
    gradient: "from-amber-500/20 to-orange-500/10",
    accentBorder: "border-amber-400/30",
  },
  {
    id: "couple_bingo",
    name: "Couple Bingo",
    description: "Draw romantic moments and race to complete a 5-in-a-row Bingo.",
    players: "1–2 Players",
    xpReward: "Up to 65 XP",
    gradient: "from-fuchsia-500/20 to-purple-500/10",
    accentBorder: "border-fuchsia-400/30",
  },
  {
    id: "connect_four",
    name: "Connect Four",
    description: "Drop discs into the 7×6 grid and line up four in any direction.",
    players: "1–2 Players",
    xpReward: "Up to 60 XP",
    gradient: "from-cyan-500/20 to-blue-500/10",
    accentBorder: "border-cyan-400/30",
  },
  {
    id: "rock_paper_scissors",
    name: "Rock Paper Scissors",
    description: "Secret best-of-3 simultaneous throws revealed together.",
    players: "1–2 Players",
    xpReward: "Up to 50 XP",
    gradient: "from-emerald-500/20 to-teal-500/10",
    accentBorder: "border-emerald-400/30",
  },
  {
    id: "word_guess",
    name: "Word Guess Challenge",
    description: "Set a secret 5-letter word with a clue or solve daily couple words.",
    players: "1–2 Players",
    xpReward: "Up to 65 XP",
    gradient: "from-indigo-500/20 to-violet-500/10",
    accentBorder: "border-indigo-400/30",
  },
  {
    id: "memory_match",
    name: "Memory Match",
    description: "Flip romantic cards or your own shared TwoFrames photo memories.",
    players: "1–2 Players",
    xpReward: "Up to 65 XP",
    gradient: "from-purple-500/20 to-pink-500/10",
    accentBorder: "border-purple-400/30",
  },
  {
    id: "dots_and_boxes",
    name: "Dots and Boxes",
    description: "Claim squares by closing edges — finish a box to earn a bonus turn.",
    players: "1–2 Players",
    xpReward: "Up to 65 XP",
    gradient: "from-orange-500/20 to-rose-500/10",
    accentBorder: "border-orange-400/30",
  },
];

// ── Level System ──
export interface LevelTier {
  level: number;
  title: string;
  minXp: number;
  badge: string;
  gradient: string;
}

export const PLAYZONE_LEVELS: LevelTier[] = [
  { level: 1, title: "Spark Seekers", minXp: 0, badge: "✨", gradient: "from-rose-400 to-pink-500" },
  { level: 2, title: "Playful Hearts", minXp: 150, badge: "💕", gradient: "from-pink-400 to-fuchsia-500" },
  { level: 3, title: "Memory Makers", minXp: 350, badge: "📸", gradient: "from-fuchsia-400 to-purple-500" },
  { level: 4, title: "Sync Masters", minXp: 650, badge: "🔮", gradient: "from-purple-400 to-indigo-500" },
  { level: 5, title: "Vibe Architects", minXp: 1050, badge: "⚡", gradient: "from-amber-400 to-rose-500" },
  { level: 6, title: "Dream Duo", minXp: 1600, badge: "🌙", gradient: "from-cyan-400 to-blue-500" },
  { level: 7, title: "Starlight Partners", minXp: 2300, badge: "🌟", gradient: "from-yellow-400 to-orange-500" },
  { level: 8, title: "Cosmic Bond", minXp: 3200, badge: "🪐", gradient: "from-emerald-400 to-teal-500" },
  { level: 9, title: "Twin Flames", minXp: 4400, badge: "🔥", gradient: "from-orange-400 to-red-500" },
  { level: 10, title: "Soulmate Legends", minXp: 6000, badge: "👑", gradient: "from-amber-300 via-rose-400 to-purple-500" },
];

export function getLevelInfo(totalXp: number): {
  current: LevelTier;
  next: LevelTier | null;
  progressPct: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
} {
  let current = PLAYZONE_LEVELS[0];
  let next: LevelTier | null = PLAYZONE_LEVELS[1] ?? null;

  for (let i = 0; i < PLAYZONE_LEVELS.length; i++) {
    if (totalXp >= PLAYZONE_LEVELS[i].minXp) {
      current = PLAYZONE_LEVELS[i];
      next = PLAYZONE_LEVELS[i + 1] ?? null;
    }
  }

  if (!next) {
    return {
      current,
      next: null,
      progressPct: 100,
      xpIntoLevel: totalXp - current.minXp,
      xpNeededForNext: 0,
    };
  }

  const span = next.minXp - current.minXp;
  const xpIntoLevel = totalXp - current.minXp;
  const progressPct = Math.min(100, Math.max(0, Math.round((xpIntoLevel / span) * 100)));

  return {
    current,
    next,
    progressPct,
    xpIntoLevel,
    xpNeededForNext: next.minXp - totalXp,
  };
}

// ── Badges ──
export interface PlayZoneBadge {
  id: string;
  name: string;
  description: string;
  emoji: string;
  rarity: DropRarity;
}

export const PLAYZONE_BADGES: PlayZoneBadge[] = [
  {
    id: "first_game",
    name: "Arcade Rookies",
    description: "Complete your first PlayZone Arcade match",
    emoji: "🎮",
    rarity: "sweet",
  },
  {
    id: "five_games",
    name: "Arcade Sweethearts",
    description: "Complete 5 PlayZone Arcade matches",
    emoji: "🕹️",
    rarity: "spark",
  },
  {
    id: "strategist",
    name: "Board Strategist",
    description: "Win a match of Connect Four or Dots and Boxes",
    emoji: "♟️",
    rarity: "rare",
  },
  {
    id: "word_master",
    name: "Word Wizard",
    description: "Solve a Word Guess Challenge",
    emoji: "🔤",
    rarity: "spark",
  },
  {
    id: "memory_ace",
    name: "Memory Keeper",
    description: "Win or finish a Memory Match board",
    emoji: "🃏",
    rarity: "spark",
  },
  {
    id: "bingo_star",
    name: "Bingo Champion",
    description: "Win a round of Couple Bingo or Mini Ludo",
    emoji: "🎲",
    rarity: "rare",
  },
  {
    id: "treasure_hunter",
    name: "Mystery Unboxer",
    description: "Open 3 Mystery Drops",
    emoji: "🎁",
    rarity: "spark",
  },
  {
    id: "level_five",
    name: "Vibe Architects",
    description: "Reach Couple Level 5 (1,050 XP)",
    emoji: "👑",
    rarity: "mythic",
  },
];

// ── Reward Catalog ──
export interface CatalogReward {
  rewardId: string;
  title: string;
  description: string;
  emoji: string;
  costCoins: number;
}

export const REWARD_CATALOG: CatalogReward[] = [
  {
    rewardId: "movie_night_pick",
    title: "Movie Night Veto & Pick",
    description: "100% control over tonight's movie & snack menu — zero complaints allowed.",
    emoji: "🎬",
    costCoins: 60,
  },
  {
    rewardId: "breakfast_in_bed",
    title: "Breakfast in Bed",
    description: "Redeem for a cozy morning meal or coffee delivered right to your pillow.",
    emoji: "🥐",
    costCoins: 100,
  },
  {
    rewardId: "massage_pass",
    title: "20-Min Shoulder Massage",
    description: "A relaxing, phone-free 20-minute massage whenever you ask.",
    emoji: "💆",
    costCoins: 90,
  },
  {
    rewardId: "chef_choice_dinner",
    title: "Date Night Chef's Choice",
    description: "Partner plans & arranges your next dinner or takeout surprise.",
    emoji: "🍝",
    costCoins: 120,
  },
  {
    rewardId: "dj_aux_control",
    title: "Full Aux Cord Control",
    description: "Uninterrupted DJ rights for an entire road trip or evening hangout.",
    emoji: "🎧",
    costCoins: 50,
  },
  {
    rewardId: "love_letter_express",
    title: "Handwritten Love Note",
    description: "Partner writes a heartfelt letter or locks a surprise Vault note today.",
    emoji: "💌",
    costCoins: 75,
  },
];

// ── Couple Bingo Moments Bank (25+ romantic/fun moments) ──
export const BINGO_MOMENTS: { id: string; label: string; emoji: string }[] = [
  { id: "m_drive", label: "Late Night Drive", emoji: "🚗" },
  { id: "m_coffee", label: "Morning Coffee", emoji: "☕" },
  { id: "m_hoodie", label: "Shared Hoodie", emoji: "🧥" },
  { id: "m_movie", label: "Movie Marathon", emoji: "🍿" },
  { id: "m_rain", label: "Rainy Day Hug", emoji: "🌧️" },
  { id: "m_song", label: "Our Song Played", emoji: "🎧" },
  { id: "m_meme", label: "Inside Joke", emoji: "😂" },
  { id: "m_cook", label: "Cooked Together", emoji: "🍝" },
  { id: "m_sunset", label: "Golden Sunset", emoji: "🌅" },
  { id: "m_photo", label: "Cute Selfie", emoji: "📸" },
  { id: "m_walk", label: "Evening Walk", emoji: "🌙" },
  { id: "m_icecream", label: "Ice Cream Run", emoji: "🍦" },
  { id: "m_free", label: "FREE LOVE", emoji: "💖" },
  { id: "m_call", label: "2-Hour Call", emoji: "📞" },
  { id: "m_note", label: "Sweet Note", emoji: "💌" },
  { id: "m_dance", label: "Kitchen Dance", emoji: "💃" },
  { id: "m_stargaze", label: "Stargazing", emoji: "✨" },
  { id: "m_pizza", label: "Pizza Night", emoji: "🍕" },
  { id: "m_nap", label: "Cozy Nap", emoji: "😴" },
  { id: "m_gift", label: "Tiny Surprise", emoji: "🎁" },
  { id: "m_beach", label: "Beach Trip", emoji: "🏖️" },
  { id: "m_boba", label: "Boba / Tea Date", emoji: "🧋" },
  { id: "m_flowers", label: "Fresh Flowers", emoji: "🌹" },
  { id: "m_cheer", label: "Cheered You Up", emoji: "🫶" },
  { id: "m_game", label: "Game Night", emoji: "🎮" },
  { id: "m_breakfast", label: "Pancake Morning", emoji: "🥞" },
  { id: "m_playlist", label: "New Track Added", emoji: "🎶" },
];

export const WORD_GUESS_CATEGORIES: {
  id: WordGuessCategory;
  label: string;
  emoji: string;
}[] = [
  { id: "love", label: "Love & Couples", emoji: "💕" },
  { id: "movies", label: "Movies", emoji: "🎬" },
  { id: "food", label: "Food & Treats", emoji: "🍕" },
  { id: "animals", label: "Animals", emoji: "🐾" },
  { id: "general", label: "General", emoji: "✨" },
];

// ── Word Guess Challenge Curated 5-Letter Word Bank ──
export const WORD_GUESS_BANK: {
  word: string;
  clue: string;
  category: WordGuessCategory;
}[] = [
  { word: "HEART", clue: "Beats faster when you're together", category: "love" },
  { word: "SMILE", clue: "Your partner's best accessory", category: "love" },
  { word: "CHARM", clue: "Playful sweetness that wins you over", category: "love" },
  { word: "TRUST", clue: "Foundation of every strong couple", category: "love" },
  { word: "BLISS", clue: "Pure happiness together", category: "love" },
  { word: "AMOUR", clue: "French word for romantic love", category: "love" },

  { word: "SCENE", clue: "A memorable moment inside a film", category: "movies" },
  { word: "DRAMA", clue: "Emotional movie & story genre", category: "movies" },
  { word: "ACTOR", clue: "Starring performer on screen", category: "movies" },
  { word: "MAGIC", clue: "Cinema wonder & illusion", category: "movies" },
  { word: "TRAIL", clue: "Teaser preview before the premiere", category: "movies" },

  { word: "PIZZA", clue: "Cheesy slice shared on movie night", category: "food" },
  { word: "HONEY", clue: "Golden sweet drizzle & pet name", category: "food" },
  { word: "PASTA", clue: "Classic Italian date-night dinner", category: "food" },
  { word: "BERRY", clue: "Sweet red fruit dipped in chocolate", category: "food" },
  { word: "CREPE", clue: "Thin pancake folded with sweet filling", category: "food" },

  { word: "PANDA", clue: "Cuddly black-and-white bamboo lover", category: "animals" },
  { word: "KOALA", clue: "Sleepy eucalyptus tree hugger", category: "animals" },
  { word: "OTTER", clue: "Cute water animal that holds hands sleeping", category: "animals" },
  { word: "PUPPY", clue: "Playful little dog", category: "animals" },
  { word: "SWANS", clue: "Graceful birds known to mate for life", category: "animals" },

  { word: "DREAM", clue: "Something you build together for the future", category: "general" },
  { word: "SPARK", clue: "That instant bright energy", category: "general" },
  { word: "STARS", clue: "Shining above on a late-night walk", category: "general" },
  { word: "MUSIC", clue: "Plays in your TwoFrames soundtrack", category: "general" },
  { word: "PEACE", clue: "Calm and quiet comfort", category: "general" },
];

// ── Memory Match Romantic Symbols ──
export const MEMORY_MATCH_SYMBOLS: { pairId: string; label: string; symbol: string }[] = [
  { pairId: "heart", label: "Twin Hearts", symbol: "💖" },
  { pairId: "moon", label: "Moonlight", symbol: "🌙" },
  { pairId: "rose", label: "Rose", symbol: "🌹" },
  { pairId: "sparkle", label: "Spark", symbol: "✨" },
  { pairId: "butterfly", label: "Butterfly", symbol: "🦋" },
  { pairId: "coffee", label: "Morning Brew", symbol: "☕" },
  { pairId: "music", label: "Our Song", symbol: "🎧" },
  { pairId: "ring", label: "Promise", symbol: "💍" },
];

// ── Mystery Drop Curated Pool ──
export const DAILY_MYSTERY_REWARDS: {
  title: string;
  clue: string;
  rarity: DropRarity;
  rewardType: DropRewardType;
  secretContent: string;
  bonusXp: number;
  bonusCoins: number;
}[] = [
  {
    title: "Midnight Spark Capsule",
    clue: "Glows softly when both of you share a moment...",
    rarity: "spark",
    rewardType: "date_dare",
    secretContent: "Dare: Send your partner a 10-second voice note or caption telling them your favorite tiny thing they did this week.",
    bonusXp: 45,
    bonusCoins: 30,
  },
  {
    title: "Golden Hour Chest",
    clue: "Warm sunlight trapped inside a glass box.",
    rarity: "rare",
    rewardType: "xp_boost",
    secretContent: "Jackpot! You uncovered a Golden Hour XP & Coin Surge for your couple profile!",
    bonusXp: 85,
    bonusCoins: 55,
  },
  {
    title: "Velvet Envelope",
    clue: "Sealed with wax and a playful prompt.",
    rarity: "sweet",
    rewardType: "love_note",
    secretContent: "Prompt: Plan one 15-minute screen-free cuddle or tea talk tonight — no distractions!",
    bonusXp: 35,
    bonusCoins: 25,
  },
  {
    title: "Mythic Starlight Relic",
    clue: "Ultra-rare cosmic energy humming from TwoFrames...",
    rarity: "mythic",
    rewardType: "coupon",
    secretContent: "Mythic Blessing! You unlocked a massive Love Coin & XP burst + bragging rights for the week!",
    bonusXp: 140,
    bonusCoins: 95,
  },
  {
    title: "Polaroid Echo Box",
    clue: "Shaking it sounds like laughter from an old memory.",
    rarity: "rare",
    rewardType: "date_dare",
    secretContent: "Memory Challenge: Pick a photo from your Gallery and recreate the pose next time you're together!",
    bonusXp: 70,
    bonusCoins: 45,
  },
];
