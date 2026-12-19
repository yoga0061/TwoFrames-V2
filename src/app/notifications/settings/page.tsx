"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Bell,
  BellOff,
  BellRing,
  Clock,
  Eye,
  EyeOff,
  Gamepad2,
  Gift,
  Heart,
  Image as ImageIcon,
  Loader2,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  CalendarHeart,
} from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { Navbar } from "@/components/Navbar";
import { GlassCard } from "@/components/ui/GlassCard";
import { useAuth } from "@/context/AuthContext";
import {
  getBrowserTimezone,
  registerFcmDeviceToken,
  saveNotificationPreferences,
  sendTestPushViaApi,
  subscribeToNotificationPreferences,
  unregisterFcmDeviceToken,
} from "@/lib/notifications/fcmClient";
import type { NotificationFrequency, NotificationPreferences } from "@/types/notifications";
import {
  HourlyLoveReminderSection,
  SendLittleLoveCard,
} from "@/components/notifications/HourlyLoveReminderControls";

export default function NotificationSettingsPage() {
  return (
    <AuthGuard>
      <NotificationSettingsContent />
    </AuthGuard>
  );
}

interface ToggleRowProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ icon, title, description, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
          {icon}
        </div>
        <div>
          <p className="text-sm font-semibold text-white">{title}</p>
          <p className="text-xs text-white/50">{description}</p>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? "bg-rose-500" : "bg-white/15"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

function NotificationSettingsContent() {
  const { user, profile } = useAuth();
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [saving, setSaving] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeToNotificationPreferences(
      user.uid,
      profile?.coupleId ?? null,
      (loaded) => {
        setPrefs(loaded);
      }
    );
    return () => unsub();
  }, [user, profile?.coupleId]);

  const handleEnablePush = async () => {
    if (!user || !prefs) return;
    setPushBusy(true);
    setToast(null);
    try {
      await registerFcmDeviceToken(user.uid, profile?.coupleId ?? null);
      const next: NotificationPreferences = {
        ...prefs,
        pushEnabled: true,
        timezone: prefs.timezone || getBrowserTimezone(),
      };
      setPrefs(next);
      await saveNotificationPreferences(next);
      setToast({
        type: "success",
        text: "Browser Push Notifications enabled! This device is registered with FCM.",
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Could not enable push notifications.",
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    if (!user || !prefs) return;
    setPushBusy(true);
    setToast(null);
    try {
      await unregisterFcmDeviceToken(user.uid);
      const next: NotificationPreferences = { ...prefs, pushEnabled: false };
      setPrefs(next);
      await saveNotificationPreferences(next);
      setToast({
        type: "success",
        text: "Push notifications disabled and device token removed.",
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Could not disable push notifications.",
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefs) return;
    setSaving(true);
    setToast(null);
    try {
      await saveNotificationPreferences(prefs);
      setToast({ type: "success", text: "Notification preferences saved!" });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save preferences.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestPush = async () => {
    setTestBusy(true);
    setToast(null);
    try {
      const res = await sendTestPushViaApi();
      if (!res.ok) {
        setToast({
          type: "error",
          text: res.error || "Could not send test notification.",
        });
      } else {
        setToast({
          type: "success",
          text: `Test notification created! Push status: ${res.pushStatus} (${res.tokensSent ?? 0} device(s)).`,
        });
      }
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Test push request failed.",
      });
    } finally {
      setTestBusy(false);
    }
  };

  if (!user || !prefs) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Navbar />
        <Loader2 className="h-8 w-8 animate-spin text-rose-400" />
      </div>
    );
  }

  const detectedTz = getBrowserTimezone();
  const timezoneOptions = Array.from(
    new Set([
      detectedTz,
      prefs.timezone || "UTC",
      "Asia/Kolkata",
      "America/New_York",
      "America/Los_Angeles",
      "Europe/London",
      "Asia/Singapore",
      "UTC",
    ])
  );

  return (
    <div className="relative min-h-screen pb-24 md:pb-12 md:pt-20">
      <Navbar />

      <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Link
                href="/settings"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white mb-2 transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Settings
              </Link>
              <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
                <Bell className="h-6 w-6 text-rose-400" />
                Smart Notification Preferences
              </h1>
              <p className="text-sm text-white/50 mt-1">
                Personalize romantic nudges, PlayZone alerts, quiet hours, and lock-screen privacy.
              </p>
            </div>
          </div>

          {toast && (
            <div
              className={`rounded-2xl border px-4 py-3 text-xs font-medium ${
                toast.type === "success"
                  ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                  : "border-rose-400/35 bg-rose-500/15 text-rose-200"
              }`}
            >
              {toast.text}
            </div>
          )}

          {/* Browser Push Onboarding Card */}
          <GlassCard className="border-rose-400/25 bg-gradient-to-br from-rose-500/15 via-white/[0.04] to-purple-500/15">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-200">
                  <Sparkles className="h-3 w-3" /> Firebase Cloud Messaging
                </div>
                <h2 className="text-lg font-bold text-white">
                  {prefs.pushEnabled
                    ? "Browser Push Notifications Active"
                    : "Stay Connected Even When Closed"}
                </h2>
                <p className="text-xs text-white/60 max-w-lg">
                  Receive instant alerts when your partner uploads a photo, sends a Mystery Drop, challenges you in PlayZone, or when an anniversary is near.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {prefs.pushEnabled ? (
                  <>
                    <button
                      type="button"
                      disabled={testBusy}
                      onClick={handleTestPush}
                      className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {testBusy ? "Sending..." : "Send Test Push"}
                    </button>
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={handleDisablePush}
                      className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-white/75 hover:bg-white/10 disabled:opacity-50"
                    >
                      <BellOff className="h-3.5 w-3.5 text-rose-400" />
                      Disable Push
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={handleEnablePush}
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-rose-500/20 hover:opacity-95 disabled:opacity-50"
                  >
                    <BellRing className="h-4 w-4" />
                    {pushBusy ? "Enabling..." : "Enable Push Notifications"}
                  </button>
                )}
              </div>
            </div>
          </GlassCard>

          <form onSubmit={handleSave} className="space-y-6">
            {/* Categories */}
            <GlassCard>
              <h3 className="text-base font-bold text-white mb-4">
                Notification Categories
              </h3>
              <div className="space-y-2.5">
                <ToggleRow
                  icon={<Users className="h-4 w-4 text-rose-300" />}
                  title="Partner Activity"
                  description="Instant alerts when your partner uploads a photo, updates mood, or seals a Vault letter."
                  checked={prefs.partnerActivityNotifications}
                  onChange={(v) =>
                    setPrefs({ ...prefs, partnerActivityNotifications: v })
                  }
                />
                <ToggleRow
                  icon={<Heart className="h-4 w-4 text-pink-300" />}
                  title="Romantic & Playful Nudges"
                  description="Sweet, funny, Zomato/Duolingo-style couple reminders when things are quiet."
                  checked={prefs.romanticReminders}
                  onChange={(v) => setPrefs({ ...prefs, romanticReminders: v })}
                />
                <ToggleRow
                  icon={<ImageIcon className="h-4 w-4 text-blue-300" />}
                  title="Memory Streak Reminders"
                  description="Gentle reminders if you haven't uploaded today's photo in 24 hours."
                  checked={prefs.memoryReminders}
                  onChange={(v) => setPrefs({ ...prefs, memoryReminders: v })}
                />
                <ToggleRow
                  icon={<Gamepad2 className="h-4 w-4 text-emerald-300" />}
                  title="PlayZone Game Alerts"
                  description="Game invites, turn reminders, and daily couple challenge alerts."
                  checked={prefs.gameNotifications}
                  onChange={(v) => setPrefs({ ...prefs, gameNotifications: v })}
                />
                <ToggleRow
                  icon={<Gift className="h-4 w-4 text-purple-300" />}
                  title="Mystery Drops"
                  description="Alerts for daily Mystery Chests and surprise boxes from your partner."
                  checked={prefs.mysteryDropNotifications}
                  onChange={(v) =>
                    setPrefs({ ...prefs, mysteryDropNotifications: v })
                  }
                />
                <ToggleRow
                  icon={<Trophy className="h-4 w-4 text-amber-300" />}
                  title="XP, Badges & Love Coupons"
                  description="Level-ups, achievement nudges, and redeemed Love Coupon alerts."
                  checked={prefs.xpNotifications}
                  onChange={(v) => setPrefs({ ...prefs, xpNotifications: v })}
                />
                <ToggleRow
                  icon={<CalendarHeart className="h-4 w-4 text-rose-400" />}
                  title="Anniversary Reminders"
                  description="Countdown alerts leading up to your relationship milestone dates."
                  checked={prefs.anniversaryReminders}
                  onChange={(v) => setPrefs({ ...prefs, anniversaryReminders: v })}
                />
              </div>
            </GlassCard>

            {/* Quiet Hours & Frequency */}
            <GlassCard>
              <div className="flex items-center gap-2 mb-4">
                <Clock className="h-5 w-5 text-purple-300" />
                <h3 className="text-base font-bold text-white">
                  Schedule, Quiet Hours & Frequency
                </h3>
              </div>

              <div className="space-y-4">
                <ToggleRow
                  icon={<Clock className="h-4 w-4 text-purple-300" />}
                  title="Quiet Hours (Do Not Disturb)"
                  description="Pause push alerts during sleeping or focus hours in your local timezone."
                  checked={prefs.quietHoursEnabled}
                  onChange={(v) => setPrefs({ ...prefs, quietHoursEnabled: v })}
                />

                {prefs.quietHoursEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-white/10 bg-black/25 p-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-white/50 mb-1">
                        Quiet Start
                      </label>
                      <input
                        type="time"
                        value={prefs.quietHoursStart}
                        onChange={(e) =>
                          setPrefs({ ...prefs, quietHoursStart: e.target.value })
                        }
                        className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-white/50 mb-1">
                        Quiet End
                      </label>
                      <input
                        type="time"
                        value={prefs.quietHoursEnd}
                        onChange={(e) =>
                          setPrefs({ ...prefs, quietHoursEnd: e.target.value })
                        }
                        className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-white/50 mb-1">
                        Local Timezone
                      </label>
                      <select
                        value={prefs.timezone}
                        onChange={(e) =>
                          setPrefs({ ...prefs, timezone: e.target.value })
                        }
                        className="w-full rounded-xl border border-white/15 bg-[#120922] px-3 py-2 text-sm text-white focus:outline-none"
                      >
                        {timezoneOptions.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-white/70 mb-2">
                    Engagement Reminder Frequency
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          id: "low",
                          label: "Minimal",
                          desc: "Max 1 every 48h",
                        },
                        {
                          id: "balanced",
                          label: "Balanced",
                          desc: "Max 1 per day",
                        },
                        {
                          id: "lively",
                          label: "Lively",
                          desc: "Up to 2 per day",
                        },
                      ] as { id: NotificationFrequency; label: string; desc: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPrefs({ ...prefs, frequency: opt.id })}
                        className={`rounded-xl border p-3 text-left transition ${
                          prefs.frequency === opt.id
                            ? "border-rose-400/50 bg-rose-500/20 text-white"
                            : "border-white/10 bg-white/[0.03] text-white/60 hover:bg-white/[0.07]"
                        }`}
                      >
                        <p className="text-xs font-bold">{opt.label}</p>
                        <p className="text-[11px] opacity-70 mt-0.5">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </GlassCard>

            {/* Lock-Screen Privacy */}
            <GlassCard>
              <div className="flex items-center gap-2 mb-4">
                <ShieldCheck className="h-5 w-5 text-emerald-300" />
                <h3 className="text-base font-bold text-white">
                  Lock-Screen Privacy
                </h3>
              </div>

              <ToggleRow
                icon={
                  prefs.detailedLockScreen ? (
                    <Eye className="h-4 w-4 text-amber-300" />
                  ) : (
                    <EyeOff className="h-4 w-4 text-emerald-300" />
                  )
                }
                title="Show Detailed Partner Content on Lock Screen"
                description="When disabled, push alerts hide partner names and private message details."
                checked={prefs.detailedLockScreen}
                onChange={(v) => setPrefs({ ...prefs, detailedLockScreen: v })}
              />

              <div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">
                  Lock-Screen Preview
                </span>
                <p className="text-xs font-bold text-white">
                  {prefs.detailedLockScreen
                    ? "Your Partner shared today's memory! 📸"
                    : "TwoFrames"}
                </p>
                <p className="text-xs text-white/65">
                  {prefs.detailedLockScreen
                    ? "A brand-new photo was just added to your shared TwoFrames gallery."
                    : "You have a new update from your partner 💕"}
                </p>
              </div>
            </GlassCard>

            {/* Hourly Love Reminders & Explicit Partner Love Nudges */}
            <HourlyLoveReminderSection
              prefs={prefs}
              onChange={(next) => setPrefs(next)}
              onStatus={(type, text) => setToast({ type, text })}
            />

            <SendLittleLoveCard />

            <button
              type="submit"
              disabled={saving}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-purple-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-rose-500/20 hover:opacity-95 disabled:opacity-50 transition"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving Preferences..." : "Save Notification Preferences"}
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
