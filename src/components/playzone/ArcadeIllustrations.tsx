"use client";

import type { GameType } from "@/types";

export function ArcadeGameIllustration({ gameType }: { gameType: GameType }) {
  switch (gameType) {
    case "tic_tac_toe":
      return (
        <svg viewBox="0 0 80 80" className="h-14 w-14" fill="none">
          <rect width="80" height="80" rx="18" fill="url(#tttBg)" />
          <path d="M30 16V64M50 16V64M16 30H64M16 50H64" stroke="rgba(255,255,255,0.22)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M19 19L27 27M27 19L19 27" stroke="#fb7185" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="40" cy="40" r="6" stroke="#a78bfa" strokeWidth="3.2" />
          <path d="M53 53L61 61M61 53L53 61" stroke="#fb7185" strokeWidth="3.2" strokeLinecap="round" />
          <defs>
            <linearGradient id="tttBg" x1="0" y1="0" x2="80" y2="80">
              <stop stopColor="#f43f5e" stopOpacity="0.28" />
              <stop offset="1" stopColor="#ec4899" stopOpacity="0.08" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "mini_ludo":
      return (
        <svg viewBox="0 0 80 80" className="h-14 w-14" fill="none">
          <rect width="80" height="80" rx="18" fill="url(#ludoBg)" />
          <rect x="16" y="16" width="20" height="20" rx="5" fill="#fb7185" fillOpacity="0.35" stroke="#fb7185" strokeWidth="2" />
          <rect x="44" y="44" width="20" height="20" rx="5" fill="#fbbf24" fillOpacity="0.35" stroke="#fbbf24" strokeWidth="2" />
          <rect x="33" y="33" width="14" height="14" rx="3.5" fill="white" fillOpacity="0.9" />
          <circle cx="37.5" cy="37.5" r="1.5" fill="#0f0a1a" />
          <circle cx="42.5" cy="42.5" r="1.5" fill="#0f0a1a" />
          <circle cx="26" cy="26" r="4" fill="#fb7185" />
          <circle cx="54" cy="54" r="4" fill="#fbbf24" />
          <defs>
            <linearGradient id="ludoBg" x1="0" y1="0" x2="80" y2="80">
              <stop stopColor="#f59e0b" stopOpacity="0.28" />
              <stop offset="1" stopColor="#f97316" stopOpacity="0.08" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "couple_bingo":
      return (
        <svg viewBox="0 0 80 80" className="h-14 w-14" fill="none">
          <rect width="80" height="80" rx="18" fill="url(#bingoBg)" />
          <rect x="15" y="15" width="50" height="50" rx="10" stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
          <path d="M31.5 15V65M48.5 15V65M15 31.5H65M15 48.5H65" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
          <circle cx="23.5" cy="23.5" r="4.5" fill="#e879f9" />
          <circle cx="40" cy="40" r="5" fill="#fb7185" />
          <circle cx="56.5" cy="56.5" r="4.5" fill="#e879f9" />
          <path d="M22 22L58 58" stroke="#f0abfc" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="3 3" />
          <defs>
            <linearGradient id="bingoBg" x1="0" y1="0" x2="80" y2="80">
              <stop stopColor="#d946ef" stopOpacity="0.28" />
              <stop offset="1" stopColor="#a855f7" stopOpacity="0.08" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "connect_four":
      return (
        <svg viewBox="0 0 80 80" className="h-14 w-14" fill="none">
          <rect width="80" height="80" rx="18" fill="url(#c4Bg)" />
          <rect x="14" y="18" width="52" height="44" rx="8" fill="#1e293b" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="2" />
          <circle cx="25" cy="30" r="4.5" fill="#fb7185" />
          <circle cx="35" cy="38" r="4.5" fill="#fb7185" />
          <circle cx="45" cy="46" r="4.5" fill="#fb7185" />
          <circle cx="55" cy="54" r="4.5" fill="#fb7185" />
          <circle cx="25" cy="54" r="4.5" fill="#fbbf24" />
          <circle cx="35" cy="54" r="4.5" fill="#fbbf24" />
          <circle cx="55" cy="38" r="4.5" fill="#0f172a" />
          <defs>
            <linearGradient id="c4Bg" x1="0" y1="0" x2="80" y2="80">
              <stop stopColor="#06b6d4" stopOpacity="0.28" />
              <stop offset="1" stopColor="#3b82f6" stopOpacity="0.08" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "rock_paper_scissors":
      return (
        <svg viewBox="0 0 80 80" className="h-14 w-14" fill="none">
          <rect width="80" height="80" rx="18" fill="url(#rpsBg)" />
          <circle cx="28" cy="32" r="10" fill="#34d399" fillOpacity="0.3" stroke="#34d399" strokeWidth="2" />
          <rect x="40" y="22" width="18" height="22" rx="4" fill="#2dd4bf" fillOpacity="0.25" stroke="#2dd4bf" strokeWidth="2" />
          <path d="M28 56L52 44M28 44L52 56" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
          <defs>
            <linearGradient id="rpsBg" x1="0" y1="0" x2="80" y2="80">
              <stop stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="1" stopColor="#14b8a6" stopOpacity="0.08" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "word_guess":
      return (
        <svg viewBox="0 0 80 80" className="h-14 w-14" fill="none">
          <rect width="80" height="80" rx="18" fill="url(#wgBg)" />
          <rect x="13" y="22" width="14" height="16" rx="3.5" fill="#34d399" fillOpacity="0.35" stroke="#34d399" strokeWidth="1.8" />
          <rect x="33" y="22" width="14" height="16" rx="3.5" fill="#fbbf24" fillOpacity="0.35" stroke="#fbbf24" strokeWidth="1.8" />
          <rect x="53" y="22" width="14" height="16" rx="3.5" fill="#34d399" fillOpacity="0.35" stroke="#34d399" strokeWidth="1.8" />
          <rect x="13" y="44" width="14" height="16" rx="3.5" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.25)" strokeWidth="1.8" />
          <rect x="33" y="44" width="14" height="16" rx="3.5" fill="#34d399" fillOpacity="0.35" stroke="#34d399" strokeWidth="1.8" />
          <rect x="53" y="44" width="14" height="16" rx="3.5" fill="#34d399" fillOpacity="0.35" stroke="#34d399" strokeWidth="1.8" />
          <defs>
            <linearGradient id="wgBg" x1="0" y1="0" x2="80" y2="80">
              <stop stopColor="#6366f1" stopOpacity="0.28" />
              <stop offset="1" stopColor="#8b5cf6" stopOpacity="0.08" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "memory_match":
      return (
        <svg viewBox="0 0 80 80" className="h-14 w-14" fill="none">
          <rect width="80" height="80" rx="18" fill="url(#mmBg)" />
          <rect x="16" y="20" width="22" height="30" rx="5" transform="rotate(-8 16 20)" fill="#a855f7" fillOpacity="0.3" stroke="#c084fc" strokeWidth="2" />
          <rect x="38" y="24" width="24" height="32" rx="5" transform="rotate(6 38 24)" fill="#f43f5e" fillOpacity="0.3" stroke="#fb7185" strokeWidth="2" />
          <path d="M50 37C50 35 53 35 53 37C53 35 56 35 56 37C56 40 53 42 53 42C53 42 50 40 50 37Z" fill="#fda4af" />
          <defs>
            <linearGradient id="mmBg" x1="0" y1="0" x2="80" y2="80">
              <stop stopColor="#a855f7" stopOpacity="0.28" />
              <stop offset="1" stopColor="#ec4899" stopOpacity="0.08" />
            </linearGradient>
          </defs>
        </svg>
      );

    case "dots_and_boxes":
    default:
      return (
        <svg viewBox="0 0 80 80" className="h-14 w-14" fill="none">
          <rect width="80" height="80" rx="18" fill="url(#dabBg)" />
          <rect x="22" y="22" width="18" height="18" fill="#fb7185" fillOpacity="0.3" />
          <path d="M22 22H40M22 40H40M22 22V40M40 22V40" stroke="#fb7185" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M40 40H58M58 40V58" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
          {[22, 40, 58].map((x) =>
            [22, 40, 58].map((y) => (
              <circle key={`${x}_${y}`} cx={x} cy={y} r="3" fill="white" />
            ))
          )}
          <defs>
            <linearGradient id="dabBg" x1="0" y1="0" x2="80" y2="80">
              <stop stopColor="#f97316" stopOpacity="0.28" />
              <stop offset="1" stopColor="#f43f5e" stopOpacity="0.08" />
            </linearGradient>
          </defs>
        </svg>
      );
  }
}
