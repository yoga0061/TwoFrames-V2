import {
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  collection,
  type Unsubscribe,
} from "firebase/firestore";
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload,
} from "firebase/messaging";
import { getFirebaseApp, getFirebaseAuth, getFirebaseDb } from "@/lib/firebase";
import { mergeWithDefaultPreferences } from "./schedulerRules";
import type {
  EngagementTrigger,
  NotificationPreferences,
  PersonalizationContext,
} from "@/types/notifications";

const TOKEN_STORAGE_KEY = "twoframes_fcm_token";

function hashTokenShort(token: string): string {
  let hash = 0;
  for (let i = 0; i < token.length; i++) {
    hash = (hash << 5) - hash + token.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export async function getNotificationPreferences(
  userId: string,
  coupleId: string | null
): Promise<NotificationPreferences> {
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, "notification_preferences", userId));
  const merged = mergeWithDefaultPreferences(
    userId,
    coupleId,
    snap.exists() ? (snap.data() as Partial<NotificationPreferences>) : null
  );
  if (!snap.exists()) {
    merged.timezone = getBrowserTimezone();
  }
  return merged;
}

export function subscribeToNotificationPreferences(
  userId: string,
  coupleId: string | null,
  callback: (prefs: NotificationPreferences) => void
): Unsubscribe {
  const db = getFirebaseDb();
  return onSnapshot(
    doc(db, "notification_preferences", userId),
    (snap) => {
      const merged = mergeWithDefaultPreferences(
        userId,
        coupleId,
        snap.exists() ? (snap.data() as Partial<NotificationPreferences>) : null
      );
      if (!snap.exists()) {
        merged.timezone = getBrowserTimezone();
      }
      callback(merged);
    },
    (err) => console.warn("Notification preferences subscription warning:", err)
  );
}

export async function saveNotificationPreferences(
  prefs: NotificationPreferences
): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(
    doc(db, "notification_preferences", prefs.userId),
    {
      ...prefs,
      timezone: prefs.timezone || getBrowserTimezone(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function registerFcmDeviceToken(
  userId: string,
  coupleId: string | null
): Promise<{ token: string }> {
  if (typeof window === "undefined") {
    throw new Error("Push registration is only available in the browser.");
  }
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    throw new Error("This browser does not support Web Push notifications.");
  }

  const supported = await isSupported();
  if (!supported) {
    throw new Error("Firebase Cloud Messaging is not supported in this browser.");
  }

  const permission = await window.Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notification permission was blocked in browser settings."
        : "Notification permission was not granted."
    );
  }

  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim();
  if (!vapidKey || vapidKey.startsWith("your_")) {
    throw new Error(
      "Missing NEXT_PUBLIC_FIREBASE_VAPID_KEY in .env.local. Generate a Web Push certificate in Firebase Console -> Project Settings -> Cloud Messaging."
    );
  }

  const swReg = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  await navigator.serviceWorker.ready;

  const messaging = getMessaging(getFirebaseApp());
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: swReg,
  });

  if (!token) {
    throw new Error("Could not obtain an FCM registration token.");
  }

  const prevToken = localStorage.getItem(TOKEN_STORAGE_KEY);
  const db = getFirebaseDb();

  if (prevToken && prevToken !== token) {
    const oldDocId = `${userId}_${hashTokenShort(prevToken)}`;
    await updateDoc(doc(db, "user_fcm_tokens", oldDocId), {
      active: false,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  const docId = `${userId}_${hashTokenShort(token)}`;
  await setDoc(
    doc(db, "user_fcm_tokens", docId),
    {
      id: docId,
      userId,
      coupleId,
      token,
      platform: "web",
      userAgent: navigator.userAgent.slice(0, 200),
      timezone: getBrowserTimezone(),
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  return { token };
}

export async function unregisterFcmDeviceToken(userId: string): Promise<void> {
  if (typeof window === "undefined") return;

  const db = getFirebaseDb();
  const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);

  try {
    const supported = await isSupported();
    if (supported) {
      const messaging = getMessaging(getFirebaseApp());
      await deleteToken(messaging).catch(() => {});
    }
  } catch {
    // Ignore deleteToken errors if messaging wasn't active
  }

  if (storedToken) {
    const docId = `${userId}_${hashTokenShort(storedToken)}`;
    await deleteDoc(doc(db, "user_fcm_tokens", docId)).catch(() => {});
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } else {
    const q = query(
      collection(db, "user_fcm_tokens"),
      where("userId", "==", userId)
    );
    const snap = await getDocs(q).catch(() => null);
    if (snap) {
      await Promise.all(
        snap.docs.map((d) =>
          updateDoc(d.ref, { active: false, updatedAt: serverTimestamp() }).catch(
            () => {}
          )
        )
      );
    }
  }
}

export async function subscribeForegroundFcm(
  callback: (payload: MessagePayload) => void
): Promise<Unsubscribe | null> {
  if (typeof window === "undefined") return null;
  if (!("Notification" in window) || window.Notification.permission !== "granted") {
    return null;
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) return null;

  const messaging = getMessaging(getFirebaseApp());
  return onMessage(messaging, callback);
}

export async function deleteNotification(notificationId: string): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(doc(db, "notifications", notificationId));
}

export async function dispatchPartnerNotificationViaApi(params: {
  coupleId: string;
  recipientId: string;
  triggerCondition: EngagementTrigger;
  deepLink?: string;
  linkTab?: "games" | "drops" | "rewards" | "notifications";
  gameType?: string | null;
  gameId?: string | null;
  customTitle?: string;
  customBody?: string;
  context?: PersonalizationContext;
}): Promise<{ ok: boolean; fallbackUsed?: boolean }> {
  try {
    const auth = getFirebaseAuth();
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return { ok: false };

    const res = await fetch("/api/notifications/dispatch", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(params),
    });

    if (res.ok) {
      return { ok: true };
    }
    return { ok: false };
  } catch (err) {
    console.warn("[fcmClient] dispatch API failed:", err);
    return { ok: false };
  }
}

export async function evaluateEngagementViaApi(): Promise<{
  delivered?: boolean;
  reason?: string;
  error?: string;
}> {
  const auth = getFirebaseAuth();
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) return { error: "Not authenticated" };

  const res = await fetch("/api/notifications/evaluate", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  return res.json();
}

export async function sendTestPushViaApi(): Promise<{
  ok: boolean;
  pushStatus?: string;
  tokensSent?: number;
  error?: string;
}> {
  const auth = getFirebaseAuth();
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) return { ok: false, error: "Not authenticated" };

  const res = await fetch("/api/notifications/test", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  return res.json();
}
