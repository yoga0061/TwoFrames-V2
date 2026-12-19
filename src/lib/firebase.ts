import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getAnalytics, isSupported, type Analytics } from "firebase/analytics";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from "firebase/app-check";

// Static property access is required so Next.js inlines NEXT_PUBLIC_* vars in client bundles.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim(),
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim(),
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID?.trim(),
};

const REQUIRED_ENV_FIELDS: { key: keyof typeof firebaseConfig; envName: string }[] = [
  { key: "apiKey", envName: "NEXT_PUBLIC_FIREBASE_API_KEY" },
  { key: "authDomain", envName: "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN" },
  { key: "projectId", envName: "NEXT_PUBLIC_FIREBASE_PROJECT_ID" },
  { key: "storageBucket", envName: "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET" },
  { key: "messagingSenderId", envName: "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID" },
  { key: "appId", envName: "NEXT_PUBLIC_FIREBASE_APP_ID" },
];

function isPlaceholderOrEmpty(value: string | undefined): boolean {
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.startsWith("your_") ||
    lower.includes("your-project") ||
    lower.includes("placeholder") ||
    lower.startsWith("<")
  );
}

function validateFirebaseConfig(): void {
  const invalidVars = REQUIRED_ENV_FIELDS.filter(({ key }) =>
    isPlaceholderOrEmpty(firebaseConfig[key])
  ).map(({ envName }) => envName);

  if (invalidVars.length > 0) {
    throw new Error(
      `Missing or invalid Firebase configuration (${invalidVars.join(", ")}). ` +
        `Copy .env.example to .env.local, add your real Firebase Web App config from Firebase Console, and restart the Next.js server.`
    );
  }
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let analytics: Analytics | null = null;
let appCheck: AppCheck | null = null;

function initFirebaseAppCheckIfConfigured(firebaseApp: FirebaseApp): void {
  if (typeof window === "undefined" || appCheck) return;
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim();
  if (!siteKey || isPlaceholderOrEmpty(siteKey)) return;

  // Never enable App Check debug tokens in production builds
  if (process.env.NODE_ENV !== "production") {
    const debugFlag = process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG?.trim();
    if (debugFlag === "true") {
      (
        self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }
      ).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
  }

  try {
    appCheck = initializeAppCheck(firebaseApp, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn("[firebase] App Check initialization warning:", err);
  }
}

export function getFirebaseApp(): FirebaseApp {
  if (typeof window === "undefined") {
    throw new Error("Firebase can only be initialized on the client");
  }

  if (app) return app;

  if (getApps().length > 0) {
    app = getApp();
    return app;
  }

  validateFirebaseConfig();
  app = initializeApp(firebaseConfig);
  initFirebaseAppCheckIfConfigured(app);
  return app;
}

export function getFirebaseAuth(): Auth {
  if (!auth) {
    auth = getAuth(getFirebaseApp());
  }
  return auth;
}

export function getFirebaseDb(): Firestore {
  if (!db) {
    db = getFirestore(getFirebaseApp());
  }
  return db;
}

export async function getFirebaseAnalytics(): Promise<Analytics | null> {
  if (typeof window === "undefined") return null;
  if (analytics) return analytics;

  const firebaseApp = getFirebaseApp();
  if (isPlaceholderOrEmpty(firebaseConfig.measurementId)) {
    return null;
  }

  const supported = await isSupported();
  if (!supported) return null;

  analytics = getAnalytics(firebaseApp);
  return analytics;
}
