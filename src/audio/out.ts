/** No sound of the page is louder than this, whatever comes together: −9 dB of full scale. */
export const CEILING = 0.354;

/** Straight up to 0.26, then it bends and never passes the ceiling. */
const lid = (): Float32Array<ArrayBuffer> => {
  const c = new Float32Array(4097);
  const from = 0.26;
  const room = CEILING - from;
  for (let i = 0; i < c.length; i++) {
    const x = (i / (c.length - 1)) * 2 - 1;
    const a = Math.abs(x);
    c[i] = Math.sign(x) * (a < from ? a : from + room * Math.tanh((a - from) / room));
  }
  return c;
};

/** The one way to the loudspeaker: everything passes the switch of the top row and the ceiling. */
export class Out {
  readonly in: GainNode;
  private readonly gate: GainNode;

  constructor(
    readonly ctx: BaseAudioContext,
    open = 0,
  ) {
    this.in = new GainNode(ctx, { gain: 1 });
    this.gate = new GainNode(ctx, { gain: open });
    this.in
      .connect(new WaveShaperNode(ctx, { curve: lid() }))
      .connect(this.gate)
      .connect(ctx.destination);
  }

  open(on: boolean, tau = on ? 0.12 : 0.03): void {
    const t = this.ctx.currentTime;
    this.gate.gain.cancelScheduledValues(t);
    this.gate.gain.setTargetAtTime(on ? 1 : 0, t, tau);
  }
}
