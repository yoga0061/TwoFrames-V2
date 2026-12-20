"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { BellRing, Heart } from "lucide-react";
import { PENDING_PUSH_OPT_IN_KEY } from "@/components/NotificationOnboardingPrompt";
import { AuthDivider, SocialAuthButtons } from "@/components/SocialAuthButtons";
import { LoadingSpinner } from "@/components/ui/GlassCard";
import { GuestGuard } from "@/components/AuthGuard";
import { useAuth } from "@/context/AuthContext";

export default function SignupPage() {
  return (
    <GuestGuard>
      <SignupForm />
    </GuestGuard>
  );
}

function SignupForm() {
  const { signup, loginWithGoogle, loginWithApple, socialAuthError, clearSocialAuthError } =
    useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [gender, setGender] = useState("");
  const [relationshipStartDate, setRelationshipStartDate] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [enableNotifications, setEnableNotifications] = useState(true);
  const [error, setError] = useState("");
  const [socialError, setSocialError] = useState("");
  const [socialNotice, setSocialNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<"google" | "apple" | null>(null);

  const displayedSocialError = socialError || socialAuthError || "";

  const handleSocialSignup = async (provider: "google" | "apple") => {
    if (socialLoading !== null || loading) return;
    setSocialLoading(provider);
    setSocialError("");
    setSocialNotice("");
    setError("");
    clearSocialAuthError();
    try {
      const result =
        provider === "google" ? await loginWithGoogle() : await loginWithApple();
      if (result.redirected) {
        setSocialNotice(
          result.message || "Redirecting you to secure sign-in..."
        );
      }
    } catch (err) {
      setSocialError(
        err instanceof Error
          ? err.message
          : "Unable to sign in right now. Please try again."
      );
    } finally {
      setSocialLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      // Request browser notification permission inside the explicit user submit gesture if opted in
      if (
        enableNotifications &&
        typeof window !== "undefined" &&
        "Notification" in window
      ) {
        let permission = window.Notification.permission;
        if (permission === "default") {
          permission = await window.Notification.requestPermission();
        }
        if (permission === "granted") {
          localStorage.setItem(PENDING_PUSH_OPT_IN_KEY, "1");
        }
      }

      await signup(email, password, {
        name,
        gender,
        relationshipStartDate: new Date(relationshipStartDate),
      });
      router.replace("/connect");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="mb-8 text-center">
          <Heart className="mx-auto h-8 w-8 text-rose-400" fill="currentColor" />
          <h1 className="mt-4 text-2xl font-bold text-white">Create your space</h1>
          <p className="mt-2 text-sm text-white/40">Start building memories together</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl">
          <SocialAuthButtons
            onGoogle={() => handleSocialSignup("google")}
            onApple={() => handleSocialSignup("apple")}
            loading={socialLoading !== null}
            disabled={loading}
          />
          {socialNotice && (
            <p className="mt-3 text-center text-xs text-rose-300" role="status">
              {socialNotice}
            </p>
          )}
          {displayedSocialError && (
            <p className="mt-3 text-center text-xs text-red-400" role="alert">
              {displayedSocialError}
            </p>
          )}

          <AuthDivider />

          <form onSubmit={handleSubmit}>
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs text-white/50">Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-rose-400/50"
                placeholder="Your name"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-white/50">Gender</label>
              <select
                required
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-rose-400/50"
              >
                <option value="" className="bg-[#1a1225]">Select gender</option>
                <option value="male" className="bg-[#1a1225]">Male</option>
                <option value="female" className="bg-[#1a1225]">Female</option>
                <option value="other" className="bg-[#1a1225]">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-white/50">
                Relationship Start Date
              </label>
              <input
                type="date"
                required
                value={relationshipStartDate}
                onChange={(e) => setRelationshipStartDate(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-rose-400/50"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-white/50">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-rose-400/50"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-white/50">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-rose-400/50"
                placeholder="Min 6 characters"
              />
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-rose-400/20 bg-rose-500/10 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={enableNotifications}
                onChange={(e) => setEnableNotifications(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-rose-500 rounded"
              />
              <span className="flex-1 text-xs leading-relaxed text-white/80">
                <span className="font-semibold text-white inline-flex items-center gap-1">
                  <BellRing className="h-3.5 w-3.5 text-rose-300" />
                  Enable Push Notifications
                </span>
                <span className="block text-[11px] text-white/60 mt-0.5">
                  Ask for notification permission so you don&apos;t miss partner
                  memories, Mystery Drops, or Arcade invites.
                </span>
              </span>
            </label>
          </div>

          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={loading || socialLoading !== null}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 py-3 font-medium text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {loading ? <LoadingSpinner size="sm" /> : "Create Account"}
          </button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-white/40">
          Already have an account?{" "}
          <Link href="/login" className="text-rose-400 hover:underline">
            Sign in
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
