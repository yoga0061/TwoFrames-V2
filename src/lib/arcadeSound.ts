// Lightweight synthesized Web Audio API sound effects for Couple Mini Games Arcade
// Avoids external audio file dependencies while providing responsive, mutable tactile feedback.

const MUTE_KEY = "twoframes_arcade_muted";
let cachedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (isArcadeMuted()) return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!cachedCtx) {
    cachedCtx = new AudioCtx();
  }
  if (cachedCtx.state === "suspended") {
    cachedCtx.resume().catch(() => {});
  }
  return cachedCtx;
}

export function isArcadeMuted(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(MUTE_KEY) === "1";
}

export function setArcadeMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
}

function tone(
  freq: number,
  durationSec: number,
  type: OscillatorType = "sine",
  gainPeak = 0.08,
  delaySec = 0
): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Never let audio context restrictions affect gameplay
  }
}

export const arcadeSfx = {
  click() {
    tone(520, 0.06, "triangle", 0.04);
  },
  move() {
    tone(440, 0.08, "sine", 0.07);
    tone(620, 0.09, "sine", 0.05, 0.045);
  },
  drop() {
    tone(320, 0.07, "triangle", 0.07);
    tone(220, 0.11, "sine", 0.08, 0.055);
  },
  dice() {
    tone(360, 0.05, "square", 0.03);
    tone(490, 0.05, "square", 0.03, 0.06);
    tone(610, 0.07, "triangle", 0.05, 0.12);
  },
  capture() {
    tone(587.33, 0.1, "triangle", 0.08);
    tone(880, 0.16, "triangle", 0.08, 0.08);
  },
  match() {
    tone(523.25, 0.1, "sine", 0.08);
    tone(659.25, 0.12, "sine", 0.08, 0.08);
    tone(783.99, 0.18, "sine", 0.08, 0.16);
  },
  mismatch() {
    tone(280, 0.12, "sawtooth", 0.04);
    tone(220, 0.16, "sawtooth", 0.04, 0.1);
  },
  win() {
    tone(523.25, 0.12, "triangle", 0.09);
    tone(659.25, 0.12, "triangle", 0.09, 0.1);
    tone(783.99, 0.12, "triangle", 0.09, 0.2);
    tone(1046.5, 0.28, "sine", 0.1, 0.32);
  },
  lose() {
    tone(392, 0.14, "sine", 0.06);
    tone(329.63, 0.16, "sine", 0.06, 0.12);
    tone(261.63, 0.24, "sine", 0.06, 0.26);
  },
};
