"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { getFirebaseAnalytics } from "@/lib/firebase";
import { usePathname } from "next/navigation";

// Lazy-load non-critical global widgets so they don't block initial hydration on /, /login, /signup.
const AmbientBGM = dynamic(
  () => import("./AmbientBGM").then((m) => m.AmbientBGM),
  { ssr: false }
);
const ForegroundNotificationHost = dynamic(
  () =>
    import("./ForegroundNotificationHost").then(
      (m) => m.ForegroundNotificationHost
    ),
  { ssr: false }
);
const NotificationOnboardingPrompt = dynamic(
  () =>
    import("./NotificationOnboardingPrompt").then(
      (m) => m.NotificationOnboardingPrompt
    ),
  { ssr: false }
);

function ProvidersLogger() {
  const { user, profile, loading, profileError } = useAuth();
  const pathname = usePathname();
  const authLoading = loading;

  if (process.env.NODE_ENV !== "production") {
    console.log("PROVIDERS RENDERED", {
      authLoading,
      user: user ? user.uid : null,
      profile: profile ? "Exists" : null,
      loading,
      pathname,
      profileError,
    });
  }

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    getFirebaseAnalytics();

    const handleBlur = () =>
      document.documentElement.classList.add("window-blurred");
    const handleFocus = () =>
      document.documentElement.classList.remove("window-blurred");

    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);

    return () => {
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <ProvidersLogger />
        <ForegroundNotificationHost />
        <NotificationOnboardingPrompt />
        {children}
        <AmbientBGM />
      </AuthProvider>
    </MotionConfig>
  );
}
