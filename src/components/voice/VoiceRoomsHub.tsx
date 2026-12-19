"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarHeart,
  FolderHeart,
  Heart,
  Lock,
  Mic,
  Pause,
  Play,
  Plus,
  Repeat,
  Send,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getPartnerProfile } from "@/lib/firestore";
import {
  addVoiceTextReply,
  cancelScheduledVoiceMessage,
  createVoiceAlbum,
  createVoiceRecordingRecord,
  deleteVoiceRecording,
  markVoiceRecordingListened,
  requestSignedVoicePlaybackUrl,
  subscribeToVoiceAlbums,
  subscribeToVoiceRecordings,
  subscribeToVoiceReplies,
  toggleVoiceFavourite,
  toggleVoiceReaction,
  uploadPrivateVoiceMemory,
} from "@/lib/voiceRooms";
import { formatAudioDuration } from "@/lib/roomsPure";
import { formatTimestamp } from "@/lib/utils";
import {
  VOICE_CATEGORIES,
  VOICE_PLAYBACK_SPEEDS,
  type VoiceAlbum,
  type VoiceRecording,
  type VoiceReply,
} from "@/types/voiceRooms";
import type { UserProfile } from "@/types";

export function VoiceRoomsHub() {
  const { user, profile, loading: authLoading } = useAuth();
  const [partner, setPartner] = useState<UserProfile | null>(null);
  const [tab, setTab] = useState<"timeline" | "favourites" | "albums" | "scheduled" | "studio">("timeline");

  const [recordings, setRecordings] = useState<VoiceRecording[]>([]);
  const [albums, setAlbums] = useState<VoiceAlbum[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Audio Player state
  const [activeRecId, setActiveRecId] = useState<string | null>(null);
  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<number>(1);
  const [volume, setVolume] = useState<number>(1);
  const [muted, setMuted] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const listenedMarkedRef = useRef<Set<string>>(new Set());

  // Replies
  const [replies, setReplies] = useState<VoiceReply[]>([]);
  const [replyDraft, setReplyDraft] = useState("");

  // Recording Studio state
  const [recState, setRecState] = useState<"idle" | "recording" | "paused" | "preview">("idle");
  const [recElapsed, setRecElapsed] = useState(0);
  const [recBlob, setRecBlob] = useState<Blob | null>(null);
  const [recPreviewUrl, setRecPreviewUrl] = useState<string | null>(null);
  const [recMime, setRecMime] = useState("audio/webm");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("love_messages");
  const [scheduledDate, setScheduledDate] = useState("");
  const [uploading, setUploading] = useState(false);

  // Album create
  const [newAlbumName, setNewAlbumName] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const uid = user?.uid ?? null;
  const coupleId = profile?.coupleId ?? null;
  const userName = profile?.name || user?.displayName || "You";

  useEffect(() => {
    if (!uid || !coupleId) return;
    getPartnerProfile(coupleId, uid)
      .then((p) => p && setPartner(p))
      .catch(() => {});

    const unsubR = subscribeToVoiceRecordings(
      coupleId,
      setRecordings,
      () =>
        setError(
          "Could not load voice recordings yet. Publish updated Firestore rules when ready."
        )
    );
    const unsubA = subscribeToVoiceAlbums(coupleId, setAlbums);
    return () => {
      unsubR();
      unsubA();
    };
  }, [uid, coupleId]);

  useEffect(() => {
    if (!activeRecId || !coupleId) return;
    const unsub = subscribeToVoiceReplies(activeRecId, coupleId, setReplies);
    return () => unsub();
  }, [activeRecId, coupleId]);

  // Clean up recording streams on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (recPreviewUrl) URL.revokeObjectURL(recPreviewUrl);
    };
  }, [recPreviewUrl]);

  const activeRecording = useMemo(
    () => recordings.find((r) => r.id === activeRecId) ?? null,
    [recordings, activeRecId]
  );

  const visibleRecordings = useMemo(() => {
    const ready = recordings.filter((r) => r.status === "ready");
    if (tab === "favourites") {
      return ready.filter((r) => (r.favouriteBy || []).includes(uid || ""));
    }
    if (tab === "scheduled") {
      return recordings.filter((r) => r.status === "scheduled");
    }
    return ready;
  }, [recordings, tab, uid]);

  const selectAndPlay = async (rec: VoiceRecording) => {
    setError(null);
    setActiveRecId(rec.id);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(rec.durationSec || 0);

    let url = rec.audioUrl;
    try {
      url = await requestSignedVoicePlaybackUrl(rec.storageAssetId, rec.audioFormat);
    } catch {
      // Fallback to stored URL only if signed URL endpoint isn't configured in dev
    }
    setPlaybackUrl(url);
    setTimeout(() => {
      if (audioElRef.current) {
        audioElRef.current.playbackRate = speed;
        audioElRef.current.volume = muted ? 0 : volume;
        audioElRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {});
      }
    }, 60);
  };

  const handleTimeUpdate = () => {
    const el = audioElRef.current;
    if (!el || !activeRecId || !uid) return;
    setCurrentTime(el.currentTime);
    setDuration(el.duration || duration);

    // Mark as listened ONLY after genuine playback (>= 3s or >= 25%)
    const threshold = Math.min(3, (el.duration || 10) * 0.25);
    if (el.currentTime >= threshold && !listenedMarkedRef.current.has(activeRecId)) {
      listenedMarkedRef.current.add(activeRecId);
      markVoiceRecordingListened(activeRecId, uid).catch(() => {});
    }
  };

  const jumpTrack = (delta: number) => {
    if (!activeRecording || visibleRecordings.length === 0) return;
    const idx = visibleRecordings.findIndex((r) => r.id === activeRecording.id);
    const nextIdx = (idx + delta + visibleRecordings.length) % visibleRecordings.length;
    selectAndPlay(visibleRecordings[nextIdx]);
  };

  // Studio controls
  const startRecording = async () => {
    setError(null);
    setNotice(null);
    try {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("Audio recording is not supported in this browser.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "audio/webm";

      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported(mime) ? mime : undefined,
      });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mime });
        setRecMime(recorder.mimeType || mime);
        setRecBlob(blob);
        setRecPreviewUrl(URL.createObjectURL(blob));
        setRecState("preview");
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) clearInterval(timerRef.current);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecState("recording");
      setRecElapsed(0);
      timerRef.current = setInterval(() => setRecElapsed((s) => s + 1), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Microphone access denied.");
    }
  };

  const pauseOrResumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (recState === "recording") {
      rec.pause();
      if (timerRef.current) clearInterval(timerRef.current);
      setRecState("paused");
    } else if (recState === "paused") {
      rec.resume();
      timerRef.current = setInterval(() => setRecElapsed((s) => s + 1), 1000);
      setRecState("recording");
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
  };

  const resetStudio = () => {
    if (recPreviewUrl) URL.revokeObjectURL(recPreviewUrl);
    setRecPreviewUrl(null);
    setRecBlob(null);
    setRecElapsed(0);
    setRecState("idle");
  };

  const handleUploadRecording = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recBlob || !coupleId || !uid || !title.trim()) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const uploaded = await uploadPrivateVoiceMemory({
        coupleId,
        blob: recBlob,
        mimeType: recMime,
      });
      await createVoiceRecordingRecord({
        coupleId,
        senderId: uid,
        senderName: userName,
        partnerId: partner?.uid,
        title,
        description,
        category,
        storageAssetId: uploaded.storageAssetId,
        audioUrl: uploaded.audioUrl,
        audioFormat: uploaded.format,
        durationSec: Math.max(1, recElapsed),
        fileSizeBytes: uploaded.sizeBytes,
        scheduledAt: scheduledDate ? new Date(scheduledDate) : null,
      });
      resetStudio();
      setTitle("");
      setDescription("");
      setScheduledDate("");
      setNotice(
        scheduledDate
          ? "Voice surprise scheduled securely! 💌"
          : "Private voice memory saved! 💕"
      );
      setTab("timeline");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not upload voice memory."
      );
    } finally {
      setUploading(false);
    }
  };

  if (authLoading || !uid) return null;

  if (!coupleId) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-3">
        <Lock className="h-10 w-10 text-amber-300 mx-auto" />
        <h1 className="text-xl font-black text-white">Our Voice Rooms</h1>
        <p className="text-xs text-white/60">
          Connect with your partner first to unlock your private shared voice-memory library.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      {/* Warm Nostalgic Header */}
      <div className="rounded-3xl border border-amber-400/25 bg-gradient-to-br from-amber-500/15 via-rose-500/10 to-[#1a0d22] p-6 backdrop-blur-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/35 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-amber-200">
            <Lock className="h-3 w-3" /> Couple-Only Audio Memories
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-black text-white">
            Our Voice Rooms
          </h1>
          <p className="text-xs sm:text-sm text-white/65 mt-1">
            Record today, replay forever — private voice keepsakes with {partner?.name || "your partner"}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTab("studio")}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 px-5 py-3 text-xs sm:text-sm font-bold text-white shadow-lg"
        >
          <Mic className="h-4 w-4" />
          New Voice Memory
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "timeline" as const, label: "Timeline" },
          { id: "favourites" as const, label: "Favourites" },
          { id: "albums" as const, label: "Albums" },
          { id: "scheduled" as const, label: "Scheduled Surprises" },
          { id: "studio" as const, label: "Record Studio" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              tab === t.id
                ? "border-amber-400/50 bg-amber-500/20 text-amber-100"
                : "border-white/10 bg-white/[0.04] text-white/65 hover:bg-white/10"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 p-3.5 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 p-3.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {/* Recording Studio */}
      {tab === "studio" && (
        <form
          onSubmit={handleUploadRecording}
          className="rounded-3xl border border-amber-400/25 bg-[#180d22]/95 p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-white">Voice Recording Studio</h2>
            <span className="text-xs font-mono text-amber-200">
              {formatAudioDuration(recElapsed)}
            </span>
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/35 p-5 flex flex-col items-center gap-4">
            {recState === "idle" && (
              <button
                type="button"
                onClick={startRecording}
                className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-xl hover:scale-105 transition"
              >
                <Mic className="h-7 w-7" />
              </button>
            )}

            {(recState === "recording" || recState === "paused") && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={pauseOrResumeRecording}
                  className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white"
                >
                  {recState === "recording" ? "Pause" : "Resume"}
                </button>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white"
                >
                  <Square className="h-3.5 w-3.5 fill-current" /> Stop
                </button>
              </div>
            )}

            {recState === "preview" && recPreviewUrl && (
              <div className="w-full space-y-3">
                <audio controls src={recPreviewUrl} className="w-full" />
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={resetStudio}
                    className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/75"
                  >
                    Retake / Delete
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] text-white/50 text-center">
              Private consent: Recordings are stored as authenticated assets visible only to you and {partner?.name || "your partner"}.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (e.g. Good Morning Love)"
              className="rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-xs text-white"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 text-xs text-white"
            >
              {VOICE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.label}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional note or memory context..."
            className="w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2 text-xs text-white"
          />

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs text-white/65 flex items-center gap-2">
              <CalendarHeart className="h-4 w-4 text-rose-300" />
              Schedule Surprise (optional):
              <input
                type="datetime-local"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-xs text-white"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={!recBlob || uploading || !title.trim()}
            className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 py-3 text-sm font-bold text-white disabled:opacity-45"
          >
            {uploading ? "Uploading Privately..." : scheduledDate ? "Schedule Voice Surprise" : "Save Voice Memory"}
          </button>
        </form>
      )}

      {/* Albums Tab */}
      {tab === "albums" && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newAlbumName.trim()) return;
              await createVoiceAlbum({
                coupleId,
                name: newAlbumName,
                emoji: "💌",
                createdBy: uid,
              });
              setNewAlbumName("");
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newAlbumName}
              onChange={(e) => setNewAlbumName(e.target.value)}
              placeholder="New album name (e.g. Birthday Wishes)"
              className="flex-1 rounded-xl border border-white/15 bg-black/35 px-3.5 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-black"
            >
              <Plus className="h-3.5 w-3.5" /> Create
            </button>
          </form>

          {albums.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-xs text-white/50">
              No voice albums yet. Create one to organize your favourite recordings!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {albums.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl border border-amber-400/20 bg-white/[0.04] p-4 space-y-1"
                >
                  <FolderHeart className="h-5 w-5 text-amber-300" />
                  <p className="text-sm font-bold text-white">{a.name}</p>
                  <p className="text-[11px] text-white/50">
                    {(a.recordingIds || []).length} recordings
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Timeline / Favourites / Scheduled List */}
      {(tab === "timeline" || tab === "favourites" || tab === "scheduled") && (
        <div className="space-y-3">
          {visibleRecordings.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-xs text-white/50">
              No voice memories here yet. Tap &quot;New Voice Memory&quot; to record your first message!
            </div>
          ) : (
            visibleRecordings.map((rec) => {
              const cat = VOICE_CATEGORIES.find((c) => c.id === rec.category);
              const isFav = (rec.favouriteBy || []).includes(uid);
              const isCurrent = activeRecId === rec.id;

              return (
                <motion.div
                  key={rec.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`rounded-2xl border p-4 space-y-3 transition ${
                    isCurrent
                      ? "border-amber-400/50 bg-amber-500/10"
                      : "border-white/10 bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => selectAndPlay(rec)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-500 to-rose-500 text-white shadow"
                      >
                        {isCurrent && isPlaying ? (
                          <Pause className="h-5 w-5" />
                        ) : (
                          <Play className="h-5 w-5" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <p className="text-sm font-black text-white truncate">
                          {cat?.emoji} {rec.title}
                        </p>
                        <p className="text-[11px] text-white/55">
                          {rec.senderName} • {formatAudioDuration(rec.durationSec)} •{" "}
                          {formatTimestamp(rec.createdAt, "MMM d, h:mm a")}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleVoiceFavourite(rec.id, uid, isFav)}
                        className={`rounded-lg p-1.5 ${
                          isFav ? "text-rose-400" : "text-white/45 hover:text-white"
                        }`}
                      >
                        <Heart className="h-4 w-4" fill={isFav ? "currentColor" : "none"} />
                      </button>
                      {rec.status === "scheduled" && rec.senderId === uid && (
                        <button
                          type="button"
                          onClick={() => cancelScheduledVoiceMessage(rec.id)}
                          className="rounded-lg bg-white/10 px-2 py-1 text-[10px] text-amber-200"
                        >
                          Cancel
                        </button>
                      )}
                      {rec.senderId === uid && (
                        <button
                          type="button"
                          onClick={() => deleteVoiceRecording(rec.id)}
                          className="rounded-lg p-1.5 text-white/45 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {rec.description && (
                    <p className="text-xs text-white/70">{rec.description}</p>
                  )}

                  {/* Quick Reactions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {["❤️", "🥹", "😂", "💕"].map((emoji) => {
                      const count = (rec.reactions?.[emoji] || []).length;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => toggleVoiceReaction(rec.id, emoji, uid)}
                          className="rounded-full border border-white/10 bg-white/[0.04] hover:bg-white/10 px-2 py-0.5 text-[11px] text-white/80"
                        >
                          {emoji} {count > 0 ? count : ""}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      )}

      {/* Persistent Full-Featured Player Bar */}
      {activeRecording && playbackUrl && (
        <div className="rounded-3xl border border-amber-400/35 bg-[#160b24]/95 p-4 space-y-3 shadow-2xl backdrop-blur-xl">
          <audio
            ref={audioElRef}
            src={playbackUrl}
            loop={repeat}
            onTimeUpdate={handleTimeUpdate}
            onEnded={() => setIsPlaying(false)}
            className="hidden"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-black text-white truncate">
                Now Playing: {activeRecording.title}
              </p>
              <p className="text-[11px] font-mono text-amber-200/80">
                {formatAudioDuration(currentTime)} / {formatAudioDuration(duration)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => jumpTrack(-1)}
                className="p-1.5 text-white/70 hover:text-white"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const el = audioElRef.current;
                  if (!el) return;
                  if (isPlaying) {
                    el.pause();
                    setIsPlaying(false);
                  } else {
                    el.play().then(() => setIsPlaying(true)).catch(() => {});
                  }
                }}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500 text-black"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => jumpTrack(1)}
                className="p-1.5 text-white/70 hover:text-white"
              >
                <SkipForward className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setRepeat((r) => !r)}
                className={`p-1.5 ${repeat ? "text-emerald-300" : "text-white/50"}`}
              >
                <Repeat className="h-4 w-4" />
              </button>
              <select
                value={speed}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSpeed(val);
                  if (audioElRef.current) audioElRef.current.playbackRate = val;
                }}
                className="rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-[11px] text-white"
              >
                {VOICE_PLAYBACK_SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s}x
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  if (audioElRef.current) audioElRef.current.volume = next ? 0 : volume;
                }}
                className="p-1.5 text-white/70 hover:text-white"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  setMuted(v === 0);
                  if (audioElRef.current) audioElRef.current.volume = v;
                }}
                className="w-16 accent-amber-400"
              />
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(duration, 1)}
            step={0.1}
            value={currentTime}
            onChange={(e) => {
              const t = Number(e.target.value);
              setCurrentTime(t);
              if (audioElRef.current) audioElRef.current.currentTime = t;
            }}
            className="w-full accent-amber-400"
          />

          {/* Replies Thread */}
          <div className="pt-2 border-t border-white/10 space-y-2">
            {replies.map((rp) => (
              <div key={rp.id} className="text-xs text-white/80">
                <strong className="text-rose-200">{rp.senderName}:</strong> {rp.text}
              </div>
            ))}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!replyDraft.trim()) return;
                await addVoiceTextReply({
                  recordingId: activeRecording.id,
                  coupleId,
                  senderId: uid,
                  senderName: userName,
                  recipientId: partner?.uid,
                  text: replyDraft,
                });
                setReplyDraft("");
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={replyDraft}
                onChange={(e) => setReplyDraft(e.target.value)}
                placeholder="Write a sweet reply..."
                className="flex-1 rounded-xl border border-white/15 bg-black/35 px-3 py-1.5 text-xs text-white"
              />
              <button
                type="submit"
                className="rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-bold text-white inline-flex items-center gap-1"
              >
                <Send className="h-3 w-3" /> Reply
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
