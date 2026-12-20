"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Heart } from "lucide-react";
import { LoadingSpinner } from "@/components/ui/GlassCard";
import { AuthDivider, SocialAuthButtons } from "@/components/SocialAuthButtons";
import { GuestGuard } from "@/components/AuthGuard";
import { useAuth } from "@/context/AuthContext";

export default function LoginPage() {
  if (process.env.NODE_ENV !== "production") {
    console.log("LOGIN PAGE RENDERED");
  }
  return (
    <GuestGuard>
      <LoginForm />
    </GuestGuard>
  );
}

function LoginForm() {
  const { login, loginWithGoogle, loginWithApple, socialAuthError, clearSocialAuthError } =
    useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [socialError, setSocialError] = useState("");
  const [socialNotice, setSocialNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<"google" | "apple" | null>(null);

  const displayedSocialError = socialError || socialAuthError || "";

  const handleSocialLogin = async (provider: "google" | "apple") => {
    if (socialLoading !== null || loading) return;
    setSocialLoading(provider);
    setSocialError("");
    setSocialNotice("");
    setEmailError("");
    clearSocialAuthError();
    try {
      const result =
        provider === "google" ? await loginWithGoogle() : await loginWithApple();
      if (result.redirected) {
        setSocialNotice(
          result.message || "Redirecting you to secure sign-in..."
        );
        return;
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
    if (loading || socialLoading !== null) return;
    setLoading(true);
    setEmailError("");
    setSocialError("");
    setSocialNotice("");
    clearSocialAuthError();
    try {
      await login(email, password);
    } catch (err) {
      setEmailError(
        err instanceof Error ? err.message : "Invalid email or password."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="mb-8 text-center">
          <Heart className="mx-auto h-8 w-8 text-rose-400" fill="currentColor" />
          <h1 className="mt-4 text-2xl font-bold text-white">Welcome back</h1>
          <p className="mt-2 text-sm text-white/40">Sign in to your memories</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl">
          <SocialAuthButtons
            onGoogle={() => handleSocialLogin("google")}
            onApple={() => handleSocialLogin("apple")}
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-rose-400/50"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {emailError && (
              <p className="mt-3 text-sm text-red-400" role="alert">
                {emailError}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || socialLoading !== null}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 py-3 font-medium text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {loading ? <LoadingSpinner size="sm" /> : "Sign In"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-white/40">
          Don&apos;t have an account?{" "}
          <Link href="/signup" className="text-rose-400 hover:underline">
            Sign up
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
