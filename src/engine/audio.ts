import { state } from './store';
// ---------- Sound effects (WebAudio, no files) ----------

let ctx: AudioContext | null = null;
function ac(): AudioContext {
  ctx ??= new AudioContext();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12) {
  const c = ac();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, c.currentTime + start);
  g.gain.linearRampToValueAtTime(vol, c.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

export function sfx(kind: 'right' | 'wrong' | 'done' | 'tap' | 'pop') {
  if (!state.settings.sound) return;
  try {
    if (kind === 'right') {
      tone(660, 0, 0.12, 'triangle');
      tone(990, 0.1, 0.22, 'triangle');
    } else if (kind === 'wrong') {
      tone(220, 0, 0.18, 'sawtooth', 0.06);
      tone(180, 0.12, 0.25, 'sawtooth', 0.06);
    } else if (kind === 'done') {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.3, 'triangle'));
    } else if (kind === 'pop') {
      tone(880, 0, 0.08, 'sine', 0.08);
    } else {
      tone(500, 0, 0.05, 'sine', 0.05);
    }
  } catch {
    /* audio blocked */
  }
}

