"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, Send, Square, Trash2 } from "lucide-react";
import {
  formatAudioDuration,
  MAX_CHAT_VOICE_DURATION_SEC,
} from "@/lib/roomsPure";

interface VoiceRecorderBarProps {
  onCancel: () => void;
  onSendVoice: (blob: Blob, durationSec: number, mimeType: string) => Promise<void>;
}

export function VoiceRecorderBar({
  onCancel,
  onSendVoice,
}: VoiceRecorderBarProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState("audio/webm");
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopTracks();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const startRecording = async () => {
    setError(null);
    setRecordedBlob(null);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        throw new Error("Microphone access is not supported in this browser.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "audio/webm";

      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported(preferredMime)
          ? preferredMime
          : undefined,
      });

      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || preferredMime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        setRecordedMime(mime);
        setRecordedBlob(blob);
        setRecordedUrl(URL.createObjectURL(blob));
        setRecording(false);
        stopTracks();
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setElapsed(0);

      timerRef.current = setInterval(() => {
        setElapsed((prev) => {
          const next = prev + 1;
          if (next >= MAX_CHAT_VOICE_DURATION_SEC) {
            mediaRecorderRef.current?.stop();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not access microphone. Check browser permissions."
      );
      stopTracks();
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
    }
  };

  const togglePreviewPlay = () => {
    if (!audioRef.current) return;
    if (previewPlaying) {
      audioRef.current.pause();
      setPreviewPlaying(false);
    } else {
      audioRef.current.play().catch(() => {});
      setPreviewPlaying(true);
    }
  };

  const handleSend = async () => {
    if (!recordedBlob || sending) return;
    setSending(true);
    setError(null);
    try {
      await onSendVoice(recordedBlob, Math.max(1, elapsed), recordedMime);
      onCancel();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send voice note.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl border border-rose-400/35 bg-[#190d2d] p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!recordedBlob ? (
          <>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={recording ? stopRecording : startRecording}
                className={`flex h-9 w-9 items-center justify-center rounded-full text-white transition ${
                  recording
                    ? "bg-rose-500 animate-pulse shadow-[0_0_16px_rgba(244,63,94,0.6)]"
                    : "bg-gradient-to-r from-rose-500 to-purple-600"
                }`}
              >
                {recording ? (
                  <Square className="h-4 w-4 fill-current" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
              <div>
                <p className="text-xs font-bold text-white">
                  {recording
                    ? "Recording voice note..."
                    : "Tap mic to start recording"}
                </p>
                <p className="text-[11px] font-mono text-rose-200/80">
                  {formatAudioDuration(elapsed)} / 2:00 max
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                stopTracks();
                onCancel();
              }}
              className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/70 hover:bg-white/10"
            >
              Cancel
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={togglePreviewPlay}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200"
              >
                {previewPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>
              <div>
                <p className="text-xs font-bold text-white">
                  Preview Voice Note
                </p>
                <p className="text-[11px] font-mono text-white/60">
                  {formatAudioDuration(elapsed)} ready to send
                </p>
              </div>
              {recordedUrl && (
                <audio
                  ref={audioRef}
                  src={recordedUrl}
                  onEnded={() => setPreviewPlaying(false)}
                  className="hidden"
                />
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => {
                  if (recordedUrl) URL.revokeObjectURL(recordedUrl);
                  setRecordedBlob(null);
                  setRecordedUrl(null);
                  setElapsed(0);
                }}
                aria-label="Discard recording"
                className="rounded-xl border border-white/10 bg-white/5 p-2 text-rose-300 hover:bg-white/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={handleSend}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </>
        )}
      </div>

      {error && <p className="text-[11px] text-rose-400">{error}</p>}
    </div>
  );
}
