// The curves everything moves on. All of them are functions of time alone, so the scene looks the same at the same time
// however many frames were drawn on the way there.

export const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value));
export const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
export const smooth = (from: number, to: number, at: number): number => {
  const share = clamp((at - from) / (to - from));
  return share * share * (3 - 2 * share);
};

export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
// Past the mark and back, for things that pop up.
export const overshoot = (t: number): number => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

// A spring let go at time 0: how far it still is from rest, as a share of where it started, after so many seconds.
export function ring(seconds: number, hertz: number, damping: number): number {
  if (seconds <= 0) {
    return 1;
  }
  const pace = hertz * Math.PI * 2;
  const beat = pace * Math.sqrt(1 - damping * damping);
  return Math.exp(-damping * pace * seconds) * (Math.cos(beat * seconds) + ((damping * pace) / beat) * Math.sin(beat * seconds));
}

// The swing of a spring that was struck at time 0, about 1 at its widest.
export function strike(seconds: number, hertz: number, damping: number): number {
  if (seconds <= 0) {
    return 0;
  }
  const pace = hertz * Math.PI * 2;
  return Math.exp(-damping * pace * seconds) * Math.sin(pace * Math.sqrt(1 - damping * damping) * seconds) * (1 + damping);
}

// A value on a spring that can be sent somewhere else at any time and keeps its speed.
export class Spring {
  private from: number;
  private speed = 0;
  private since = 0;
  target: number;
  private readonly hertz: number;
  private readonly damping: number;

  constructor(value: number, hertz: number, damping: number) {
    this.from = value;
    this.target = value;
    this.hertz = hertz;
    this.damping = damping;
  }

  send(target: number, now: number): void {
    if (target === this.target) {
      return;
    }
    const [value, speed] = [this.at(now), this.speedAt(now)];
    Object.assign(this, { from: value, speed, since: now });
    this.target = target;
  }

  jump(target: number): void {
    Object.assign(this, { from: target, speed: 0 });
    this.target = target;
  }

  // `now` is in milliseconds.
  at(now: number): number {
    const seconds = Math.max(0, (now - this.since) / 1000);
    const pace = this.hertz * Math.PI * 2;
    const beat = pace * Math.sqrt(1 - this.damping ** 2);
    const away = this.from - this.target;
    return this.target + Math.exp(-this.damping * pace * seconds) * (away * Math.cos(beat * seconds)
      + ((this.speed + this.damping * pace * away) / beat) * Math.sin(beat * seconds));
  }

  private speedAt(now: number): number {
    return (this.at(now + 1) - this.at(now - 1)) / 0.002;
  }

  // Whether it has come to rest, to within `close`.
  still(now: number, close: number): boolean {
    const seconds = Math.max(0, (now - this.since) / 1000);
    const pace = this.hertz * Math.PI * 2;
    return Math.exp(-this.damping * pace * seconds) * (Math.abs(this.from - this.target) + Math.abs(this.speed) / pace) < close;
  }
}
