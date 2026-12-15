// A short two-note chime. Unlock audio on a user gesture, never on page load.
export class SchoolBell {
  private audio?: AudioContext;
  private output?: GainNode;
  private steps?: AudioBuffer;
  private stepGain?: GainNode;
  private readonly nextStep = [0, 0];

  enable() {
    if (!globalThis.AudioContext) return false;
    if (!this.audio) {
      const ctx = new AudioContext();
      this.audio = ctx;
      this.output = ctx.createGain();
      this.output.connect(ctx.destination);
      this.stepGain = ctx.createGain();
      this.stepGain.connect(this.output);
      void this.loadSteps(ctx).catch((error) => globalThis.reportError(error));
    }
    void this.audio.resume();
    if (this.output) this.output.gain.value = 1;
    return true;
  }
  mute() {
    if (this.output) this.output.gain.value = 0;
  }
  ring(teaching: boolean) {
    const ctx = this.audio,
      output = this.output;
    if (!ctx || !output?.gain.value) return;
    const notes = teaching ? [659, 880] : [880, 659];
    for (const [i, hz] of notes.entries()) {
      const start = ctx.currentTime + 0.34 * i;
      for (const ratio of [1, 2.01]) {
        const tone = ctx.createOscillator(),
          volume = ctx.createGain();
        tone.frequency.value = hz * ratio;
        volume.gain.setValueAtTime(0.0001, start);
        volume.gain.exponentialRampToValueAtTime(0.078 / (ratio * ratio), start + 0.012);
        volume.gain.exponentialRampToValueAtTime(0.0001, start + 1.3);
        tone.connect(volume).connect(output);
        tone.start(start);
        tone.stop(start + 1.32);
      }
    }
  }
  private async loadSteps(ctx: AudioContext) {
    const response = await fetch("/audio/footfalls.wav");
    if (!response.ok) throw new Error(`Footfalls HTTP ${response.status}`);
    this.steps = await ctx.decodeAudioData(await response.arrayBuffer());
  }

  footfall(indoor: boolean, right: boolean) {
    const ctx = this.audio,
      output = this.output;
    if (!ctx || !output?.gain.value || ctx.state !== "running" || !this.steps || !this.stepGain)
      return;
    // Six concrete then six wood recordings. Adjacent quarter-second slots
    // are left/right pairs with silence at the end to isolate each impact.
    const side = right ? 1 : 0;
    const pair = this.nextStep[side] ?? 0;
    const slot = (indoor ? 6 : 0) + pair * 2 + side;
    this.nextStep[side] = (pair + 1) % 3;
    const source = ctx.createBufferSource();
    source.buffer = this.steps;
    this.stepGain.gain.value = 10 ** ((indoor ? -10 : -15) / 20);
    source.connect(this.stepGain);
    source.start(0, slot * 0.25, 0.24);
  }
  ambient(aboard: boolean, weather: string) {
    const ctx = this.audio,
      output = this.output;
    if (!ctx || !output?.gain.value) return;
    if (!aboard && weather === "rain") return;
    const notes = aboard ? [82, 104, 83, 96] : [2280, 2760, 2140];
    for (const [i, hz] of notes.entries()) {
      const start = ctx.currentTime + i * (aboard ? 0.5 : 0.16);
      const tone = ctx.createOscillator(),
        volume = ctx.createGain();
      tone.frequency.setValueAtTime(hz, start);
      tone.frequency.exponentialRampToValueAtTime(hz * (aboard ? 0.62 : 1.33), start + 0.09);
      volume.gain.setValueAtTime(0.0001, start);
      volume.gain.exponentialRampToValueAtTime(aboard ? 0.035 : 0.009, start + 0.014);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + (aboard ? 0.25 : 0.115));
      tone.connect(volume).connect(output);
      tone.start(start);
      tone.stop(start + 0.26);
    }
  }
  close() {
    void this.audio?.close();
  }
}
