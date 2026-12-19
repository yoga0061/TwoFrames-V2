"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  History,
  ImagePlus,
  Images,
  LogOut,
  Palette,
  Pin,
  Shield,
  StickyNote,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  ROOM_BACKGROUNDS,
  ROOM_THEMES,
  type ChatAttachment,
  type ChatMessage,
  type ChatRoom,
  type ChatRoomMember,
  type ChatRoomSettings,
  type RoomBackgroundId,
  type RoomRole,
  type RoomThemeId,
} from "@/types/rooms";
import {
  deletePrivateRoom,
  leavePrivateRoom,
  togglePinRoomMessage,
  updateRoomAppearance,
  updateRoomMemberRole,
  updateRoomProfileDetails,
  updateRoomSharedNotes,
} from "@/lib/rooms";
import { uploadChatImage } from "@/lib/roomsStorage";
import { formatTimestamp, getOptimizedCloudinaryUrl } from "@/lib/utils";

interface RoomDetailsPanelProps {
  room: ChatRoom;
  members: ChatRoomMember[];
  settings: ChatRoomSettings | null;
  attachments: ChatAttachment[];
  pinnedMessage: ChatMessage | null;
  userId: string;
  userName: string;
  onClose: () => void;
  onLeftOrDeleted: () => void;
  onOpenImage: (url: string) => void;
}

export function RoomDetailsPanel({
  room,
  members,
  settings,
  attachments,
  pinnedMessage,
  userId,
  userName,
  onClose,
  onLeftOrDeleted,
  onOpenImage,
}: RoomDetailsPanelProps) {
  const [tab, setTab] = useState<"info" | "notes" | "media" | "theme">("info");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [notesDraft, setNotesDraft] = useState(settings?.sharedNotes || "");
  const [notesSyncedForRoom, setNotesSyncedForRoom] = useState(room.id);
  const [savingNotes, setSavingNotes] = useState(false);
  const [roomNameDraft, setRoomNameDraft] = useState(room.name);
  const [roomDescDraft, setRoomDescDraft] = useState(room.description);
  const [editingRoom, setEditingRoom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (notesSyncedForRoom !== room.id) {
    setNotesSyncedForRoom(room.id);
    setNotesDraft(settings?.sharedNotes || "");
    setRoomNameDraft(room.name);
    setRoomDescDraft(room.description);
  }

  const myMember = members.find((m) => m.userId === userId);
  const isOwner = room.ownerId === userId;
  const isAdmin = isOwner || myMember?.role === "admin";

  const copyCode = () => {
    navigator.clipboard.writeText(room.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyInviteLink = () => {
    const link = `${window.location.origin}/rooms?join=${room.inviteCode}`;
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    setError(null);
    try {
      await updateRoomSharedNotes({
        roomId: room.id,
        sharedNotes: notesDraft,
        actorName: userName,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save notes.");
    } finally {
      setSavingNotes(false);
    }
  };

  const handleThemeChange = async (
    theme: RoomThemeId,
    customBackground: RoomBackgroundId,
    customBackgroundUrl?: string | null
  ) => {
    setBusy(true);
    setError(null);
    try {
      await updateRoomAppearance({
        roomId: room.id,
        theme,
        customBackground,
        customBackgroundUrl:
          customBackgroundUrl === undefined
            ? room.customBackgroundUrl
            : customBackgroundUrl,
        actorName: userName,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update room theme.");
    } finally {
      setBusy(false);
    }
  };

  const handleCustomBgUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const uploaded = await uploadChatImage(file);
      await handleThemeChange(
        room.theme,
        room.customBackground || "default",
        uploaded.url
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not upload background."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRoomInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomNameDraft.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await updateRoomProfileDetails({
        roomId: room.id,
        name: roomNameDraft,
        description: roomDescDraft,
        actorName: userName,
      });
      setEditingRoom(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update room.");
    } finally {
      setBusy(false);
    }
  };

  const handleRoleToggle = async (member: ChatRoomMember) => {
    if (!isOwner || member.userId === userId) return;
    const nextRole: RoomRole = member.role === "admin" ? "member" : "admin";
    await updateRoomMemberRole({
      roomId: room.id,
      targetUserId: member.userId,
      role: nextRole,
    }).catch(() => {});
  };

  const handleLeave = async () => {
    setBusy(true);
    setError(null);
    try {
      await leavePrivateRoom({ roomId: room.id, userId, userName });
      onLeftOrDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not leave room.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!isOwner) return;
    setBusy(true);
    setError(null);
    try {
      await deletePrivateRoom({
        roomId: room.id,
        inviteCode: room.inviteCode,
        userId,
      });
      onLeftOrDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete room.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col border-l border-white/10 bg-[#120922]/95 backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <h3 className="text-sm font-black text-white">Room Space</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close room info"
          className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="grid grid-cols-4 gap-1 border-b border-white/10 p-2 text-[11px] font-bold">
        {[
          { id: "info" as const, label: "Members", icon: Users },
          { id: "notes" as const, label: "Notes", icon: StickyNote },
          { id: "media" as const, label: "Gallery", icon: Images },
          { id: "theme" as const, label: "Theme", icon: Palette },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 transition ${
              tab === id
                ? "bg-rose-500/20 text-rose-200 border border-rose-400/30"
                : "text-white/55 hover:bg-white/5"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 p-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {tab === "info" && (
          <>
            {/* Room Summary / Edit */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-3">
              {editingRoom ? (
                <form onSubmit={handleSaveRoomInfo} className="space-y-2">
                  <input
                    type="text"
                    value={roomNameDraft}
                    onChange={(e) => setRoomNameDraft(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={roomDescDraft}
                    onChange={(e) => setRoomDescDraft(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-1.5 text-xs text-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-rose-500 px-3 py-1 text-xs font-bold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingRoom(false)}
                      className="rounded-lg bg-white/10 px-3 py-1 text-xs text-white/75"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-black text-white">{room.name}</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        {room.description}
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setEditingRoom(true)}
                        className="text-[11px] font-semibold text-rose-300 hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* Invite Code & Shareable Link */}
              <div className="rounded-xl border border-rose-400/25 bg-black/30 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                    Room Invite Code
                  </span>
                  <span className="font-mono text-xs font-black tracking-widest text-rose-300">
                    {room.inviteCode}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={copyCode}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 py-1.5 text-[11px] font-bold text-white"
                  >
                    {copiedCode ? (
                      <Check className="h-3 w-3 text-emerald-300" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedCode ? "Copied" : "Copy Code"}
                  </button>
                  <button
                    type="button"
                    onClick={copyInviteLink}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 py-1.5 text-[11px] font-bold text-rose-200"
                  >
                    {copiedLink ? (
                      <Check className="h-3 w-3 text-emerald-300" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedLink ? "Link Copied" : "Invite Link"}
                  </button>
                </div>
              </div>
            </div>

            {/* Members & Roles */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/45">
                Members ({members.length})
              </p>
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-purple-600 text-[11px] font-black text-white">
                      {m.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        {m.name} {m.userId === userId ? "(You)" : ""}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[10px] capitalize text-rose-300">
                        <Shield className="h-2.5 w-2.5" /> {m.role}
                      </span>
                    </div>
                  </div>
                  {isOwner && m.userId !== userId && (
                    <button
                      type="button"
                      onClick={() => handleRoleToggle(m)}
                      className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-semibold text-white/70 hover:bg-white/10"
                    >
                      {m.role === "admin" ? "Make Member" : "Make Admin"}
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Room Actions */}
            <div className="pt-2 space-y-2">
              {!isOwner || members.length <= 1 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLeave}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/15 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Leave Room
                </button>
              ) : null}
              {isOwner && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDelete}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/15 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Private Room
                </button>
              )}
            </div>
          </>
        )}

        {tab === "notes" && (
          <div className="space-y-4">
            {/* Pinned Message Box */}
            <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-200">
                  <Pin className="h-3.5 w-3.5" /> Pinned Message
                </span>
                {pinnedMessage && (
                  <button
                    type="button"
                    onClick={() =>
                      togglePinRoomMessage({
                        roomId: room.id,
                        messageId: null,
                        actorName: userName,
                      })
                    }
                    className="text-[10px] text-white/60 hover:text-white"
                  >
                    Unpin
                  </button>
                )}
              </div>
              {pinnedMessage ? (
                <p className="text-xs text-white/85">
                  <strong>{pinnedMessage.senderName}:</strong>{" "}
                  {pinnedMessage.text || "(Media attachment)"}
                </p>
              ) : (
                <p className="text-xs text-white/50">
                  Pin any favorite message directly from the chat bubbles.
                </p>
              )}
            </div>

            {/* Shared Notepad */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-white/55 block">
                Shared Room Notes
              </label>
              <textarea
                rows={7}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Write date ideas, bucket list items, reminders, or love notes..."
                className="w-full rounded-2xl border border-white/15 bg-black/35 p-3 text-xs text-white leading-relaxed focus:border-rose-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={savingNotes}
                onClick={handleSaveNotes}
                className="w-full rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 py-2 text-xs font-bold text-white shadow-lg disabled:opacity-45"
              >
                {savingNotes ? "Saving..." : "Save Shared Notes"}
              </button>
            </div>
          </div>
        )}

        {tab === "media" && (
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/45">
              Shared Room Media ({attachments.length})
            </p>
            {attachments.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-white/45">
                Photos and voice notes shared in this room appear here automatically.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {attachments.map((att) =>
                  att.kind === "image" ? (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => onOpenImage(att.url)}
                      className="aspect-square overflow-hidden rounded-xl border border-white/10 bg-black/30"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getOptimizedCloudinaryUrl(att.url, 320)}
                        alt="Room shared memory"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ) : (
                    <div
                      key={att.id}
                      className="col-span-2 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 space-y-1"
                    >
                      <span className="text-[10px] font-bold text-rose-200 block">
                        Voice Note •{" "}
                        {formatTimestamp(att.createdAt, "MMM d, h:mm a")}
                      </span>
                      <audio controls src={att.url} className="w-full h-8" />
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        )}

        {tab === "theme" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/45">
                Color Theme
              </p>
              <div className="grid grid-cols-2 gap-2">
                {ROOM_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleThemeChange(
                        t.id,
                        room.customBackground || "default"
                      )
                    }
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] font-bold ${
                      room.theme === t.id
                        ? "border-white bg-white/15 text-white"
                        : "border-white/10 bg-white/[0.03] text-white/65"
                    }`}
                  >
                    <span
                      className={`h-3 w-3 rounded-full bg-gradient-to-br ${t.accentClass}`}
                    />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/45">
                Chat Backdrop
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {ROOM_BACKGROUNDS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    disabled={busy}
                    onClick={() => handleThemeChange(room.theme, bg.id, null)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold ${
                      room.customBackground === bg.id &&
                      !room.customBackgroundUrl
                        ? "border-rose-400 bg-rose-500/15 text-white"
                        : "border-white/10 bg-white/[0.03] text-white/70"
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>

              <label className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/[0.03] py-2.5 text-xs font-bold text-white/80 cursor-pointer hover:bg-white/[0.06]">
                <ImagePlus className="h-4 w-4 text-rose-300" />
                Upload Custom Backdrop Photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleCustomBgUpload}
                />
              </label>
            </div>

            {/* Room Activity History */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/45 flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" /> Room Activity
              </p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {(settings?.activityLog || []).map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white/70"
                  >
                    <strong className="text-white/90">{entry.actorName}:</strong>{" "}
                    {entry.text}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
