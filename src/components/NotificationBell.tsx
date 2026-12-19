"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Bell,
  CalendarHeart,
  CheckCheck,
  Gamepad2,
  Gift,
  Heart,
  Laugh,
  MessageCircleHeart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useAuth } from "@/context/AuthContext";
import {
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
} from "@/lib/playzone";
import { deleteNotification } from "@/lib/notifications/fcmClient";
import type { AppNotification } from "@/types";
import { toSafeDate } from "@/lib/utils";

function getCategoryIcon(item: AppNotification) {
  switch (item.category) {
    case "romantic":
      return <Heart className="h-3.5 w-3.5 text-rose-400" />;
    case "funny":
      return <Laugh className="h-3.5 w-3.5 text-amber-300" />;
    case "anniversary":
      return <CalendarHeart className="h-3.5 w-3.5 text-pink-300" />;
    case "gamification":
      return <Award className="h-3.5 w-3.5 text-amber-300" />;
    case "partner_activity":
      return <Sparkles className="h-3.5 w-3.5 text-rose-300" />;
    default:
      if (item.type === "mystery_drop") {
        return <Gift className="h-3.5 w-3.5 text-purple-300" />;
      }
      if (item.type === "reward_redeemed" || item.type === "level_up") {
        return <Award className="h-3.5 w-3.5 text-amber-300" />;
      }
      if (
        item.type === "chat_message" ||
        item.type === "room_invite" ||
        item.type === "room_joined" ||
        item.type === "message_reply" ||
        item.type === "room_game_invite"
      ) {
        return <MessageCircleHeart className="h-3.5 w-3.5 text-rose-300" />;
      }
      return <Gamepad2 className="h-3.5 w-3.5 text-rose-300" />;
  }
}

export function NotificationBell() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user || !profile?.coupleId) return;

    const unsub = subscribeToNotifications(profile.coupleId, user.uid, (items) => {
      setNotifications(items);
    });

    return () => unsub();
  }, [user, profile?.coupleId]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (!user || !profile?.coupleId) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleOpenItem = async (item: AppNotification) => {
    setOpen(false);
    if (!item.read) {
      await markNotificationRead(item.id);
    }
    if (
      item.deepLink &&
      item.deepLink.startsWith("/") &&
      !item.deepLink.startsWith("//") &&
      !item.deepLink.includes("\\")
    ) {
      router.push(item.deepLink);
      return;
    }
    const params = new URLSearchParams();
    params.set("tab", item.linkTab || "notifications");
    if (item.gameType) params.set("gameType", item.gameType);
    if (item.gameId) params.set("gameId", item.gameId);
    router.push(`/playzone?${params.toString()}`);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="TwoFrames Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white transition"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-white/15 bg-[#120922]/95 p-3 shadow-2xl backdrop-blur-xl z-50">
          <div className="flex items-center justify-between px-1 pb-2.5 border-b border-white/10">
            <span className="text-xs font-bold text-white">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ""}
            </span>
            <div className="flex items-center gap-2.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead(profile.coupleId!, user.uid)}
                  className="flex items-center gap-1 text-[11px] font-semibold text-emerald-300 hover:text-emerald-200"
                >
                  <CheckCheck className="h-3 w-3" /> Read all
                </button>
              )}
              <Link
                href="/notifications/settings"
                onClick={() => setOpen(false)}
                className="flex items-center gap-1 text-[11px] font-semibold text-white/50 hover:text-white"
              >
                <SlidersHorizontal className="h-3 w-3" /> Settings
              </Link>
            </div>
          </div>

          <div className="mt-2 max-h-80 overflow-y-auto space-y-1.5">
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-white/40">
                No alerts yet.
              </p>
            ) : (
              notifications.slice(0, 8).map((n) => {
                const date = toSafeDate(n.createdAt);
                const relTime = date
                  ? formatDistanceToNow(date, { addSuffix: true })
                  : "Just now";
                return (
                  <div
                    key={n.id}
                    className={`group flex items-start gap-2 rounded-xl p-2.5 transition ${
                      n.read
                        ? "bg-white/[0.02] hover:bg-white/[0.06]"
                        : "bg-rose-500/15 border border-rose-400/25 hover:bg-rose-500/20"
                    }`}
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10">
                      {getCategoryIcon(n)}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenItem(n)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-bold text-white truncate">
                          {n.title}
                        </p>
                        {!n.read && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
                        )}
                      </div>
                      <p className="text-[11px] text-white/60 line-clamp-2 mt-0.5">
                        {n.body}
                      </p>
                      <p className="text-[10px] text-white/35 mt-1">{relTime}</p>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete notification"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNotification(n.id).catch(() => {});
                      }}
                      className="opacity-60 hover:opacity-100 rounded-lg p-1 text-white/40 hover:bg-white/10 hover:text-rose-300 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              router.push("/playzone?tab=notifications");
            }}
            className="mt-2 w-full rounded-xl bg-white/5 hover:bg-white/10 py-2 text-center text-xs font-semibold text-rose-300 transition"
          >
            Open Notification Center →
          </button>
        </div>
      )}
    </div>
  );
}
