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
  GoogleAuthProvider,
  OAuthProvider,
  signOut,
  type User,
} from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import { createUserProfile, getUserProfile } from "@/lib/firestore";
import { unregisterFcmDeviceToken } from "@/lib/notifications/fcmClient";
import { getFriendlyAuthErrorMessage } from "@/lib/authErrors";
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [socialAuthError, setSocialAuthError] = useState<string | null>(null);
  const signupInProgress = useRef(false);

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
    setProfileError(null);
    try {
      const p = await getUserProfile(uid);
      setProfile(p);
      return p;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setProfileError(msg);
      setProfile(null);
      return null;
    }
  };

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u && !signupInProgress.current) {
        await fetchProfile(u.uid);
      } else if (!u) {
        setProfile(null);
      }
      if (!signupInProgress.current) {
        setLoading(false);
      }
    });
    return unsub;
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

  const loginWithGoogle = async (): Promise<SocialLoginResult> => {
    setSocialAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(getFirebaseAuth(), provider);
      return { redirected: false };
    } catch (error) {
      const message = getFriendlyAuthErrorMessage(error);
      setSocialAuthError(message);
      throw new Error(message);
    }
  };

  const loginWithApple = async (): Promise<SocialLoginResult> => {
    setSocialAuthError(null);
    try {
      const provider = new OAuthProvider("apple.com");
      provider.addScope("email");
      provider.addScope("name");
      await signInWithPopup(getFirebaseAuth(), provider);
      return { redirected: false };
    } catch (error) {
      const message = getFriendlyAuthErrorMessage(error);
      setSocialAuthError(message);
      throw new Error(message);
    }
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
