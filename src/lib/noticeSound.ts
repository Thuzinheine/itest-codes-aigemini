/**
 * Synthesized Web Audio API notification tones for 555mix odds-change alerts.
 *
 * No external MP3 assets are needed, so playback works offline and instantaneously.
 * Browsers require one user gesture (e.g. tapping a tone preview button) before
 * allowing background timer playback; reusing a single AudioContext keeps
 * subsequent alerts reliable on mobile Safari and Chrome.
 */

export type NoticeSoundTone = "chime" | "pop" | "double" | "crystal" | "pulse";

export interface NoticeSoundOption {
  id: NoticeSoundTone;
  labelMm: string;
  labelEn: string;
  descMm: string;
  descEn: string;
}

export const NOTICE_SOUND_OPTIONS: NoticeSoundOption[] = [
  {
    id: "chime",
    labelMm: "နူးညံ့သံ",
    labelEn: "Soft Chime",
    descMm: "သာယာတဲ့ ခေါင်းလောင်းသံ",
    descEn: "Warm rising bell",
  },
  {
    id: "pop",
    labelMm: "ပေါ့ပေါ့သံ",
    labelEn: "Bubble Pop",
    descMm: "တိုတိုရှင်းရှင်း pop သံ",
    descEn: "Quick crisp pop",
  },
  {
    id: "double",
    labelMm: "နှစ်ချက်သံ",
    labelEn: "Double Ding",
    descMm: "တင့်တောင် ၂ ချက်ဆက်သံ",
    descEn: "Classic two-note ding",
  },
  {
    id: "crystal",
    labelMm: "ကြည်လင်သံ",
    labelEn: "Crystal Ping",
    descMm: "ကြည်လင်ပြတ်သားတဲ့ အသံ",
    descEn: "Bright glassy ping",
  },
  {
    id: "pulse",
    labelMm: "သတိပေးသံ",
    labelEn: "Warm Alert",
    descMm: "ပိုသိသာတဲ့ chord အသံ",
    descEn: "Calm two-tone pulse",
  },
];

export const DEFAULT_NOTICE_SOUND_TONE: NoticeSoundTone = "chime";

export function isValidNoticeSoundTone(value: unknown): value is NoticeSoundTone {
  return (
    value === "chime" ||
    value === "pop" ||
    value === "double" ||
    value === "crystal" ||
    value === "pulse"
  );
}

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

function playNote(
  ctx: AudioContext,
  opts: {
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startOffset: number;
    duration: number;
    peakGain: number;
  }
): void {
  const start = ctx.currentTime + opts.startOffset;
  const end = start + opts.duration;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.startFreq, start);
  if (opts.endFreq && opts.endFreq !== opts.startFreq) {
    osc.frequency.exponentialRampToValueAtTime(opts.endFreq, end);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(opts.peakGain, start + Math.min(0.015, opts.duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(end + 0.02);
}

/**
 * Plays the selected alert tone. Returns `true` if Web Audio scheduled playback,
 * or `false` if audio is unavailable or blocked before user interaction.
 */
export function playNoticeSound(
  tone: NoticeSoundTone,
  direction: "up" | "down" | "flat" = "up"
): boolean {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const down = direction === "down";

    switch (tone) {
      case "pop":
        playNote(ctx, {
          type: "sine",
          startFreq: down ? 540 : 420,
          endFreq: down ? 260 : 880,
          startOffset: 0,
          duration: 0.11,
          peakGain: 0.18,
        });
        break;
      case "double":
        playNote(ctx, {
          type: "sine",
          startFreq: down ? 660 : 587,
          startOffset: 0,
          duration: 0.13,
          peakGain: 0.14,
        });
        playNote(ctx, {
          type: "sine",
          startFreq: down ? 523 : 880,
          startOffset: 0.12,
          duration: 0.19,
          peakGain: 0.14,
        });
        break;
      case "crystal":
        playNote(ctx, {
          type: "triangle",
          startFreq: down ? 880 : 1046,
          startOffset: 0,
          duration: 0.28,
          peakGain: 0.13,
        });
        playNote(ctx, {
          type: "sine",
          startFreq: down ? 1318 : 1568,
          startOffset: 0.02,
          duration: 0.22,
          peakGain: 0.05,
        });
        break;
      case "pulse":
        playNote(ctx, {
          type: "triangle",
          startFreq: down ? 392 : 440,
          startOffset: 0,
          duration: 0.24,
          peakGain: 0.14,
        });
        playNote(ctx, {
          type: "sine",
          startFreq: down ? 494 : 659,
          startOffset: 0.08,
          duration: 0.28,
          peakGain: 0.12,
        });
        break;
      case "chime":
      default:
        playNote(ctx, {
          type: "sine",
          startFreq: down ? 523 : 659,
          endFreq: down ? 494 : 784,
          startOffset: 0,
          duration: 0.22,
          peakGain: 0.15,
        });
        break;
    }
    return true;
  } catch {
    return false;
  }
}
