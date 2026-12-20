"use client";

import { useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  getAuthLoadingMessage,
  resolveGuardAction,
  type AuthGuardKind,
} from "@/lib/authStateMachine";
import { PageLoader } from "@/components/ui/GlassCard";

function AuthRecoverableErrorView({
  title,
  message,
  failedStage,
  onRetry,
  onBackToLogin,
  backLabel,
}: {
  title: string;
  message: string;
  failedStage: string;
  onRetry: () => void;
  onBackToLogin: () => void;
  backLabel: string;
}) {
  return (
    <div className="relative flex min-h-screen items-center justify-center px-4">
      <div className="max-w-sm rounded-2xl border border-white/10 bg-white/5 p-6 text-center backdrop-blur-xl">
        <p className="text-lg font-medium text-white">{title}</p>
        <p className="mt-2 text-sm text-white/60">{message}</p>
        <p className="mt-2 text-[11px] uppercase tracking-wider text-white/40">
          Stage: {failedStage}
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
          onClick={onBackToLogin}
          className="mt-2 w-full rounded-xl py-2.5 text-sm text-rose-400 hover:text-rose-300"
        >
          {backLabel}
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
    authInitTimedOut,
    postLoginRedirectPath,
    clearPostLoginRedirectPath,
    profileError,
    retryAuthInit,
    retryProfileLoad,
    logout,
  } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const lastRedirectRef = useRef<string | null>(null);

  const decision = resolveGuardAction({
    guard,
    status: authStatus,
    hasProfile: Boolean(profile),
    hasCoupleId: Boolean(profile?.coupleId),
    initTimedOut: authInitTimedOut,
  });

  const action = decision.action;
  const rawTarget = decision.action === "redirect" ? decision.target : null;
  const target =
    guard === "guest" &&
    rawTarget === "/dashboard" &&
    postLoginRedirectPath
      ? postLoginRedirectPath
      : rawTarget;

  if (process.env.NODE_ENV !== "production") {
    console.log(debugLabel, {
      authStatus,
      authInitTimedOut,
      action,
      target,
      loading,
      hasUser: Boolean(user),
      hasProfile: Boolean(profile),
      pathname,
      profileError,
    });
  }

  useEffect(() => {
    if (action === "redirect" && target && target !== pathname) {
      if (lastRedirectRef.current !== target) {
        lastRedirectRef.current = target;
        if (target === postLoginRedirectPath) {
          clearPostLoginRedirectPath();
        }
        console.info("[AuthFlow]", "ROUTER_NAVIGATION_COMPLETED", { target });
        router.replace(target);
      }
    } else {
      lastRedirectRef.current = null;
    }
  }, [
    action,
    target,
    pathname,
    router,
    postLoginRedirectPath,
    clearPostLoginRedirectPath,
  ]);

  if (action === "error") {
    const isInitTimeout = authInitTimedOut && authStatus !== "PROFILE_ERROR";
    return (
      <AuthRecoverableErrorView
        title={
          isInitTimeout
            ? "Connection took too long"
            : "Couldn't load your profile"
        }
        message={
          isInitTimeout
            ? "We couldn't verify your session in time. Please check your connection and try again."
            : profileError ||
              "A temporary connection issue prevented us from loading your account details."
        }
        failedStage={authStatus}
        onRetry={() => {
          if (isInitTimeout) {
            retryAuthInit();
          } else {
            void retryProfileLoad();
          }
        }}
        onBackToLogin={async () => {
          await logout().catch(() => {});
          router.replace("/login");
        }}
        backLabel={isInitTimeout ? "Back to Login" : "Sign out"}
      />
    );
  }

  if (action === "wait" || action === "redirect") {
    return <PageLoader message={getAuthLoadingMessage(authStatus)} />;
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
