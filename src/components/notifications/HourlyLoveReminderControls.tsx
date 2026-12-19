"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  Clock,
  Heart,
  PauseCircle,
  PlayCircle,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { getFirebaseAuth } from "@/lib/firebase";
import { saveNotificationPreferences } from "@/lib/notifications/fcmClient";
import type {
  LoveReminderFrequency,
  NotificationPreferences,
} from "@/types/notifications";

const FREQUENCY_OPTIONS: { id: LoveReminderFrequency; label: string; sub: string }[] = [
  { id: "off", label: "OFF", sub: "Disabled" },
  { id: "every_1h", label: "Every 1h", sub: "Hourly" },
  { id: "every_2h", label: "Every 2h", sub: "Gentle" },
  { id: "every_4h", label: "Every 4h", sub: "Relaxed" },
  { id: "daily", label: "Once/day", sub: "Daily" },
  { id: "custom", label: "Custom", sub: "Pick hrs" },
];

const SAMPLE_MESSAGES = [
  "Your partner might love a little hello right now. ❤️",
  "Hey! Send your favourite person a little love.",
  "A virtual hug is waiting to be sent. 🤗",
  "Have you shared a special moment today?",
  "Your TwoFrames memories are waiting for you. 💕",
  "Make someone smile with a simple message.",
  "A little love can brighten someone's day.",
  "Why not surprise your partner with a sweet message?",
];

interface HourlyLoveReminderSectionProps {
  prefs: NotificationPreferences;
  onChange: (next: NotificationPreferences) => void;
  onStatus: (type: "success" | "error", text: string) => void;
}

export function HourlyLoveReminderSection({
  prefs,
  onChange,
  onStatus,
}: HourlyLoveReminderSectionProps) {
  const [sampleIdx, setSampleIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const init = setTimeout(() => setNowMs(Date.now()), 0);
    const tick = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      clearTimeout(init);
      clearInterval(tick);
    };
  }, []);

  const isPaused = Boolean(prefs.pausedUntil && nowMs > 0 && prefs.pausedUntil > nowMs);
  const browserPerm =
    typeof window !== "undefined" && "Notification" in window
      ? window.Notification.permission
      : "unsupported";

  const persist = async (next: NotificationPreferences, msg: string) => {
    setSaving(true);
    try {
      onChange(next);
      await saveNotificationPreferences(next);
      onStatus("success", msg);
    } catch {
      onStatus("error", "Could not save love reminder schedule.");
    } finally {
      setSaving(false);
    }
  };

  const pauseForHours = (hours: number | null) => {
    const current = new Date().getTime();
    const pausedUntil = hours ? current + hours * 60 * 60 * 1000 : null;
    setNowMs(current);
    persist(
      { ...prefs, pausedUntil },
      hours
        ? `Reminders paused for ${hours} hour${hours > 1 ? "s" : ""}.`
        : "Reminders resumed!"
    );
  };

  return (
    <div className="space-y-4 rounded-3xl border border-rose-400/25 bg-gradient-to-br from-rose-500/[0.08] to-purple-500/[0.06] p-5 backdrop-blur-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-black text-white">
              Hourly Love Reminders (Optional)
            </h2>
            <p className="text-[11px] text-white/55">
              Smart schedule in your local timezone ({prefs.timezone}). Skips when active or in quiet hours.
            </p>
          </div>
        </div>

        <span
          className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${
            browserPerm === "granted"
              ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
              : browserPerm === "denied"
              ? "border-rose-400/35 bg-rose-500/15 text-rose-300"
              : "border-amber-400/35 bg-amber-500/15 text-amber-200"
          }`}
        >
          Browser: {browserPerm === "granted" ? "Allowed" : browserPerm === "denied" ? "Blocked" : browserPerm}
        </span>
      </div>

      {/* Explicit Opt-In Toggle */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
        <div>
          <p className="text-xs font-bold text-white">
            Enable Scheduled Love Reminders
          </p>
          <p className="text-[11px] text-white/50">
            Only sends honest gentle nudges — never falsely claims your partner is waiting.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(prefs.loveReminderEnabled)}
          onClick={() => {
            const nextEnabled = !prefs.loveReminderEnabled;
            onChange({
              ...prefs,
              loveReminderEnabled: nextEnabled,
              loveReminderFrequency:
                nextEnabled && (!prefs.loveReminderFrequency || prefs.loveReminderFrequency === "off")
                  ? "every_2h"
                  : nextEnabled
                  ? prefs.loveReminderFrequency
                  : "off",
            });
          }}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
            prefs.loveReminderEnabled ? "bg-rose-500" : "bg-white/15"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
              prefs.loveReminderEnabled ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* Frequency Selector */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-bold uppercase tracking-wider text-white/55">
          Frequency
        </label>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {FREQUENCY_OPTIONS.map((opt) => {
            const active =
              (prefs.loveReminderFrequency || "off") === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onChange({
                    ...prefs,
                    loveReminderFrequency: opt.id,
                    loveReminderEnabled: opt.id !== "off",
                  })
                }
                className={`rounded-xl border py-2 px-1.5 text-center transition ${
                  active
                    ? "border-rose-400 bg-rose-500/25 text-white"
                    : "border-white/10 bg-black/25 text-white/60 hover:bg-white/10"
                }`}
              >
                <span className="text-[11px] font-bold block">{opt.label}</span>
                <span className="text-[9px] opacity-70">{opt.sub}</span>
              </button>
            );
          })}
        </div>

        {prefs.loveReminderFrequency === "custom" && (
          <div className="pt-2 flex items-center gap-2 text-xs text-white/75">
            <span>Every</span>
            <input
              type="number"
              min={1}
              max={24}
              value={prefs.customIntervalHours ?? 3}
              onChange={(e) =>
                onChange({
                  ...prefs,
                  customIntervalHours: Math.min(24, Math.max(1, Number(e.target.value) || 1)),
                })
              }
              className="w-16 rounded-lg border border-white/15 bg-black/35 px-2 py-1 text-center text-white"
            />
            <span>hours</span>
          </div>
        )}
      </div>

      {/* Preferred Window + Daily Limit + Sound */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-white/10 bg-black/25 p-3">
          <label className="text-[10px] font-bold uppercase text-white/50 block mb-1">
            Start Time
          </label>
          <input
            type="time"
            value={prefs.scheduleStartTime || "09:00"}
            onChange={(e) =>
              onChange({ ...prefs, scheduleStartTime: e.target.value })
            }
            className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white"
          />
        </div>
        <div className="rounded-xl border border-white/10 bg-black/25 p-3">
          <label className="text-[10px] font-bold uppercase text-white/50 block mb-1">
            End Time
          </label>
          <input
            type="time"
            value={prefs.scheduleEndTime || "22:00"}
            onChange={(e) =>
              onChange({ ...prefs, scheduleEndTime: e.target.value })
            }
            className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white"
          />
        </div>
        <div className="rounded-xl border border-white/10 bg-black/25 p-3">
          <label className="text-[10px] font-bold uppercase text-white/50 block mb-1">
            Daily Cap (1–24)
          </label>
          <input
            type="number"
            min={1}
            max={24}
            value={prefs.dailyLimit ?? 8}
            onChange={(e) =>
              onChange({
                ...prefs,
                dailyLimit: Math.min(24, Math.max(1, Number(e.target.value) || 1)),
              })
            }
            className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white"
          />
        </div>
      </div>

      {/* Sound + Temporary Pause */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() =>
            onChange({ ...prefs, soundEnabled: !(prefs.soundEnabled ?? true) })
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/10"
        >
          {(prefs.soundEnabled ?? true) ? (
            <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
          ) : (
            <VolumeX className="h-3.5 w-3.5 text-white/45" />
          )}
          Sound {(prefs.soundEnabled ?? true) ? "On" : "Off"}
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {isPaused ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => pauseForHours(null)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-2 text-xs font-bold text-emerald-200"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              Resume Reminders
            </button>
          ) : (
            <>
              <span className="text-[10px] text-white/45 mr-1 flex items-center gap-1">
                <PauseCircle className="h-3 w-3" /> Pause:
              </span>
              {[1, 4, 24].map((h) => (
                <button
                  key={h}
                  type="button"
                  disabled={saving}
                  onClick={() => pauseForHours(h)}
                  className="rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white/75"
                >
                  {h}h
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Live Preview Card */}
      <div className="rounded-2xl border border-white/15 bg-[#160b29] p-3.5 flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
            <Bell className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
              Sample Reminder Preview
            </p>
            <p className="text-xs font-semibold text-white mt-0.5">
              {SAMPLE_MESSAGES[sampleIdx]}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSampleIdx((i) => (i + 1) % SAMPLE_MESSAGES.length)}
          className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-white/75 hover:bg-white/10"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export function SendLittleLoveCard() {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const sendLove = async (action: "miss_you" | "virtual_hug" | "little_love") => {
    setBusyAction(action);
    setFeedback(null);
    try {
      const auth = getFirebaseAuth();
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setFeedback({ ok: false, text: "Sign in to send love notifications." });
        return;
      }
      const res = await fetch("/api/notifications/send-love", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; reason?: string };
      if (!res.ok) {
        setFeedback({ ok: false, text: data.error || "Could not send notification." });
      } else {
        setFeedback({
          ok: true,
          text: data.ok
            ? "Sent right to your partner! 💕"
            : `Queued (${data.reason || "partner preferences respected"}).`,
        });
      }
    } catch {
      setFeedback({ ok: false, text: "Network error sending love note." });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="rounded-2xl border border-rose-400/25 bg-gradient-to-r from-rose-500/15 via-pink-500/10 to-purple-500/15 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Heart className="h-4 w-4 text-rose-400" fill="currentColor" />
        <h3 className="text-sm font-black text-white">Send a Little Love</h3>
      </div>
      <p className="text-xs text-white/60">
        Deliberately tap below to send a real instant notification to your partner.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => sendLove("miss_you")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/25 border border-rose-400/40 hover:bg-rose-500/35 py-2.5 text-xs font-bold text-white transition disabled:opacity-45"
        >
          <Heart className="h-3.5 w-3.5 text-rose-300" />
          {busyAction === "miss_you" ? "Sending..." : "I Miss You"}
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => sendLove("virtual_hug")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-400/35 hover:bg-amber-500/30 py-2.5 text-xs font-bold text-white transition disabled:opacity-45"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          {busyAction === "virtual_hug" ? "Sending..." : "Virtual Hug"}
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => sendLove("little_love")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-500/25 border border-purple-400/35 hover:bg-purple-500/35 py-2.5 text-xs font-bold text-white transition disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5 text-purple-300" />
          {busyAction === "little_love" ? "Sending..." : "Little Love"}
        </button>
      </div>

      {feedback && (
        <p className={`text-xs font-semibold ${feedback.ok ? "text-emerald-300" : "text-rose-300"}`}>
          {feedback.text}
        </p>
      )}
    </div>
  );
}
