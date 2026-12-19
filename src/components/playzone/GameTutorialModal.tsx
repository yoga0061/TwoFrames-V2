"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, HelpCircle, Play, Sparkles, Trophy, Users, X } from "lucide-react";
import type { GameType } from "@/types";

interface TutorialSpec {
  title: string;
  tagline: string;
  players: string;
  objective: string;
  steps: string[];
  winCondition: string;
}

export const GAME_TUTORIALS: Record<GameType, TutorialSpec> = {
  tic_tac_toe: {
    title: "Tic Tac Toe",
    tagline: "Quick 3×3 X & O duel",
    players: "1–2 Players",
    objective: "Line up 3 of your symbols (X or O) in a row before your partner does.",
    steps: [
      "Tap any empty square on your turn to place your X or O.",
      "Take turns blocking your partner while building your own line.",
      "Connect 3 across a row, down a column, or diagonally!",
    ],
    winCondition: "First partner to connect 3 in a line wins +45 XP!",
  },
  mini_ludo: {
    title: "Mini Ludo",
    tagline: "Colorful 4-token board race",
    players: "1–2 Players",
    objective: "Roll the dice and race all 4 of your tokens around the ring into HOME.",
    steps: [
      "Roll a 1 or 6 to move a token out of your Home Base onto your ★ Start tile.",
      "Tap a glowing token to move it clockwise around the numbered 1–16 track.",
      "Land on your partner's token on non-★ tiles to send it back to Base + earn a bonus roll!",
    ],
    winCondition: "First partner to bring all 4 tokens through the Home Stretch into HOME wins +70 XP!",
  },
  couple_bingo: {
    title: "Couple Bingo",
    tagline: "5×5 romantic moments card",
    players: "1–2 Players",
    objective: "Call shared couple moments and complete a full line of 5 marked tiles.",
    steps: [
      "Your center 💖 FREE LOVE square starts marked automatically.",
      "Tap 'Draw Couple Moment' on your turn to reveal a random moment for both cards.",
      "Watch your card and your partner's progress bar fill up live!",
    ],
    winCondition: "Complete any 5-in-a-row (horizontal, vertical, or diagonal) first to win +65 XP!",
  },
  connect_four: {
    title: "Connect Four",
    tagline: "Gravity disc drop strategy",
    players: "1–2 Players",
    objective: "Drop colorful discs from the top and connect 4 in any direction.",
    steps: [
      "Tap any highlighted column arrow (or column slot) to drop your disc to the bottom.",
      "Take turns dropping discs to build rows, columns, or diagonal streaks.",
      "Watch out — block your partner if they already have 3 in a line!",
    ],
    winCondition: "Connect 4 discs horizontally, vertically, or diagonally to win +60 XP!",
  },
  rock_paper_scissors: {
    title: "Rock Paper Scissors",
    tagline: "Secret lock & simultaneous countdown",
    players: "1–2 Players",
    objective: "Outsmart your partner across Best-of-3 or Best-of-5 rounds.",
    steps: [
      "Tap Rock, Paper, or Scissors — your pick stays hidden while locked in.",
      "Once both partners lock in, a 3-2-1 countdown reveals both throws together!",
      "Rock crushes Scissors, Scissors cuts Paper, Paper covers Rock.",
    ],
    winCondition: "Win 2 rounds (Best of 3) or 3 rounds (Best of 5) first to earn +50 XP!",
  },
  word_guess: {
    title: "Word Guess Challenge",
    tagline: "6 tries to crack a 5-letter word",
    players: "1–2 Players",
    objective: "Guess the hidden 5-letter word within 6 attempts using color clues.",
    steps: [
      "Pick letters on the keyboard (or type) and press Submit to check your 5-letter guess.",
      "Emerald = right letter & right spot. Amber = right letter, wrong spot. Dark = not in word.",
      "Use the Category Hint card if you get stuck!",
    ],
    winCondition: "Solve the word within 6 guesses to win up to +60 XP!",
  },
  memory_match: {
    title: "Memory Match",
    tagline: "Animated flip-card pair hunt",
    players: "1–2 Players",
    objective: "Flip cards two at a time and collect more matching pairs than your partner.",
    steps: [
      "Tap any face-down card to flip it over and reveal a symbol or couple photo.",
      "Tap a second card — if they match, you keep the pair and score +1!",
      "If they don't match, both flip back and it's your partner's turn.",
    ],
    winCondition: "Have the most matched pairs when all cards are cleared to win +65 XP!",
  },
  dots_and_boxes: {
    title: "Dots & Boxes",
    tagline: "Connect dots & claim boxes",
    players: "1–2 Players",
    objective: "Draw lines between adjacent dots to close squares and claim boxes.",
    steps: [
      "Tap any glowing dashed line between two dots to draw your colored segment.",
      "Drawing the 4th side of a square claims that box with your initial AND gives you a bonus turn!",
      "Avoid leaving 3-sided boxes open for your partner to snatch.",
    ],
    winCondition: "Claim the most boxes out of 9 when all lines are drawn to win +65 XP!",
  },
};

function TutorialVisualExample({ gameType }: { gameType: GameType }) {
  switch (gameType) {
    case "tic_tac_toe":
      return (
        <svg viewBox="0 0 220 110" className="w-full max-w-[240px] mx-auto">
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => (
              <rect
                key={`${r}-${c}`}
                x={62 + c * 32}
                y={8 + r * 32}
                width="28"
                height="28"
                rx="6"
                fill={r === c ? "rgba(16,185,129,0.22)" : "rgba(255,255,255,0.06)"}
                stroke={r === c ? "#34d399" : "rgba(255,255,255,0.18)"}
              />
            ))
          )}
          <text x="76" y="27" textAnchor="middle" fill="#fb7185" fontSize="16" fontWeight="900">X</text>
          <text x="108" y="59" textAnchor="middle" fill="#fb7185" fontSize="16" fontWeight="900">X</text>
          <text x="140" y="91" textAnchor="middle" fill="#fb7185" fontSize="16" fontWeight="900">X</text>
          <text x="108" y="27" textAnchor="middle" fill="#c084fc" fontSize="16" fontWeight="900">O</text>
          <text x="76" y="59" textAnchor="middle" fill="#c084fc" fontSize="16" fontWeight="900">O</text>
          <motion.line
            x1="68"
            y1="14"
            x2="150"
            y2="96"
            stroke="#34d399"
            strokeWidth="3.5"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 1.2 }}
          />
        </svg>
      );

    case "mini_ludo":
      return (
        <svg viewBox="0 0 240 110" className="w-full max-w-[260px] mx-auto">
          <rect x="14" y="20" width="44" height="44" rx="10" fill="rgba(244,63,94,0.2)" stroke="#fb7185" />
          <text x="36" y="45" textAnchor="middle" fill="#fda4af" fontSize="9" fontWeight="800">BASE</text>
          <circle cx="88" cy="42" r="14" fill="rgba(244,63,94,0.28)" stroke="#fb7185" strokeWidth="2" />
          <text x="88" y="46" textAnchor="middle" fill="#fde68a" fontSize="12">★</text>
          <circle cx="132" cy="42" r="13" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.25)" />
          <text x="132" y="45" textAnchor="middle" fill="#fff" fontSize="9">2</text>
          <circle cx="174" cy="42" r="13" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.25)" />
          <text x="174" y="45" textAnchor="middle" fill="#fff" fontSize="9">3</text>
          <circle cx="216" cy="42" r="16" fill="rgba(251,191,36,0.25)" stroke="#fbbf24" strokeWidth="2" />
          <text x="216" y="45" textAnchor="middle" fill="#fde68a" fontSize="8" fontWeight="900">HOME</text>
          <motion.circle
            cy="42"
            r="8"
            fill="#f43f5e"
            stroke="#fff"
            strokeWidth="1.5"
            animate={{ cx: [36, 88, 132, 174, 216] }}
            transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 0.6 }}
          />
          <text x="120" y="92" textAnchor="middle" fill="rgba(255,255,255,0.65)" fontSize="9">
            Roll 1 or 6 to enter ★ Safe Tile → Race to HOME
          </text>
        </svg>
      );

    case "couple_bingo":
      return (
        <svg viewBox="0 0 220 110" className="w-full max-w-[240px] mx-auto">
          {[0, 1, 2, 3, 4].map((r) =>
            [0, 1, 2, 3, 4].map((c) => {
              const win = r === 2;
              const center = r === 2 && c === 2;
              return (
                <rect
                  key={`${r}-${c}`}
                  x={52 + c * 23}
                  y={6 + r * 19}
                  width="20"
                  height="16"
                  rx="4"
                  fill={
                    center
                      ? "rgba(244,63,94,0.45)"
                      : win
                      ? "rgba(16,185,129,0.35)"
                      : "rgba(255,255,255,0.07)"
                  }
                  stroke={win ? "#34d399" : "rgba(255,255,255,0.16)"}
                />
              );
            })
          )}
          <text x="110" y="106" textAnchor="middle" fill="#6ee7b7" fontSize="9" fontWeight="700">
            5-in-a-row horizontally, vertically, or diagonally = BINGO!
          </text>
        </svg>
      );

    case "connect_four":
      return (
        <svg viewBox="0 0 240 110" className="w-full max-w-[260px] mx-auto">
          <rect x="40" y="8" width="160" height="86" rx="12" fill="rgba(6,182,212,0.12)" stroke="rgba(34,211,238,0.35)" />
          {[0, 1, 2, 3].map((i) => (
            <circle
              key={`d-${i}`}
              cx={68 + i * 28}
              cy={76 - i * 16}
              r="9"
              fill="#fb7185"
              stroke="#34d399"
              strokeWidth="2"
            />
          ))}
          <motion.circle
            cx="152"
            r="9"
            fill="#fbbf24"
            animate={{ cy: [18, 76] }}
            transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 1 }}
          />
          <text x="120" y="106" textAnchor="middle" fill="rgba(255,255,255,0.65)" fontSize="9">
            Connect 4 across, down, or diagonally to win!
          </text>
        </svg>
      );

    case "rock_paper_scissors":
      return (
        <div className="flex items-center justify-center gap-3 py-2 text-xs font-bold text-white">
          <span className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2">🪨 Rock</span>
          <span className="text-emerald-300">beats</span>
          <span className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2">✂️ Scissors</span>
          <span className="text-emerald-300">beats</span>
          <span className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2">📄 Paper</span>
        </div>
      );

    case "word_guess":
      return (
        <div className="space-y-2 py-1">
          <div className="flex justify-center gap-1.5">
            {[
              { l: "H", cls: "border-emerald-400 bg-emerald-500/35 text-white" },
              { l: "E", cls: "border-amber-400 bg-amber-500/35 text-amber-100" },
              { l: "A", cls: "border-white/15 bg-white/5 text-white/40" },
              { l: "R", cls: "border-emerald-400 bg-emerald-500/35 text-white" },
              { l: "T", cls: "border-emerald-400 bg-emerald-500/35 text-white" },
            ].map((t, i) => (
              <div
                key={i}
                className={`h-9 w-9 rounded-lg border flex items-center justify-center font-black text-sm ${t.cls}`}
              >
                {t.l}
              </div>
            ))}
          </div>
          <p className="text-center text-[11px] text-white/65">
            <span className="text-emerald-300 font-bold">Green</span> = exact spot •{" "}
            <span className="text-amber-300 font-bold">Gold</span> = wrong spot •{" "}
            <span className="text-white/45 font-bold">Gray</span> = not in word
          </p>
        </div>
      );

    case "memory_match":
      return (
        <div className="flex items-center justify-center gap-4 py-2">
          <motion.div
            animate={{ scale: [1, 1.07, 1] }}
            transition={{ duration: 1.4, repeat: Infinity }}
            className="h-14 w-12 rounded-xl border border-emerald-400 bg-emerald-500/20 flex items-center justify-center text-2xl shadow-lg"
          >
            💖
          </motion.div>
          <span className="text-xs font-black text-emerald-300">= PAIR! +1</span>
          <motion.div
            animate={{ scale: [1, 1.07, 1] }}
            transition={{ duration: 1.4, repeat: Infinity }}
            className="h-14 w-12 rounded-xl border border-emerald-400 bg-emerald-500/20 flex items-center justify-center text-2xl shadow-lg"
          >
            💖
          </motion.div>
        </div>
      );

    case "dots_and_boxes":
      return (
        <svg viewBox="0 0 220 105" className="w-full max-w-[230px] mx-auto">
          <rect x="85" y="18" width="50" height="50" rx="6" fill="rgba(244,63,94,0.22)" />
          <line x1="85" y1="18" x2="135" y2="18" stroke="#fb7185" strokeWidth="4" strokeLinecap="round" />
          <line x1="85" y1="18" x2="85" y2="68" stroke="#fb7185" strokeWidth="4" strokeLinecap="round" />
          <line x1="135" y1="18" x2="135" y2="68" stroke="#fb7185" strokeWidth="4" strokeLinecap="round" />
          <motion.line
            x1="85"
            y1="68"
            x2="135"
            y2="68"
            stroke="#fbbf24"
            strokeWidth="4"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1, repeat: Infinity, repeatDelay: 1 }}
          />
          {[
            [85, 18],
            [135, 18],
            [85, 68],
            [135, 68],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="4.5" fill="#fff" />
          ))}
          <text x="110" y="48" textAnchor="middle" fill="#fda4af" fontSize="11" fontWeight="900">
            +1 BOX
          </text>
          <text x="110" y="94" textAnchor="middle" fill="rgba(255,255,255,0.65)" fontSize="9">
            Close 4 sides to claim the box &amp; play again!
          </text>
        </svg>
      );
  }
}

interface GameTutorialModalProps {
  gameType: GameType;
  open: boolean;
  onStart: () => void;
  onSkip: () => void;
}

export function GameTutorialModal({
  gameType,
  open,
  onStart,
  onSkip,
}: GameTutorialModalProps) {
  const spec = GAME_TUTORIALS[gameType];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.93, y: 14 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="relative w-full max-w-lg rounded-3xl border border-rose-400/35 bg-[#120822] p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={onSkip}
              aria-label="Close tutorial"
              className="absolute right-4 top-4 rounded-full p-1.5 text-white/45 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Header */}
            <div className="flex items-start gap-3 pr-8">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500/30 to-purple-500/30 border border-rose-400/30 text-rose-200">
                <HelpCircle className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black text-white">{spec.title}</h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-white/80">
                    <Users className="h-3 w-3" /> {spec.players}
                  </span>
                </div>
                <p className="text-xs text-white/60 mt-0.5">{spec.tagline}</p>
              </div>
            </div>

            {/* Objective */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-300 mb-1 flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> Goal
              </p>
              <p className="text-xs sm:text-sm font-medium text-white">
                {spec.objective}
              </p>
            </div>

            {/* Visual Animated Example */}
            <div className="rounded-2xl border border-white/10 bg-black/40 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-2 text-center">
                Visual Example
              </p>
              <TutorialVisualExample gameType={gameType} />
            </div>

            {/* 3 Easy Steps */}
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                How to Play
              </p>
              {spec.steps.map((step, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2.5 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2 text-xs text-white/85"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500/25 text-[10px] font-black text-rose-200">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </div>
              ))}
            </div>

            {/* Winning Condition */}
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-200">
              <Trophy className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>{spec.winCondition}</span>
            </div>

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onStart}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 py-3 px-4 text-xs sm:text-sm font-bold text-white shadow-lg hover:opacity-95"
              >
                <Play className="h-4 w-4" />
                Start Playing
              </button>
              <button
                type="button"
                onClick={onSkip}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-3 px-4 text-xs font-semibold text-white/75 hover:bg-white/10"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Got It
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
