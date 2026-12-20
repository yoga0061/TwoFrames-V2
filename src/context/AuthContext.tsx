"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  setPersistence,
  browserLocalPersistence,
  GoogleAuthProvider,
  OAuthProvider,
  signOut,
  type AuthProvider as FirebaseAuthProvider,
  type User,
} from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import { createUserProfile, getUserProfile } from "@/lib/firestore";
import { unregisterFcmDeviceToken } from "@/lib/notifications/fcmClient";
import {
  AUTH_REDIRECT_PATH_KEY,
  AUTH_REDIRECT_PENDING_KEY,
  getFriendlyAuthErrorMessage,
  isLikelyMobileBrowser,
  resolvePostAuthDestination,
  sanitizePostLoginPath,
  shouldFallbackToRedirect,
} from "@/lib/authErrors";
import {
  getStatusAfterRedirectUser,
  isProfileResponseCurrent,
  type AuthLifecycleStatus,
} from "@/lib/authStateMachine";
import type { UserProfile } from "@/types";
import { usePathname } from "next/navigation";

export interface SocialLoginResult {
  redirected: boolean;
  message?: string;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  authStatus: AuthLifecycleStatus;
  authInitTimedOut: boolean;
  postLoginRedirectPath: string | null;
  clearPostLoginRedirectPath: () => void;
  profileError: string | null;
  socialAuthError: string | null;
  clearSocialAuthError: () => void;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<SocialLoginResult>;
  loginWithApple: () => Promise<SocialLoginResult>;
  signup: (
    email: string,
    password: string,
    profileData: {
      name: string;
      gender: string;
      relationshipStartDate: Date;
    }
  ) => Promise<void>;
  completeProfile: (profileData: {
    name: string;
    gender: string;
    relationshipStartDate: Date;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  retryAuthInit: () => void;
  retryProfileLoad: () => Promise<void>;
  registerVerifiedUrls: (urls: string[]) => void;
  isUrlVerified: (url: string) => boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

function createAppleProvider(): OAuthProvider {
  const provider = new OAuthProvider("apple.com");
  provider.addScope("email");
  provider.addScope("name");
  return provider;
}

const REDIRECT_RESULT_TIMEOUT_MS = 6000;
const PROFILE_LOAD_TIMEOUT_MS = 8000;
const AUTH_INIT_SAFETY_TIMEOUT_MS = 10000;

class TimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TimeoutError";
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      reject(new TimeoutError(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    promise.then(
      (value) => {
        if (timer) clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        if (timer) clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function logAuthStage(
  stage:
    | "AUTH_INIT_STARTED"
    | "AUTH_INIT_TIMEOUT"
    | "AUTH_INIT_RETRY"
    | "GOOGLE_REDIRECT_RETURNED"
    | "REDIRECT_RESULT_RECEIVED"
    | "AUTH_STATE_CHANGED"
    | "PROFILE_LOAD_STARTED"
    | "PROFILE_LOAD_COMPLETED"
    | "DESTINATION_RESOLVED"
    | "ROUTER_REPLACE_EXECUTED",
  meta?: Record<string, string | boolean>
) {
  console.info("[AuthFlow]", stage, meta || {});
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthLifecycleStatus>("INITIALIZING");
  const [authInitTimedOut, setAuthInitTimedOut] = useState(false);
  const [authInitAttempt, setAuthInitAttempt] = useState(0);
  const [postLoginRedirectPath, setPostLoginRedirectPath] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [socialAuthError, setSocialAuthError] = useState<string | null>(null);
  const signupInProgress = useRef(false);
  const socialAuthInProgress = useRef(false);
  const redirectResultHandled = useRef(false);
  const inFlightProfileUid = useRef<string | null>(null);
  const inFlightProfilePromise = useRef<Promise<{ profile: UserProfile | null; failed: boolean }> | null>(null);
  const activeUidRef = useRef<string | null>(null);
  const authStatusRef = useRef<AuthLifecycleStatus>("INITIALIZING");
  const profileRequestSeqRef = useRef(0);
  const pathname = usePathname();

  const updateAuthStatus = (next: AuthLifecycleStatus) => {
    authStatusRef.current = next;
    setAuthStatus(next);
  };
  if (process.env.NODE_ENV !== "production") {
    console.log("[AuthContext] Render logs:", {
      loading,
      authStatus,
      user: user ? user.uid : null,
      profile: profile ? "Exists" : null,
      pathname,
      profileError,
    });
  }

  const fetchProfile = async (
    uid: string
  ): Promise<{ profile: UserProfile | null; failed: boolean }> => {
    if (inFlightProfileUid.current === uid && inFlightProfilePromise.current) {
      if (authStatusRef.current !== "LOADING_PROFILE") {
        updateAuthStatus("LOADING_PROFILE");
      }
      return inFlightProfilePromise.current;
    }
    const requestSeq = ++profileRequestSeqRef.current;
    inFlightProfileUid.current = uid;
    updateAuthStatus("LOADING_PROFILE");
    setProfileError(null);
    logAuthStage("PROFILE_LOAD_STARTED");

    const promise = (async () => {
      try {
        const p = await withTimeout(
          getUserProfile(uid),
          PROFILE_LOAD_TIMEOUT_MS,
          "Profile load"
        );
        // Guard against late responses belonging to a previous/different user.
        if (
          isProfileResponseCurrent({
            activeUid: activeUidRef.current,
            responseUid: uid,
            currentSeq: profileRequestSeqRef.current,
            responseSeq: requestSeq,
          })
        ) {
          setProfile(p);
          setProfileError(null);
          updateAuthStatus("PROFILE_READY");
        }
        logAuthStage("PROFILE_LOAD_COMPLETED", { hasProfile: Boolean(p) });
        return { profile: p, failed: false };
      } catch (err) {
        const isTimeout = err instanceof TimeoutError;
        const msg = isTimeout
          ? "Loading your profile took too long. Please check your connection and retry."
          : err instanceof Error
            ? err.message
            : "Could not load your profile. Please retry.";
        if (
          isProfileResponseCurrent({
            activeUid: activeUidRef.current,
            responseUid: uid,
            currentSeq: profileRequestSeqRef.current,
            responseSeq: requestSeq,
          })
        ) {
          setProfileError(msg);
          // Do not overwrite an already-loaded valid profile on a transient retry timeout.
          if (!isTimeout) {
            setProfile(null);
          }
          updateAuthStatus("PROFILE_ERROR");
        }
        logAuthStage("PROFILE_LOAD_COMPLETED", {
          hasProfile: false,
          failed: true,
          timeout: isTimeout,
        });
        return { profile: null, failed: true };
      } finally {
        if (
          inFlightProfileUid.current === uid &&
          profileRequestSeqRef.current === requestSeq
        ) {
          inFlightProfileUid.current = null;
          inFlightProfilePromise.current = null;
        }
      }
    })();

    inFlightProfilePromise.current = promise;
    return promise;
  };

  useEffect(() => {
    const auth = getFirebaseAuth();
    let mounted = true;
    let authStateReady = false;
    let redirectReady = false;
    let initSafetyTimer: ReturnType<typeof setTimeout> | null = null;
    logAuthStage("AUTH_INIT_STARTED");

    const finalizeLoadingIfReady = () => {
      if (mounted && authStateReady && redirectReady && !signupInProgress.current) {
        if (initSafetyTimer) {
          clearTimeout(initSafetyTimer);
          initSafetyTimer = null;
        }
        setLoading(false);
      }
    };

    // 10s initialization safety net: prevents an infinite spinner without treating
    // an unresolved auth state as signed out.
    initSafetyTimer = setTimeout(() => {
      if (mounted && !signupInProgress.current) {
        setLoading(false);
        if (
          authStatusRef.current === "INITIALIZING" ||
          authStatusRef.current === "AUTHENTICATING"
        ) {
          setAuthInitTimedOut(true);
          logAuthStage("AUTH_INIT_TIMEOUT", {
            pendingStatus: authStatusRef.current,
          });
        }
      }
    }, AUTH_INIT_SAFETY_TIMEOUT_MS);

    // Ensure local persistence is configured without blocking the initial popup gesture.
    setPersistence(auth, browserLocalPersistence).catch(() => {
      // Fall back to Firebase's default persistence if browser storage is restricted.
    });

    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!mounted) return;
      logAuthStage("AUTH_STATE_CHANGED", { hasUser: Boolean(u) });
      setAuthInitTimedOut(false);
      activeUidRef.current = u?.uid ?? null;
      setUser(u);
      if (u && !signupInProgress.current) {
        updateAuthStatus("AUTHENTICATED");
        await fetchProfile(u.uid);
      } else if (!u) {
        profileRequestSeqRef.current++;
        inFlightProfileUid.current = null;
        inFlightProfilePromise.current = null;
        setProfile(null);
        setProfileError(null);
        setPostLoginRedirectPath(null);
        updateAuthStatus("SIGNED_OUT");
      }
      authStateReady = true;
      finalizeLoadingIfReady();
    });

    if (!redirectResultHandled.current) {
      redirectResultHandled.current = true;
      const hadPendingRedirectAtMount =
        typeof window !== "undefined" &&
        sessionStorage.getItem(AUTH_REDIRECT_PENDING_KEY) === "1";
      if (hadPendingRedirectAtMount) {
        logAuthStage("GOOGLE_REDIRECT_RETURNED");
      }

      withTimeout(
        getRedirectResult(auth),
        REDIRECT_RESULT_TIMEOUT_MS,
        "Google redirect result"
      )
        .then(async (result) => {
          if (!mounted) return;
          const storedPath =
            typeof window !== "undefined"
              ? sessionStorage.getItem(AUTH_REDIRECT_PATH_KEY)
              : null;

          logAuthStage("REDIRECT_RESULT_RECEIVED", {
            hasUser: Boolean(result?.user),
          });

          if (typeof window !== "undefined") {
            sessionStorage.removeItem(AUTH_REDIRECT_PENDING_KEY);
            sessionStorage.removeItem(AUTH_REDIRECT_PATH_KEY);
          }

          if (!result?.user) {
            return;
          }

          // Ignore a stale redirect result if a different user is already active.
          if (
            activeUidRef.current &&
            activeUidRef.current !== result.user.uid
          ) {
            return;
          }

          setAuthInitTimedOut(false);
          activeUidRef.current = result.user.uid;
          setSocialAuthError(null);
          setUser(result.user);
          updateAuthStatus(
            getStatusAfterRedirectUser({
              currentStatus: authStatusRef.current,
              inFlightProfileUid: inFlightProfileUid.current,
              redirectUid: result.user.uid,
            })
          );
          const { profile: loadedProfile, failed } = await fetchProfile(result.user.uid);
          // Never redirect on a timeout or network failure — only on a confirmed profile state.
          if (failed) {
            return;
          }

          const target = resolvePostAuthDestination({
            hasProfile: Boolean(loadedProfile),
            hasCoupleId: Boolean(loadedProfile?.coupleId),
            storedPath,
          });
          logAuthStage("DESTINATION_RESOLVED", { target });
          setPostLoginRedirectPath(target);
        })
        .catch((err) => {
          if (!mounted) return;
          if (err instanceof TimeoutError) {
            // Allow onAuthStateChanged to authenticate the user independently if delayed.
            logAuthStage("REDIRECT_RESULT_RECEIVED", {
              hasUser: false,
              timeout: true,
            });
            return;
          }
          setSocialAuthError(getFriendlyAuthErrorMessage(err));
          if (typeof window !== "undefined") {
            sessionStorage.removeItem(AUTH_REDIRECT_PENDING_KEY);
            sessionStorage.removeItem(AUTH_REDIRECT_PATH_KEY);
          }
        })
        .finally(() => {
          redirectReady = true;
          finalizeLoadingIfReady();
        });
    } else {
      redirectReady = true;
      finalizeLoadingIfReady();
    }

    return () => {
      mounted = false;
      if (initSafetyTimer) {
        clearTimeout(initSafetyTimer);
        initSafetyTimer = null;
      }
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authInitAttempt]);

  const clearSocialAuthError = () => setSocialAuthError(null);

  const login = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
    } catch (error) {
      throw new Error(
        getFriendlyAuthErrorMessage(
          error,
          "Invalid email or password. Please check your details and try again."
        )
      );
    }
  };

  const rememberRedirectPath = () => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next") || params.get("redirect");
    const target = sanitizePostLoginPath(next || pathname);
    sessionStorage.setItem(AUTH_REDIRECT_PATH_KEY, target);
    sessionStorage.setItem(AUTH_REDIRECT_PENDING_KEY, "1");
  };

  const runSocialAuth = async (provider: FirebaseAuthProvider): Promise<SocialLoginResult> => {
    if (socialAuthInProgress.current) {
      return { redirected: false };
    }
    socialAuthInProgress.current = true;
    setSocialAuthError(null);
    setAuthInitTimedOut(false);
    updateAuthStatus("AUTHENTICATING");
    const auth = getFirebaseAuth();

    try {
      if (isLikelyMobileBrowser()) {
        rememberRedirectPath();
        await signInWithRedirect(auth, provider);
        return {
          redirected: true,
          message: "Redirecting you to secure sign-in...",
        };
      }

      // Invoke signInWithPopup synchronously in the click handler stack (no prior await).
      await signInWithPopup(auth, provider);
      return { redirected: false };
    } catch (error) {
      if (shouldFallbackToRedirect(error)) {
        try {
          rememberRedirectPath();
          await signInWithRedirect(auth, provider);
          return {
            redirected: true,
            message: getFriendlyAuthErrorMessage(error),
          };
        } catch (redirectError) {
          const message = getFriendlyAuthErrorMessage(redirectError);
          setSocialAuthError(message);
          updateAuthStatus(activeUidRef.current ? "AUTHENTICATED" : "SIGNED_OUT");
          throw new Error(message);
        }
      }
      const message = getFriendlyAuthErrorMessage(error);
      setSocialAuthError(message);
      updateAuthStatus(activeUidRef.current ? "AUTHENTICATED" : "SIGNED_OUT");
      throw new Error(message);
    } finally {
      socialAuthInProgress.current = false;
    }
  };

  const loginWithGoogle = async (): Promise<SocialLoginResult> => {
    return runSocialAuth(createGoogleProvider());
  };

  const loginWithApple = async (): Promise<SocialLoginResult> => {
    return runSocialAuth(createAppleProvider());
  };

  const signup = async (
    email: string,
    password: string,
    profileData: {
      name: string;
      gender: string;
      relationshipStartDate: Date;
    }
  ) => {
    signupInProgress.current = true;
    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(getFirebaseAuth(), email, password);
      const newProfile = await createUserProfile(cred.user.uid, { ...profileData, email });
      setUser(cred.user);
      setProfile(newProfile);
      setProfileError(null);
      updateAuthStatus("PROFILE_READY");
    } finally {
      signupInProgress.current = false;
      setLoading(false);
    }
  };

  const completeProfile = async (profileData: {
    name: string;
    gender: string;
    relationshipStartDate: Date;
  }) => {
    if (!user) throw new Error("Not authenticated");
    signupInProgress.current = true;
    try {
      const newProfile = await createUserProfile(user.uid, {
        ...profileData,
        email: user.email || "",
      });
      setProfile(newProfile);
      setProfileError(null);
      updateAuthStatus("PROFILE_READY");
    } finally {
      signupInProgress.current = false;
    }
  };

  const logout = async () => {
    if (user) {
      await unregisterFcmDeviceToken(user.uid).catch(() => {});
    }
    await signOut(getFirebaseAuth());
    activeUidRef.current = null;
    setAuthInitTimedOut(false);
    setPostLoginRedirectPath(null);
    setProfile(null);
    setProfileError(null);
    updateAuthStatus("SIGNED_OUT");
  };

  const verifiedUrlsRef = useRef<Set<string>>(new Set());

  const registerVerifiedUrls = (urls: string[]) => {
    urls.forEach((url) => {
      if (url) verifiedUrlsRef.current.add(url);
    });
  };

  const isUrlVerified = () => {
    return true;
  };

  const refreshProfile = async () => {
    if (user) await fetchProfile(user.uid);
  };

  const clearPostLoginRedirectPath = () => setPostLoginRedirectPath(null);

  const retryAuthInit = () => {
    logAuthStage("AUTH_INIT_RETRY");
    setAuthInitTimedOut(false);
    setLoading(true);
    updateAuthStatus("INITIALIZING");
    redirectResultHandled.current = false;
    setAuthInitAttempt((c) => c + 1);
  };

  const retryProfileLoad = async () => {
    if (user) await fetchProfile(user.uid);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        authStatus,
        authInitTimedOut,
        postLoginRedirectPath,
        clearPostLoginRedirectPath,
        profileError,
        socialAuthError,
        clearSocialAuthError,
        login,
        loginWithGoogle,
        loginWithApple,
        signup,
        completeProfile,
        logout,
        refreshProfile,
        retryAuthInit,
        retryProfileLoad,
        registerVerifiedUrls,
        isUrlVerified,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
