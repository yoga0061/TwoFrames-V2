"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { resolveGuardAction, type AuthGuardKind } from "@/lib/authStateMachine";
import { PageLoader } from "@/components/ui/GlassCard";

function ProfileErrorView({
  message,
  onRetry,
  onSignOut,
}: {
  message: string | null;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  return (
    <div className="relative flex min-h-screen items-center justify-center px-4">
      <div className="max-w-sm rounded-2xl border border-white/10 bg-white/5 p-6 text-center backdrop-blur-xl">
        <p className="text-lg font-medium text-white">Couldn&apos;t load your profile</p>
        <p className="mt-2 text-sm text-white/60">
          {message || "A temporary connection issue prevented us from loading your account details."}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 w-full rounded-xl bg-rose-500/80 py-2.5 text-sm font-medium text-white hover:bg-rose-500"
        >
          Retry
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="mt-2 w-full rounded-xl py-2.5 text-sm text-rose-400 hover:text-rose-300"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}

function GuardShell({
  guard,
  debugLabel,
  children,
}: {
  guard: AuthGuardKind;
  debugLabel: string;
  children: React.ReactNode;
}) {
  const {
    user,
    profile,
    loading,
    authStatus,
    profileError,
    retryProfileLoad,
    logout,
  } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const decision = resolveGuardAction({
    guard,
    status: authStatus,
    hasProfile: Boolean(profile),
    hasCoupleId: Boolean(profile?.coupleId),
  });

  if (process.env.NODE_ENV !== "production") {
    console.log(debugLabel, {
      authStatus,
      action: decision.action,
      target: decision.action === "redirect" ? decision.target : null,
      loading,
      hasUser: Boolean(user),
      hasProfile: Boolean(profile),
      pathname,
      profileError,
    });
  }

  useEffect(() => {
    if (decision.action === "redirect" && decision.target !== pathname) {
      router.replace(decision.target);
    }
  }, [decision, pathname, router]);

  if (decision.action === "error") {
    return (
      <ProfileErrorView
        message={profileError}
        onRetry={() => {
          void retryProfileLoad();
        }}
        onSignOut={async () => {
          await logout();
          router.replace("/login");
        }}
      />
    );
  }

  if (decision.action === "wait" || decision.action === "redirect") {
    return <PageLoader />;
  }

  return <>{children}</>;
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  return (
    <GuardShell guard="protected" debugLabel="AUTH GUARD RENDERED">
      {children}
    </GuardShell>
  );
}

export function GuestGuard({ children }: { children: React.ReactNode }) {
  return (
    <GuardShell guard="guest" debugLabel="GUEST GUARD RENDERED">
      {children}
    </GuardShell>
  );
}

export function ConnectGuard({ children }: { children: React.ReactNode }) {
  return (
    <GuardShell guard="connect" debugLabel="CONNECT GUARD RENDERED">
      {children}
    </GuardShell>
  );
}

export function CompleteProfileGuard({ children }: { children: React.ReactNode }) {
  return (
    <GuardShell guard="complete_profile" debugLabel="COMPLETE PROFILE GUARD RENDERED">
      {children}
    </GuardShell>
  );
}
