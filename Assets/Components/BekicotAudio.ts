// Studio-Grade Procedural Semi-Realistic Web Audio Sound Engine for Crash Bekicot
// 100% offline, clip-free (master compressor + soft-clip safety ceiling), outdoor track convolution reverb,
// 4-gear shifter kart combustion engine with exhaust saturation & decel crackles, dual-formant tire screech,
// ice scrape, off-road gravel crunch, speed wind rush, biome ambience, and layered physical foley SFX!

import { CharacterId, CharacterMood, TrackId } from "../Scripts/BekicotConfig";

function createSaturationCurve(drive = 2.6): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = drive;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Asymmetric warm exhaust/tube soft-clipping (adds authentic 2nd & 3rd combustion harmonics!)
    const shifted = x + 0.08 * x * x;
    curve[i] = Math.tanh(shifted * k) / Math.tanh(k);
  }
  return curve;
}

function createOutdoorImpulse(ctx: AudioContext, duration = 0.36): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * duration);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const w = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.8);
      // Warm outdoor reflection damping (low-pass tail)
      lp = lp * 0.62 + w * 0.38;
      // Distinct early trackside barrier/grandstand reflections
      let early = 0;
      if (i === Math.floor(rate * (0.018 + ch * 0.004))) early = 0.55;
      else if (i === Math.floor(rate * (0.042 + ch * 0.007))) early = 0.35;
      else if (i === Math.floor(rate * (0.078 + ch * 0.005))) early = 0.22;
      data[i] = lp * 0.48 + early;
    }
  }
  return buf;
}

export class BekicotAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private reverbFb: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private pinkBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;

  // 3-Gear Sporty Shifter-Kart Combustion Engine
  private engSub: OscillatorNode | null = null;
  private engSaw1: OscillatorNode | null = null;
  private engSaw2: OscillatorNode | null = null;
  private engWhine: OscillatorNode | null = null;
  private engWhineGain: GainNode | null = null;
  private engRumble: AudioBufferSourceNode | null = null;
  private engRumbleBP: BiquadFilterNode | null = null;
  private engRumbleGain: GainNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engPeak: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;
  private currentGear = 1;
  private shiftCutUntil = 0;
  private rpmSmooth = 0.14;
  private throttleSmooth = 0.0;

  // High-speed aerodynamic wind rush
  private windSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  // Dual-formant asphalt tire screech + rubber scrub + ice blade + off-road gravel
  private tireSrc: AudioBufferSourceNode | null = null;
  private tireF1: BiquadFilterNode | null = null;
  private tireF2: BiquadFilterNode | null = null;
  private tireScrubF: BiquadFilterNode | null = null;
  private tireLfo: OscillatorNode | null = null;
  private tireGain: GainNode | null = null;
  private iceFilter: BiquadFilterNode | null = null;
  private iceGain: GainNode | null = null;
  private gravelFilter: BiquadFilterNode | null = null;
  private gravelGain: GainNode | null = null;
  private waterFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;

  // Continuous clinging high-voltage lightning shock arc & corona sizzle
  private shockOsc1: OscillatorNode | null = null;
  private shockOsc2: OscillatorNode | null = null;
  private shockBand: BiquadFilterNode | null = null;
  private shockNoiseSrc: AudioBufferSourceNode | null = null;
  private shockSizzleFilter: BiquadFilterNode | null = null;
  private shockLfo: OscillatorNode | null = null;
  private shockGain: GainNode | null = null;
  private nextShockZapTime = 0;

  // Biome-adaptive environmental ambience
  private ambSrc: AudioBufferSourceNode | null = null;
  private ambFilter: BiquadFilterNode | null = null;
  private ambGain: GainNode | null = null;
  private ambLfo: OscillatorNode | null = null;
  private ambLfoGain: GainNode | null = null;
  private ambLfoFreqGain: GainNode | null = null;
  private activeBiome: TrackId = "pantai";

  private muted = false;
  private volume = 0.8;
  private prevGas = 0;
  private lastPopTime = 0;
  private lastVoiceTime = 0;

  public init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      this.ctx = ctx;

      // Studio Master Chain: MasterGain -> Compressor -> Soft Safety Limiter -> Output
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 12;
      comp.ratio.value = 5.5;
      comp.attack.value = 0.003;
      comp.release.value = 0.13;

      const limiter = ctx.createWaveShaper();
      limiter.curve = createSaturationCurve(1.25);

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;

      // Lightweight outdoor track slapback ambience bus (zero FFT ConvolverNode CPU overhead & zero leaked nodes!)
      const slapIn = ctx.createGain();
      slapIn.gain.value = 0.14;
      const slapDelay = ctx.createDelay(0.15);
      slapDelay.delayTime.value = 0.048;
      const slapLP = ctx.createBiquadFilter();
      slapLP.type = "lowpass";
      slapLP.frequency.value = 1850;
      const slapFb = ctx.createGain();
      slapFb.gain.value = 0.22;
      slapIn.connect(slapDelay);
      slapDelay.connect(slapLP);
      slapLP.connect(master);
      slapLP.connect(slapFb);
      slapFb.connect(slapDelay);

      master.connect(comp);
      comp.connect(limiter);
      limiter.connect(ctx.destination);

      this.masterGain = master;
      this.reverbSend = slapIn;
      this.reverbFb = slapFb;

      // Pre-generate 3-second seamless noise buffers (White, Pink, Brown)
      const len = ctx.sampleRate * 3;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      this.pinkBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      this.brownBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const wn = this.noiseBuf.getChannelData(0);
      const pn = this.pinkBuf.getChannelData(0);
      const bn = this.brownBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let br = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        wn[i] = w;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        pn[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
        br = (br + 0.024 * w) / 1.024;
        bn[i] = Math.max(-1, Math.min(1, br * 3.4));
      }

      this.setupEngine(ctx, master);
      this.setupWind(ctx, master);
      this.setupTires(ctx, master);
      this.setupShock(ctx, master);
      this.setupBiomeAmbience(ctx, master);
      this.setBiome(this.activeBiome);
    } catch {
      // Ignore Web Audio errors in headless environments
    }
  }

  private connectOutput(node: AudioNode, reverbAmt = 0.35) {
    if (!this.ctx || !this.masterGain) return;
    node.connect(this.masterGain);
    if (this.reverbSend && reverbAmt > 0.2) {
      node.connect(this.reverbSend);
    }
  }

  private setupEngine(ctx: AudioContext, dest: AudioNode) {
    // Warm, sporty kart exhaust saturation (gentle 1.85x drive, zero-overhead oversampling!)
    const shaper = ctx.createWaveShaper();
    shaper.curve = createSaturationCurve(1.85);
    shaper.oversample = "none";

    const peak = ctx.createBiquadFilter();
    peak.type = "peaking";
    peak.frequency.value = 280;
    peak.Q.value = 1.6;
    peak.gain.value = 4.5;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 320;
    filter.Q.value = 1.35;

    const gain = ctx.createGain();
    gain.gain.value = 0.0;

    // 1. Warm cylinder fundamental punch (triangle)
    const sub = ctx.createOscillator();
    sub.type = "triangle";
    sub.frequency.value = 44;
    const subG = ctx.createGain();
    subG.gain.value = 0.64;
    sub.connect(subG);
    subG.connect(shaper);

    // 2. Primary combustion firing harmonic (sawtooth at 1x f0 for rich throaty low-mid body)
    const saw1 = ctx.createOscillator();
    saw1.type = "sawtooth";
    saw1.frequency.value = 44;
    const saw1G = ctx.createGain();
    saw1G.gain.value = 0.34;
    saw1.connect(saw1G);
    saw1G.connect(shaper);

    // 3. Upper exhaust harmonic (2x f0 slightly detuned for organic racing kart growl!)
    const saw2 = ctx.createOscillator();
    saw2.type = "sawtooth";
    saw2.frequency.value = 88.4;
    const saw2G = ctx.createGain();
    saw2G.gain.value = 0.20;
    saw2.connect(saw2G);
    saw2G.connect(shaper);

    // 4. Clean subtle gearbox / chain mechanical whine
    const whine = ctx.createOscillator();
    whine.type = "triangle";
    whine.frequency.value = 260;
    const whineG = ctx.createGain();
    whineG.gain.value = 0.0;
    whine.connect(whineG);
    whineG.connect(gain);

    // 5. Throttle-linked intake air & exhaust breath (mixed AFTER waveshaper so zero harsh fuzz!)
    const rumble = ctx.createBufferSource();
    rumble.buffer = this.pinkBuf;
    rumble.loop = true;
    const rumbleBP = ctx.createBiquadFilter();
    rumbleBP.type = "bandpass";
    rumbleBP.frequency.value = 240;
    rumbleBP.Q.value = 1.1;
    const rumbleG = ctx.createGain();
    rumbleG.gain.value = 0.14;
    rumble.connect(rumbleBP);
    rumbleBP.connect(rumbleG);
    rumbleG.connect(filter);

    shaper.connect(peak);
    peak.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    sub.start();
    saw1.start();
    saw2.start();
    whine.start();
    rumble.start();

    this.engSub = sub;
    this.engSaw1 = saw1;
    this.engSaw2 = saw2;
    this.engWhine = whine;
    this.engWhineGain = whineG;
    this.engRumble = rumble;
    this.engRumbleBP = rumbleBP;
    this.engRumbleGain = rumbleG;
    this.engFilter = filter;
    this.engPeak = peak;
    this.engGain = gain;
  }

  private setupWind(ctx: AudioContext, dest: AudioNode) {
    const src = ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 420;
    filter.Q.value = 0.65;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start();

    this.windSrc = src;
    this.windFilter = filter;
    this.windGain = gain;
  }

  private setupTires(ctx: AudioContext, dest: AudioNode) {
    const tireSrc = ctx.createBufferSource();
    tireSrc.buffer = this.noiseBuf;
    tireSrc.loop = true;

    // Dual-formant rubber slip-stick squeal (authentic racing tire shriek!) + lower rubber scrub
    const f1 = ctx.createBiquadFilter();
    f1.type = "bandpass";
    f1.frequency.value = 1040;
    f1.Q.value = 9.5;
    const g1 = ctx.createGain();
    g1.gain.value = 0.55;

    const f2 = ctx.createBiquadFilter();
    f2.type = "bandpass";
    f2.frequency.value = 2160;
    f2.Q.value = 11.0;
    const g2 = ctx.createGain();
    g2.gain.value = 0.36;

    const scrubF = ctx.createBiquadFilter();
    scrubF.type = "bandpass";
    scrubF.frequency.value = 480;
    scrubF.Q.value = 2.2;
    const gScrub = ctx.createGain();
    gScrub.gain.value = 0.42;

    // Organic tire slip pitch flutter LFO
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 6.8;
    const lfoG1 = ctx.createGain();
    lfoG1.gain.value = 65;
    const lfoG2 = ctx.createGain();
    lfoG2.gain.value = 130;
    lfo.connect(lfoG1);
    lfoG1.connect(f1.frequency);
    lfo.connect(lfoG2);
    lfoG2.connect(f2.frequency);

    const tireGain = ctx.createGain();
    tireGain.gain.value = 0;

    tireSrc.connect(f1);
    f1.connect(g1);
    g1.connect(tireGain);

    tireSrc.connect(f2);
    f2.connect(g2);
    g2.connect(tireGain);

    tireSrc.connect(scrubF);
    scrubF.connect(gScrub);
    gScrub.connect(tireGain);

    tireGain.connect(dest);

    // Crystalline frozen-ice slide layer
    const iceF = ctx.createBiquadFilter();
    iceF.type = "bandpass";
    iceF.frequency.value = 3900;
    iceF.Q.value = 4.2;
    const iceG = ctx.createGain();
    iceG.gain.value = 0;
    tireSrc.connect(iceF);
    iceF.connect(iceG);
    iceG.connect(dest);

    // Off-road sand / gravel shoulder crunch layer
    const gravF = ctx.createBiquadFilter();
    gravF.type = "bandpass";
    gravF.frequency.value = 820;
    gravF.Q.value = 1.4;
    const gravG = ctx.createGain();
    gravG.gain.value = 0;
    tireSrc.connect(gravF);
    gravF.connect(gravG);
    gravG.connect(dest);

    // Shallow river water hydroplane & splash rush layer (Ngarai Tirta!)
    const watF = ctx.createBiquadFilter();
    watF.type = "bandpass";
    watF.frequency.value = 1350;
    watF.Q.value = 0.85;
    const watG = ctx.createGain();
    watG.gain.value = 0;
    tireSrc.connect(watF);
    watF.connect(watG);
    watG.connect(dest);

    tireSrc.start();
    lfo.start();

    this.tireSrc = tireSrc;
    this.tireF1 = f1;
    this.tireF2 = f2;
    this.tireScrubF = scrubF;
    this.tireLfo = lfo;
    this.tireGain = tireGain;
    this.iceFilter = iceF;
    this.iceGain = iceG;
    this.gravelFilter = gravF;
    this.gravelGain = gravG;
    this.waterFilter = watF;
    this.waterGain = watG;
  }

  private setupShock(ctx: AudioContext, dest: AudioNode) {
    // High-voltage electric arc buzz + crackling corona sizzle while lightning clings to kart!
    const shaper = ctx.createWaveShaper();
    shaper.curve = createSaturationCurve(4.6);
    shaper.oversample = "none";

    const osc1 = ctx.createOscillator();
    osc1.type = "sawtooth";
    osc1.frequency.value = 108;
    const osc1G = ctx.createGain();
    osc1G.gain.value = 0.48;
    osc1.connect(osc1G);
    osc1G.connect(shaper);

    const osc2 = ctx.createOscillator();
    osc2.type = "sawtooth";
    osc2.frequency.value = 223;
    const osc2G = ctx.createGain();
    osc2G.gain.value = 0.36;
    osc2.connect(osc2G);
    osc2G.connect(shaper);

    // Shape arc buzz: clear sub-200Hz rumble, emphasize gritty 950-1600Hz plasma buzz, tame ultra-harsh hiss
    const arcHP = ctx.createBiquadFilter();
    arcHP.type = "highpass";
    arcHP.frequency.value = 210;

    const band = ctx.createBiquadFilter();
    band.type = "peaking";
    band.frequency.value = 1180;
    band.Q.value = 1.4;
    band.gain.value = 7.0;

    const arcLP = ctx.createBiquadFilter();
    arcLP.type = "lowpass";
    arcLP.frequency.value = 4200;

    const arcBusG = ctx.createGain();
    arcBusG.gain.value = 0.52;

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuf;
    noiseSrc.loop = true;

    const sizzleF = ctx.createBiquadFilter();
    sizzleF.type = "bandpass";
    sizzleF.frequency.value = 3600;
    sizzleF.Q.value = 1.25;

    const sizzleG = ctx.createGain();
    sizzleG.gain.value = 0.65;

    // Fast erratic electrical arc flutter LFO (syncs acoustic crackle with visual jumping arcs)
    const lfo = ctx.createOscillator();
    lfo.type = "triangle";
    lfo.frequency.value = 19.5;
    const lfoBandG = ctx.createGain();
    lfoBandG.gain.value = 360;
    const lfoSizFreqG = ctx.createGain();
    lfoSizFreqG.gain.value = 950;
    const lfoSizAmpG = ctx.createGain();
    lfoSizAmpG.gain.value = 0.22;
    const lfoArcAmpG = ctx.createGain();
    lfoArcAmpG.gain.value = 0.14;
    lfo.connect(lfoBandG);
    lfoBandG.connect(band.frequency);
    lfo.connect(lfoSizFreqG);
    lfoSizFreqG.connect(sizzleF.frequency);
    lfo.connect(lfoSizAmpG);
    lfoSizAmpG.connect(sizzleG.gain);
    lfo.connect(lfoArcAmpG);
    lfoArcAmpG.connect(arcBusG.gain);

    const shockGain = ctx.createGain();
    shockGain.gain.value = 0;

    shaper.connect(arcHP);
    arcHP.connect(band);
    band.connect(arcLP);
    arcLP.connect(arcBusG);
    arcBusG.connect(shockGain);

    noiseSrc.connect(sizzleF);
    sizzleF.connect(sizzleG);
    sizzleG.connect(shockGain);

    shockGain.connect(dest);
    if (this.reverbSend) {
      const revTap = ctx.createGain();
      revTap.gain.value = 0.26;
      shockGain.connect(revTap);
      revTap.connect(this.reverbSend);
    }

    osc1.start();
    osc2.start();
    noiseSrc.start();
    lfo.start();

    this.shockOsc1 = osc1;
    this.shockOsc2 = osc2;
    this.shockBand = band;
    this.shockNoiseSrc = noiseSrc;
    this.shockSizzleFilter = sizzleF;
    this.shockLfo = lfo;
    this.shockGain = shockGain;
  }

  private setupBiomeAmbience(ctx: AudioContext, dest: AudioNode) {
    const src = ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 380;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.04;

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.14;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.022;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);

    const lfoFilterGain = ctx.createGain();
    lfoFilterGain.gain.value = 180;
    lfo.connect(lfoFilterGain);
    lfoFilterGain.connect(filter.frequency);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start();
    lfo.start();

    this.ambSrc = src;
    this.ambFilter = filter;
    this.ambGain = gain;
    this.ambLfo = lfo;
    this.ambLfoGain = lfoGain;
    this.ambLfoFreqGain = lfoFilterGain;
  }

  public setBiome(trackId: TrackId) {
    this.activeBiome = trackId;
    if (!this.ctx || !this.ambFilter || !this.ambGain || !this.ambLfo || !this.ambLfoGain || !this.ambLfoFreqGain) return;
    const t = this.ctx.currentTime;
    if (trackId === "pantai") {
      // Rolling tropical ocean surf
      this.ambFilter.type = "lowpass";
      this.ambFilter.frequency.setTargetAtTime(380, t, 0.25);
      this.ambFilter.Q.setTargetAtTime(0.7, t, 0.25);
      this.ambGain.gain.setTargetAtTime(0.042, t, 0.25);
      this.ambLfo.frequency.setTargetAtTime(0.14, t, 0.25);
      this.ambLfoGain.gain.setTargetAtTime(0.022, t, 0.25);
      this.ambLfoFreqGain.gain.setTargetAtTime(190, t, 0.25);
    } else if (trackId === "hutan") {
      // Soft rustling mushroom-forest wind
      this.ambFilter.type = "bandpass";
      this.ambFilter.frequency.setTargetAtTime(540, t, 0.25);
      this.ambFilter.Q.setTargetAtTime(0.9, t, 0.25);
      this.ambGain.gain.setTargetAtTime(0.030, t, 0.25);
      this.ambLfo.frequency.setTargetAtTime(0.22, t, 0.25);
      this.ambLfoGain.gain.setTargetAtTime(0.012, t, 0.25);
      this.ambLfoFreqGain.gain.setTargetAtTime(140, t, 0.25);
    } else if (trackId === "kawah") {
      // Deep subterranean volcanic rumble
      this.ambFilter.type = "lowpass";
      this.ambFilter.frequency.setTargetAtTime(150, t, 0.25);
      this.ambFilter.Q.setTargetAtTime(1.4, t, 0.25);
      this.ambGain.gain.setTargetAtTime(0.068, t, 0.25);
      this.ambLfo.frequency.setTargetAtTime(0.19, t, 0.25);
      this.ambLfoGain.gain.setTargetAtTime(0.020, t, 0.25);
      this.ambLfoFreqGain.gain.setTargetAtTime(55, t, 0.25);
    } else if (trackId === "ngarai") {
      // Rushing canyon river & cascading waterfall ambience
      this.ambFilter.type = "bandpass";
      this.ambFilter.frequency.setTargetAtTime(640, t, 0.25);
      this.ambFilter.Q.setTargetAtTime(0.65, t, 0.25);
      this.ambGain.gain.setTargetAtTime(0.044, t, 0.25);
      this.ambLfo.frequency.setTargetAtTime(0.18, t, 0.25);
      this.ambLfoGain.gain.setTargetAtTime(0.014, t, 0.25);
      this.ambLfoFreqGain.gain.setTargetAtTime(160, t, 0.25);
    } else {
      // Cold whistling alpine peak wind
      this.ambFilter.type = "bandpass";
      this.ambFilter.frequency.setTargetAtTime(760, t, 0.25);
      this.ambFilter.Q.setTargetAtTime(2.6, t, 0.25);
      this.ambGain.gain.setTargetAtTime(0.036, t, 0.25);
      this.ambLfo.frequency.setTargetAtTime(0.28, t, 0.25);
      this.ambLfoGain.gain.setTargetAtTime(0.018, t, 0.25);
      this.ambLfoFreqGain.gain.setTargetAtTime(240, t, 0.25);
    }
  }

  public setEngineActive(active: boolean) {
    if (!this.ctx || !this.engGain || !this.tireGain) return;
    const t = this.ctx.currentTime;
    if (!active) {
      this.engGain.gain.setTargetAtTime(0, t, 0.08);
      this.tireGain.gain.setTargetAtTime(0, t, 0.05);
      this.iceGain?.gain.setTargetAtTime(0, t, 0.05);
      this.gravelGain?.gain.setTargetAtTime(0, t, 0.05);
      this.waterGain?.gain.setTargetAtTime(0, t, 0.05);
      this.shockGain?.gain.setTargetAtTime(0, t, 0.04);
      this.windGain?.gain.setTargetAtTime(0, t, 0.08);
      this.nextShockZapTime = 0;
      this.currentGear = 1;
    }
  }

  public update(
    speedRatio: number,
    gas: number,
    drifting: boolean,
    grounded: boolean,
    boosting: boolean,
    onIce = false,
    offRoad = false,
    inWater = false,
    inTunnel = false,
    shockTime = 0,
    nearbyShock = 0
  ) {
    if (!this.ctx || !this.engSub || !this.engSaw1 || !this.engSaw2 || !this.engFilter || !this.engGain) return;
    const t = this.ctx.currentTime;
    const spd = Math.min(1.55, Math.max(0, speedRatio));

    // 3 Sporty Kart Gears calibrated directly to normal 0..1.0 top speed so normal driving hits full powerband!
    // (Boost pushes smoothly into 1.0..1.28 overdrive on top of an already aggressive full-throttle kart roar!)
    const upBounds = [0, 0.38, 0.70];
    const dnBounds = [0, 0.28, 0.56];
    const prevGear = this.currentGear;
    if (this.currentGear < 3 && spd > upBounds[this.currentGear]) {
      this.currentGear++;
    } else if (this.currentGear > 1 && spd < dnBounds[this.currentGear - 1]) {
      this.currentGear--;
    }

    if (this.currentGear > prevGear && gas > 0 && grounded) {
      // Quick snappy 32ms upshift bark (short enough to feel crisp, never hollow!)
      this.shiftCutUntil = t + 0.032;
      this.playExhaustPop(true);
    }

    const gearMin = [0, 0.0, 0.22, 0.48][this.currentGear];
    const gearMax = [0, 0.42, 0.74, 1.02][this.currentGear];
    const gearNorm = Math.max(0, Math.min(1.0, (spd - gearMin) / Math.max(0.20, gearMax - gearMin)));
    // Blend 55% overall speed + 45% gear band so pitch climbs excitingly AND stays strong & sporty in top gear!
    const speedRpm = Math.min(1.0, spd) * 0.55 + gearNorm * 0.45;
    const boostOverdrive = boosting ? 0.22 + Math.max(0, spd - 1.0) * 0.35 : Math.max(0, spd - 1.0) * 0.28;

    // Immediate throttle load response so pressing gas ALWAYS sounds punchy & alive!
    this.throttleSmooth += ((gas > 0 ? 1 : 0) - this.throttleSmooth) * 0.26;
    const airFlare = !grounded && gas > 0 ? 0.16 : 0;
    const targetRpm = Math.min(1.32, 0.14 + speedRpm * 0.72 + this.throttleSmooth * 0.16 + boostOverdrive + airFlare);
    this.rpmSmooth += (targetRpm - this.rpmSmooth) * 0.24;

    const isShocked = shockTime > 0;
    const shockFade = isShocked ? Math.min(1.0, shockTime / 0.75) : 0;
    const shockStutter = isShocked && Math.sin(t * 47.0) * Math.sin(t * 19.3) > 0.52;
    const shockPitchJitter = isShocked ? 1 + Math.sin(t * 53.0) * 0.032 * shockFade : 1;

    const baseHz = (42 + this.rpmSmooth * 96) * shockPitchJitter;
    const inCut = t < this.shiftCutUntil;

    this.engSub.frequency.setTargetAtTime(baseHz, t, 0.028);
    this.engSaw1.frequency.setTargetAtTime(baseHz * 1.002, t, 0.028);
    this.engSaw2.frequency.setTargetAtTime(baseHz * 2.005, t, 0.028);
    this.engWhine?.frequency.setTargetAtTime(240 + spd * 780 + (boosting ? 180 : 0), t, 0.05);
    this.engWhineGain?.gain.setTargetAtTime(Math.max(0, (spd - 0.32) * 0.015), t, 0.07);
    this.engRumbleBP?.frequency.setTargetAtTime(180 + this.rpmSmooth * 420, t, 0.04);
    this.engRumbleGain?.gain.setTargetAtTime(0.08 + this.throttleSmooth * 0.15 + (boosting ? 0.06 : 0), t, 0.04);

    this.engPeak?.frequency.setTargetAtTime(230 + this.rpmSmooth * 380, t, 0.045);
    // Open muffler aggressively whenever gas is pressed (normal driving sounds full-throated, coasting softens!)
    const rawCutoff = inCut
      ? 260
      : 260 + this.rpmSmooth * 760 + this.throttleSmooth * 560 + (boosting ? 480 : 0);
    const cutoff = shockStutter ? rawCutoff * 0.68 : rawCutoff;
    this.engFilter.frequency.setTargetAtTime(cutoff, t, 0.036);

    const rawEngLevel = inCut
      ? 0.08
      : 0.068 + this.rpmSmooth * 0.088 + this.throttleSmooth * 0.072 + (boosting ? 0.024 : 0);
    const engLevel = shockStutter ? rawEngLevel * 0.72 : rawEngLevel;
    this.engGain.gain.setTargetAtTime(engLevel, t, 0.036);

    // Exhaust overrun decel crackles/burbles when lifting off throttle at high speed!
    if (this.prevGas > 0 && gas === 0 && spd > 0.52 && t - this.lastPopTime > 0.22) {
      this.lastPopTime = t;
      this.playExhaustPop(false);
      if (spd > 0.82) {
        this.playExhaustPop(false, 0.075);
        this.playExhaustPop(false, 0.165);
      }
    }
    this.prevGas = gas;

    // Aerodynamic high-speed wind rush
    if (this.windGain && this.windFilter) {
      const windLvl = Math.max(0, (spd - 0.38) * 0.085) + (boosting ? 0.045 : 0) + (!grounded && spd > 0.4 ? 0.03 : 0);
      this.windGain.gain.setTargetAtTime(Math.min(0.14, windLvl), t, 0.09);
      this.windFilter.frequency.setTargetAtTime(320 + spd * 640 + (boosting ? 280 : 0), t, 0.09);
    }

    // Surface-aware tire screech (Asphalt dual-formant rubber vs. Frozen Ice blade vs. Off-road Gravel!)
    if (this.tireGain && this.tireF1 && this.tireF2 && this.tireScrubF) {
      const slipOnAsphalt = drifting && !onIce && grounded && spd > 0.26;
      const screech = slipOnAsphalt ? Math.min(0.115, (spd - 0.22) * 0.125) : 0;
      this.tireGain.gain.setTargetAtTime(screech, t, 0.045);
      this.tireF1.frequency.setTargetAtTime(920 + spd * 480, t, 0.06);
      this.tireF2.frequency.setTargetAtTime(1920 + spd * 860, t, 0.06);
      this.tireScrubF.frequency.setTargetAtTime(410 + spd * 240, t, 0.06);
    }

    if (this.iceGain && this.iceFilter) {
      const iceSlide = onIce && grounded && spd > 0.22 ? Math.min(0.085, (drifting ? 0.085 : 0.042) * spd) : 0;
      this.iceGain.gain.setTargetAtTime(iceSlide, t, 0.05);
      this.iceFilter.frequency.setTargetAtTime(3200 + spd * 1800, t, 0.06);
    }

    if (this.gravelGain && this.gravelFilter) {
      const gravelAmt = offRoad && !inWater && grounded && spd > 0.14 ? Math.min(0.10, spd * 0.095) : 0;
      this.gravelGain.gain.setTargetAtTime(gravelAmt, t, 0.05);
      this.gravelFilter.frequency.setTargetAtTime(620 + spd * 540, t, 0.05);
    }

    if (this.waterGain && this.waterFilter) {
      const waterAmt = inWater && grounded && spd > 0.12 ? Math.min(0.14, 0.03 + spd * 0.10 + (drifting ? 0.03 : 0)) : 0;
      this.waterGain.gain.setTargetAtTime(waterAmt, t, 0.045);
      this.waterFilter.frequency.setTargetAtTime(950 + spd * 1150, t, 0.05);
    }

    // Continuous clinging high-voltage electric arc hum, corona sizzle & stochastic spark snaps while shocked!
    if (this.shockGain && this.shockOsc1 && this.shockOsc2 && this.shockBand && this.shockSizzleFilter) {
      const clampedNearby = Math.max(0, Math.min(1, nearbyShock));
      const shockAmt = isShocked
        ? 0.08 + 0.14 * shockFade
        : clampedNearby > 0.05
          ? clampedNearby * 0.072
          : 0;
      this.shockGain.gain.setTargetAtTime(shockAmt, t, shockAmt > 0 ? 0.035 : 0.055);

      if (shockAmt > 0.005) {
        this.shockOsc1.frequency.setTargetAtTime(106 + Math.sin(t * 29.0) * 9.0, t, 0.025);
        this.shockOsc2.frequency.setTargetAtTime(218 + Math.cos(t * 37.0) * 16.0, t, 0.025);
        this.shockBand.frequency.setTargetAtTime(1150 + Math.sin(t * 23.0) * 260 + spd * 220, t, 0.03);
        this.shockSizzleFilter.frequency.setTargetAtTime(3450 + Math.cos(t * 31.0) * 650, t, 0.03);

        if (this.ctx.state === "running") {
          if (this.nextShockZapTime === 0) {
            this.nextShockZapTime = t + (isShocked ? 0.12 : 0.22);
          } else if (t >= this.nextShockZapTime) {
            const zapInt = isShocked ? 0.62 + 0.38 * shockFade : clampedNearby * 0.45;
            this.playShockCrackle(zapInt);
            const interval = isShocked
              ? 0.10 + Math.random() * 0.14 + (1 - shockFade) * 0.12
              : 0.22 + Math.random() * 0.22;
            this.nextShockZapTime = t + interval;
          }
        }
      } else {
        this.nextShockZapTime = 0;
      }
    }

    // Dynamic tunnel cavern echo resonance!
    if (this.reverbSend && this.reverbFb) {
      this.reverbSend.gain.setTargetAtTime(inTunnel ? 0.34 : 0.14, t, 0.14);
      this.reverbFb.gain.setTargetAtTime(inTunnel ? 0.46 : 0.22, t, 0.14);
    }
  }

  public playWaterSplash() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1750, t);
    bp.frequency.exponentialRampToValueAtTime(520, t + 0.36);
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.20, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    src.connect(bp);
    bp.connect(g);
    this.connectOutput(g, 0.35);
    src.start(t);
    src.stop(t + 0.40);
  }

  private playExhaustPop(isUpshift = false, delay = 0) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime + delay;

    // Low exhaust bark thump
    const thump = this.ctx.createOscillator();
    thump.type = "triangle";
    thump.frequency.setValueAtTime(isUpshift ? 165 : 130 + Math.random() * 45, t);
    thump.frequency.exponentialRampToValueAtTime(48, t + 0.05);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(isUpshift ? 0.11 : 0.085, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    thump.connect(tg);
    this.connectOutput(tg, 0.28);
    thump.start(t);
    thump.stop(t + 0.06);

    // Crisp exhaust crackle transient
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = (isUpshift ? 620 : 420) + Math.random() * 280;
    bp.Q.value = 1.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isUpshift ? 0.12 : 0.095, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
    src.connect(bp);
    bp.connect(g);
    this.connectOutput(g, 0.32);
    src.start(t);
    src.stop(t + 0.055);
  }

  public playUiClick() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.025);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.075, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.036);
  }

  public playCountdown(isGo: boolean) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Authentic motorsport starting-gantry horn (layered warm brass harmonics + subtle room reverb!)
    const freqs = isGo ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 784.0];
    const dur = isGo ? 0.56 : 0.26;
    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = idx === 0 ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(f, t);
      if (isGo && idx === 3) osc.frequency.exponentialRampToValueAtTime(f * 1.03, t + 0.12);

      const lp = this.ctx!.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(isGo ? 2600 : 1400, t);
      lp.frequency.exponentialRampToValueAtTime(900, t + dur);

      const g = this.ctx!.createGain();
      const peak = (isGo ? 0.12 : 0.13) / (idx === 0 ? 1.0 : 1.7);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(lp);
      lp.connect(g);
      this.connectOutput(g, 0.42);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    });
  }

  public playEngineFlood() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    // Realistic sputtering engine cough & stall misfire
    [0, 0.11, 0.24].forEach((off, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(140 - i * 26, t + off);
      osc.frequency.exponentialRampToValueAtTime(42, t + off + 0.10);
      const lp = this.ctx!.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 340;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.16, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.11);
      osc.connect(lp);
      lp.connect(g);
      this.connectOutput(g, 0.2);
      osc.start(t + off);
      osc.stop(t + off + 0.12);
    });
    this.playExhaustPop(false, 0.05);
    this.playExhaustPop(false, 0.19);
  }

  public playChargeTier(tier: number) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const base = [0, 523.25, 698.46, 987.77][tier] || 523.25;

    // Pressurized turbo wastegate flutter chirp
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1800 + tier * 520, t);
    bp.Q.value = 3.8;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.09, t);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    hiss.connect(bp);
    bp.connect(hg);
    this.connectOutput(hg, 0.25);
    hiss.start(t);
    hiss.stop(t + 0.095);

    // Crisp harmonic lock-in chime
    [1, 1.5].forEach((mul, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(base * mul, t);
      osc.frequency.exponentialRampToValueAtTime(base * mul * 1.12, t + 0.11);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(i === 0 ? 0.10 : 0.055, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(g);
      this.connectOutput(g, 0.35);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public playBoost(tier = 1) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || !this.pinkBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const pwr = Math.min(1.4, 0.85 + tier * 0.22);

    // 1. Deep chest-thumping afterburner ignition punch
    const punch = this.ctx.createOscillator();
    punch.type = "sine";
    punch.frequency.setValueAtTime(145, t);
    punch.frequency.exponentialRampToValueAtTime(38, t + 0.22);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.24 * pwr, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    punch.connect(pg);
    this.connectOutput(pg, 0.25);
    punch.start(t);
    punch.stop(t + 0.27);

    // 2. Pressurized exhaust jet roar (warm pink noise sweep)
    const jet = this.ctx.createBufferSource();
    jet.buffer = this.pinkBuf;
    const jetBP = this.ctx.createBiquadFilter();
    jetBP.type = "bandpass";
    jetBP.frequency.setValueAtTime(280, t);
    jetBP.frequency.exponentialRampToValueAtTime(1850 + tier * 450, t + 0.26);
    jetBP.frequency.exponentialRampToValueAtTime(520, t + 0.62);
    jetBP.Q.value = 1.25;
    const jg = this.ctx.createGain();
    jg.gain.setValueAtTime(0.01, t);
    jg.gain.linearRampToValueAtTime(0.24 * pwr, t + 0.045);
    jg.gain.exponentialRampToValueAtTime(0.001, t + 0.64);
    jet.connect(jetBP);
    jetBP.connect(jg);
    this.connectOutput(jg, 0.35);
    jet.start(t);
    jet.stop(t + 0.66);

    // 3. Real turbocharger compressor spool-up turbine whistle!
    const spool = this.ctx.createOscillator();
    spool.type = "sine";
    spool.frequency.setValueAtTime(480, t);
    spool.frequency.exponentialRampToValueAtTime(1550 + tier * 360, t + 0.38);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.065 * pwr, t + 0.08);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    spool.connect(sg);
    this.connectOutput(sg, 0.3);
    spool.start(t);
    spool.stop(t + 0.5);

    this.playExhaustPop(true, 0.01);
  }

  public playJump() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    // Hydraulic coilover spring uncoil thump + crisp air-lift whoosh
    const spring = this.ctx.createOscillator();
    spring.type = "triangle";
    spring.frequency.setValueAtTime(110, t);
    spring.frequency.exponentialRampToValueAtTime(340, t + 0.14);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.16, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    spring.connect(sg);
    this.connectOutput(sg, 0.25);
    spring.start(t);
    spring.stop(t + 0.18);

    const air = this.ctx.createBufferSource();
    air.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(420, t);
    bp.frequency.exponentialRampToValueAtTime(1600, t + 0.18);
    bp.Q.value = 1.6;
    const ag = this.ctx.createGain();
    ag.gain.setValueAtTime(0.11, t);
    ag.gain.exponentialRampToValueAtTime(0.001, t + 0.20);
    air.connect(bp);
    bp.connect(ag);
    this.connectOutput(ag, 0.25);
    air.start(t);
    air.stop(t + 0.22);
  }

  public playLanding(impactVy = 8.0) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || !this.brownBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1.4, Math.max(0.35, impactVy / 10));

    // Heavy rubber suspension bottom-out thump
    const thump = this.ctx.createOscillator();
    thump.type = "sine";
    thump.frequency.setValueAtTime(98, t);
    thump.frequency.exponentialRampToValueAtTime(34, t + 0.11);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.24 * s, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    thump.connect(tg);
    this.connectOutput(tg, 0.22);
    thump.start(t);
    thump.stop(t + 0.15);

    // Brief asphalt tire touchdown chirp!
    const chirp = this.ctx.createBufferSource();
    chirp.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1450, t);
    bp.frequency.exponentialRampToValueAtTime(860, t + 0.065);
    bp.Q.value = 5.0;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.10 * s, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    chirp.connect(bp);
    bp.connect(cg);
    this.connectOutput(cg, 0.25);
    chirp.start(t);
    chirp.stop(t + 0.085);
  }

  public playAirTrick() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    // Crisp aerodynamic spin whoosh + celebratory harmonic chord
    const swish = this.ctx.createBufferSource();
    swish.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.exponentialRampToValueAtTime(2900, t + 0.18);
    bp.Q.value = 2.4;
    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0.12, t);
    wg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    swish.connect(bp);
    bp.connect(wg);
    this.connectOutput(wg, 0.35);
    swish.start(t);
    swish.stop(t + 0.24);

    [587.33, 880, 1174.66].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = "triangle";
      const t0 = t + i * 0.042;
      osc.frequency.setValueAtTime(freq, t0);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.10, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
      osc.connect(g);
      this.connectOutput(g, 0.45);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  public playCrateBreak() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;

    // 1. 3 staggered crisp wooden plank splinter snaps (real woody foley!)
    const snaps = [
      { d: 0.0, f: 1650, q: 2.2, g: 0.28, dur: 0.065 },
      { d: 0.022, f: 980, q: 2.8, g: 0.24, dur: 0.085 },
      { d: 0.052, f: 2250, q: 3.1, g: 0.16, dur: 0.070 },
    ];
    for (const s of snaps) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(s.f, t + s.d);
      bp.frequency.exponentialRampToValueAtTime(s.f * 0.42, t + s.d + s.dur);
      bp.Q.value = s.q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(s.g, t + s.d);
      g.gain.exponentialRampToValueAtTime(0.001, t + s.d + s.dur);
      src.connect(bp);
      bp.connect(g);
      this.connectOutput(g, 0.35);
      src.start(t + s.d);
      src.stop(t + s.d + s.dur + 0.015);
    }

    // 2. Hollow wooden box resonant body knock (two wood formant modes)
    [240, 385].forEach((hz, idx) => {
      const knock = this.ctx!.createOscillator();
      knock.type = "triangle";
      knock.frequency.setValueAtTime(hz, t);
      knock.frequency.exponentialRampToValueAtTime(hz * 0.42, t + 0.075);
      const kg = this.ctx!.createGain();
      kg.gain.setValueAtTime(idx === 0 ? 0.22 : 0.13, t);
      kg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      knock.connect(kg);
      this.connectOutput(kg, 0.3);
      knock.start(t);
      knock.stop(t + 0.095);
    });

    // 3. Tumbling plank clatter taps on asphalt
    [0.11, 0.165].forEach((off, idx) => {
      const cl = this.ctx!.createOscillator();
      cl.type = "triangle";
      cl.frequency.setValueAtTime(520 + idx * 140, t + off);
      cl.frequency.exponentialRampToValueAtTime(240, t + off + 0.032);
      const cg = this.ctx!.createGain();
      cg.gain.setValueAtTime(0.075, t + off);
      cg.gain.exponentialRampToValueAtTime(0.001, t + off + 0.038);
      cl.connect(cg);
      this.connectOutput(cg, 0.3);
      cl.start(t + off);
      cl.stop(t + off + 0.045);
    });

    // 4. Clean subtle reward sparkle chime
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(740, t + 0.02);
    osc.frequency.exponentialRampToValueAtTime(1174.66, t + 0.13);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.095, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    this.connectOutput(g, 0.4);
    osc.start(t + 0.02);
    osc.stop(t + 0.18);
  }

  public playRouletteTick(progress = 0.5) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const p = Math.min(1, Math.max(0, progress));

    // Mechanical prize-wheel wooden/metallic peg click transient
    const click = this.ctx.createBufferSource();
    click.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2400 + p * 900;
    bp.Q.value = 4.0;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.10, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
    click.connect(bp);
    bp.connect(cg);
    this.connectOutput(cg, 0.2);
    click.start(t);
    click.stop(t + 0.022);

    // Rising resonant tone
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    const hz = 520 + p * 420;
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(hz * 1.08, t + 0.03);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.072, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.044);
    osc.connect(g);
    this.connectOutput(g, 0.25);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  public playItemGet() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Crisp metallic-bell lock-in triad
    [659.25, 987.77, 1318.5].forEach((freq, i) => {
      const t0 = t + i * 0.048;
      const osc = this.ctx!.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t0);
      const ov = this.ctx!.createOscillator();
      ov.type = "sine";
      ov.frequency.setValueAtTime(freq * 2.0, t0);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.11, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
      const og = this.ctx!.createGain();
      og.gain.value = 0.28;
      osc.connect(g);
      ov.connect(og);
      og.connect(g);
      this.connectOutput(g, 0.45);
      osc.start(t0);
      ov.start(t0);
      osc.stop(t0 + 0.26);
      ov.stop(t0 + 0.26);
    });
  }

  public playMissileLaunch() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || !this.pinkBuf || this.muted) return;
    const t = this.ctx.currentTime;

    // 1. Pneumatic launch-tube pop
    const pop = this.ctx.createOscillator();
    pop.type = "sine";
    pop.frequency.setValueAtTime(220, t);
    pop.frequency.exponentialRampToValueAtTime(52, t + 0.11);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.24, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    pop.connect(pg);
    this.connectOutput(pg, 0.3);
    pop.start(t);
    pop.stop(t + 0.14);

    // 2. Fiery rocket propellant roar + Doppler swoosh receding ahead
    const roar = this.ctx.createBufferSource();
    roar.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1650, t);
    bp.frequency.exponentialRampToValueAtTime(340, t + 0.42);
    bp.Q.value = 1.1;
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.01, t);
    rg.gain.linearRampToValueAtTime(0.28, t + 0.03);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
    roar.connect(bp);
    bp.connect(rg);
    this.connectOutput(rg, 0.42);
    roar.start(t);
    roar.stop(t + 0.48);

    // 3. High-pressure whistling rocket tail
    const wh = this.ctx.createBufferSource();
    wh.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.setValueAtTime(3200, t);
    hp.frequency.exponentialRampToValueAtTime(1100, t + 0.36);
    hp.Q.value = 5.5;
    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0.11, t);
    wg.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    wh.connect(hp);
    hp.connect(wg);
    this.connectOutput(wg, 0.38);
    wh.start(t);
    wh.stop(t + 0.40);
  }

  public playOilDrop() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    // Wet thick liquid gloop/splat on asphalt
    const gloop = this.ctx.createOscillator();
    gloop.type = "sine";
    gloop.frequency.setValueAtTime(360, t);
    gloop.frequency.exponentialRampToValueAtTime(125, t + 0.06);
    gloop.frequency.exponentialRampToValueAtTime(240, t + 0.13);
    const gg = this.ctx.createGain();
    gg.gain.setValueAtTime(0.16, t);
    gg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    gloop.connect(gg);
    this.connectOutput(gg, 0.25);
    gloop.start(t);
    gloop.stop(t + 0.18);

    const splat = this.ctx.createBufferSource();
    splat.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1100, t);
    bp.frequency.exponentialRampToValueAtTime(380, t + 0.12);
    bp.Q.value = 1.8;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.18, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    splat.connect(bp);
    bp.connect(sg);
    this.connectOutput(sg, 0.25);
    splat.start(t);
    splat.stop(t + 0.15);
  }

  public playWarning() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Crisp motorsport cockpit radar-lock double chirp (not harsh square wave)
    [0, 0.13].forEach((off) => {
      const osc = this.ctx!.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1180, t + off);
      osc.frequency.setValueAtTime(1480, t + off + 0.045);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.095, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.095);
      osc.connect(g);
      this.connectOutput(g, 0.18);
      osc.start(t + off);
      osc.stop(t + off + 0.105);
    });
  }

  public playShieldOn() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Resonant harmonic energy-dome activation swell
    [220, 330, 440].forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = i === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 2.0, t + 0.28);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.12 : 0.055, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g);
      this.connectOutput(g, 0.45);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playShieldBreak() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    // Crystalline glass-energy shatter + metallic shockwave ring
    const sh = this.ctx.createBufferSource();
    sh.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(2200, t);
    hp.frequency.exponentialRampToValueAtTime(900, t + 0.24);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    sh.connect(hp);
    hp.connect(g);
    this.connectOutput(g, 0.45);
    sh.start(t);
    sh.stop(t + 0.28);

    [1640, 2320, 3180].forEach((hz, idx) => {
      const o = this.ctx!.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(hz, t + idx * 0.015);
      o.frequency.exponentialRampToValueAtTime(hz * 0.65, t + 0.18);
      const og = this.ctx!.createGain();
      og.gain.setValueAtTime(0.065, t + idx * 0.015);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.20);
      o.connect(og);
      this.connectOutput(og, 0.45);
      o.start(t + idx * 0.015);
      o.stop(t + 0.22);
    });
  }

  public playTntThrow(isDrop = false) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;

    // 1. Physical wooden crate release / toss thump
    const th = this.ctx.createOscillator();
    th.type = "triangle";
    th.frequency.setValueAtTime(isDrop ? 160 : 210, t);
    th.frequency.exponentialRampToValueAtTime(isDrop ? 68 : 95, t + 0.09);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.18, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    th.connect(tg);
    this.connectOutput(tg, 0.25);
    th.start(t);
    th.stop(t + 0.12);

    // 2. Whoosh on forward lob OR burning fuse sizzle crackle
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(isDrop ? 4200 : 1200, t);
    bp.frequency.exponentialRampToValueAtTime(isDrop ? 2800 : 4400, t + 0.26);
    bp.Q.value = isDrop ? 3.5 : 1.8;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.01, t);
    hg.gain.linearRampToValueAtTime(isDrop ? 0.10 : 0.16, t + 0.03);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    hiss.connect(bp);
    bp.connect(hg);
    this.connectOutput(hg, 0.30);
    hiss.start(t);
    hiss.stop(t + 0.30);
  }

  public playTntTick(urgent = false) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(urgent ? 1480 : 960, t);
    osc.frequency.exponentialRampToValueAtTime(urgent ? 1120 : 740, t + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(urgent ? 0.09 : 0.055, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g);
    this.connectOutput(g, 0.2);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  public playExplosion(intensity = 1.0) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || !this.brownBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1.35, Math.max(0.25, intensity));

    // 1. Concussive sub-bass pressure wave
    const sub = this.ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.setValueAtTime(128, t);
    sub.frequency.exponentialRampToValueAtTime(24, t + 0.48);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.40 * s, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.54);
    sub.connect(sg);
    this.connectOutput(sg, 0.48);
    sub.start(t);
    sub.stop(t + 0.56);

    // 2. Massive rolling fireball blast roar (brown noise low-pass sweep)
    const roar = this.ctx.createBufferSource();
    roar.buffer = this.brownBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1950, t);
    lp.frequency.exponentialRampToValueAtTime(130, t + 0.68);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.42 * s, t);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
    roar.connect(lp);
    lp.connect(rg);
    this.connectOutput(rg, 0.52);
    roar.start(t);
    roar.stop(t + 0.75);

    // 3. Sharp high-frequency detonation crack + fiery debris scatter
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(2600, t);
    bp.frequency.exponentialRampToValueAtTime(620, t + 0.28);
    bp.Q.value = 1.2;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.28 * s, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
    crack.connect(bp);
    bp.connect(cg);
    this.connectOutput(cg, 0.45);
    crack.start(t);
    crack.stop(t + 0.32);
  }

  public playStormCast() {
    if (!this.ctx || !this.masterGain || !this.brownBuf || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;

    // 1. Rising atmospheric electromagnetic charge swell
    const ch = this.ctx.createOscillator();
    ch.type = "sawtooth";
    ch.frequency.setValueAtTime(160, t);
    ch.frequency.exponentialRampToValueAtTime(840, t + 0.52);
    const lp = this.ctx.createBiquadFilter();
    lp.type = "bandpass";
    lp.frequency.setValueAtTime(600, t);
    lp.frequency.exponentialRampToValueAtTime(2400, t + 0.52);
    lp.Q.value = 2.2;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, t);
    cg.gain.linearRampToValueAtTime(0.14, t + 0.40);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
    ch.connect(lp);
    lp.connect(cg);
    this.connectOutput(cg, 0.50);
    ch.start(t);
    ch.stop(t + 0.60);

    // 2. Deep rolling stormcloud thunder rumble
    const th = this.ctx.createBufferSource();
    th.buffer = this.brownBuf;
    const tlp = this.ctx.createBiquadFilter();
    tlp.type = "lowpass";
    tlp.frequency.setValueAtTime(420, t + 0.12);
    tlp.frequency.exponentialRampToValueAtTime(95, t + 1.15);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.001, t + 0.12);
    tg.gain.linearRampToValueAtTime(0.28, t + 0.36);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 1.20);
    th.connect(tlp);
    tlp.connect(tg);
    this.connectOutput(tg, 0.55);
    th.start(t + 0.12);
    th.stop(t + 1.24);
  }

  public playLightningStrike(isVictim = false) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || !this.brownBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const vol = isVictim ? 1.0 : 0.72;

    // 1. Sharp high-voltage whip-crack snap
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(2400, t);
    hp.frequency.exponentialRampToValueAtTime(700, t + 0.22);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.34 * vol, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    snap.connect(hp);
    hp.connect(sg);
    this.connectOutput(sg, 0.50);
    snap.start(t);
    snap.stop(t + 0.26);

    // 2. Electric 120Hz arc zapping buzz
    const buzz = this.ctx.createOscillator();
    buzz.type = "sawtooth";
    buzz.frequency.setValueAtTime(140, t);
    buzz.frequency.exponentialRampToValueAtTime(62, t + 0.34);
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1150;
    bp.Q.value = 2.8;
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.20 * vol, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    buzz.connect(bp);
    bp.connect(bg);
    this.connectOutput(bg, 0.40);
    buzz.start(t);
    buzz.stop(t + 0.38);

    // 3. Thunderclap boom tail
    const boom = this.ctx.createBufferSource();
    boom.buffer = this.brownBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(920, t + 0.02);
    lp.frequency.exponentialRampToValueAtTime(110, t + 0.85);
    const bmg = this.ctx.createGain();
    bmg.gain.setValueAtTime(0.36 * vol, t + 0.02);
    bmg.gain.exponentialRampToValueAtTime(0.001, t + 0.90);
    boom.connect(lp);
    lp.connect(bmg);
    this.connectOutput(bmg, 0.55);
    boom.start(t + 0.02);
    boom.stop(t + 0.94);
  }

  public playShockCrackle(intensity = 1.0) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1.2, Math.max(0.15, intensity));
    const dur = 0.045 + Math.random() * 0.035;

    // 1. Crisp high-voltage electric spark snap
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(3800 + Math.random() * 2200, t);
    bp.frequency.exponentialRampToValueAtTime(1250 + Math.random() * 550, t + dur);
    bp.Q.value = 2.8;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.20 * s, t + 0.004);
    sg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    snap.connect(bp);
    bp.connect(sg);
    this.connectOutput(sg, 0.28);
    snap.start(t);
    snap.stop(t + dur + 0.012);

    // 2. Short jumping plasma-arc chirp across metal rollcage
    const arc = this.ctx.createOscillator();
    arc.type = "sawtooth";
    arc.frequency.setValueAtTime(850 + Math.random() * 750, t);
    arc.frequency.exponentialRampToValueAtTime(170 + Math.random() * 90, t + dur * 0.9);
    const abp = this.ctx.createBiquadFilter();
    abp.type = "bandpass";
    abp.frequency.value = 1550;
    abp.Q.value = 1.9;
    const ag = this.ctx.createGain();
    ag.gain.setValueAtTime(0.135 * s, t);
    ag.gain.exponentialRampToValueAtTime(0.001, t + dur);
    arc.connect(abp);
    abp.connect(ag);
    this.connectOutput(ag, 0.26);
    arc.start(t);
    arc.stop(t + dur + 0.012);
  }

  public playHazardHit(kind: "crab" | "spore" | "magma" | "snowball" | "boulder") {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || !this.brownBuf || this.muted) return;
    const t = this.ctx.currentTime;
    if (kind === "magma") {
      this.playExplosion(0.85);
      // Molten lava hiss
      const s = this.ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(3400, t);
      bp.frequency.exponentialRampToValueAtTime(1400, t + 0.35);
      bp.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      s.connect(bp); bp.connect(g); this.connectOutput(g, 0.35);
      s.start(t); s.stop(t + 0.40);
    } else if (kind === "snowball") {
      // Heavy muffled powder-snow whump + snowy scatter
      const th = this.ctx.createOscillator();
      th.type = "sine";
      th.frequency.setValueAtTime(105, t);
      th.frequency.exponentialRampToValueAtTime(36, t + 0.18);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.28, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      th.connect(tg); this.connectOutput(tg, 0.3);
      th.start(t); th.stop(t + 0.24);

      const poof = this.ctx.createBufferSource();
      poof.buffer = this.pinkBuf || this.noiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = "bandpass";
      lp.frequency.setValueAtTime(1250, t);
      lp.frequency.exponentialRampToValueAtTime(420, t + 0.32);
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.24, t);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      poof.connect(lp); lp.connect(pg); this.connectOutput(pg, 0.35);
      poof.start(t); poof.stop(t + 0.37);
    } else if (kind === "spore") {
      // Wet organic puff + airy toxic mist hiss
      const puff = this.ctx.createBufferSource();
      puff.buffer = this.pinkBuf || this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(920, t);
      bp.frequency.exponentialRampToValueAtTime(2600, t + 0.25);
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      puff.connect(bp); bp.connect(g); this.connectOutput(g, 0.35);
      puff.start(t); puff.stop(t + 0.36);
    } else if (kind === "crab") {
      // Chitinous shell clack + pincer snap!
      this.playWallHit(0.95, true);
      [880, 1340].forEach((hz, i) => {
        const o = this.ctx!.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(hz, t + i * 0.045);
        o.frequency.exponentialRampToValueAtTime(hz * 0.45, t + i * 0.045 + 0.04);
        const og = this.ctx!.createGain();
        og.gain.setValueAtTime(0.14, t + i * 0.045);
        og.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.05);
        o.connect(og); this.connectOutput(og, 0.25);
        o.start(t + i * 0.045); o.stop(t + i * 0.045 + 0.055);
      });
    } else {
      // Rolling canyon boulder heavy granite crunch
      this.playWallHit(1.3, true);
    }
  }

  public playSpinHit(src: "missile" | "oil" | "tnt" | "storm" = "missile") {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || !this.brownBuf || this.muted) return;
    const t = this.ctx.currentTime;

    if (src === "tnt") {
      this.playExplosion(1.2);
      this.playWallHit(1.15, true);
      return;
    }
    if (src === "storm") {
      // Complementary chassis electrocution jolt (initial sky thunderbolt already played by playLightningStrike!)
      const jolt = this.ctx.createOscillator();
      jolt.type = "sawtooth";
      jolt.frequency.setValueAtTime(320, t);
      jolt.frequency.exponentialRampToValueAtTime(98, t + 0.26);
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1800, t);
      bp.frequency.exponentialRampToValueAtTime(680, t + 0.26);
      bp.Q.value = 2.4;
      const jg = this.ctx.createGain();
      jg.gain.setValueAtTime(0.18, t);
      jg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      jolt.connect(bp);
      bp.connect(jg);
      this.connectOutput(jg, 0.35);
      jolt.start(t);
      jolt.stop(t + 0.30);
      this.playShockCrackle(1.1);
      return;
    }

    if (src === "missile") {
      this.playExplosion(1.0);
      this.playWallHit(1.25, true);
    } else {
      // Wet oil hydroplane splash + out-of-control tire screech spinout!
      this.playOilDrop();
      const skid = this.ctx.createBufferSource();
      skid.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1580, t + 0.04);
      bp.frequency.exponentialRampToValueAtTime(840, t + 0.46);
      bp.Q.value = 6.5;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.18, t + 0.04);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      skid.connect(bp);
      bp.connect(sg);
      this.connectOutput(sg, 0.35);
      skid.start(t + 0.04);
      skid.stop(t + 0.50);
    }
  }

  public playWallHit(strength = 1.0, hard = true) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || !this.brownBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1.4, Math.max(0.3, strength));

    // 1. Deep rubber-bumper & chassis impact thud
    const thud = this.ctx.createOscillator();
    thud.type = "sine";
    thud.frequency.setValueAtTime(hard ? 132 * s : 95, t);
    thud.frequency.exponentialRampToValueAtTime(34, t + (hard ? 0.14 : 0.08));
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime((hard ? 0.28 : 0.14) * s, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + (hard ? 0.16 : 0.095));
    thud.connect(tg);
    this.connectOutput(tg, 0.28);
    thud.start(t);
    thud.stop(t + 0.18);

    // 2. Metallic guardrail / barrier scrape & grit
    const scrape = this.ctx.createBufferSource();
    scrape.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(hard ? 1150 : 1850, t);
    bp.frequency.exponentialRampToValueAtTime(hard ? 360 : 920, t + (hard ? 0.13 : 0.18));
    bp.Q.value = hard ? 1.5 : 3.2;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime((hard ? 0.22 : 0.13) * s, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + (hard ? 0.15 : 0.20));
    scrape.connect(bp);
    bp.connect(sg);
    this.connectOutput(sg, 0.34);
    scrape.start(t);
    scrape.stop(t + 0.22);

    // 3. Tubular steel frame clank harmonic on hard bonk
    if (hard) {
      [410, 685].forEach((hz, idx) => {
        const cl = this.ctx!.createOscillator();
        cl.type = "triangle";
        cl.frequency.setValueAtTime(hz, t);
        cl.frequency.exponentialRampToValueAtTime(hz * 0.84, t + 0.09);
        const cg = this.ctx!.createGain();
        cg.gain.setValueAtTime((idx === 0 ? 0.10 : 0.06) * s, t);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.10);
        cl.connect(cg);
        this.connectOutput(cg, 0.35);
        cl.start(t);
        cl.stop(t + 0.11);
      });
    }
  }

  public playKartBump(strength = 1.0, bash = false) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1.4, Math.max(0.35, strength));

    // Hollow fiberglass/carbon bodywork + rubber tire bump
    const body = this.ctx.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(bash ? 185 : 155, t);
    body.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime((bash ? 0.30 : 0.22) * s, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    body.connect(bg);
    this.connectOutput(bg, 0.32);
    body.start(t);
    body.stop(t + 0.16);

    // Crisp fairing crunch
    const cr = this.ctx.createBufferSource();
    cr.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(bash ? 1650 : 940, t);
    bp.frequency.exponentialRampToValueAtTime(320, t + 0.11);
    bp.Q.value = 1.8;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime((bash ? 0.24 : 0.15) * s, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    cr.connect(bp);
    bp.connect(cg);
    this.connectOutput(cg, 0.34);
    cr.start(t);
    cr.stop(t + 0.13);

    // Pneumatic shockwave ring on Shield Bash / Boost Ram!
    if (bash) {
      const sw = this.ctx.createOscillator();
      sw.type = "sine";
      sw.frequency.setValueAtTime(520, t);
      sw.frequency.exponentialRampToValueAtTime(140, t + 0.22);
      const swg = this.ctx.createGain();
      swg.gain.setValueAtTime(0.16, t);
      swg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      sw.connect(swg);
      this.connectOutput(swg, 0.45);
      sw.start(t);
      sw.stop(t + 0.26);
    }
  }

  public playImpact(strength = 1.0) {
    this.playWallHit(strength, strength > 0.75);
  }

  public playLapFanfare(isFinalLap = false) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = isFinalLap ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t0 = t + i * 0.08;
      // Rich detuned brass-horn ensemble pair
      [-0.004, 0.004].forEach((det) => {
        const osc = this.ctx!.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq * (1 + det), t0);
        const lp = this.ctx!.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(2400, t0);
        lp.frequency.exponentialRampToValueAtTime(950, t0 + 0.36);
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.068, t0 + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38);
        osc.connect(lp);
        lp.connect(g);
        this.connectOutput(g, 0.48);
        osc.start(t0);
        osc.stop(t0 + 0.40);
      });
    });
  }

  public playVictoryFanfare(isWin: boolean) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = isWin ? [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5] : [440, 392, 349.23, 329.63];
    notes.forEach((freq, i) => {
      const t0 = t + i * 0.11;
      const dur = i === notes.length - 1 ? 0.72 : 0.40;
      [-0.004, 0.004].forEach((det) => {
        const osc = this.ctx!.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq * (1 + det), t0);
        const lp = this.ctx!.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(2200, t0);
        lp.frequency.exponentialRampToValueAtTime(850, t0 + dur);
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.072, t0 + 0.022);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(lp);
        lp.connect(g);
        this.connectOutput(g, 0.52);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
      });
    });

    // Stadium cheering crowd applause swell on podium win!
    if (isWin && this.pinkBuf) {
      const crowd = this.ctx.createBufferSource();
      crowd.buffer = this.pinkBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1150;
      bp.Q.value = 0.7;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.001, t + 0.15);
      cg.gain.linearRampToValueAtTime(0.14, t + 0.65);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 2.5);
      crowd.connect(bp);
      bp.connect(cg);
      this.connectOutput(cg, 0.5);
      crowd.start(t + 0.15);
      crowd.stop(t + 2.55);
    }
  }

  // CTR-Style Dual-Formant Procedural Character Vocalizer (each character has a unique voice timbre!)
  private playFormantSyllable(
    t0: number,
    dur: number,
    f0Start: number,
    f0End: number,
    f1: number,
    f2: number,
    gainPeak: number,
    wave: OscillatorType = "sawtooth",
    growlHz = 0,
    chimeFreq = 0
  ) {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(Math.max(40, f0Start), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f0End), t0 + dur);

    // Optional gruff pirate growl FM vibrato
    if (growlHz > 0) {
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = growlHz;
      const lg = ctx.createGain();
      lg.gain.value = f0Start * 0.14;
      lfo.connect(lg);
      lg.connect(osc.frequency);
      lfo.start(t0);
      lfo.stop(t0 + dur + 0.04);
    }

    const bp1 = ctx.createBiquadFilter();
    bp1.type = "bandpass";
    bp1.frequency.setValueAtTime(f1, t0);
    bp1.Q.value = 4.2;

    const bp2 = ctx.createBiquadFilter();
    bp2.type = "bandpass";
    bp2.frequency.setValueAtTime(f2, t0);
    bp2.Q.value = 5.0;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, t0);
    env.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.024, dur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    const g1 = ctx.createGain();
    g1.gain.value = 0.72;
    const g2 = ctx.createGain();
    g2.gain.value = 0.48;

    osc.connect(bp1);
    osc.connect(bp2);
    bp1.connect(g1);
    bp2.connect(g2);
    g1.connect(env);
    g2.connect(env);
    this.connectOutput(env, 0.36);

    osc.start(t0);
    osc.stop(t0 + dur + 0.04);

    // Sparkling astro overtone bell for Luna!
    if (chimeFreq > 0) {
      const ch = ctx.createOscillator();
      ch.type = "sine";
      ch.frequency.setValueAtTime(chimeFreq, t0);
      ch.frequency.exponentialRampToValueAtTime(chimeFreq * 1.25, t0 + dur);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, t0);
      cg.gain.linearRampToValueAtTime(gainPeak * 0.32, t0 + 0.015);
      cg.gain.exponentialRampToValueAtTime(0.001, t0 + dur + 0.06);
      ch.connect(cg);
      this.connectOutput(cg, 0.45);
      ch.start(t0);
      ch.stop(t0 + dur + 0.08);
    }
  }

  public playCharacterVoice(charId: CharacterId, mood: CharacterMood, volumeScale = 1.0) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const isPriority = mood === "select" || mood === "win" || mood === "lose" || mood === "startBoost";
    if (!isPriority && t - this.lastVoiceTime < 0.75) return;
    this.lastVoiceTime = t;

    const v = 0.16 * Math.max(0.3, Math.min(1.2, volumeScale));

    if (charId === "turbo") {
      // Bright enthusiastic hero tenor ("Wa-hoo!" / "Oh-oh!")
      if (mood === "hit" || mood === "lose") {
        this.playFormantSyllable(t, 0.11, 390, 310, 520, 1100, v * 0.9, "sawtooth");
        this.playFormantSyllable(t + 0.11, 0.16, 300, 210, 440, 920, v * 0.95, "sawtooth");
      } else if (mood === "win") {
        this.playFormantSyllable(t, 0.10, 340, 440, 620, 1280, v, "sawtooth");
        this.playFormantSyllable(t + 0.10, 0.11, 440, 540, 740, 1480, v * 1.05, "sawtooth");
        this.playFormantSyllable(t + 0.21, 0.24, 520, 640, 460, 1180, v * 1.1, "sawtooth");
      } else {
        this.playFormantSyllable(t, 0.09, 320, 420, 420, 980, v * 0.95, "sawtooth");
        this.playFormantSyllable(t + 0.085, 0.18, 430, 580, 720, 1420, v * 1.05, "sawtooth");
      }
    } else if (charId === "karang") {
      // Deep gruff booming pirate baritone ("HO-HO-HAR!" / "GRRR-ARGH!")
      if (mood === "hit" || mood === "lose") {
        this.playFormantSyllable(t, 0.15, 165, 118, 560, 1080, v * 1.15, "sawtooth", 34);
        this.playFormantSyllable(t + 0.14, 0.20, 132, 92, 640, 1140, v * 1.15, "sawtooth", 28);
      } else if (mood === "win" || mood === "taunt" || mood === "select" || mood === "startBoost") {
        // Iconic 3-syllable hearty pirate belly laugh: HO-HO-HAR!
        this.playFormantSyllable(t, 0.10, 142, 132, 460, 880, v * 1.15, "sawtooth", 30);
        this.playFormantSyllable(t + 0.11, 0.10, 152, 138, 480, 920, v * 1.15, "sawtooth", 30);
        this.playFormantSyllable(t + 0.22, 0.22, 168, 126, 700, 1220, v * 1.25, "sawtooth", 34);
      } else {
        this.playFormantSyllable(t, 0.11, 145, 178, 540, 1040, v * 1.15, "sawtooth", 32);
        this.playFormantSyllable(t + 0.11, 0.18, 172, 136, 680, 1180, v * 1.2, "sawtooth", 34);
      }
    } else if (charId === "kiko") {
      // Crisp disciplined martial shinobi kiai ("HI-YAH!" / "Tch!") + subtle blade/wind swish!
      if (this.noiseBuf) {
        const sw = this.ctx.createBufferSource();
        sw.buffer = this.noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(2400, t);
        bp.frequency.exponentialRampToValueAtTime(920, t + 0.14);
        bp.Q.value = 3.2;
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.001, t);
        sg.gain.linearRampToValueAtTime(v * 0.45, t + 0.02);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        sw.connect(bp);
        bp.connect(sg);
        this.connectOutput(sg, 0.35);
        sw.start(t);
        sw.stop(t + 0.17);
      }
      if (mood === "hit" || mood === "lose") {
        this.playFormantSyllable(t, 0.10, 310, 225, 360, 1850, v * 0.9, "triangle");
      } else if (mood === "taunt" || mood === "select") {
        this.playFormantSyllable(t, 0.08, 285, 255, 420, 1350, v * 0.85, "sawtooth");
        this.playFormantSyllable(t + 0.09, 0.13, 330, 415, 680, 1650, v * 0.95, "sawtooth");
      } else {
        // Sharp martial "HI-YAH!"
        this.playFormantSyllable(t, 0.075, 310, 410, 340, 2250, v * 0.95, "sawtooth");
        this.playFormantSyllable(t + 0.07, 0.15, 430, 355, 740, 1320, v * 1.05, "sawtooth");
      }
    } else {
      // Luna: Bubbly sparkling cosmic astro chirp ("Wi-hii~!" / "Waaa~!") + crystal chime overtones!
      if (mood === "hit" || mood === "lose") {
        this.playFormantSyllable(t, 0.14, 680, 440, 560, 1950, v * 0.9, "triangle", 0, 1180);
        this.playFormantSyllable(t + 0.13, 0.18, 460, 320, 420, 1320, v * 0.9, "triangle");
      } else if (mood === "win") {
        this.playFormantSyllable(t, 0.09, 540, 680, 460, 2250, v * 0.95, "triangle", 0, 1320);
        this.playFormantSyllable(t + 0.09, 0.10, 680, 820, 440, 2450, v * 1.0, "triangle", 0, 1660);
        this.playFormantSyllable(t + 0.19, 0.22, 780, 960, 480, 2600, v * 1.05, "triangle", 0, 2093);
      } else {
        this.playFormantSyllable(t, 0.085, 520, 690, 440, 2200, v * 0.9, "triangle", 0, 1318);
        this.playFormantSyllable(t + 0.08, 0.16, 660, 880, 420, 2500, v * 1.0, "triangle", 0, 1760);
      }
    }
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted() {
    return this.muted;
  }

  public dispose() {
    try {
      this.engSub?.stop();
      this.engSaw1?.stop();
      this.engSaw2?.stop();
      this.engWhine?.stop();
      this.engRumble?.stop();
      this.windSrc?.stop();
      this.tireSrc?.stop();
      this.tireLfo?.stop();
      this.shockOsc1?.stop();
      this.shockOsc2?.stop();
      this.shockNoiseSrc?.stop();
      this.shockLfo?.stop();
      this.ambSrc?.stop();
      this.ambLfo?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.masterGain = null;
    this.reverbSend = null;
    this.engSub = null;
    this.engSaw1 = null;
    this.engSaw2 = null;
    this.engWhine = null;
    this.engRumble = null;
    this.windSrc = null;
    this.tireSrc = null;
    this.tireLfo = null;
    this.shockOsc1 = null;
    this.shockOsc2 = null;
    this.shockBand = null;
    this.shockNoiseSrc = null;
    this.shockSizzleFilter = null;
    this.shockLfo = null;
    this.shockGain = null;
    this.nextShockZapTime = 0;
    this.ambSrc = null;
    this.ambLfo = null;
  }
}
