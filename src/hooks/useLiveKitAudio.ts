"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
  type RemoteTrackPublication,
} from "livekit-client";
import {
  RECOMMENDED_AUDIO_CAPTURE_OPTIONS,
  RECOMMENDED_LIVEKIT_ROOM_OPTIONS,
  type AudioConnectionState,
  type RealTimeAudioStats,
} from "@/lib/audioQuality";

export type MicPermissionState = "granted" | "denied" | "prompt" | "unknown";

export interface UseLiveKitAudioReturn {
  connectionState: AudioConnectionState;
  audioPlaybackBlocked: boolean;
  localMicPublished: boolean;
  subscribedTrackCount: number;
  micPermission: MicPermissionState;
  activeSpeakerIds: string[];
  stats: RealTimeAudioStats | null;
  errorMessage: string | null;
  connect: (params: { url: string; token: string; canPublish: boolean }) => Promise<void>;
  disconnect: () => Promise<void>;
  setMicrophoneEnabled: (enabled: boolean) => Promise<boolean>;
  enableAudioPlayback: () => Promise<void>;
}

function getFriendlyMicrophoneError(err: unknown): string {
  const name =
    typeof err === "object" && err !== null && "name" in err
      ? String((err as { name?: unknown }).name || "")
      : "";
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Microphone permission was denied. Allow microphone access in your browser settings to speak.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No microphone was found on this device. You can still listen to speakers.";
    case "NotReadableError":
    case "TrackStartError":
      return "Your microphone may be in use by another application. Close other audio apps and try again.";
    case "OverconstrainedError":
      return "Your microphone does not support the requested audio settings.";
    case "SecurityError":
      return "Microphone access requires a secure connection (HTTPS or localhost).";
    default:
      return "Could not activate microphone. Please check your device and try again.";
  }
}

/**
 * Production LiveKit SFU audio hook:
 * - Attaches every subscribed remote audio track to a single deduplicated <audio> element
 * - Attaches already-subscribed tracks present immediately after room.connect()
 * - Guards all state updates with mountedRef to prevent leaks/unmount warnings
 * - Never requests microphone permission for listeners (only when explicitly unmuted)
 * - Handles browser autoplay restrictions via room.startAudio()
 * - Polls real WebRTC RTT, jitter, and packet-loss stats (never fabricates values)
 */
export function useLiveKitAudio(): UseLiveKitAudioReturn {
  const [connectionState, setConnectionState] = useState<AudioConnectionState>("idle");
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const [localMicPublished, setLocalMicPublished] = useState(false);
  const [subscribedTrackCount, setSubscribedTrackCount] = useState(0);
  const [micPermission, setMicPermission] = useState<MicPermissionState>("unknown");
  const [activeSpeakerIds, setActiveSpeakerIds] = useState<string[]>([]);
  const [stats, setStats] = useState<RealTimeAudioStats | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const roomRef = useRef<Room | null>(null);
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const statsTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const syncTrackCount = useCallback(() => {
    if (mountedRef.current) {
      setSubscribedTrackCount(audioElsRef.current.size);
    }
  }, []);

  const clearAudioElements = useCallback(() => {
    audioElsRef.current.forEach((el) => {
      try {
        el.pause();
        el.srcObject = null;
        el.remove();
      } catch {
        // Ignore cleanup errors on already-detached elements
      }
    });
    audioElsRef.current.clear();
    syncTrackCount();
  }, [syncTrackCount]);

  const stopStatsPolling = useCallback(() => {
    if (statsTimerRef.current) {
      clearInterval(statsTimerRef.current);
      statsTimerRef.current = null;
    }
  }, []);

  const detachTrackBySid = useCallback(
    (sid: string) => {
      const existing = audioElsRef.current.get(sid);
      if (existing) {
        try {
          existing.pause();
          existing.srcObject = null;
          existing.remove();
        } catch {
          // Ignore
        }
        audioElsRef.current.delete(sid);
        syncTrackCount();
      }
    },
    [syncTrackCount]
  );

  const attachAudioTrack = useCallback(
    (track: RemoteTrack, publication: RemoteTrackPublication) => {
      if (track.kind !== Track.Kind.Audio) return;
      const sid = publication.trackSid || track.sid || "";
      if (!sid || audioElsRef.current.has(sid)) return; // Prevent duplicate playback

      const el = track.attach() as HTMLAudioElement;
      el.autoplay = true;
      el.setAttribute("playsinline", "true");
      el.dataset.trackSid = sid;
      el.style.display = "none";
      document.body.appendChild(el);
      audioElsRef.current.set(sid, el);
      syncTrackCount();

      el.play().catch(() => {
        if (mountedRef.current) setAudioPlaybackBlocked(true);
      });
    },
    [syncTrackCount]
  );

  const disconnect = useCallback(async () => {
    stopStatsPolling();
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      try {
        await room.localParticipant.setMicrophoneEnabled(false);
      } catch {
        // Ignore
      }
      try {
        await room.disconnect();
      } catch {
        // Ignore
      }
    }
    clearAudioElements();
    if (mountedRef.current) {
      setLocalMicPublished(false);
      setActiveSpeakerIds([]);
      setAudioPlaybackBlocked(false);
      setStats(null);
      setConnectionState("idle");
    }
  }, [clearAudioElements, stopStatsPolling]);

  const startStatsPolling = useCallback(
    (room: Room) => {
      stopStatsPolling();
      statsTimerRef.current = setInterval(async () => {
        try {
          const pcManager = (
            room.engine as unknown as {
              pcManager?: {
                subscriber?: { getStats?: () => Promise<RTCStatsReport> };
                publisher?: { getStats?: () => Promise<RTCStatsReport> };
              };
            }
          )?.pcManager;

          const targetPc = pcManager?.subscriber || pcManager?.publisher;
          if (!targetPc || typeof targetPc.getStats !== "function") return;

          const report = await targetPc.getStats();
          let rttMs: number | null = null;
          let jitterMs: number | null = null;
          let packetsLost = 0;
          let packetsReceived = 0;

          report.forEach((stat) => {
            if (stat.type === "candidate-pair" && stat.state === "succeeded") {
              if (typeof stat.currentRoundTripTime === "number") {
                rttMs = Math.round(stat.currentRoundTripTime * 1000);
              }
            }
            if (stat.type === "inbound-rtp" && stat.kind === "audio") {
              if (typeof stat.jitter === "number") {
                jitterMs = Math.round(stat.jitter * 1000);
              }
              if (typeof stat.packetsLost === "number") {
                packetsLost += Math.max(0, stat.packetsLost);
              }
              if (typeof stat.packetsReceived === "number") {
                packetsReceived += Math.max(0, stat.packetsReceived);
              }
            }
          });

          const totalPackets = packetsLost + packetsReceived;
          const packetLossPct =
            totalPackets > 0
              ? Number(((packetsLost / totalPackets) * 100).toFixed(1))
              : null;

          if (mountedRef.current) {
            setStats({
              rttMs,
              jitterMs,
              packetLossPct,
              updatedAtMs: Date.now(),
            });
          }
        } catch {
          // Leave stats unchanged when unavailable
        }
      }, 3000);
    },
    [stopStatsPolling]
  );

  const connect = useCallback(
    async (params: { url: string; token: string; canPublish: boolean }) => {
      await disconnect();
      if (!mountedRef.current) return;
      setErrorMessage(null);
      setConnectionState("connecting");

      const room = new Room({
        ...RECOMMENDED_LIVEKIT_ROOM_OPTIONS,
        audioCaptureDefaults: RECOMMENDED_AUDIO_CAPTURE_OPTIONS,
      });
      roomRef.current = room;

      room.on(RoomEvent.TrackSubscribed, (track, publication) => {
        attachAudioTrack(track, publication);
      });
      room.on(RoomEvent.TrackUnsubscribed, (track, publication) => {
        const sid = publication.trackSid || track.sid;
        if (sid) detachTrackBySid(sid);
        track.detach();
      });
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (mountedRef.current) {
          setActiveSpeakerIds(speakers.map((s) => s.identity));
        }
      });
      room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
        if (mountedRef.current) {
          setAudioPlaybackBlocked(!room.canPlaybackAudio);
        }
      });
      room.on(RoomEvent.LocalTrackPublished, (pub) => {
        if (pub.kind === Track.Kind.Audio && mountedRef.current) {
          setLocalMicPublished(true);
        }
      });
      room.on(RoomEvent.LocalTrackUnpublished, (pub) => {
        if (pub.kind === Track.Kind.Audio && mountedRef.current) {
          setLocalMicPublished(false);
        }
      });
      room.on(RoomEvent.Reconnecting, () => {
        if (mountedRef.current) setConnectionState("reconnecting");
      });
      room.on(RoomEvent.Reconnected, () => {
        if (mountedRef.current) {
          setConnectionState(params.canPublish ? "connected" : "listening");
        }
      });
      room.on(RoomEvent.Disconnected, () => {
        stopStatsPolling();
        clearAudioElements();
        if (mountedRef.current) {
          setLocalMicPublished(false);
          setActiveSpeakerIds([]);
          setConnectionState("disconnected");
        }
      });

      try {
        await room.connect(params.url, params.token, {
          autoSubscribe: true,
        });

        // Attach any remote audio tracks that were already published before we joined
        room.remoteParticipants.forEach((participant) => {
          participant.audioTrackPublications.forEach((pub) => {
            if (pub.isSubscribed && pub.audioTrack) {
              attachAudioTrack(pub.audioTrack as RemoteTrack, pub);
            }
          });
        });

        if (mountedRef.current) {
          setAudioPlaybackBlocked(!room.canPlaybackAudio);
          setConnectionState(params.canPublish ? "connected" : "listening");
        }
        startStatsPolling(room);
      } catch {
        await disconnect();
        if (mountedRef.current) {
          setConnectionState("error");
          setErrorMessage(
            "Could not establish live audio connection. Please check your network and try again."
          );
        }
      }
    },
    [
      attachAudioTrack,
      clearAudioElements,
      detachTrackBySid,
      disconnect,
      startStatsPolling,
      stopStatsPolling,
    ]
  );

  const setMicrophoneEnabled = useCallback(async (enabled: boolean): Promise<boolean> => {
    const room = roomRef.current;
    if (!room) return false;
    try {
      await room.localParticipant.setMicrophoneEnabled(
        enabled,
        RECOMMENDED_AUDIO_CAPTURE_OPTIONS
      );
      if (mountedRef.current) {
        setLocalMicPublished(enabled);
        setErrorMessage(null);
        if (enabled) setMicPermission("granted");
      }
      return true;
    } catch (err) {
      if (mountedRef.current) {
        const name =
          typeof err === "object" && err !== null && "name" in err
            ? String((err as { name?: unknown }).name || "")
            : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setMicPermission("denied");
        }
        setLocalMicPublished(false);
        setErrorMessage(getFriendlyMicrophoneError(err));
      }
      return false;
    }
  }, []);

  const enableAudioPlayback = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.startAudio();
      if (mountedRef.current) setAudioPlaybackBlocked(!room.canPlaybackAudio);
    } catch {
      if (mountedRef.current) setAudioPlaybackBlocked(true);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((status) => {
          if (mountedRef.current) {
            setMicPermission(status.state as MicPermissionState);
          }
          status.onchange = () => {
            if (mountedRef.current) {
              setMicPermission(status.state as MicPermissionState);
            }
          };
        })
        .catch(() => {});
    }
    return () => {
      mountedRef.current = false;
      void disconnect();
    };
  }, [disconnect]);

  return {
    connectionState,
    audioPlaybackBlocked,
    localMicPublished,
    subscribedTrackCount,
    micPermission,
    activeSpeakerIds,
    stats,
    errorMessage,
    connect,
    disconnect,
    setMicrophoneEnabled,
    enableAudioPlayback,
  };
}
