"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Gamepad2, Coins, ArrowRight, Sparkles } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { subscribeToNotifications, subscribeToPlayZoneStats } from "@/lib/playzone";
import { getLevelInfo, type PlayZoneStats } from "@/types";

interface PlayZoneDashboardCardProps {
  coupleId: string;
  userId: string;
}

export function PlayZoneDashboardCard({
  coupleId,
  userId,
}: PlayZoneDashboardCardProps) {
  const [stats, setStats] = useState<PlayZoneStats | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const unsubStats = subscribeToPlayZoneStats(coupleId, setStats);
    const unsubNotifs = subscribeToNotifications(coupleId, userId, (items) => {
      setUnreadCount(items.filter((n) => !n.read).length);
    });
    return () => {
      unsubStats();
      unsubNotifs();
    };
  }, [coupleId, userId]);

  const level = getLevelInfo(stats?.totalXp || 0);

  return (
    <GlassCard className="border-rose-500/20 bg-gradient-to-br from-rose-500/10 via-white/[0.04] to-purple-500/10">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
            <Gamepad2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black tracking-tight text-white">
                PlayZone 2.0
              </h3>
              {unreadCount > 0 && (
                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                  {unreadCount} new
                </span>
              )}
            </div>
            <p className="text-xs text-white/50">
              Level {level.current.level} {level.current.title}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-200">
          <Coins className="h-3.5 w-3.5 text-amber-300" />
          {stats?.coins || 0}
        </div>
      </div>

      <div className="mt-4 space-y-1.5">
        <div className="flex justify-between text-[11px] text-white/55">
          <span className="flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-rose-400" />
            {stats?.totalXp || 0} XP
          </span>
          <span>{level.progressPct}% to next level</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className={`h-full bg-gradient-to-r ${level.current.gradient}`}
            style={{ width: `${level.progressPct}%` }}
          />
        </div>
      </div>

      <Link
        href="/playzone"
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 py-2.5 text-xs font-bold text-white shadow-lg shadow-rose-500/20 hover:opacity-95 transition"
      >
        <span>Enter PlayZone</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </GlassCard>
  );
}
