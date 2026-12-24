/** Sounds that are made of numbers once, before anybody has pressed anything: the first press must not wait for them. */

const RATE = 48000;

/** Four seconds of noise made from a seed, joined to itself without a seam. */
let floor: AudioBuffer | undefined;
export function hiss(): AudioBuffer {
  if (floor) return floor;
  const n = RATE * 4;
  const seam = RATE / 4;
  const raw = new Float32Array(n + seam);
  let seed = 1234;
  for (let i = 0; i < raw.length; i++) {
    seed = (seed * 16807) % 2147483647;
    raw[i] = seed / 1073741823.5 - 1;
  }
  floor = new AudioBuffer({ length: n, sampleRate: RATE });
  const d = floor.getChannelData(0);
  for (let i = 0; i < n; i++) {
    const k = Math.min(1, i / seam);
    d[i] = (raw[i] ?? 0) * Math.sqrt(k) + (k < 1 ? (raw[n + i] ?? 0) * Math.sqrt(1 - k) : 0);
  }
  return floor;
}

/** A small room, about a second long, of seeded noise. A convolver takes it only at the rate of its own card. */
const rooms = new Map<number, AudioBuffer>();
export function room(rate: number): AudioBuffer {
  const had = rooms.get(rate);
  if (had) return had;
  const n = Math.round(rate * 1.1);
  const b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: rate });
  let seed = 440;
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < n; i++) {
      seed = (seed * 16807) % 2147483647;
      const t = i / rate;
      const open = 0.5 * Math.exp(-t * 5) + 0.06;
      low += (seed / 1073741823.5 - 1 - low) * open;
      d[i] = low * Math.exp(-t * 5.2) * Math.min(1, t / 0.004);
    }
  }
  rooms.set(rate, b);
  return b;
}

/**
 * Chrome opens the sound card for the first page that asks, and that holds the page for a quarter of a second.
 * A tenth of a second of silence, played muted, opens it before anybody has pressed anything.
 */
function open(): void {
  const n = 4800;
  const file = new DataView(new ArrayBuffer(44 + n));
  const say = (at: number, text: string): void => {
    for (let i = 0; i < text.length; i++) file.setUint8(at + i, text.charCodeAt(i));
  };
  say(0, 'RIFF');
  file.setUint32(4, 36 + n, true);
  say(8, 'WAVEfmt ');
  file.setUint32(16, 16, true);
  file.setUint16(20, 1, true);
  file.setUint16(22, 1, true);
  file.setUint32(24, RATE, true);
  file.setUint32(28, RATE, true);
  file.setUint16(32, 1, true);
  file.setUint16(34, 8, true);
  say(36, 'data');
  file.setUint32(40, n, true);
  for (let i = 44; i < file.byteLength; i++) file.setUint8(i, 128);
  const url = URL.createObjectURL(new Blob([file], { type: 'audio/wav' }));
  const quiet = new Audio(url);
  quiet.muted = true;
  // not before the end: the browser reads the file twice
  quiet.onended = () => {
    URL.revokeObjectURL(url);
  };
  void quiet.play().catch(() => undefined);
}

/** Called when the page has nothing better to do. */
export function warm(): void {
  if (!('AudioBuffer' in window)) return;
  hiss();
  room(RATE);
  room(44100);
  if ('userAgentData' in navigator) open();
}
