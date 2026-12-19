import type {
  EngagementTrigger,
  NotificationTemplate,
  PersonalizationContext,
} from "@/types/notifications";

export const NOTIFICATION_TEMPLATES: NotificationTemplate[] = [
  // ── Romantic & Memory Reminders (24h inactivity) ──
  {
    id: "no_memory_24h_romantic_1",
    title: "Missing your favourite person? ❤️",
    body: "Capture a quick moment for {partnerName} — upload today's photo in TwoFrames!",
    privateTitle: "TwoFrames",
    privateBody: "You have a quiet moment waiting in your private space 💕",
    category: "romantic",
    triggerCondition: "no_memory_24h",
    deepLink: "/dashboard",
    priority: "normal",
    icon: "❤️",
  },
  {
    id: "no_memory_24h_romantic_2",
    title: "One photo, one day ✨",
    body: "Some moments deserve to be remembered forever. Share today's frame with {partnerName}!",
    privateTitle: "TwoFrames",
    privateBody: "A daily memory reminder is waiting for you ✨",
    category: "romantic",
    triggerCondition: "no_memory_24h",
    deepLink: "/dashboard",
    priority: "normal",
    icon: "📸",
  },
  {
    id: "no_memory_24h_funny_1",
    title: "Your gallery misses you! 😂",
    body: "Your memory gallery is getting lonely without today's snap for {partnerName}. Go give it some love!",
    privateTitle: "TwoFrames",
    privateBody: "Check in on your shared space today 😊",
    category: "funny",
    triggerCondition: "no_memory_24h",
    deepLink: "/dashboard",
    priority: "normal",
    icon: "🖼️",
  },
  {
    id: "no_memory_24h_engagement_1",
    title: "Keep your streak alive 🔥",
    body: "It's been 24 hours since your last upload! Keep your TwoFrames streak glowing with {partnerName}.",
    privateTitle: "TwoFrames",
    privateBody: "Keep your daily streak going today 🔥",
    category: "engagement",
    triggerCondition: "no_memory_24h",
    deepLink: "/dashboard",
    priority: "normal",
    icon: "🔥",
  },

  // ── Couple Inactivity (48h+) ──
  {
    id: "couple_inactive_48h_funny_1",
    title: "Breaking news from TwoFrames 🗞️",
    body: "Official bulletin: {partnerName} deserves some attention today! Drop a mood or photo.",
    privateTitle: "TwoFrames",
    privateBody: "Someone special might appreciate a quick hello 💌",
    category: "funny",
    triggerCondition: "couple_inactive_48h",
    deepLink: "/dashboard",
    priority: "normal",
    icon: "🗞️",
  },
  {
    id: "couple_inactive_48h_romantic_1",
    title: "Your favourite human is 1 tap away 💕",
    body: "It's been a quiet couple of days. Send {partnerName} a mood update or lock a note in the Vault.",
    privateTitle: "TwoFrames",
    privateBody: "Your private couple space is waiting for you 💕",
    category: "romantic",
    triggerCondition: "couple_inactive_48h",
    deepLink: "/dashboard",
    priority: "normal",
    icon: "💕",
  },

  // ── Daily Game Available ──
  {
    id: "daily_game_funny_1",
    title: "Hey! Don't fall behind 😂",
    body: "{partnerName} might be having more fun in PlayZone without you — jump into a Daily Game!",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "A playful challenge is ready for you 🎮",
    category: "funny",
    triggerCondition: "daily_game_available",
    deepLink: "/playzone?tab=games",
    priority: "normal",
    icon: "🎮",
  },
  {
    id: "daily_game_engagement_1",
    title: "Your daily couple challenge awaits ✨",
    body: "Test how well you know {partnerName} or battle reflexes in PlayZone to earn XP & Love Coins!",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "Your daily challenge is waiting 🎮",
    category: "engagement",
    triggerCondition: "daily_game_available",
    deepLink: "/playzone?tab=games",
    priority: "normal",
    icon: "🕹️",
  },

  // ── Mystery Drop Available ──
  {
    id: "mystery_drop_available_1",
    title: "Mystery Surprise Waiting! 🎁",
    body: "You have an unopened Mystery Drop in PlayZone — unbox it for bonus XP & Love Coins!",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "A mystery surprise is ready to open 🎁",
    category: "gamification",
    triggerCondition: "mystery_drop_available",
    deepLink: "/playzone?tab=drops",
    priority: "normal",
    icon: "🎁",
  },
  {
    id: "mystery_drop_available_2",
    title: "Today's Lucky Chest is Ready ✨",
    body: "Spawn your daily Mystery Chest in PlayZone and see what surprise awaits you and {partnerName}!",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "Your daily lucky chest is available ✨",
    category: "gamification",
    triggerCondition: "mystery_drop_available",
    deepLink: "/playzone?tab=drops",
    priority: "normal",
    icon: "✨",
  },

  // ── Close to Achievement / Level Up ──
  {
    id: "close_to_achievement_1",
    title: "So close to leveling up! ⚡",
    body: "Only {xpRemaining} XP left until your next Couple Level with {partnerName}. Complete one quick game!",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "You're close to your next milestone ⚡",
    category: "gamification",
    triggerCondition: "close_to_achievement",
    deepLink: "/playzone?tab=rewards",
    priority: "normal",
    icon: "⚡",
  },
  {
    id: "close_to_achievement_2",
    title: "One step from a new Badge! 🏆",
    body: "One more PlayZone activity could unlock your next couple achievement with {partnerName}!",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "An achievement badge is within reach 🏆",
    category: "gamification",
    triggerCondition: "close_to_achievement",
    deepLink: "/playzone?tab=rewards",
    priority: "normal",
    icon: "🏆",
  },

  // ── Upcoming Anniversary ──
  {
    id: "upcoming_anniversary_soon",
    title: "Anniversary Countdown! 🥂",
    body: "Only {daysUntilAnniversary} days until your anniversary with {partnerName}! Lock a Future Vault letter today.",
    privateTitle: "TwoFrames",
    privateBody: "An upcoming milestone is right around the corner 🥂",
    category: "anniversary",
    triggerCondition: "upcoming_anniversary",
    deepLink: "/vault",
    priority: "high",
    icon: "🥂",
  },
  {
    id: "upcoming_anniversary_today",
    title: "Happy Anniversary! 💖",
    body: "Today marks another milestone with {partnerName}! Capture a special memory together.",
    privateTitle: "TwoFrames",
    privateBody: "Happy special day! 💖",
    category: "anniversary",
    triggerCondition: "upcoming_anniversary",
    deepLink: "/dashboard",
    priority: "high",
    icon: "💖",
  },

  // ── Unread Pending Turn ──
  {
    id: "unread_pending_1",
    title: "{partnerName} is waiting for you! 💬",
    body: "You have an unanswered challenge or surprise waiting in PlayZone.",
    privateTitle: "TwoFrames",
    privateBody: "You have a waiting activity in your space ✨",
    category: "engagement",
    triggerCondition: "unread_pending",
    deepLink: "/playzone?tab=notifications",
    priority: "normal",
    icon: "💌",
  },

  // ── Real-time Partner Activity Triggers ──
  {
    id: "partner_memory_uploaded_1",
    title: "{partnerName} shared today's memory! 📸",
    body: "A brand-new photo was just added to your shared TwoFrames gallery. Tap to react!",
    privateTitle: "TwoFrames",
    privateBody: "New photo activity in your private space 📸",
    category: "partner_activity",
    triggerCondition: "partner_memory_uploaded",
    deepLink: "/dashboard",
    priority: "high",
    icon: "📸",
  },
  {
    id: "partner_mood_updated_1",
    title: "{partnerName} updated their mood ✨",
    body: "{partnerName} is feeling {moodLabel} right now. Check in and share yours!",
    privateTitle: "TwoFrames",
    privateBody: "Your partner updated their status 💫",
    category: "partner_activity",
    triggerCondition: "partner_mood_updated",
    deepLink: "/dashboard",
    priority: "high",
    icon: "💫",
  },
  {
    id: "partner_future_message_1",
    title: "A Future Vault letter was sealed 🔒",
    body: "{partnerName} locked a time-capsule message for you in the Future Vault.",
    privateTitle: "TwoFrames Vault",
    privateBody: "A new sealed message was added to your Vault 🔒",
    category: "partner_activity",
    triggerCondition: "partner_future_message",
    deepLink: "/vault",
    priority: "high",
    icon: "🔒",
  },
  {
    id: "game_invite_1",
    title: "{partnerName} challenged you! 🎮",
    body: "A new round of {gameTitle} is waiting for your move in PlayZone.",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "You received a new PlayZone challenge 🎮",
    category: "partner_activity",
    triggerCondition: "game_invite",
    deepLink: "/playzone?tab=games",
    priority: "high",
    icon: "🎮",
  },
  {
    id: "game_turn_1",
    title: "Your turn in {gameTitle}! ⚡",
    body: "{partnerName} made their move — jump back into PlayZone!",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "It's your turn in PlayZone ⚡",
    category: "partner_activity",
    triggerCondition: "game_turn",
    deepLink: "/playzone?tab=games",
    priority: "high",
    icon: "⚡",
  },
  {
    id: "game_result_1",
    title: "{gameTitle} Results Are In! 🏆",
    body: "{partnerName} finished the round — open PlayZone to see the reveal!",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "Game results are ready to view 🏆",
    category: "gamification",
    triggerCondition: "game_result",
    deepLink: "/playzone?tab=games",
    priority: "high",
    icon: "🏆",
  },
  {
    id: "mystery_drop_sent_1",
    title: "New Mystery Drop from {partnerName}! 🎁",
    body: "{partnerName} left a surprise box \"{dropTitle}\" for you to unbox!",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "A new Mystery Drop arrived 🎁",
    category: "partner_activity",
    triggerCondition: "mystery_drop_sent",
    deepLink: "/playzone?tab=drops",
    priority: "high",
    icon: "🎁",
  },
  {
    id: "reward_redeemed_1",
    title: "Love Coupon Redeemed! 🎟️",
    body: "{partnerName} redeemed \"{rewardTitle}\" — time to fulfill their treat!",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "A Love Coupon was redeemed 🎟️",
    category: "partner_activity",
    triggerCondition: "reward_redeemed",
    deepLink: "/playzone?tab=rewards",
    priority: "high",
    icon: "🎟️",
  },
  {
    id: "level_up_1",
    title: "Couple Level {levelNumber} Unlocked! 👑",
    body: "You and {partnerName} reached {levelTitle}! Check your new rewards.",
    privateTitle: "TwoFrames PlayZone",
    privateBody: "You unlocked a new Couple Level 👑",
    category: "gamification",
    triggerCondition: "level_up",
    deepLink: "/playzone?tab=rewards",
    priority: "high",
    icon: "👑",
  },

  // ── Hourly Love Reminders (never falsely claims partner is waiting/missing) ──
  {
    id: "hourly_love_1",
    title: "TwoFrames Love Reminder ❤️",
    body: "Your partner might love a little hello right now. ❤️",
    privateTitle: "TwoFrames",
    privateBody: "A sweet little reminder is waiting for you 💕",
    category: "romantic",
    triggerCondition: "hourly_love_reminder",
    deepLink: "/rooms",
    priority: "low",
    icon: "❤️",
  },
  {
    id: "hourly_love_2",
    title: "Spread a Little Love 💕",
    body: "Hey! Send your favourite person a little love.",
    privateTitle: "TwoFrames",
    privateBody: "Time for a quick sweet thought 💕",
    category: "romantic",
    triggerCondition: "hourly_love_reminder",
    deepLink: "/rooms",
    priority: "low",
    icon: "💕",
  },
  {
    id: "hourly_love_3",
    title: "Virtual Hug Time 🤗",
    body: "A virtual hug is waiting to be sent. 🤗",
    privateTitle: "TwoFrames",
    privateBody: "Send a warm hug in TwoFrames 🤗",
    category: "romantic",
    triggerCondition: "hourly_love_reminder",
    deepLink: "/notifications/settings",
    priority: "low",
    icon: "🤗",
  },
  {
    id: "hourly_love_4",
    title: "Share a Special Moment ✨",
    body: "Have you shared a special moment today?",
    privateTitle: "TwoFrames",
    privateBody: "A gentle daily memory nudge ✨",
    category: "romantic",
    triggerCondition: "hourly_love_reminder",
    deepLink: "/dashboard",
    priority: "low",
    icon: "✨",
  },
  {
    id: "hourly_love_5",
    title: "Memories Waiting 💕",
    body: "Your TwoFrames memories are waiting for you. 💕",
    privateTitle: "TwoFrames",
    privateBody: "Take a peek at your shared memories 💕",
    category: "romantic",
    triggerCondition: "hourly_love_reminder",
    deepLink: "/gallery",
    priority: "low",
    icon: "📸",
  },
  {
    id: "hourly_love_6",
    title: "Brighten Their Day 😊",
    body: "Make someone smile with a simple message.",
    privateTitle: "TwoFrames",
    privateBody: "A quick hello goes a long way 😊",
    category: "romantic",
    triggerCondition: "hourly_love_reminder",
    deepLink: "/rooms",
    priority: "low",
    icon: "😊",
  },
  {
    id: "hourly_love_7",
    title: "A Little Love 💌",
    body: "A little love can brighten someone's day.",
    privateTitle: "TwoFrames",
    privateBody: "Gentle reminder from TwoFrames 💌",
    category: "romantic",
    triggerCondition: "hourly_love_reminder",
    deepLink: "/rooms",
    priority: "low",
    icon: "💌",
  },
  {
    id: "hourly_love_8",
    title: "Surprise Them Today 🌸",
    body: "Why not surprise your partner with a sweet message?",
    privateTitle: "TwoFrames",
    privateBody: "Think of something sweet to share 🌸",
    category: "romantic",
    triggerCondition: "hourly_love_reminder",
    deepLink: "/rooms",
    priority: "low",
    icon: "🌸",
  },

  // ── Explicit Partner Actions (ONLY triggered when partner deliberately clicks) ──
  {
    id: "partner_miss_you_1",
    title: "Your partner misses you ❤️",
    body: "{partnerName} tapped 'I miss you' just for you! Say hello back.",
    privateTitle: "TwoFrames",
    privateBody: "Your partner sent you a heartfelt note ❤️",
    category: "partner_activity",
    triggerCondition: "partner_miss_you",
    deepLink: "/rooms",
    priority: "high",
    icon: "❤️",
  },
  {
    id: "partner_virtual_hug_1",
    title: "Warm Virtual Hug 🤗",
    body: "{partnerName} just sent you a big virtual hug!",
    privateTitle: "TwoFrames",
    privateBody: "Your partner sent you a virtual hug 🤗",
    category: "partner_activity",
    triggerCondition: "partner_virtual_hug",
    deepLink: "/rooms",
    priority: "high",
    icon: "🤗",
  },
  {
    id: "partner_little_love_1",
    title: "A Little Love for You 💕",
    body: "{partnerName} sent you a little love to brighten your day!",
    privateTitle: "TwoFrames",
    privateBody: "Your partner sent you a little love 💕",
    category: "partner_activity",
    triggerCondition: "partner_little_love",
    deepLink: "/rooms",
    priority: "high",
    icon: "💕",
  },
];

export function renderTemplateText(
  text: string,
  ctx: PersonalizationContext
): string {
  const replacements: Record<string, string> = {
    "{userName}": ctx.userName || "there",
    "{partnerName}": ctx.partnerName || "your partner",
    "{xpRemaining}": String(ctx.xpRemaining ?? 25),
    "{streakDays}": String(ctx.streakDays ?? 1),
    "{daysUntilAnniversary}": String(ctx.daysUntilAnniversary ?? 0),
    "{memoriesCount}": String(ctx.memoriesCount ?? 0),
    "{gameTitle}": ctx.gameTitle || "PlayZone",
    "{dropTitle}": ctx.dropTitle || "Mystery Box",
    "{rewardTitle}": ctx.rewardTitle || "Love Coupon",
    "{moodLabel}": ctx.moodLabel || "thoughtful",
    "{levelNumber}": String(ctx.levelNumber ?? 2),
    "{levelTitle}": ctx.levelTitle || "Playful Hearts",
  };

  let out = text;
  for (const [token, val] of Object.entries(replacements)) {
    out = out.split(token).join(val);
  }
  return out;
}

export function selectNotificationTemplate(
  trigger: EngagementTrigger,
  recentTemplateIds: string[],
  ctx: PersonalizationContext
): {
  template: NotificationTemplate;
  title: string;
  body: string;
  privateTitle: string;
  privateBody: string;
} {
  let candidates = NOTIFICATION_TEMPLATES.filter(
    (t) => t.triggerCondition === trigger
  );

  // Special-case anniversary day 0 vs countdown
  if (trigger === "upcoming_anniversary") {
    const isToday = (ctx.daysUntilAnniversary ?? 1) === 0;
    const matched = candidates.find((c) =>
      isToday
        ? c.id === "upcoming_anniversary_today"
        : c.id === "upcoming_anniversary_soon"
    );
    if (matched) candidates = [matched];
  }

  if (candidates.length === 0) {
    candidates = [NOTIFICATION_TEMPLATES[0]];
  }

  // Prefer templates not recently delivered to prevent repetitive copy
  const fresh = candidates.filter((c) => !recentTemplateIds.includes(c.id));
  const pool = fresh.length > 0 ? fresh : candidates;
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  return {
    template: chosen,
    title: renderTemplateText(chosen.title, ctx),
    body: renderTemplateText(chosen.body, ctx),
    privateTitle: renderTemplateText(chosen.privateTitle, ctx),
    privateBody: renderTemplateText(chosen.privateBody, ctx),
  };
}
