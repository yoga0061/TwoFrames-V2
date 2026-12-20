<div align="center">

<img src="assets/hero.svg" alt="TwoFrames V2" width="100%"/>

<br/>

![Next.js](https://img.shields.io/badge/Next.js-16.5.3-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.2.4-149eca?style=for-the-badge&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-4-0891b2?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%7C%20Firestore%20%7C%20FCM-f59e0b?style=for-the-badge&logo=firebase&logoColor=white)
![LiveKit](https://img.shields.io/badge/LiveKit-SFU-059669?style=for-the-badge)
![Cloudinary](https://img.shields.io/badge/Cloudinary-Signed%20Media-3448c5?style=for-the-badge&logo=cloudinary&logoColor=white)

**A private couple-memory, mini-games, real-time chat, voice-memories, and social audio platform.**

[Features](#-features) · [Tech Stack](#-tech-stack) · [Local Development](#-local-development) · [Security](#-security-notes) · [V1 Repo](https://github.com/yoga0061/TwoFrames)

<img src="assets/divider.svg" alt="" width="100%"/>

</div>

> 💞 Preserved separately from **TwoFrames V1** → [`yoga0061/TwoFrames`](https://github.com/yoga0061/TwoFrames)

<br/>

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 💑 Couple Connection & Accounts
- Email/password, **Google & Apple** auth (popup-to-redirect fallback + friendly errors)
- Canonical 8-character invitation codes `TF-XXXX-XXXX` (legacy 6-char compatible)
- Server-authoritative atomic `POST /api/couples/connect` with fallback transaction

</td>
<td width="50%" valign="top">

### 📸 Dashboard & Memories
- Daily camera capture (`Permissions-Policy: camera=(self)`) with **Upload from Gallery** fallback
- Shared gallery, mood tracker, relationship timeline
- Future message vault, playlist, and streaks

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🎮 PlayZone Arcade — 8 Games
- Tic Tac Toe · Mini Ludo · Couple Bingo · Connect Four
- Rock Paper Scissors · Word Guess · Memory Match · Dots & Boxes
- Mystery Drops, achievements, and server-authoritative XP & Rewards (`POST /api/playzone/award-xp`)

</td>
<td width="50%" valign="top">

### 💬 Private Rooms & Chat `/rooms`
- Invite-code rooms with atomic membership joins
- Real-time Firestore messaging with chronological ordering for pending timestamps
- Pagination, replies, reactions, image/voice messages
- Typing indicators, presence, shared notes, and themes

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🎙️ Live Spaces `/live`
- X Spaces-style social audio on **LiveKit SFU** (`livekit-client`)
- Host / Co-host / Speaker / Listener hierarchy (`POST /api/live-spaces/roles`)
- Delegated Co-host moderation permissions
- 10 couple-specific templates, autoplay recovery
- Real WebRTC RTT / jitter / packet-loss metrics + dev-only diagnostics

</td>
<td width="50%" valign="top">

### 🎧 Our Voice Rooms `/voice`
- Couple-private voice recordings and albums
- Favourites, text/audio replies
- Scheduled voice surprises
- Authenticated signed storage

### 🔔 Smart Notifications
- In-app notification center + FCM Web Push service worker
- Hourly love-reminder preferences, quiet hours, cooldowns
- Vercel Cron scheduler (`GET /api/notifications/scheduler`)

</td>
</tr>
</table>

<div align="center"><img src="assets/divider.svg" alt="" width="100%"/></div>

## 🧰 Tech Stack

<div align="center">
<img src="assets/orbit.svg" alt="Animated orbit of the tech stack" width="90%"/>
</div>

| Layer | Technologies |
| :-- | :-- |
| **Frontend** | Next.js `16.5.3` (Turbopack), React `19.2.4`, TypeScript `5`, Tailwind CSS `4`, Framer Motion |
| **Backend / Realtime** | Firebase Authentication, Cloud Firestore (hardened rules + deployed composite indexes), Firebase Admin SDK, LiveKit Cloud SFU, Cloudinary signed media, Upstash Redis *(optional distributed rate limiting)* |

<div align="center"><img src="assets/divider.svg" alt="" width="100%"/></div>

## 🚀 Local Development

**1. Install dependencies**
```bash
npm ci
```

**2. Configure environment**

Copy `.env.example` to `.env.local` and add your Firebase Web App credentials, plus optional server-side keys:

`FIREBASE_SERVICE_ACCOUNT_KEY` · `LIVEKIT_*` · `CLOUDINARY_*` · `UPSTASH_REDIS_REST_*` · `CRON_SECRET`

**3. Start the dev server**
```bash
npm run dev
```

**4. Verify checks**
```bash
node --experimental-strip-types --test src/lib/__tests__/*.test.ts
npm run lint
npm run build
```

<div align="center"><img src="assets/divider.svg" alt="" width="100%"/></div>

## 🔐 Security Notes

> [!WARNING]
> **Never commit `.env.local`**, service-account JSONs, or private keys — they are excluded via `.gitignore`.

- **Firestore rules** (`firebase/firestore.rules`) deny access by default, disable user/code listing, enforce 2-member immutable couples, and restrict Live Spaces & Voice Rooms to authorized members.
- **Security headers** are configured in `next.config.ts` and `src/proxy.ts`:
  - `HSTS`
  - `COOP: same-origin-allow-popups`
  - `Permissions-Policy: camera=(self), microphone=(self), geolocation=(), payment=()`
  - Dynamic nonce `CSP`

<br/>

<div align="center">

<img src="assets/divider.svg" alt="" width="100%"/>

**Made with 💖 for two frames, one story.**

</div>
