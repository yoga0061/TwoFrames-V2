"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Check,
  CheckCheck,
  Edit3,
  Gamepad2,
  Pause,
  Pin,
  Play,
  Reply,
  SmilePlus,
  Trash2,
} from "lucide-react";
import {
  QUICK_EMOJIS,
  ROOM_THEMES,
  type ChatMessage,
  type RoomThemeId,
} from "@/types/rooms";
import { formatTimestamp } from "@/lib/utils";
import { formatAudioDuration } from "@/lib/roomsPure";
import { getOptimizedCloudinaryUrl } from "@/lib/utils";

interface MessageBubbleProps {
  message: ChatMessage;
  userId: string;
  isAdmin: boolean;
  isPinned: boolean;
  themeId: RoomThemeId;
  onReply: (msg: ChatMessage) => void;
  onReact: (messageId: string, emoji: string) => void;
  onEdit: (messageId: string, newText: string) => Promise<void>;
  onDelete: (messageId: string, attachmentId?: string | null) => Promise<void>;
  onTogglePin: (messageId: string | null) => void;
  onOpenImage: (url: string) => void;
}

export function MessageBubble({
  message,
  userId,
  isAdmin,
  isPinned,
  themeId,
  onReply,
  onReact,
  onEdit,
  onDelete,
  onTogglePin,
  onOpenImage,
}: MessageBubbleProps) {
  const [showReactPicker, setShowReactPicker] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(message.text);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  if (message.type === "system") {
    return (
      <div className="my-2 flex justify-center">
        <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] text-white/55 text-center">
          {message.text}
        </span>
      </div>
    );
  }

  const isOwn = message.senderId === userId;
  const theme =
    ROOM_THEMES.find((t) => t.id === themeId) || ROOM_THEMES[0];
  const seenByOthers = (message.readBy || []).some((id) => id !== message.senderId);
  const reactionEntries = Object.entries(message.reactions || {}).filter(
    ([, uids]) => uids.length > 0
  );

  const toggleVoicePlay = () => {
    if (!audioRef.current) return;
    if (audioPlaying) {
      audioRef.current.pause();
      setAudioPlaying(false);
    } else {
      audioRef.current.play().catch(() => {});
      setAudioPlaying(true);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft.trim()) return;
    await onEdit(message.id, editDraft);
    setEditing(false);
  };

  return (
    <motion.div
      id={`msg-${message.id}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className={`group flex items-end gap-2 ${isOwn ? "justify-end" : "justify-start"}`}
    >
      {!isOwn && (
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-rose-500 text-[11px] font-black text-white shadow">
          {message.senderName.slice(0, 1).toUpperCase()}
        </div>
      )}

      <div
        className={`max-w-[82%] sm:max-w-[70%] space-y-1 flex flex-col ${
          isOwn ? "items-end" : "items-start"
        }`}
      >
        {/* Sender Name */}
        {!isOwn && (
          <span className="px-1 text-[10px] font-semibold text-white/45">
            {message.senderName}
          </span>
        )}

        {/* Bubble Container */}
        <div
          className={`relative rounded-2xl border px-3.5 py-2.5 shadow-md ${
            message.deleted
              ? "border-white/10 bg-white/[0.03] italic text-white/45"
              : isOwn
              ? `bg-gradient-to-br ${theme.bubbleSelfClass} text-white rounded-br-sm`
              : "border-white/12 bg-white/[0.08] text-white rounded-bl-sm"
          }`}
        >
          {isPinned && (
            <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-amber-300">
              <Pin className="h-3 w-3" /> Pinned
            </div>
          )}

          {/* Quoted Reply Preview */}
          {message.replyTo && !message.deleted && (
            <div className="mb-2 rounded-xl border-l-2 border-white/60 bg-black/25 px-2.5 py-1.5 text-[11px]">
              <span className="font-bold text-rose-200 block">
                {message.replyTo.senderName}
              </span>
              <span className="text-white/70 line-clamp-1">
                {message.replyTo.preview}
              </span>
            </div>
          )}

          {/* Deleted Placeholder */}
          {message.deleted ? (
            <p className="text-xs">This message was deleted</p>
          ) : editing ? (
            <form onSubmit={handleSaveEdit} className="space-y-2 min-w-[200px]">
              <input
                type="text"
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                className="w-full rounded-lg border border-white/25 bg-black/40 px-2.5 py-1.5 text-xs text-white focus:outline-none"
                autoFocus
              />
              <div className="flex justify-end gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg px-2 py-1 bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg px-2.5 py-1 bg-white text-black font-bold"
                >
                  Save
                </button>
              </div>
            </form>
          ) : message.type === "image" && message.attachmentUrl ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => onOpenImage(message.attachmentUrl!)}
                className="block overflow-hidden rounded-xl border border-white/15"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getOptimizedCloudinaryUrl(message.attachmentUrl, 700)}
                  alt="Shared room attachment"
                  className="max-h-64 w-auto object-cover"
                />
              </button>
              {message.text && (
                <p className="text-xs sm:text-sm leading-relaxed">
                  {message.text}
                </p>
              )}
            </div>
          ) : message.type === "voice" && message.attachmentUrl ? (
            <div className="flex items-center gap-3 min-w-[180px]">
              <button
                type="button"
                onClick={toggleVoicePlay}
                aria-label={audioPlaying ? "Pause voice note" : "Play voice note"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/30 border border-white/25 text-white hover:bg-black/45"
              >
                {audioPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 h-4">
                  {[4, 8, 12, 7, 11, 6, 10, 13, 8, 5, 9, 6].map((h, i) => (
                    <span
                      key={i}
                      style={{ height: `${h}px` }}
                      className={`w-1 rounded-full ${
                        audioPlaying ? "bg-amber-300 animate-pulse" : "bg-white/70"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[10px] font-mono text-white/80 block mt-0.5">
                  Voice • {formatAudioDuration(message.audioDurationSec)}
                </span>
              </div>
              <audio
                ref={audioRef}
                src={message.attachmentUrl}
                onEnded={() => setAudioPlaying(false)}
                className="hidden"
              />
            </div>
          ) : message.type === "game_invite" && message.gameInvite ? (
            <div className="rounded-xl border border-white/20 bg-black/30 p-3 space-y-2 min-w-[210px]">
              <div className="flex items-center gap-2 text-xs font-black text-amber-200">
                <Gamepad2 className="h-4 w-4 text-rose-300" />
                PlayZone Invite
              </div>
              <p className="text-sm font-bold text-white">
                {message.gameInvite.gameName}
              </p>
              {message.text && (
                <p className="text-[11px] text-white/75">{message.text}</p>
              )}
              <Link
                href={`/playzone?tab=games&gameType=${message.gameInvite.gameType}&gameId=${message.gameInvite.gameId}`}
                className="inline-flex w-full items-center justify-center rounded-lg bg-gradient-to-r from-rose-500 to-purple-600 px-3 py-1.5 text-xs font-bold text-white hover:opacity-95"
              >
                Join Match in PlayZone →
              </Link>
            </div>
          ) : message.type === "gift" && message.gift ? (
            <div className="rounded-xl border border-amber-300/35 bg-black/25 p-3 text-center space-y-1 min-w-[180px]">
              <span className="text-4xl block">{message.gift.emoji}</span>
              <p className="text-xs font-black text-amber-200">
                {message.gift.title}
              </p>
              {message.gift.note && (
                <p className="text-[11px] text-white/85">{message.gift.note}</p>
              )}
            </div>
          ) : (
            <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
              {message.text}
            </p>
          )}

          {/* Timestamp & Read Receipt */}
          <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/65">
            {message.editedAt && !message.deleted && (
              <span className="italic">(edited)</span>
            )}
            <span>{formatTimestamp(message.createdAt, "h:mm a")}</span>
            {isOwn && !message.deleted && (
              seenByOthers ? (
                <CheckCheck className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Check className="h-3.5 w-3.5 text-white/60" />
              )
            )}
          </div>
        </div>

        {/* Reaction Pills */}
        {reactionEntries.length > 0 && (
          <div className="flex flex-wrap gap-1 px-1">
            {reactionEntries.map(([emoji, uids]) => {
              const reacted = uids.includes(userId);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReact(message.id, emoji)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition ${
                    reacted
                      ? "border-rose-400/60 bg-rose-500/25 text-white"
                      : "border-white/10 bg-white/5 text-white/75"
                  }`}
                >
                  <span>{emoji}</span>
                  <span>{uids.length}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Quick Hover / Tap Action Bar */}
        {!message.deleted && (
          <div className="relative flex items-center gap-1 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity px-1">
            <button
              type="button"
              onClick={() => setShowReactPicker((s) => !s)}
              aria-label="React"
              className="rounded-lg p-1 text-white/55 hover:bg-white/10 hover:text-white"
            >
              <SmilePlus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onReply(message)}
              aria-label="Reply"
              className="rounded-lg p-1 text-white/55 hover:bg-white/10 hover:text-white"
            >
              <Reply className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onTogglePin(isPinned ? null : message.id)}
              aria-label={isPinned ? "Unpin message" : "Pin message"}
              className="rounded-lg p-1 text-white/55 hover:bg-white/10 hover:text-amber-300"
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
            {isOwn && message.type === "text" && (
              <button
                type="button"
                onClick={() => {
                  setEditDraft(message.text);
                  setEditing(true);
                }}
                aria-label="Edit message"
                className="rounded-lg p-1 text-white/55 hover:bg-white/10 hover:text-white"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            )}
            {(isOwn || isAdmin) && (
              <button
                type="button"
                onClick={() => onDelete(message.id, message.attachmentId)}
                aria-label="Delete message"
                className="rounded-lg p-1 text-white/55 hover:bg-white/10 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}

            {showReactPicker && (
              <div className="absolute bottom-7 left-0 z-20 flex items-center gap-1 rounded-full border border-white/15 bg-[#190e2d] p-1 shadow-xl">
                {QUICK_EMOJIS.slice(0, 6).map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      onReact(message.id, emoji);
                      setShowReactPicker(false);
                    }}
                    className="rounded-full p-1 text-sm hover:bg-white/15 transition"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
