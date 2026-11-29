/* Procedural audio: ambience, music, UI and mechanical effects, plus spoken
 * crew logs through the browser's speech synthesiser. No audio files. */

type SpeakOptions = { pitch?: number; rate?: number; volume?: number; onEnd?: () => void };

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private powered = false;
  private ending = false;
  private humGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private padTimer: number | null = null;
  private chordIndex = 0;
  private disposed = false;
  private volume = 0.8;
  private musicVolume = 0.55;

  get speechSupported() {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume * 0.5;
    this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);
    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0.9;
    this.ambBus.connect(this.master);

    // Noise buffer.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;

    this.buildAmbience();
    this.scheduleChord();
  }

  private buildAmbience() {
    const ctx = this.ctx;
    if (!ctx || !this.ambBus) return;

    const drone = ctx.createGain();
    drone.gain.value = 0.055;
    drone.connect(this.ambBus);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 220;
    filter.Q.value = 0.8;
    filter.connect(drone);

    for (const [freq, type, level] of [
      [55, "sine", 0.7],
      [82.41, "sine", 0.4],
      [110, "triangle", 0.18],
    ] as [number, OscillatorType, number][]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g);
      g.connect(filter);
      osc.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 70;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    this.droneGain = drone;

    // Air.
    if (this.noise) {
      const air = ctx.createBufferSource();
      air.buffer = this.noise;
      air.loop = true;
      const airFilter = ctx.createBiquadFilter();
      airFilter.type = "bandpass";
      airFilter.frequency.value = 420;
      airFilter.Q.value = 0.4;
      const airGain = ctx.createGain();
      airGain.gain.value = 0.035;
      air.connect(airFilter);
      airFilter.connect(airGain);
      airGain.connect(this.ambBus);
      air.start();
    }

    // Powered hum (silent until power returns).
    const hum = ctx.createGain();
    hum.gain.value = 0.0;
    hum.connect(this.ambBus);
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = "lowpass";
    humFilter.frequency.value = 320;
    humFilter.connect(hum);
    const humOsc = ctx.createOscillator();
    humOsc.type = "sawtooth";
    humOsc.frequency.value = 60;
    const humOsc2 = ctx.createOscillator();
    humOsc2.type = "sine";
    humOsc2.frequency.value = 120;
    const humOscGain = ctx.createGain();
    humOscGain.gain.value = 0.4;
    humOsc.connect(humOscGain);
    humOsc2.connect(humOscGain);
    humOscGain.connect(humFilter);
    humOsc.start();
    humOsc2.start();
    this.humGain = hum;

    // Occasional station creak.
    window.setInterval(() => {
      if (!this.ctx || this.disposed) return;
      if (Math.random() < 0.45) this.creak();
    }, 22000);
  }

  private scheduleChord() {
    if (this.disposed) return;
    this.playPad();
    this.padTimer = window.setTimeout(() => this.scheduleChord(), 13000);
  }

  private playPad() {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const chords = [
      [110, 164.81, 220, 261.63],
      [98, 146.83, 196, 246.94],
      [87.31, 130.81, 174.61, 220],
      [130.81, 196, 261.63, 329.63],
    ];
    const chord = chords[this.chordIndex % chords.length];
    this.chordIndex += 1;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(this.ending ? 0.05 : 0.034, now + 3.5);
    gain.gain.linearRampToValueAtTime(0.0001, now + 13);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 820;
    filter.Q.value = 0.6;
    filter.connect(gain);
    gain.connect(this.musicBus);
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? "sine" : "triangle";
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 8;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.5 : 0.22;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + 13.4);
    });
  }

  setVolumes(volume: number, musicVolume: number) {
    this.volume = volume;
    this.musicVolume = musicVolume;
    if (this.master) this.master.gain.value = volume;
    if (this.musicBus) this.musicBus.gain.value = musicVolume * 0.5;
  }

  setPowered(powered: boolean) {
    if (this.powered === powered) return;
    this.powered = powered;
    if (!this.ctx || !this.humGain) return;
    const target = powered ? 0.05 : 0.0;
    this.humGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.humGain.gain.setTargetAtTime(target, this.ctx.currentTime, 1.4);
    if (this.droneGain) this.droneGain.gain.setTargetAtTime(powered ? 0.035 : 0.06, this.ctx.currentTime, 1.5);
  }

  setEnding(ending: boolean) {
    this.ending = ending;
    if (this.droneGain && this.ctx) this.droneGain.gain.setTargetAtTime(ending ? 0.02 : 0.06, this.ctx.currentTime, 2);
  }

  private env(node: AudioNode, gainValue: number, attack: number, decay: number, when = 0) {
    if (!this.ctx) return;
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime + when;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainValue, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);
    node.connect(g);
    g.connect(this.sfxBus ?? this.ctx.destination);
  }

  private tone(freq: number, type: OscillatorType, duration: number, gain = 0.1, when = 0, toFreq?: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    const now = ctx.currentTime + when;
    osc.frequency.setValueAtTime(freq, now);
    if (toFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, toFreq), now + duration);
    this.env(osc, gain, 0.01, duration, when);
    osc.start(now);
    osc.stop(now + duration + 0.1);
  }

  private burst(duration: number, freq: number, gain = 0.1, when = 0, type: BiquadFilterType = "bandpass") {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = 1.1;
    src.connect(filter);
    this.env(filter, gain, 0.005, duration, when);
    src.start(ctx.currentTime + when);
    src.stop(ctx.currentTime + when + duration + 0.1);
  }

  step(surface: "metal" | "grate" | "soft") {
    if (!this.ctx) return;
    const freq = surface === "grate" ? 1400 : surface === "soft" ? 420 : 900;
    this.burst(0.09, freq, surface === "grate" ? 0.055 : 0.045);
    this.tone(surface === "grate" ? 110 : 78, "sine", 0.09, 0.04);
  }

  click() {
    this.tone(1500, "square", 0.03, 0.02);
  }

  beep(freq = 880) {
    this.tone(freq, "sine", 0.11, 0.05);
    this.tone(freq * 2, "sine", 0.06, 0.02, 0.01);
  }

  error() {
    this.tone(180, "square", 0.16, 0.06);
    this.tone(140, "square", 0.22, 0.05, 0.12);
  }

  success() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, "sine", 0.7, 0.05, i * 0.12));
  }

  door() {
    this.burst(0.7, 620, 0.05, 0, "lowpass");
    this.tone(95, "sawtooth", 0.65, 0.035, 0, 55);
    this.tone(220, "sine", 0.3, 0.02, 0.32, 180);
  }

  scan() {
    this.tone(420, "sine", 0.55, 0.035, 0, 1600);
    this.burst(0.35, 2200, 0.02, 0.05);
  }

  powerUp() {
    if (!this.ctx) return;
    this.tone(50, "sawtooth", 3.2, 0.06, 0, 240);
    this.tone(80, "sine", 3.2, 0.05, 0, 320);
    [130.81, 196, 261.63, 392].forEach((f, i) => this.tone(f, "triangle", 2.6, 0.03, 1.4 + i * 0.18));
  }

  alarm() {
    for (let i = 0; i < 3; i++) {
      this.tone(620, "square", 0.3, 0.035, i * 0.62);
      this.tone(470, "square", 0.3, 0.035, i * 0.62 + 0.3);
    }
  }

  chime() {
    this.tone(880, "sine", 1.4, 0.045);
    this.tone(1320, "sine", 1.2, 0.028, 0.06);
    this.tone(1760, "sine", 0.9, 0.018, 0.12);
  }

  creak() {
    this.burst(1.4, 340, 0.02, 0, "bandpass");
    this.tone(64, "sine", 1.2, 0.025, 0, 52);
  }

  hatch() {
    this.burst(0.9, 280, 0.06, 0, "lowpass");
    this.tone(70, "sawtooth", 0.9, 0.04, 0, 40);
  }

  ui() {
    this.tone(720, "sine", 0.05, 0.025);
  }

  speak(text: string, options: SpeakOptions = {}) {
    if (!this.speechSupported) {
      options.onEnd?.();
      return;
    }
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();
      const preferred =
        voices.find((v) => /en-GB/i.test(v.lang) && /Daniel|Google UK English Male/i.test(v.name)) ??
        voices.find((v) => /en-GB/i.test(v.lang)) ??
        voices.find((v) => /en-US/i.test(v.lang) && /Samantha|Google US English/i.test(v.name)) ??
        voices.find((v) => /^en/i.test(v.lang));
      if (preferred) utterance.voice = preferred;
      utterance.rate = options.rate ?? 0.92;
      utterance.pitch = options.pitch ?? 0.95;
      utterance.volume = options.volume ?? 1;
      utterance.onend = () => options.onEnd?.();
      utterance.onerror = () => options.onEnd?.();
      synth.speak(utterance);
    } catch {
      options.onEnd?.();
    }
  }

  stopSpeech() {
    if (!this.speechSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }

  dispose() {
    this.disposed = true;
    this.stopSpeech();
    if (this.padTimer) window.clearTimeout(this.padTimer);
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }
}
