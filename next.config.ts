import type { NextConfig } from "next";

const BASE_SECURITY_HEADERS = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin-allow-popups",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), geolocation=(), payment=()",
  },
];

const SECURITY_HEADERS = [
  ...BASE_SECURITY_HEADERS,
  { key: "X-Frame-Options", value: "DENY" },
];

const FIREBASE_AUTH_IFRAME_HEADERS = [
  ...BASE_SECURITY_HEADERS,
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "date-fns", "framer-motion"],
  },
  turbopack: {
    root: process.cwd(),
  },
  async rewrites() {
    const projectId =
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "twoframes";
    return [
      {
        source: "/__/auth/:path*",
        destination: `https://${projectId}.firebaseapp.com/__/auth/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        // Exclude /__/auth/iframe so Firebase Auth's hidden same-origin AuthRelay iframe is not blocked by X-Frame-Options: DENY.
        source: "/((?!__/auth/iframe$).*)",
        headers: SECURITY_HEADERS,
      },
      {
        source: "/__/auth/iframe",
        headers: FIREBASE_AUTH_IFRAME_HEADERS,
      },
    ];
  },
};

export default nextConfig;
