"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  Copy,
  Crown,
  Hand,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Radio,
  Shield,
  Unlock,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLiveKitAudio } from "@/hooks/useLiveKitAudio";
import {
  classifyConnectionQuality,
  getConnectionQualityMeta,
} from "@/lib/audioQuality";
import { getPartnerProfile } from "@/lib/firestore";
import {
  createLiveSpace,
  endLiveSpace,
  joinLiveSpaceRecord,
  kickAndBanParticipant,
  leaveLiveSpaceRecord,
  reportLiveSpace,
  requestLiveKitAccessToken,
  requestToSpeak,
  resolveSpeakerRequest,
  sendSpaceReaction,
  setParticipantRole,
  subscribeToDiscoverableSpaces,
  subscribeToSpaceParticipants,
  subscribeToSpaceReactions,
  subscribeToSpeakerRequests,
  toggleParticipantMute,
  toggleSpaceLock,
} from "@/lib/liveSpaces";
import { formatTimestamp } from "@/lib/utils";
import {
  LIVE_SPACE_CATEGORIES,
  LIVE_SPACE_REACTIONS,
  type LiveSpace,
  type LiveSpaceParticipant,
  type LiveSpaceVisibility,
  type SpaceReaction,
  type SpeakerRequest,
} from "@/types/liveSpaces";
import type { UserProfile } from "@/types";

export function LiveSpacesHub() {
  const { user, profile, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const paramSpaceId = searchParams.get("space");

  const [partner, setPartner] = useState<UserProfile | null>(null);
  const [spaces, setSpaces] = useState<LiveSpace[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(paramSpaceId);
  const [participants, setParticipants] = useState<LiveSpaceParticipant[]>([]);
  const [requests, setRequests] = useState<SpeakerRequest[]>([]);
  const [reactions, setReactions] = useState<SpaceReaction[]>([]);

  const livekit = useLiveKitAudio();
  const [sfuStatus, setSfuStatus] = useState<
    "idle" | "connecting" | "connected" | "not_configured" | "error"
  >("idle");
  const [sfuMessage, setSfuMessage] = useState<string | null>(null);
  const qualityTier = classifyConnectionQuality({
    rttMs: livekit.stats?.rttMs ?? null,
    jitterMs: livekit.stats?.jitterMs ?? null,
    packetLossPct: livekit.stats?.packetLossPct ?? null,
  });
  const qualityMeta = getConnectionQualityMeta(qualityTier);
  const [localMuted, setLocalMuted] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Inappropriate audio or conduct");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const lastReactionMsRef = useRef(0);

  // Create form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("couple_hangout");
  const [visibility, setVisibility] = useState<LiveSpaceVisibility>("private");
  const [maxParticipants, setMaxParticipants] = useState(12);
  const [scheduledAtInput, setScheduledAtInput] = useState("");
  const [creating, setCreating] = useState(false);

  const uid = user?.uid ?? null;
  const userName = profile?.name || user?.displayName || "You";

  useEffect(() => {
    if (!uid || !profile?.coupleId) return;
    getPartnerProfile(profile.coupleId, uid)
      .then((p) => p && setPartner(p))
      .catch(() => {});
  }, [uid, profile?.coupleId]);

  useEffect(() => {
    if (authLoading || !uid) return;
    const unsub = subscribeToDiscoverableSpaces(
      uid,
      (list) => {
        setSpaces(list);
        setLoaded(true);
        setError(null);
      },
      () => {
        setLoaded(true);
        setError(
          "Could not load Live Spaces yet. Please try again in a moment."
        );
      }
    );
    return () => unsub();
  }, [authLoading, uid]);

  const activeSpace = useMemo(
    () => spaces.find((s) => s.id === activeSpaceId) ?? null,
    [spaces, activeSpaceId]
  );

  // Subscribe to active space live state
  useEffect(() => {
    if (!activeSpaceId || !uid) return;
    const unsubP = subscribeToSpaceParticipants(activeSpaceId, setParticipants);
    const unsubR = subscribeToSpeakerRequests(activeSpaceId, setRequests);
    const unsubE = subscribeToSpaceReactions(activeSpaceId, setReactions);

    return () => {
      unsubP();
      unsubR();
      unsubE();
    };
  }, [activeSpaceId, uid]);

  const myParticipant = useMemo(
    () => participants.find((p) => p.userId === uid) ?? null,
    [participants, uid]
  );
  const isHost = Boolean(activeSpace && activeSpace.hostId === uid);
  const isModerator = isHost || myParticipant?.role === "co_host";
  const canSpeak =
    isHost ||
    myParticipant?.role === "co_host" ||
    myParticipant?.role === "speaker";

  const handleJoinSpace = async (space: LiveSpace) => {
    if (!uid) return;
    setError(null);
    setActiveSpaceId(space.id);
    setSfuStatus("connecting");
    setSfuMessage(null);

    try {
      await joinLiveSpaceRecord({
        space,
        userId: uid,
        userName,
      });

      const tokenRes = await requestLiveKitAccessToken({
        spaceId: space.id,
        inviteCode: space.inviteCode || undefined,
      });

      if (!tokenRes.ok) {
        if (tokenRes.status === 503) {
          setSfuStatus("not_configured");
          setSfuMessage(
            "Room state is live! Configure LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET on the server to activate multi-user WebRTC audio streaming."
          );
        } else {
          setSfuStatus("error");
          setSfuMessage(tokenRes.error || "Could not connect to audio room.");
        }
      } else if (tokenRes.url && tokenRes.token) {
        const allowPublish =
          tokenRes.role === "host" ||
          tokenRes.role === "co_host" ||
          tokenRes.role === "speaker";
        await livekit.connect({
          url: tokenRes.url,
          token: tokenRes.token,
          canPublish: allowPublish,
        });
        setSfuStatus("connected");
        setSfuMessage(
          allowPublish
            ? "Connected to live audio. Tap mic to speak."
            : "Connected in listen-only mode."
        );
      } else {
        setSfuStatus("error");
        setSfuMessage("LiveKit session token missing URL or token.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join room.");
      setSfuStatus("error");
    }
  };

  const handleLeaveSpace = async () => {
    await livekit.disconnect();
    if (activeSpaceId && uid) {
      await leaveLiveSpaceRecord(activeSpaceId, uid);
    }
    setActiveSpaceId(null);
    setSfuStatus("idle");
    setSfuMessage(null);
    setLocalMuted(true);
  };

  const handleToggleMute = async () => {
    if (!activeSpaceId || !uid || !canSpeak) return;
    const nextMuted = !localMuted;
    if (livekit.connectionState === "connected" || livekit.connectionState === "listening") {
      const ok = await livekit.setMicrophoneEnabled(!nextMuted);
      if (!ok) return;
    }
    setLocalMuted(nextMuted);
    await toggleParticipantMute(activeSpaceId, uid, nextMuted).catch(() => {});
  };

  const handleCreateSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || creating || !title.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const cat =
        LIVE_SPACE_CATEGORIES.find((c) => c.id === category) ||
        LIVE_SPACE_CATEGORIES[0];
      const res = await createLiveSpace({
        hostId: uid,
        hostName: userName,
        coupleId: profile?.coupleId,
        partnerId: partner?.uid,
        title,
        description,
        emoji: cat.emoji,
        category,
        visibility,
        maxParticipants,
        allowAudienceParticipation: true,
        allowSpeakerRequests: true,
        scheduledAt: scheduledAtInput ? new Date(scheduledAtInput) : null,
      });
      setTitle("");
      setDescription("");
      setScheduledAtInput("");
      setCreateOpen(false);
      if (!scheduledAtInput) {
        setActiveSpaceId(res.spaceId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create space.");
    } finally {
      setCreating(false);
    }
  };

  const handleReaction = async (emoji: string) => {
    if (!activeSpaceId || !uid) return;
    const now = new Date().getTime();
    if (now - lastReactionMsRef.current < 1500) return; // throttle reactions
    lastReactionMsRef.current = now;
    await sendSpaceReaction({
      spaceId: activeSpaceId,
      userId: uid,
      userName,
      emoji,
    }).catch(() => {});
  };

  const copyShareLink = (space: LiveSpace) => {
    const url = `${window.location.origin}/live?space=${space.id}`;
    navigator.clipboard.writeText(url);
    setCopiedId(space.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  if (authLoading || !uid) return null;

  // ── Active Live Space Audio Room ──
  if (activeSpace) {
    const speakers = participants.filter(
      (p) => p.role === "host" || p.role === "co_host" || p.role === "speaker"
    );
    const listeners = participants.filter((p) => p.role === "listener");

    return (
      <div className="mx-auto max-w-5xl px-4 py-5 space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-rose-400/25 bg-[#140a24]/95 p-4 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleLeaveSpace}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-white/75 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 border border-rose-400/40 px-2 py-0.5 text-[10px] font-black text-rose-200">
                  <Radio className="h-3 w-3 animate-pulse" />
                  {activeSpace.status === "scheduled" ? "SCHEDULED" : "LIVE"}
                </span>
                {activeSpace.locked && <Lock className="h-3.5 w-3.5 text-amber-300" />}
                <h1 className="text-base sm:text-lg font-black text-white truncate">
                  {activeSpace.emoji} {activeSpace.title}
                </h1>
              </div>
              <p className="text-xs text-white/55 truncate mt-0.5">
                Hosted by {activeSpace.hostName} • {participants.length} listening
                {activeSpace.inviteCode ? ` • Code: ${activeSpace.inviteCode}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyShareLink(activeSpace)}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/80 hover:bg-white/10"
            >
              {copiedId === activeSpace.id ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Invite
            </button>

            <button
              type="button"
              onClick={() => setReportOpen(true)}
              aria-label="Report room"
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-white/60 hover:text-amber-300"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
            </button>

            {isHost && (
              <>
                <button
                  type="button"
                  onClick={() => toggleSpaceLock(activeSpace.id, !activeSpace.locked)}
                  className="rounded-xl border border-white/10 bg-white/5 p-2 text-white/75 hover:bg-white/10"
                  title={activeSpace.locked ? "Unlock room" : "Lock room"}
                >
                  {activeSpace.locked ? (
                    <Lock className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await endLiveSpace(activeSpace.id);
                    await handleLeaveSpace();
                  }}
                  className="rounded-xl bg-rose-600/85 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-600"
                >
                  End Space
                </button>
              </>
            )}
          </div>
        </div>

        {/* SFU Real Audio Connection Notice + Live Quality Metrics */}
        {(sfuMessage || livekit.errorMessage || livekit.audioPlaybackBlocked || livekit.connectionState === "connected" || livekit.connectionState === "listening" || livekit.connectionState === "reconnecting") && (
          <div className="space-y-2">
            {(sfuMessage || livekit.errorMessage) && (
              <div
                className={`rounded-2xl border px-4 py-2.5 text-xs ${
                  sfuStatus === "connected" && !livekit.errorMessage
                    ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
                    : "border-amber-400/30 bg-amber-500/15 text-amber-100"
                }`}
              >
                {livekit.errorMessage || sfuMessage}
              </div>
            )}

            {livekit.audioPlaybackBlocked && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-100">
                <span>Browser paused audio playback. Tap to start listening.</span>
                <button
                  type="button"
                  onClick={() => void livekit.enableAudioPlayback()}
                  className="rounded-lg bg-rose-500 px-3 py-1 font-bold text-white hover:bg-rose-400 transition"
                >
                  Enable Audio
                </button>
              </div>
            )}

            {(livekit.connectionState === "connected" ||
              livekit.connectionState === "listening" ||
              livekit.connectionState === "reconnecting") && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2 text-[11px] text-white/70">
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold ${qualityMeta.className}`}>
                  {livekit.connectionState === "reconnecting" ? "Reconnecting..." : qualityMeta.label}
                </span>
                <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-white/60">
                  <span>RTT: {livekit.stats?.rttMs !== null && livekit.stats?.rttMs !== undefined ? `${livekit.stats.rttMs} ms` : "—"}</span>
                  <span>Jitter: {livekit.stats?.jitterMs !== null && livekit.stats?.jitterMs !== undefined ? `${livekit.stats.jitterMs} ms` : "—"}</span>
                  <span>Loss: {livekit.stats?.packetLossPct !== null && livekit.stats?.packetLossPct !== undefined ? `${livekit.stats.packetLossPct}%` : "—"}</span>
                </div>
                {qualityMeta.tip && (
                  <p className="w-full text-[10px] text-amber-200/80">{qualityMeta.tip}</p>
                )}
              </div>
            )}

            {process.env.NODE_ENV !== "production" && (
              <div className="flex flex-wrap gap-3 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 font-mono text-[10px] text-white/50">
                <span>state:{livekit.connectionState}</span>
                <span>micPerm:{livekit.micPermission}</span>
                <span>pub:{livekit.localMicPublished ? "yes" : "no"}</span>
                <span>subs:{livekit.subscribedTrackCount}</span>
                <span>playback:{livekit.audioPlaybackBlocked ? "blocked" : "ok"}</span>
              </div>
            )}
          </div>
        )}

        {/* Stage: Host, Co-hosts & Speakers */}
        <div className="rounded-3xl border border-white/10 bg-[#120922]/90 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-rose-300">
              On Stage ({speakers.length})
            </h2>
            <span className="text-[11px] text-white/45">
              Explicit consent required before any recording
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {speakers.map((p) => (
              <div
                key={p.userId}
                className="relative flex flex-col items-center rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-center"
              >
                <div
                  className={`relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-purple-600 text-xl font-black text-white ${
                    livekit.activeSpeakerIds.includes(p.userId)
                      ? "ring-4 ring-emerald-400 animate-pulse"
                      : !p.isMuted
                      ? "ring-2 ring-emerald-400/50"
                      : ""
                  }`}
                >
                  {p.name.slice(0, 1).toUpperCase()}
                  <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#120922] border border-white/20">
                    {p.isMuted ? (
                      <MicOff className="h-3 w-3 text-rose-300" />
                    ) : (
                      <Mic className="h-3 w-3 text-emerald-300" />
                    )}
                  </span>
                </div>
                <p className="mt-2.5 text-xs font-bold text-white truncate max-w-full">
                  {p.name}
                </p>
                <span className="text-[10px] font-semibold uppercase text-rose-300/80 flex items-center gap-1 mt-0.5">
                  {p.role === "host" && <Crown className="h-3 w-3 text-amber-300" />}
                  {p.role === "co_host" && <Shield className="h-3 w-3 text-purple-300" />}
                  {p.role.replace("_", " ")}
                </span>

                {isModerator && p.userId !== uid && p.role !== "host" && (
                  <div className="mt-2 flex gap-1">
                    <button
                      type="button"
                      onClick={() => setParticipantRole(activeSpace.id, p.userId, "listener")}
                      className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] text-white/75"
                    >
                      Demote
                    </button>
                    <button
                      type="button"
                      onClick={() => kickAndBanParticipant(activeSpace.id, p.userId)}
                      className="rounded-lg bg-rose-500/20 p-1 text-rose-300"
                      title="Remove & ban"
                    >
                      <UserMinus className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Pending Speaker Requests (Host/Co-host) */}
          {isModerator && requests.length > 0 && (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3.5 space-y-2">
              <p className="text-xs font-bold text-amber-200">
                Speaker Requests ({requests.length})
              </p>
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between rounded-xl bg-black/30 px-3 py-2 text-xs"
                >
                  <span className="text-white font-semibold">
                    ✋ {req.userName} wants to speak
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        resolveSpeakerRequest({
                          spaceId: activeSpace.id,
                          targetUserId: req.userId,
                          approve: true,
                          coupleId: activeSpace.coupleId,
                          hostId: uid,
                        })
                      }
                      className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-black"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        resolveSpeakerRequest({
                          spaceId: activeSpace.id,
                          targetUserId: req.userId,
                          approve: false,
                          hostId: uid,
                        })
                      }
                      className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-white/75"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Audience Listeners */}
          <div className="pt-2 border-t border-white/10 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/50">
              Listeners ({listeners.length})
            </h3>
            {listeners.length === 0 ? (
              <p className="text-xs text-white/40">No listeners in the audience yet.</p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {listeners.map((p) => (
                  <div
                    key={p.userId}
                    className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs"
                  >
                    <span className="font-bold text-white">
                      {p.handRaised ? "✋ " : ""}
                      {p.name}
                    </span>
                    {isHost && p.userId !== uid && (
                      <button
                        type="button"
                        onClick={() => setParticipantRole(activeSpace.id, p.userId, "co_host")}
                        className="text-[10px] text-purple-300 hover:underline"
                      >
                        Co-host
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Reactions Strip */}
          {reactions.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
              {reactions.slice(0, 8).map((r) => (
                <span
                  key={r.id}
                  className="rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-[11px] text-white/80"
                >
                  {r.emoji} {r.userName}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Audio Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/10 bg-[#140a24]/95 p-4 backdrop-blur-xl">
          <div className="flex flex-wrap items-center gap-2">
            {canSpeak ? (
              <button
                type="button"
                onClick={handleToggleMute}
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
                  localMuted
                    ? "bg-white/10 text-white border border-white/15"
                    : "bg-emerald-500 text-black shadow-lg"
                }`}
              >
                {localMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {localMuted ? "Unmute Mic" : "Mic Live"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  requestToSpeak({ spaceId: activeSpace.id, userId: uid, userName })
                }
                className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <Hand className="h-4 w-4" />
                Request to Speak
              </button>
            )}

            <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-black/25 p-1">
              {LIVE_SPACE_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleReaction(emoji)}
                  className="rounded-xl px-2 py-1 text-base hover:bg-white/10 transition"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLeaveSpace}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-500/20 border border-rose-400/40 px-4 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
          >
            <PhoneOff className="h-4 w-4" />
            Leave
          </button>
        </div>

        {/* Report Modal */}
        <AnimatePresence>
          {reportOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
            >
              <div className="w-full max-w-sm rounded-3xl border border-amber-400/35 bg-[#160b29] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-white">Report Live Space</h3>
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="text-white/50 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                >
                  <option>Inappropriate audio or conduct</option>
                  <option>Harassment or abuse</option>
                  <option>Spam or scam link</option>
                  <option>Privacy violation</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    await reportLiveSpace({
                      spaceId: activeSpace.id,
                      reporterId: uid,
                      reason: reportReason,
                    });
                    setReportOpen(false);
                  }}
                  className="w-full rounded-xl bg-amber-500 py-2 text-xs font-bold text-black"
                >
                  Submit Report
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ── Live Spaces Directory Hub ──
  const liveNow = spaces.filter((s) => s.status === "live");
  const scheduled = spaces.filter((s) => s.status === "scheduled");

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      {/* Hero Header */}
      <div className="rounded-3xl border border-rose-400/25 bg-gradient-to-br from-rose-500/15 via-purple-500/10 to-black/40 p-6 backdrop-blur-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 border border-rose-400/35 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-rose-200">
            <Radio className="h-3 w-3 animate-pulse" /> Social Audio
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-black text-white">
            Live Spaces
          </h1>
          <p className="text-xs sm:text-sm text-white/60 mt-1">
            Real-time voice hangouts for couples and friends — powered by WebRTC SFU (LiveKit).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-purple-600 px-5 py-3 text-xs sm:text-sm font-bold text-white shadow-lg hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          Create a Space
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 p-3.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Live Now */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
          <Radio className="h-3.5 w-3.5" /> Live Now ({liveNow.length})
        </h2>

        {!loaded ? (
          <p className="text-xs text-white/50">Loading live spaces...</p>
        ) : liveNow.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-xs text-white/50">
            No active live spaces right now. Start one for you and {partner?.name || "your friends"}!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {liveNow.map((s) => (
              <div
                key={s.id}
                className="rounded-3xl border border-rose-400/25 bg-white/[0.04] p-5 space-y-3 backdrop-blur-xl"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-rose-300">
                      {s.emoji} {s.visibility}
                    </span>
                    <h3 className="text-base font-black text-white mt-0.5">
                      {s.title}
                    </h3>
                    <p className="text-xs text-white/55 mt-0.5">{s.description}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/80 shrink-0">
                    <Users className="h-3 w-3" /> {s.participantCount || 0}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-xs text-white/60">Host: {s.hostName}</span>
                  <button
                    type="button"
                    onClick={() => handleJoinSpace(s)}
                    className="rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 px-4 py-2 text-xs font-bold text-white"
                  >
                    Join Room
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Scheduled Spaces */}
      {scheduled.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5" /> Upcoming Spaces ({scheduled.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scheduled.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl border border-purple-400/25 bg-purple-500/10 p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-bold text-white">
                    {s.emoji} {s.title}
                  </p>
                  <p className="text-[11px] text-white/60">
                    Starts {formatTimestamp(s.scheduledAt, "MMM d, h:mm a")} • Host: {s.hostName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleJoinSpace(s)}
                  className="rounded-xl border border-purple-400/40 bg-purple-500/20 px-3 py-1.5 text-xs font-bold text-purple-100"
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Create Space Modal */}
      <AnimatePresence>
        {createOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          >
            <motion.form
              initial={{ scale: 0.94, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onSubmit={handleCreateSpace}
              className="relative w-full max-w-md rounded-3xl border border-rose-400/30 bg-[#140a24] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="absolute right-4 top-4 text-white/45 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>

              <h3 className="text-lg font-black text-white">Start a Live Space</h3>

              <input
                type="text"
                required
                maxLength={60}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Space title (e.g. Late Night Talks)"
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm text-white"
              />
              <textarea
                rows={2}
                maxLength={160}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What are you talking about?"
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2 text-xs text-white"
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-white/50 block mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                  >
                    {LIVE_SPACE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.emoji} {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase text-white/50 block mb-1">
                    Visibility
                  </label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as LiveSpaceVisibility)}
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="private">Private (Invite)</option>
                    <option value="friends">Friends Only</option>
                    <option value="public">Public</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-white/50 block mb-1">
                    Max Participants
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={100}
                    value={maxParticipants}
                    onChange={(e) => setMaxParticipants(Number(e.target.value) || 12)}
                    className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-white/50 block mb-1">
                    Schedule (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledAtInput}
                    onChange={(e) => setScheduledAtInput(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-black/35 px-2 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creating || !title.trim()}
                className="w-full rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 py-3 text-sm font-bold text-white disabled:opacity-45"
              >
                {creating ? "Creating..." : scheduledAtInput ? "Schedule Space" : "Go Live Now"}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
