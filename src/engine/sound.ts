// Motor de audio procedural ligero (Web Audio API) — cero archivos pesados
let ctx: AudioContext | null = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function setMuted(v: boolean) {
  muted = v;
}

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function tone(freq: number, endFreq: number, dur: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
  const c = getCtx();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
  g.gain.setValueAtTime(0.001, t0);
  g.gain.linearRampToValueAtTime(gainVal, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  draw() {
    tone(520, 740, 0.08, 'triangle', 0.05);
  },
  deploy() {
    tone(220, 140, 0.12, 'triangle', 0.09);
    tone(440, 520, 0.1, 'sine', 0.04, 0.03);
  },
  link() {
    tone(587, 880, 0.16, 'sine', 0.06);
  },
  resonance() {
    tone(523.25, 523.25, 0.25, 'triangle', 0.07, 0);
    tone(659.25, 659.25, 0.28, 'triangle', 0.07, 0.07);
    tone(783.99, 1046.5, 0.35, 'sine', 0.08, 0.14);
  },
  hit(dmgType?: string) {
    if (dmgType === 'Magico') {
      tone(660, 280, 0.22, 'sine', 0.09);
      tone(990, 440, 0.18, 'triangle', 0.05, 0.04);
    } else if (dmgType === 'Distancia') {
      tone(900, 320, 0.11, 'sawtooth', 0.05);
    } else {
      tone(150, 52, 0.16, 'sawtooth', 0.1);
    }
  },
  cataclysm() {
    tone(95, 38, 0.65, 'sawtooth', 0.12);
    tone(140, 55, 0.55, 'triangle', 0.09, 0.08);
  },
  turn() {
    tone(392, 494, 0.14, 'sine', 0.05);
  },
  victory() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.07, i * 0.09));
  },
};

