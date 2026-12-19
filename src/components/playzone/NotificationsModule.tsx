"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Bell,
  BellRing,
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
import type { AppNotification, GameType, PlayZoneTab } from "@/types";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/playzone";
import {
  deleteNotification,
  evaluateEngagementViaApi,
  registerFcmDeviceToken,
  saveNotificationPreferences,
  subscribeToNotificationPreferences,
} from "@/lib/notifications/fcmClient";
import { toSafeDate } from "@/lib/utils";
import type { NotificationPreferences } from "@/types/notifications";
import { SendLittleLoveCard } from "@/components/notifications/HourlyLoveReminderControls";

interface NotificationsModuleProps {
  coupleId: string;
  userId: string;
  notifications: AppNotification[];
  onNavigateTarget: (tab: PlayZoneTab, gameType?: GameType, gameId?: string) => void;
}

export function NotificationsModule({
  coupleId,
  userId,
  notifications,
  onNavigateTarget,
}: NotificationsModuleProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [evalMessage, setEvalMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeToNotificationPreferences(userId, coupleId, setPrefs);
    return () => unsub();
  }, [userId, coupleId]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible =
    filter === "unread" ? notifications.filter((n) => !n.read) : notifications;

  const handleEnableFcmPush = async () => {
    if (!prefs) return;
    setPushBusy(true);
    setEvalMessage(null);
    try {
      await registerFcmDeviceToken(userId, coupleId);
      await saveNotificationPreferences({ ...prefs, pushEnabled: true });
      setEvalMessage("Browser Push Notifications enabled for this device!");
    } catch (err) {
      setEvalMessage(
        err instanceof Error ? err.message : "Could not enable push notifications."
      );
    } finally {
      setPushBusy(false);
    }
  };

  const handleRunSmartCheck = async () => {
    setPushBusy(true);
    setEvalMessage(null);
    try {
      const res = await evaluateEngagementViaApi();
      if (res.delivered) {
        setEvalMessage("New personalized engagement notification generated!");
      } else {
        setEvalMessage(`Smart check complete (${res.reason || "up to date"}).`);
      }
    } catch {
      setEvalMessage("Smart check requires Firebase Admin credentials on the server.");
    } finally {
      setPushBusy(false);
    }
  };

  const handleNotificationClick = async (item: AppNotification) => {
    if (!item.read) {
      await markNotificationRead(item.id);
    }
    if (item.deepLink && !item.deepLink.startsWith("/playzone")) {
      router.push(item.deepLink);
      return;
    }
    if (item.linkTab) {
      onNavigateTarget(item.linkTab, item.gameType, item.gameId);
    }
  };

  const getIcon = (item: AppNotification) => {
    switch (item.category) {
      case "romantic":
        return <Heart className="h-4 w-4 text-rose-400" />;
      case "funny":
        return <Laugh className="h-4 w-4 text-amber-300" />;
      case "anniversary":
        return <CalendarHeart className="h-4 w-4 text-pink-300" />;
      case "gamification":
        return <Award className="h-4 w-4 text-amber-300" />;
      case "partner_activity":
        return <Sparkles className="h-4 w-4 text-rose-300" />;
      default:
        if (item.type === "mystery_drop") {
          return <Gift className="h-4 w-4 text-purple-300" />;
        }
        if (item.type === "reward_redeemed" || item.type === "level_up") {
          return <Award className="h-4 w-4 text-amber-300" />;
        }
        if (
          item.type === "chat_message" ||
          item.type === "room_invite" ||
          item.type === "room_joined" ||
          item.type === "message_reply" ||
          item.type === "room_game_invite"
        ) {
          return <MessageCircleHeart className="h-4 w-4 text-rose-300" />;
        }
        return <Gamepad2 className="h-4 w-4 text-rose-300" />;
    }
  };

  return (
    <div className="space-y-5">
      <SendLittleLoveCard />

      {/* Smart Push Onboarding & Controls */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">
              Notification Center {unreadCount > 0 ? `(${unreadCount} Unread)` : ""}
            </h3>
            <p className="text-xs text-white/50">
              Smart romantic reminders, partner activity, PlayZone turns, and Mystery Drops.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!prefs?.pushEnabled ? (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleEnableFcmPush}
              className="flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
            >
              <BellRing className="h-3.5 w-3.5" />
              Enable Push Alerts
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" /> FCM Push On
            </span>
          )}

          <button
            type="button"
            disabled={pushBusy}
            onClick={handleRunSmartCheck}
            className="flex items-center gap-1.5 rounded-xl border border-purple-400/30 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/25 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Check Smart Nudges
          </button>

          <Link
            href="/notifications/settings"
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Preferences
          </Link>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markAllNotificationsRead(coupleId, userId)}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10"
            >
              <CheckCheck className="h-3.5 w-3.5 text-emerald-400" />
              Mark All Read
            </button>
          )}
        </div>
      </div>

      {evalMessage && (
        <p className="text-xs font-medium text-amber-200 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3.5 py-2">
          {evalMessage}
        </p>
      )}

      {/* Filter Tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition ${
            filter === "all"
              ? "border-rose-400/40 bg-rose-500/20 text-white"
              : "border-white/10 bg-white/5 text-white/50"
          }`}
        >
          All ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("unread")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition ${
            filter === "unread"
              ? "border-rose-400/40 bg-rose-500/20 text-white"
              : "border-white/10 bg-white/5 text-white/50"
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {/* Notification Feed */}
      {visible.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center text-xs text-white/40">
          {filter === "unread"
            ? "You're all caught up! No unread notifications."
            : "No notifications yet. Play a game, upload a memory, or drop a mystery box!"}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visible.map((item) => {
            const date = toSafeDate(item.createdAt);
            const relTime = date
              ? formatDistanceToNow(date, { addSuffix: true })
              : "Just now";
            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 transition flex items-start justify-between gap-3 ${
                  item.read
                    ? "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"
                    : "border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/15"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleNotificationClick(item)}
                  className="flex flex-1 items-start gap-3 text-left"
                >
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
                    {getIcon(item)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-white">{item.title}</p>
                      {!item.read && (
                        <span className="h-2 w-2 rounded-full bg-rose-400" />
                      )}
                    </div>
                    <p className="text-xs text-white/65 mt-0.5">{item.body}</p>
                    <p className="text-[11px] text-white/35 mt-1">{relTime}</p>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className="text-[11px] font-semibold text-rose-300 hover:text-rose-200"
                  >
                    Open →
                  </button>
                  <button
                    type="button"
                    aria-label="Delete notification"
                    onClick={() => deleteNotification(item.id).catch(() => {})}
                    className="rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-rose-300 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
