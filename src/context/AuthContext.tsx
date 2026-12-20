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
import type { UserProfile } from "@/types";
import { usePathname, useRouter } from "next/navigation";

export interface SocialLoginResult {
  redirected: boolean;
  message?: string;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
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

function logAuthStage(
  stage:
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
  const [profileError, setProfileError] = useState<string | null>(null);
  const [socialAuthError, setSocialAuthError] = useState<string | null>(null);
  const signupInProgress = useRef(false);
  const socialAuthInProgress = useRef(false);
  const redirectResultHandled = useRef(false);
  const inFlightProfileUid = useRef<string | null>(null);
  const inFlightProfilePromise = useRef<Promise<UserProfile | null> | null>(null);
  const navigatedForUid = useRef<string | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  if (process.env.NODE_ENV !== "production") {
    console.log("[AuthContext] Render logs:", {
      loading,
      user: user ? user.uid : null,
      profile: profile ? "Exists" : null,
      pathname,
      profileError,
    });
  }

  const fetchProfile = async (uid: string) => {
    if (inFlightProfileUid.current === uid && inFlightProfilePromise.current) {
      return inFlightProfilePromise.current;
    }
    inFlightProfileUid.current = uid;
    setProfileError(null);
    logAuthStage("PROFILE_LOAD_STARTED");

    const promise = (async () => {
      try {
        const p = await getUserProfile(uid);
        setProfile(p);
        logAuthStage("PROFILE_LOAD_COMPLETED", { hasProfile: Boolean(p) });
        return p;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setProfileError(msg);
        setProfile(null);
        logAuthStage("PROFILE_LOAD_COMPLETED", { hasProfile: false, failed: true });
        return null;
      } finally {
        if (inFlightProfileUid.current === uid) {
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

    const finalizeLoadingIfReady = () => {
      if (mounted && authStateReady && redirectReady && !signupInProgress.current) {
        setLoading(false);
      }
    };

    // Ensure local persistence is configured without blocking the initial popup gesture.
    setPersistence(auth, browserLocalPersistence).catch(() => {
      // Fall back to Firebase's default persistence if browser storage is restricted.
    });

    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!mounted) return;
      logAuthStage("AUTH_STATE_CHANGED", { hasUser: Boolean(u) });
      setUser(u);
      if (u && !signupInProgress.current) {
        await fetchProfile(u.uid);
      } else if (!u) {
        navigatedForUid.current = null;
        setProfile(null);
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

      getRedirectResult(auth)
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

          setSocialAuthError(null);
          setUser(result.user);
          const loadedProfile = await fetchProfile(result.user.uid);
          const target = resolvePostAuthDestination({
            hasProfile: Boolean(loadedProfile),
            hasCoupleId: Boolean(loadedProfile?.coupleId),
            storedPath,
          });
          logAuthStage("DESTINATION_RESOLVED", { target });

          if (target !== pathname && navigatedForUid.current !== result.user.uid) {
            navigatedForUid.current = result.user.uid;
            logAuthStage("ROUTER_REPLACE_EXECUTED", { target });
            router.replace(target);
          }
        })
        .catch((err) => {
          if (!mounted) return;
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
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          throw new Error(message);
        }
      }
      const message = getFriendlyAuthErrorMessage(error);
      setSocialAuthError(message);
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
    } finally {
      signupInProgress.current = false;
    }
  };

  const logout = async () => {
    if (user) {
      await unregisterFcmDeviceToken(user.uid).catch(() => {});
    }
    await signOut(getFirebaseAuth());
    setProfile(null);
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

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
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
