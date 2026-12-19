export type AudioConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "listening"
  | "reconnecting"
  | "disconnected"
  | "not_configured"
  | "error";

export type ConnectionQualityTier =
  | "excellent"
  | "good"
  | "unstable"
  | "poor"
  | "measuring";

export interface RealTimeAudioStats {
  rttMs: number | null;
  jitterMs: number | null;
  packetLossPct: number | null;
  updatedAtMs: number;
}

export function classifyConnectionQuality(
  stats: Pick<RealTimeAudioStats, "rttMs" | "jitterMs" | "packetLossPct">
): ConnectionQualityTier {
  const { rttMs, jitterMs, packetLossPct } = stats;
  if (rttMs === null && jitterMs === null && packetLossPct === null) {
    return "measuring";
  }

  const rtt = rttMs ?? 0;
  const jitter = jitterMs ?? 0;
  const loss = packetLossPct ?? 0;

  if (rtt > 450 || jitter > 60 || loss > 8) return "poor";
  if (rtt > 280 || jitter > 35 || loss > 4) return "unstable";
  if (rtt > 150 || jitter > 20 || loss > 1.5) return "good";
  return "excellent";
}

export function getConnectionQualityMeta(tier: ConnectionQualityTier): {
  label: string;
  className: string;
  tip?: string;
} {
  switch (tier) {
    case "excellent":
      return {
        label: "Excellent",
        className: "text-emerald-300 bg-emerald-500/15 border-emerald-400/30",
      };
    case "good":
      return {
        label: "Good",
        className: "text-sky-300 bg-sky-500/15 border-sky-400/30",
      };
    case "unstable":
      return {
        label: "Unstable",
        className: "text-amber-300 bg-amber-500/15 border-amber-400/30",
        tip: "Network jitter detected. Moving closer to Wi-Fi or switching networks may help.",
      };
    case "poor":
      return {
        label: "Poor",
        className: "text-red-300 bg-red-500/15 border-red-400/30",
        tip: "High latency or packet loss. Try switching between Wi-Fi and mobile data.",
      };
    default:
      return {
        label: "Measuring connection...",
        className: "text-white/60 bg-white/10 border-white/10",
      };
  }
}

export const RECOMMENDED_AUDIO_CAPTURE_OPTIONS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
} as const;

export const RECOMMENDED_LIVEKIT_ROOM_OPTIONS = {
  autoSubscribe: true,
  adaptiveStream: false,
  dynacast: false,
  stopLocalTrackOnUnpublish: true,
} as const;
