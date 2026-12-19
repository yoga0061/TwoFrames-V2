"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BellRing, Check, Sparkles, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  getNotificationPreferences,
  registerFcmDeviceToken,
  saveNotificationPreferences,
} from "@/lib/notifications/fcmClient";

export const PENDING_PUSH_OPT_IN_KEY = "twoframes_pending_push_enable";
const DISMISS_STORAGE_KEY = "twoframes_notif_prompt_dismissed_v1";

/**
 * Helper used both by the onboarding prompt and the signup flow to enable
 * browser notifications + sync Firestore preferences & FCM device registration.
 */
export async function enableNotificationsSafely(params: {
  userId?: string | null;
  coupleId?: string | null;
}): Promise<{ granted: boolean; fcmRegistered: boolean; message: string }> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return {
      granted: false,
      fcmRegistered: false,
      message: "Browser notifications are not supported here.",
    };
  }

  let permission = window.Notification.permission;
  if (permission === "default") {
    permission = await window.Notification.requestPermission();
  }

  if (permission !== "granted") {
    return {
      granted: false,
      fcmRegistered: false,
      message:
        permission === "denied"
          ? "Notifications are blocked in your browser settings."
          : "Notification permission was dismissed.",
    };
  }

  if (!params.userId) {
    localStorage.setItem(PENDING_PUSH_OPT_IN_KEY, "1");
    return {
      granted: true,
      fcmRegistered: false,
      message: "Browser notifications enabled! We will link your device when you sign in.",
    };
  }

  const coupleId = params.coupleId ?? null;
  let fcmRegistered = false;

  try {
    await registerFcmDeviceToken(params.userId, coupleId);
    fcmRegistered = true;
  } catch {
    // Allow browser permission + preference opt-in even if VAPID isn't configured yet
  }

  try {
    const current = await getNotificationPreferences(params.userId, coupleId);
    await saveNotificationPreferences({ ...current, pushEnabled: true });
    localStorage.removeItem(PENDING_PUSH_OPT_IN_KEY);
  } catch {
    // Non-blocking fallback
  }

  return {
    granted: true,
    fcmRegistered,
    message: fcmRegistered
      ? "Notifications enabled for this device!"
      : "Notifications enabled!",
  };
}

export function NotificationOnboardingPrompt() {
  const { user, profile, loading } = useAuth();
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Sync pending opt-in once a newly signed-up / logged-in user is authenticated
  useEffect(() => {
    if (loading || !user || typeof window === "undefined") return;
    if (!("Notification" in window)) return;

    const pending = localStorage.getItem(PENDING_PUSH_OPT_IN_KEY) === "1";
    if (pending && window.Notification.permission === "granted") {
      enableNotificationsSafely({
        userId: user.uid,
        coupleId: profile?.coupleId ?? null,
      }).catch(() => {});
    }
  }, [loading, user, profile?.coupleId]);

  // Decide when to display the friendly prompt when entering or after signup
  useEffect(() => {
    if (typeof window === "undefined" || loading) return;
    if (!("Notification" in window)) return;
    if (pathname === "/notifications/settings") return;

    const timer = setTimeout(() => {
      const perm = window.Notification.permission;
      const dismissed = localStorage.getItem(DISMISS_STORAGE_KEY) === "1";
      setVisible(perm === "default" && !dismissed);
    }, 900);

    return () => clearTimeout(timer);
  }, [loading, user, pathname]);

  const handleEnable = async () => {
    setBusy(true);
    try {
      const res = await enableNotificationsSafely({
        userId: user?.uid ?? null,
        coupleId: profile?.coupleId ?? null,
      });
      setStatusNote(res.message);
      if (res.granted) {
        setTimeout(() => {
          setVisible(false);
          setStatusNote(null);
        }, 1400);
      } else {
        localStorage.setItem(DISMISS_STORAGE_KEY, "1");
        setTimeout(() => setVisible(false), 2000);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_STORAGE_KEY, "1");
    localStorage.removeItem(PENDING_PUSH_OPT_IN_KEY);
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && pathname !== "/notifications/settings" && (
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ duration: 0.25 }}
          className="fixed bottom-4 right-4 z-[75] w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-rose-400/35 bg-[#160b29]/95 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.65)] backdrop-blur-xl"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500/30 to-amber-500/20 text-rose-300 border border-rose-400/25">
              <BellRing className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  Enable TwoFrames Alerts
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                </h3>
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Close notification prompt"
                  className="rounded-lg p-1 text-white/40 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-white/70">
                Get gentle reminders when your partner adds a memory, sends a
                Mystery Drop, or challenges you in PlayZone Arcade.
              </p>

              {statusNote ? (
                <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <Check className="h-3.5 w-3.5" />
                  {statusNote}
                </p>
              ) : (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleEnable}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-3.5 py-2 text-xs font-bold text-white shadow-md hover:opacity-95 disabled:opacity-50"
                  >
                    {busy ? "Enabling..." : "Enable Notifications"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDismiss}
                    className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white/70 hover:bg-white/10"
                  >
                    Not now
                  </button>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
