# TwoFrames V2

A private couple-memory, mini-games, real-time chat, voice-memories, and social audio platform built with **Next.js 16 (App Router, Turbopack)**, **React 19**, **TypeScript**, **Tailwind CSS**, **Firebase (Auth, Firestore, FCM)**, **LiveKit**, and **Cloudinary**.

> Preserved separately from TwoFrames V1 (`https://github.com/yoga0061/TwoFrames`).

## Features

- **Couple Connection & Accounts:** Email/password, Google & Apple auth (with popup-to-redirect fallback and friendly errors), canonical 8-character invitation codes (`TF-XXXX-XXXX`, legacy 6-char compatible), server-authoritative atomic `POST /api/couples/connect` with fallback transaction.
- **Dashboard & Memories:** Daily camera capture (`Permissions-Policy: camera=(self)`) with **Upload from Gallery** fallback, shared gallery, mood tracker, relationship timeline, future message vault, playlist, and streaks.
- **PlayZone Arcade (8 Games):** Tic Tac Toe, Mini Ludo, Couple Bingo, Connect Four, Rock Paper Scissors, Word Guess, Memory Match, and Dots & Boxes — plus Mystery Drops, server-authoritative XP & Rewards (`POST /api/playzone/award-xp`), and achievements.
- **Private Rooms & Real-Time Chat (`/rooms`):** Invite-code rooms, atomic membership joins, real-time Firestore messaging with chronological ordering for pending timestamps, pagination, replies, reactions, image/voice messages, typing indicators, presence, shared notes, and themes.
- **Live Spaces (`/live`):** X Spaces-style social audio powered by **LiveKit SFU** (`livekit-client`), Host / Co-host / Speaker / Listener role hierarchy (`POST /api/live-spaces/roles`), delegated Co-host moderation permissions, 10 couple-specific templates, autoplay recovery, real WebRTC RTT/jitter/packet-loss metrics, and dev-only diagnostics.
- **Our Voice Rooms (`/voice`):** Couple-private voice recordings, albums, favourites, text/audio replies, and scheduled voice surprises using authenticated signed storage.
- **Smart Notifications:** In-app notification center, FCM Web Push service worker, hourly love-reminder preferences, quiet hours, cooldowns, and Vercel Cron scheduler (`GET /api/notifications/scheduler`).

## Tech Stack

- **Frontend:** Next.js `16.5.3` (Turbopack), React `19.2.4`, TypeScript `5`, Tailwind CSS `4`, Framer Motion
- **Backend / Realtime:** Firebase Authentication, Cloud Firestore (hardened rules + deployed composite indexes), Firebase Admin SDK, LiveKit Cloud SFU, Cloudinary signed media, Upstash Redis (optional distributed rate limiting)

## Local Development

1. Install dependencies:
   ```bash
   npm ci
   ```
2. Copy `.env.example` to `.env.local` and configure your Firebase Web App credentials (plus optional server-side keys: `FIREBASE_SERVICE_ACCOUNT_KEY`, `LIVEKIT_*`, `CLOUDINARY_*`, `UPSTASH_REDIS_REST_*`, `CRON_SECRET`).
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Verify checks:
   ```bash
   node --experimental-strip-types --test src/lib/__tests__/*.test.ts
   npm run lint
   npm run build
   ```

## Security Notes

- **Never commit `.env.local`**, service-account JSONs, or private keys (excluded via `.gitignore`).
- Firestore rules (`firebase/firestore.rules`) deny access by default, disable user/code listing, enforce 2-member immutable couples, and restrict Live Spaces & Voice Rooms to authorized members.
- Security headers (`HSTS`, `COOP: same-origin-allow-popups`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=(), payment=()`, dynamic nonce CSP) are configured in `next.config.ts` and `src/proxy.ts`.
