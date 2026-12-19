"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, KeyRound, Lock, Plus, Sparkles, X } from "lucide-react";
import { ROOM_THEMES, type RoomThemeId } from "@/types/rooms";
import { createPrivateRoom, joinRoomByInviteCode } from "@/lib/rooms";
import { uploadChatImage } from "@/lib/roomsStorage";
import { normalizeInviteCode } from "@/lib/roomsPure";

interface CreateRoomModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  userName: string;
  coupleId?: string | null;
  partnerId?: string;
  partnerName?: string;
  onCreated: (roomId: string) => void;
}

export function CreateRoomModal({
  open,
  onClose,
  userId,
  userName,
  coupleId,
  partnerId,
  partnerName,
  onCreated,
}: CreateRoomModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [theme, setTheme] = useState<RoomThemeId>("romantic_rose");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [invitePartner, setInvitePartner] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setError(null);
    try {
      const uploaded = await uploadChatImage(file);
      setAvatarUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload image.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || uploadingAvatar) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createPrivateRoom({
        ownerId: userId,
        ownerName: userName,
        name,
        description,
        avatarUrl,
        theme,
        isPrivate: true,
        coupleId,
        partnerId,
        partnerName,
        invitePartner: Boolean(partnerId && invitePartner),
      });
      setName("");
      setDescription("");
      setAvatarUrl(null);
      onCreated(res.roomId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create room.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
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
            onSubmit={handleSubmit}
            className="relative w-full max-w-md rounded-3xl border border-rose-400/30 bg-[#140a24] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close create room dialog"
              className="absolute right-4 top-4 rounded-full p-1 text-white/45 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/30 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-200">
                <Lock className="h-3 w-3" /> Private Room
              </span>
              <h3 className="mt-2 text-lg font-black text-white">
                Create a Private Room
              </h3>
              <p className="text-xs text-white/55">
                Start a dedicated space for conversations, voice notes, shared media &amp; games.
              </p>
            </div>

            {/* Room Avatar Picker */}
            <div className="flex items-center gap-3">
              <label className="relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-rose-400/40 bg-white/5 hover:bg-white/10 transition">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt="Room avatar preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImagePlus className="h-5 w-5 text-rose-300" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarUpload}
                />
              </label>
              <div className="text-xs">
                <p className="font-bold text-white">
                  {uploadingAvatar ? "Uploading room photo..." : "Room Cover Photo"}
                </p>
                <p className="text-[11px] text-white/50">
                  Optional image (JPG/PNG/WebP)
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-white/60">
                  Room Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={48}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Late Night Talks, Date Planner"
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm text-white focus:border-rose-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-white/60">
                  Description
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this private room for?"
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm text-white focus:border-rose-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold text-white/60">
                  Room Theme
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {ROOM_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTheme(t.id)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        theme === t.id
                          ? "border-white bg-white/15 text-white"
                          : "border-white/10 bg-black/25 text-white/65 hover:bg-white/10"
                      }`}
                    >
                      <span
                        className={`h-3.5 w-3.5 rounded-full bg-gradient-to-br ${t.accentClass}`}
                      />
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {partnerId && (
                <label className="flex items-center gap-2.5 rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 cursor-pointer text-xs text-white/85">
                  <input
                    type="checkbox"
                    checked={invitePartner}
                    onChange={(e) => setInvitePartner(e.target.checked)}
                    className="h-4 w-4 accent-rose-500 rounded"
                  />
                  <span>
                    Add <strong>{partnerName || "your partner"}</strong> immediately &amp; send invite notification
                  </span>
                </label>
              )}
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={busy || uploadingAvatar || !name.trim()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 py-3 text-sm font-bold text-white shadow-lg hover:opacity-95 disabled:opacity-45"
            >
              <Plus className="h-4 w-4" />
              {busy ? "Creating Room..." : "Create Private Room"}
            </button>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface JoinRoomModalProps {
  open: boolean;
  initialCode?: string;
  onClose: () => void;
  userId: string;
  userName: string;
  onJoined: (roomId: string) => void;
}

export function JoinRoomModal({
  open,
  initialCode = "",
  onClose,
  userId,
  userName,
  onJoined,
}: JoinRoomModalProps) {
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await joinRoomByInviteCode({
        code,
        userId,
        userName,
      });
      setCode("");
      onJoined(res.roomId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join room.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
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
            onSubmit={handleJoin}
            className="relative w-full max-w-sm rounded-3xl border border-purple-400/30 bg-[#140a24] p-6 space-y-4 shadow-2xl"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close join room dialog"
              className="absolute right-4 top-4 rounded-full p-1 text-white/45 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/30 bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-bold text-purple-200">
                <KeyRound className="h-3 w-3" /> Invite Code
              </span>
              <h3 className="mt-2 text-lg font-black text-white">
                Join a Private Room
              </h3>
              <p className="text-xs text-white/55">
                Enter the 6-character invite code shared by your partner.
              </p>
            </div>

            <input
              type="text"
              required
              maxLength={10}
              value={code}
              onChange={(e) => setCode(normalizeInviteCode(e.target.value))}
              placeholder="e.g. X7K9P2"
              className="w-full rounded-xl border border-white/15 bg-black/35 px-4 py-3 text-center text-lg font-mono font-bold tracking-[0.25em] text-white uppercase focus:border-purple-400 focus:outline-none"
            />

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={busy || normalizeInviteCode(code).length < 4}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 to-rose-500 py-3 text-sm font-bold text-white shadow-lg hover:opacity-95 disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4" />
              {busy ? "Joining..." : "Join Room"}
            </button>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
