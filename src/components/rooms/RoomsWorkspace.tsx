"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  Gamepad2,
  Gift,
  ImagePlus,
  Info,
  KeyRound,
  Lock,
  MessageCircleHeart,
  Mic,
  Pin,
  Plus,
  Search,
  Send,
  Smile,
  Sparkles,
  X,
} from "lucide-react";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { formatDistanceToNow } from "date-fns";
import { useAuth } from "@/context/AuthContext";
import { getPartnerProfile } from "@/lib/firestore";
import {
  createConnectFourGame,
  createCoupleBingoGame,
  createDotsAndBoxesGame,
  createMemoryMatchGame,
  createMiniLudoGame,
  createRpsGame,
  createTicTacToeGame,
  createWordGuessGame,
} from "@/lib/arcadeGames";
import {
  deleteRoomMessage,
  editRoomMessage,
  fetchOlderRoomMessages,
  markRoomMessagesRead,
  sendRoomMessage,
  setRoomTypingStatus,
  subscribeToLatestMessages,
  subscribeToRoomAttachments,
  subscribeToRoomMembers,
  subscribeToRoomSettings,
  subscribeToRoomTyping,
  subscribeToUserMemberships,
  subscribeToUserPresence,
  subscribeToUserRooms,
  toggleMessageReaction,
  togglePinRoomMessage,
  updateUserPresence,
} from "@/lib/rooms";
import { uploadChatImage, uploadChatVoiceClip } from "@/lib/roomsStorage";
import { mergeAndSortMessages } from "@/lib/roomsPure";
import { formatTimestamp, toSafeDate } from "@/lib/utils";
import {
  ARCADE_GAMES,
  type GameType,
  type UserProfile,
} from "@/types";
import {
  CONVERSATION_STARTERS,
  QUICK_EMOJIS,
  ROOM_BACKGROUNDS,
  VIRTUAL_GIFTS,
  type ChatAttachment,
  type ChatMessage,
  type ChatPresence,
  type ChatReplyRef,
  type ChatRoom,
  type ChatRoomMember,
  type ChatRoomSettings,
  type ChatTypingStatus,
} from "@/types/rooms";
import { CreateRoomModal, JoinRoomModal } from "./CreateJoinRoomModals";
import { MessageBubble } from "./MessageBubble";
import { RoomDetailsPanel } from "./RoomDetailsPanel";
import { VoiceRecorderBar } from "./VoiceRecorderBar";

const PAGE_SIZE = 30;

export function RoomsWorkspace() {
  const { user, profile, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();

  const paramRoomId = searchParams.get("room");
  const paramJoinCode = searchParams.get("join") || "";

  const [partnerProfile, setPartnerProfile] = useState<UserProfile | null>(null);
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [memberships, setMemberships] = useState<Record<string, ChatRoomMember>>({});

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(paramRoomId);
  const [searchQuery, setSearchQuery] = useState("");
  const [showDetails, setShowDetails] = useState(false);

  // Active room data
  const [latestMessages, setLatestMessages] = useState<ChatMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [oldestDoc, setOldestDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [roomMembers, setRoomMembers] = useState<ChatRoomMember[]>([]);
  const [roomSettings, setRoomSettings] = useState<ChatRoomSettings | null>(null);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [typingUsers, setTypingUsers] = useState<ChatTypingStatus[]>([]);
  const [partnerPresence, setPartnerPresence] = useState<ChatPresence | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);

  // Composer & popovers
  const [textDraft, setTextDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatReplyRef | null>(null);
  const [sending, setSending] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false);
  const [showStarters, setShowStarters] = useState(false);
  const [showGifts, setShowGifts] = useState(false);
  const [showGamePicker, setShowGamePicker] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Modals & lightbox
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(Boolean(paramJoinCode));
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const uid = user?.uid ?? null;
  const userName = profile?.name || user?.displayName || "You";
  const partnerId = partnerProfile?.uid;
  const partnerName = partnerProfile?.name || "Partner";

  // Load partner profile if connected
  useEffect(() => {
    if (!uid || !profile?.coupleId) return;
    getPartnerProfile(profile.coupleId, uid)
      .then((p) => {
        if (p) setPartnerProfile(p);
      })
      .catch(() => {});
  }, [uid, profile?.coupleId]);

  // Subscribe to user's private rooms & unread counts
  useEffect(() => {
    if (authLoading || !uid) return;
    const unsubRooms = subscribeToUserRooms(
      uid,
      (list) => {
        setRooms(list);
        setRoomsLoaded(true);
        setRoomsError(null);
      },
      (err) => {
        setRoomsLoaded(true);
        const msg = err.message || "";
        if (msg.toLowerCase().includes("index")) {
          setRoomsError(
            "Firestore index for Rooms is still building. Refresh in a moment."
          );
        } else {
          setRoomsError("Could not load private rooms right now.");
        }
      }
    );

    const unsubMem = subscribeToUserMemberships(uid, setMemberships);

    return () => {
      unsubRooms();
      unsubMem();
    };
  }, [authLoading, uid]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) ?? null,
    [rooms, selectedRoomId]
  );

  // Maintain user presence heartbeat while viewing Rooms
  useEffect(() => {
    if (!uid) return;
    updateUserPresence({ userId: uid, online: true, activeRoomId: selectedRoomId });

    const interval = setInterval(() => {
      updateUserPresence({
        userId: uid,
        online: true,
        activeRoomId: selectedRoomId,
      });
    }, 25000);

    const handleBeforeUnload = () => {
      updateUserPresence({ userId: uid, online: false, activeRoomId: null });
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      clearInterval(interval);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      updateUserPresence({ userId: uid, online: false, activeRoomId: null });
    };
  }, [uid, selectedRoomId]);

  // Subscribe to active room messages, members, typing, settings, and media
  useEffect(() => {
    if (!selectedRoomId || !uid) return;

    const unsubMsgs = subscribeToLatestMessages(
      selectedRoomId,
      PAGE_SIZE,
      ({ messages, oldestDoc: cursor, hasMore }) => {
        setLatestMessages(messages);
        setOldestDoc((prev) => prev ?? cursor);
        setHasMoreOlder((prev) => (olderMessages.length > 0 ? prev : hasMore));
      },
      (err) => {
        if (process.env.NODE_ENV !== "production") {
          console.warn("[RoomsWorkspace] Real-time message sync error:", err);
        }
      }
    );
    const unsubMembers = subscribeToRoomMembers(selectedRoomId, setRoomMembers);
    const unsubSettings = subscribeToRoomSettings(selectedRoomId, setRoomSettings);
    const unsubAtt = subscribeToRoomAttachments(selectedRoomId, setAttachments);
    const unsubTyping = subscribeToRoomTyping(selectedRoomId, setTypingUsers);

    return () => {
      unsubMsgs();
      unsubMembers();
      unsubSettings();
      unsubAtt();
      unsubTyping();
      setRoomTypingStatus({
        roomId: selectedRoomId,
        userId: uid,
        userName,
        isTyping: false,
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRoomId, uid]);

  // Track other member's online presence
  const otherMember = useMemo(
    () => roomMembers.find((m) => m.userId !== uid) ?? null,
    [roomMembers, uid]
  );
  const presenceTargetUid = otherMember?.userId || partnerId || null;

  useEffect(() => {
    if (!presenceTargetUid) return;
    const init = setTimeout(() => setNowMs(Date.now()), 0);
    const tick = setInterval(() => setNowMs(Date.now()), 20000);
    const unsub = subscribeToUserPresence(presenceTargetUid, (p) => {
      setPartnerPresence(p);
      setNowMs(Date.now());
    });
    return () => {
      clearTimeout(init);
      clearInterval(tick);
      unsub();
    };
  }, [presenceTargetUid]);

  const allMessages = useMemo(
    () => mergeAndSortMessages(olderMessages, latestMessages),
    [olderMessages, latestMessages]
  );

  // Mark incoming unread messages as read automatically while room is open
  useEffect(() => {
    if (!selectedRoomId || !uid || allMessages.length === 0) return;
    const unreadIds = allMessages
      .filter((m) => m.senderId !== uid && !(m.readBy || []).includes(uid))
      .map((m) => m.id);

    const myUnreadCount = memberships[selectedRoomId]?.unreadCount || 0;
    if (unreadIds.length > 0 || myUnreadCount > 0) {
      markRoomMessagesRead({
        roomId: selectedRoomId,
        userId: uid,
        unreadMessageIds: unreadIds,
      }).catch(() => {});
    }
  }, [selectedRoomId, uid, allMessages, memberships]);

  // Scroll to bottom when latest messages update (if near bottom)
  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 180;
    if (nearBottom) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [latestMessages.length, selectedRoomId]);

  const selectRoom = (roomId: string | null) => {
    setSelectedRoomId(roomId);
    setOlderMessages([]);
    setLatestMessages([]);
    setOldestDoc(null);
    setHasMoreOlder(false);
    setReplyTo(null);
    setShowVoiceRecorder(false);
    setShowEmojiPicker(false);
    setShowStarters(false);
    setShowGifts(false);
    setShowGamePicker(false);
    setComposerError(null);
  };

  const handleLoadOlder = async () => {
    if (!selectedRoomId || !oldestDoc || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await fetchOlderRoomMessages({
        roomId: selectedRoomId,
        cursorDoc: oldestDoc,
        pageSize: 25,
      });
      setOlderMessages((prev) => mergeAndSortMessages(res.messages, prev));
      if (res.oldestDoc) setOldestDoc(res.oldestDoc);
      setHasMoreOlder(res.hasMore);
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleTypingChange = (val: string) => {
    setTextDraft(val);
    if (!selectedRoomId || !uid) return;
    setRoomTypingStatus({
      roomId: selectedRoomId,
      userId: uid,
      userName,
      isTyping: Boolean(val.trim()),
    });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      setRoomTypingStatus({
        roomId: selectedRoomId,
        userId: uid,
        userName,
        isTyping: false,
      });
    }, 2400);
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !uid || sending || !textDraft.trim()) return;
    setSending(true);
    setComposerError(null);
    try {
      const msgText = textDraft;
      setTextDraft("");
      setShowEmojiPicker(false);
      await sendRoomMessage({
        room: activeRoom,
        senderId: uid,
        senderName: userName,
        type: "text",
        text: msgText,
        replyTo,
      });
      setReplyTo(null);
      setRoomTypingStatus({
        roomId: activeRoom.id,
        userId: uid,
        userName,
        isTyping: false,
      });
      setTimeout(
        () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }),
        60
      );
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : "Failed to send message."
      );
    } finally {
      setSending(false);
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeRoom || !uid) return;
    setSending(true);
    setComposerError(null);
    try {
      const uploaded = await uploadChatImage(file);
      await sendRoomMessage({
        room: activeRoom,
        senderId: uid,
        senderName: userName,
        type: "image",
        text: textDraft.trim(),
        replyTo,
        attachment: {
          url: uploaded.url,
          kind: "image",
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
        },
      });
      setTextDraft("");
      setReplyTo(null);
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : "Could not upload image."
      );
    } finally {
      setSending(false);
    }
  };

  const handleSendVoice = async (
    blob: Blob,
    durationSec: number,
    mimeType: string
  ) => {
    if (!activeRoom || !uid) return;
    const uploaded = await uploadChatVoiceClip(blob, mimeType);
    await sendRoomMessage({
      room: activeRoom,
      senderId: uid,
      senderName: userName,
      type: "voice",
      text: "",
      replyTo,
      attachment: {
        url: uploaded.url,
        kind: "voice",
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        durationSec,
      },
    });
    setReplyTo(null);
  };

  const handleSendGift = async (gift: (typeof VIRTUAL_GIFTS)[number]) => {
    if (!activeRoom || !uid) return;
    setShowGifts(false);
    setSending(true);
    try {
      await sendRoomMessage({
        room: activeRoom,
        senderId: uid,
        senderName: userName,
        type: "gift",
        text: "",
        gift: {
          giftId: gift.id,
          emoji: gift.emoji,
          title: gift.title,
          note: gift.defaultNote,
        },
      });
    } finally {
      setSending(false);
    }
  };

  const handleShareGameInvite = async (gameType: GameType) => {
    if (!activeRoom || !uid) return;
    const coupleId = activeRoom.coupleId || profile?.coupleId;
    if (!coupleId) {
      setComposerError("Connect with your partner to launch multiplayer games!");
      return;
    }
    const gameMeta = ARCADE_GAMES.find((g) => g.id === gameType);
    const mode = partnerId ? "multiplayer" : "solo";
    setShowGamePicker(false);
    setSending(true);
    setComposerError(null);
    try {
      let gameId = "";
      switch (gameType) {
        case "tic_tac_toe":
          gameId = await createTicTacToeGame({
            coupleId,
            creatorId: uid,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
        case "mini_ludo":
          gameId = await createMiniLudoGame({
            coupleId,
            creatorId: uid,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
        case "couple_bingo":
          gameId = await createCoupleBingoGame({
            coupleId,
            creatorId: uid,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
        case "connect_four":
          gameId = await createConnectFourGame({
            coupleId,
            creatorId: uid,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
        case "rock_paper_scissors":
          gameId = await createRpsGame({
            coupleId,
            creatorId: uid,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
        case "word_guess":
          gameId = await createWordGuessGame({
            coupleId,
            creatorId: uid,
            creatorName: userName,
            partnerId,
            mode: "solo",
          });
          break;
        case "memory_match":
          gameId = await createMemoryMatchGame({
            coupleId,
            creatorId: uid,
            creatorName: userName,
            partnerId,
            mode,
            deckTheme: "romantic",
            memories: [],
          });
          break;
        case "dots_and_boxes":
          gameId = await createDotsAndBoxesGame({
            coupleId,
            creatorId: uid,
            creatorName: userName,
            partnerId,
            mode,
          });
          break;
      }

      if (gameId) {
        await sendRoomMessage({
          room: activeRoom,
          senderId: uid,
          senderName: userName,
          type: "game_invite",
          text: `Come play ${gameMeta?.name || gameType} with me!`,
          gameInvite: {
            gameId,
            gameType,
            gameName: gameMeta?.name || gameType,
          },
        });
      }
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : "Could not launch game invite."
      );
    } finally {
      setSending(false);
    }
  };

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [rooms, searchQuery]);

  const activeBackgroundClass =
    ROOM_BACKGROUNDS.find((b) => b.id === (activeRoom?.customBackground || "default"))
      ?.bgStyle || ROOM_BACKGROUNDS[0].bgStyle;

  const pinnedMessage = useMemo(
    () =>
      activeRoom?.pinnedMessageId
        ? allMessages.find((m) => m.id === activeRoom.pinnedMessageId) || null
        : null,
    [activeRoom, allMessages]
  );

  const otherTyping = typingUsers.filter((t) => t.userId !== uid);
  const myMemberRole = roomMembers.find((m) => m.userId === uid)?.role;
  const isAdmin =
    Boolean(activeRoom && activeRoom.ownerId === uid) || myMemberRole === "admin";

  const presenceLabel = useMemo(() => {
    if (!partnerPresence) return otherMember ? "Private Member" : "Private Room";
    const seenDate = toSafeDate(partnerPresence.lastSeenAt);
    const recent =
      seenDate && nowMs > 0 ? nowMs - seenDate.getTime() < 75000 : false;
    if (partnerPresence.online && recent) {
      return partnerPresence.activeRoomId === selectedRoomId
        ? "Active in room"
        : "Online now";
    }
    if (seenDate) {
      return `Last seen ${formatDistanceToNow(seenDate, { addSuffix: true })}`;
    }
    return "Offline";
  }, [partnerPresence, otherMember, selectedRoomId, nowMs]);

  if (authLoading || !uid) {
    return null;
  }

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-4 pt-3 sm:pt-4">
      <div className="flex h-[calc(100vh-8.5rem)] md:h-[calc(100vh-7rem)] overflow-hidden rounded-3xl border border-white/10 bg-[#10081e]/90 shadow-2xl backdrop-blur-xl">
        {/* ── LEFT SIDEBAR: ROOM LIST ── */}
        <aside
          className={`${
            activeRoom ? "hidden md:flex" : "flex"
          } w-full md:w-80 shrink-0 flex-col border-r border-white/10 bg-black/20`}
        >
          <div className="p-4 border-b border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircleHeart className="h-5 w-5 text-rose-400" />
                <h1 className="text-base font-black text-white">Private Rooms</h1>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setJoinOpen(true)}
                  title="Join with invite code"
                  className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-white/80 hover:bg-white/10 inline-flex items-center gap-1"
                >
                  <KeyRound className="h-3.5 w-3.5 text-purple-300" />
                  Join
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-white/40" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search private rooms..."
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] pl-8 pr-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-rose-400/50 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {roomsError && (
              <div className="rounded-xl border border-rose-400/30 bg-rose-500/15 p-3 text-xs text-rose-200">
                {roomsError}
              </div>
            )}

            {!roomsLoaded ? (
              <div className="p-6 text-center text-xs text-white/45">
                Loading your private rooms...
              </div>
            ) : filteredRooms.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-center space-y-3">
                <Lock className="h-7 w-7 text-rose-300/60 mx-auto" />
                <div>
                  <p className="text-xs font-bold text-white">No private rooms yet</p>
                  <p className="text-[11px] text-white/50 mt-1">
                    Create a private space for {partnerName} or join using an invite code.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 px-4 py-2 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Create First Room
                </button>
              </div>
            ) : (
              filteredRooms.map((r) => {
                const unread = memberships[r.id]?.unreadCount || 0;
                const isSelected = r.id === selectedRoomId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => selectRoom(r.id)}
                    className={`w-full rounded-2xl border p-3 text-left transition flex items-center gap-3 ${
                      isSelected
                        ? "border-rose-400/45 bg-rose-500/15"
                        : "border-transparent hover:border-white/10 hover:bg-white/[0.04]"
                    }`}
                  >
                    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-rose-500/40 to-purple-600/40 border border-white/15 flex items-center justify-center text-sm font-black text-white">
                      {r.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={r.avatarUrl}
                          alt={r.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        r.name.slice(0, 1).toUpperCase()
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-white truncate">
                          {r.name}
                        </p>
                        <span className="text-[10px] text-white/40 shrink-0">
                          {formatTimestamp(r.lastMessageAt ?? r.updatedAt, "h:mm a")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-[11px] text-white/55 truncate">
                          {r.lastMessageText || r.description}
                        </p>
                        {unread > 0 && !isSelected && (
                          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* ── CENTER: ACTIVE CHAT WORKSPACE ── */}
        {activeRoom ? (
          <main
            className={`relative flex-1 flex flex-col min-w-0 ${activeBackgroundClass}`}
            style={
              activeRoom.customBackgroundUrl
                ? {
                    backgroundImage: `linear-gradient(rgba(12,6,22,0.78), rgba(12,6,22,0.88)), url(${activeRoom.customBackgroundUrl})`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }
                : undefined
            }
          >
            {/* Chat Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#120822]/85 px-3 sm:px-4 py-3 backdrop-blur-xl">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => selectRoom(null)}
                  aria-label="Back to rooms"
                  className="md:hidden rounded-xl border border-white/10 bg-white/5 p-2 text-white/80"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>

                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-rose-500/40 to-purple-600/40 border border-white/15 flex items-center justify-center text-sm font-black text-white">
                  {activeRoom.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeRoom.avatarUrl}
                      alt={activeRoom.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    activeRoom.name.slice(0, 1).toUpperCase()
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-black text-white truncate">
                      {activeRoom.name}
                    </h2>
                    <Lock className="h-3 w-3 shrink-0 text-rose-300" />
                  </div>
                  <p className="text-[11px] text-white/60 truncate">
                    {otherTyping.length > 0 ? (
                      <span className="text-emerald-300 font-semibold">
                        {otherTyping[0].userName} is typing...
                      </span>
                    ) : (
                      <span>
                        {presenceLabel} • Code:{" "}
                        <strong className="font-mono text-rose-200">
                          {activeRoom.inviteCode}
                        </strong>
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  showDetails
                    ? "border-rose-400 bg-rose-500/20 text-white"
                    : "border-white/10 bg-white/5 text-white/80 hover:bg-white/10"
                }`}
              >
                <Info className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Room Info</span>
              </button>
            </div>

            {/* Pinned Message Strip */}
            {pinnedMessage && (
              <div className="flex items-center justify-between gap-2 border-b border-amber-400/20 bg-amber-500/10 px-4 py-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Pin className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span className="truncate text-amber-100">
                    <strong>{pinnedMessage.senderName}:</strong>{" "}
                    {pinnedMessage.text || "Pinned attachment"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    togglePinRoomMessage({
                      roomId: activeRoom.id,
                      messageId: null,
                      actorName: userName,
                    })
                  }
                  className="text-[10px] font-bold text-white/60 hover:text-white shrink-0"
                >
                  Unpin
                </button>
              </div>
            )}

            {/* Chronological Paginated Messages Feed */}
            <div
              ref={feedRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                const farFromBottom =
                  el.scrollHeight - el.scrollTop - el.clientHeight > 220;
                setShowScrollBottomBtn(farFromBottom);
              }}
              className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-3"
            >
              {hasMoreOlder && (
                <div className="flex justify-center pb-2">
                  <button
                    type="button"
                    disabled={loadingOlder}
                    onClick={handleLoadOlder}
                    className="rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[11px] font-bold text-white/75 hover:bg-white/10 disabled:opacity-45"
                  >
                    {loadingOlder ? "Loading older..." : "Load older messages"}
                  </button>
                </div>
              )}

              {allMessages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  userId={uid}
                  isAdmin={isAdmin}
                  isPinned={activeRoom.pinnedMessageId === msg.id}
                  themeId={activeRoom.theme || "romantic_rose"}
                  onReply={(m) =>
                    setReplyTo({
                      messageId: m.id,
                      senderName: m.senderName,
                      preview:
                        m.text ||
                        (m.type === "image"
                          ? "Photo"
                          : m.type === "voice"
                          ? "Voice note"
                          : "Message"),
                      type: m.type,
                    })
                  }
                  onReact={(messageId, emoji) =>
                    toggleMessageReaction({ messageId, emoji, userId: uid })
                  }
                  onEdit={async (messageId, newText) =>
                    editRoomMessage({ messageId, newText })
                  }
                  onDelete={async (messageId, attachmentId) =>
                    deleteRoomMessage({ messageId, attachmentId })
                  }
                  onTogglePin={(messageId) =>
                    togglePinRoomMessage({
                      roomId: activeRoom.id,
                      messageId,
                      actorName: userName,
                    })
                  }
                  onOpenImage={setLightboxUrl}
                />
              ))}

              <div ref={messagesEndRef} />
            </div>

            {showScrollBottomBtn && (
              <button
                type="button"
                onClick={() =>
                  messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
                }
                aria-label="Scroll to latest message"
                className="absolute bottom-28 right-5 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#1a0f2e]/95 text-white shadow-xl"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
            )}

            {/* ── COMPOSER & FEATURE POPOVERS ── */}
            <div className="relative border-t border-white/10 bg-[#120822]/90 p-3 space-y-2 backdrop-blur-xl">
              {composerError && (
                <p className="text-[11px] text-rose-400 px-1">{composerError}</p>
              )}

              {replyTo && (
                <div className="flex items-center justify-between rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold text-rose-200 block text-[10px]">
                      Replying to {replyTo.senderName}
                    </span>
                    <span className="text-white/70 truncate block">
                      {replyTo.preview}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    className="p-1 text-white/50 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Quick Popovers: Emoji, Conversation Starters, Virtual Gifts, PlayZone Invites */}
              <AnimatePresence>
                {showEmojiPicker && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="rounded-2xl border border-white/15 bg-[#1b0f30] p-2.5 flex flex-wrap gap-1.5"
                  >
                    {QUICK_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => handleTypingChange(textDraft + emoji)}
                        className="rounded-xl p-1.5 text-lg hover:bg-white/10"
                      >
                        {emoji}
                      </button>
                    ))}
                  </motion.div>
                )}

                {showStarters && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="rounded-2xl border border-purple-400/30 bg-[#1b0f30] p-3 space-y-1.5 max-h-48 overflow-y-auto"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-purple-200">
                      Tap a Conversation Starter
                    </p>
                    {CONVERSATION_STARTERS.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          handleTypingChange(q);
                          setShowStarters(false);
                        }}
                        className="block w-full rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/10 px-3 py-2 text-left text-xs text-white/85"
                      >
                        {q}
                      </button>
                    ))}
                  </motion.div>
                )}

                {showGifts && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="rounded-2xl border border-amber-400/30 bg-[#1b0f30] p-3 space-y-2"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-200">
                      Send a Virtual Gift
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {VIRTUAL_GIFTS.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => handleSendGift(g)}
                          className="rounded-xl border border-white/10 bg-white/[0.04] hover:bg-amber-500/20 p-2 text-center space-y-1 transition"
                        >
                          <span className="text-2xl block">{g.emoji}</span>
                          <span className="text-[10px] font-bold text-white/85 block truncate">
                            {g.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}

                {showGamePicker && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="rounded-2xl border border-rose-400/30 bg-[#1b0f30] p-3 space-y-2"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-rose-200">
                      Invite to PlayZone Mini Game
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {ARCADE_GAMES.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => handleShareGameInvite(g.id)}
                          className="rounded-xl border border-white/10 bg-white/[0.05] hover:border-rose-400/50 hover:bg-rose-500/15 px-2.5 py-2 text-left text-[11px] font-bold text-white transition truncate"
                        >
                          🎮 {g.name}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {showVoiceRecorder ? (
                <VoiceRecorderBar
                  onCancel={() => setShowVoiceRecorder(false)}
                  onSendVoice={handleSendVoice}
                />
              ) : (
                <form
                  onSubmit={handleSendText}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                >
                  {/* Action Toolbar */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowEmojiPicker((v) => !v);
                        setShowStarters(false);
                        setShowGifts(false);
                        setShowGamePicker(false);
                      }}
                      aria-label="Emoji picker"
                      className="rounded-xl p-2 text-white/60 hover:bg-white/10 hover:text-white"
                    >
                      <Smile className="h-4 w-4" />
                    </button>

                    <label
                      aria-label="Upload image"
                      className="cursor-pointer rounded-xl p-2 text-white/60 hover:bg-white/10 hover:text-white"
                    >
                      <ImagePlus className="h-4 w-4" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImagePick}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setShowVoiceRecorder(true)}
                      aria-label="Record voice message"
                      className="rounded-xl p-2 text-white/60 hover:bg-white/10 hover:text-rose-300"
                    >
                      <Mic className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowStarters((v) => !v);
                        setShowEmojiPicker(false);
                        setShowGifts(false);
                        setShowGamePicker(false);
                      }}
                      aria-label="Conversation starters"
                      className="rounded-xl p-2 text-white/60 hover:bg-white/10 hover:text-purple-300"
                    >
                      <Sparkles className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowGifts((v) => !v);
                        setShowEmojiPicker(false);
                        setShowStarters(false);
                        setShowGamePicker(false);
                      }}
                      aria-label="Send virtual gift"
                      className="rounded-xl p-2 text-white/60 hover:bg-white/10 hover:text-amber-300"
                    >
                      <Gift className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowGamePicker((v) => !v);
                        setShowEmojiPicker(false);
                        setShowStarters(false);
                        setShowGifts(false);
                      }}
                      aria-label="Invite to mini game"
                      className="rounded-xl p-2 text-white/60 hover:bg-white/10 hover:text-emerald-300"
                    >
                      <Gamepad2 className="h-4 w-4" />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={textDraft}
                    onChange={(e) => handleTypingChange(e.target.value)}
                    placeholder={`Message ${activeRoom.name}...`}
                    className="min-w-0 flex-1 rounded-2xl border border-white/15 bg-black/35 px-4 py-2.5 text-xs sm:text-sm text-white placeholder:text-white/35 focus:border-rose-400 focus:outline-none"
                  />

                  <button
                    type="submit"
                    disabled={sending || !textDraft.trim()}
                    aria-label="Send message"
                    className="shrink-0 flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-r from-rose-500 to-purple-600 text-white shadow-lg hover:opacity-95 disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>
          </main>
        ) : (
          <div className="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-rose-400/30 bg-rose-500/15 text-rose-300">
              <MessageCircleHeart className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">
                Welcome to TwoFrames Rooms
              </h2>
              <p className="text-xs text-white/55 max-w-sm mt-1">
                Select a private room on the left, create a new cozy space, or join with your partner&apos;s invite code.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg"
              >
                <Plus className="h-4 w-4" /> Create Room
              </button>
              <button
                type="button"
                onClick={() => setJoinOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-white/85 hover:bg-white/10"
              >
                <KeyRound className="h-4 w-4 text-purple-300" /> Join by Code
              </button>
            </div>
          </div>
        )}

        {/* ── RIGHT DRAWER: ROOM DETAILS, NOTES, MEDIA, THEME ── */}
        {activeRoom && showDetails && (
          <div className="fixed inset-y-0 right-0 z-40 w-80 max-w-full md:static md:z-auto md:w-80 shrink-0">
            <RoomDetailsPanel
              room={activeRoom}
              members={roomMembers}
              settings={roomSettings}
              attachments={attachments}
              pinnedMessage={pinnedMessage}
              userId={uid}
              userName={userName}
              onClose={() => setShowDetails(false)}
              onLeftOrDeleted={() => {
                setShowDetails(false);
                selectRoom(null);
              }}
              onOpenImage={setLightboxUrl}
            />
          </div>
        )}
      </div>

      {/* Create & Join Modals */}
      <CreateRoomModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        userId={uid}
        userName={userName}
        coupleId={profile?.coupleId}
        partnerId={partnerId}
        partnerName={partnerName}
        onCreated={(roomId) => selectRoom(roomId)}
      />

      <JoinRoomModal
        open={joinOpen}
        initialCode={paramJoinCode}
        onClose={() => setJoinOpen(false)}
        userId={uid}
        userName={userName}
        onJoined={(roomId) => selectRoom(roomId)}
      />

      {/* Image Lightbox */}
      <AnimatePresence>
        {lightboxUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxUrl(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label="Close image preview"
              className="absolute right-5 top-5 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxUrl}
              alt="Full room photo"
              className="max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
