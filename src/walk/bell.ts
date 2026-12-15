// A short two-note chime. Unlock audio on a user gesture, never on page load.
export class SchoolBell {
  private audio?: AudioContext;
  private output?: GainNode;
  private readonly steps = new Map<boolean, AudioBuffer>();

  enable() {
    if (!globalThis.AudioContext) return false;
    if (!this.audio) {
      const ctx = new AudioContext();
      this.audio = ctx;
      this.output = ctx.createGain();
      this.output.connect(ctx.destination);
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
  footfall(indoor: boolean, right: boolean) {
    const ctx = this.audio,
      output = this.output;
    if (!ctx || !output?.gain.value || ctx.state !== "running") return;
    let buffer = this.steps.get(indoor);
    if (!buffer) {
      buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.19), ctx.sampleRate);
      const samples = buffer.getChannelData(0);
      // Heel impact, a short sole scuff and a quieter toe contact.
      let low = 0,
        mid = 0;
      for (let i = 0; i < samples.length; i++) {
        const t = i / ctx.sampleRate,
          noise = Math.random() * 2 - 1;
        low += 0.045 * (noise - low);
        mid += 0.32 * (noise - mid);
        const toe = Math.max(0, t - 0.049);
        const impact = (1 - Math.exp(-t * 1400)) * Math.exp(-t * 43);
        const scuff = (1 - Math.exp(-toe * 400)) * Math.exp(-toe * 48);
        const thump = Math.sin(
          2 * Math.PI * ((indoor ? 130 : 98) * t + 0.81 * (1 - Math.exp(-t * 110))),
        );
        samples[i] =
          impact * (0.115 * thump + 0.26 * low + 0.08 * mid) +
          scuff * (0.17 * low + 0.069 * mid + 0.019 * noise);
      }
      if (indoor) {
        const delay = Math.round(0.043 * ctx.sampleRate);
        for (let i = delay; i < samples.length; i++)
          samples[i] = Number(samples[i]) + Number(samples[i - delay]) * 0.17;
      }
      this.steps.set(indoor, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = (right ? 0.965 : 1.025) + Math.random() * 0.025;
    source.connect(output);
    source.start();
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
