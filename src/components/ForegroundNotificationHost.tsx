"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  evaluateEngagementViaApi,
  subscribeForegroundFcm,
} from "@/lib/notifications/fcmClient";

interface ForegroundToast {
  id: string;
  title: string;
  body: string;
  deepLink: string;
}

export function ForegroundNotificationHost() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const [toast, setToast] = useState<ForegroundToast | null>(null);

  useEffect(() => {
    if (!user || !profile?.coupleId) return;

    let active = true;
    let unsubFcm: (() => void) | null = null;

    subscribeForegroundFcm((payload) => {
      if (!active) return;
      const title =
        payload.notification?.title || payload.data?.title || "TwoFrames 💕";
      const body =
        payload.notification?.body ||
        payload.data?.body ||
        "You have a new update!";
      const rawLink = payload.data?.deepLink || "/playzone?tab=notifications";
      const deepLink =
        rawLink.startsWith("/") &&
        !rawLink.startsWith("//") &&
        !rawLink.includes("\\")
          ? rawLink
          : "/playzone?tab=notifications";

      setToast({
        id: String(Date.now()),
        title,
        body,
        deepLink,
      });
    }).then((unsub) => {
      if (active) {
        unsubFcm = unsub;
      } else if (unsub) {
        unsub();
      }
    });

    // Run once-per-session smart engagement evaluation when user opens the app
    const sessionKey = `twoframes_engagement_eval_${user.uid}`;
    if (typeof window !== "undefined" && !sessionStorage.getItem(sessionKey)) {
      sessionStorage.setItem(sessionKey, "1");
      evaluateEngagementViaApi().catch(() => {});
    }

    return () => {
      active = false;
      if (unsubFcm) unsubFcm();
    };
  }, [user, profile?.coupleId]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6500);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: -24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.96 }}
          className="fixed top-4 right-4 z-[80] w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-rose-400/35 bg-[#150a26]/95 p-4 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
              <Bell className="h-4 w-4" />
            </div>
            <button
              type="button"
              onClick={() => {
                const link = toast.deepLink;
                setToast(null);
                router.push(link);
              }}
              className="flex-1 text-left"
            >
              <p className="text-sm font-bold text-white">{toast.title}</p>
              <p className="text-xs text-white/70 mt-0.5">{toast.body}</p>
            </button>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-white/40 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
