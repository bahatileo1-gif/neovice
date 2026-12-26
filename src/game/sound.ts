import type { RadioStationId, WeaponId } from '../shared/types.ts';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private radioGain: GainNode | null = null;
  private radioTimer: number | null = null;
  private radioStep = 0;
  private currentStation: RadioStationId = 'wave104';
  public muted = false;
  private unlocked = false;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.36;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for gunfire, tire screech, drums
      const len = this.ctx.sampleRate * 1.2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Engine synth
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const engineFilter = this.ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 340;
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 110;
      this.engineOsc.connect(engineFilter);
      this.engineOsc2.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc.start();
      this.engineOsc2.start();

      // Police siren synth
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'sine';
      this.sirenOsc.frequency.value = 650;
      this.sirenOsc.connect(this.sirenGain);
      this.sirenGain.connect(this.masterGain);
      this.sirenOsc.start();

      // Radio bus
      this.radioGain = this.ctx.createGain();
      this.radioGain.gain.value = 0.22;
      this.radioGain.connect(this.masterGain);

      this.unlocked = true;
      this.startRadioLoop();
    } catch {
      // Web Audio blocked or unsupported
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.36,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public setRadioStation(station: RadioStationId): void {
    this.currentStation = station;
    this.radioStep = 0;
  }

  public updateContinuous(
    inVehicle: boolean,
    speed: number,
    maxSpeed: number,
    wanted: number,
    time: number,
    isPlaying: boolean,
  ): void {
    if (!this.unlocked || !this.ctx || !this.engineGain || !this.engineOsc || !this.engineOsc2 || !this.sirenGain || !this.sirenOsc) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!isPlaying) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    if (inVehicle) {
      const ratio = Math.min(1.2, Math.abs(speed) / Math.max(10, maxSpeed));
      const gearMod = (ratio * 3.8) % 1;
      const freq = 48 + ratio * 105 + gearMod * 26;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.04);
      this.engineOsc2.frequency.setTargetAtTime(freq * 1.99, now, 0.04);
      this.engineGain.gain.setTargetAtTime(0.085 + ratio * 0.09, now, 0.05);
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
    }

    if (wanted >= 1) {
      const wail = 640 + Math.sin(time * 4.5) * 240;
      this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.03);
      this.sirenGain.gain.setTargetAtTime(0.045, now, 0.12);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.15);
    }
  }

  private startRadioLoop(): void {
    if (this.radioTimer !== null) clearInterval(this.radioTimer);
    this.radioTimer = window.setInterval(() => {
      if (
        !this.ctx ||
        !this.radioGain ||
        this.muted ||
        this.ctx.state !== 'running' ||
        this.currentStation === 'off'
      ) {
        return;
      }
      const now = this.ctx.currentTime;
      const step = this.radioStep++ % 16;

      if (this.currentStation === 'wave104') {
        // Warm sunset synthwave groove
        const bassNotes = [55, 55, 65.4, 65.4, 49, 49, 43.65, 43.65];
        const arpNotes = [220, 261.63, 329.63, 392, 329.63, 261.63, 293.66, 392];
        if (step % 2 === 0) {
          this.playTone(
            bassNotes[Math.floor(step / 2)],
            'sawtooth',
            0.22,
            0.16,
            now,
            this.radioGain,
            420,
          );
        }
        this.playTone(
          arpNotes[step % arpNotes.length],
          'triangle',
          0.11,
          0.075,
          now,
          this.radioGain,
          1400,
        );
        if (step % 4 === 0) this.playKick(now, 0.24);
        if (step % 4 === 2) this.playHat(now, 0.06);
      } else if (this.currentStation === 'sollatino') {
        // Syncopated coastal Latin beat
        const bass = [73.42, 73.42, 87.31, 65.41];
        if (step === 0 || step === 3 || step === 6 || step === 8 || step === 11 || step === 14) {
          this.playKick(now, 0.21);
        }
        if (step % 4 === 3 || step === 6 || step === 14) {
          this.playHat(now, 0.09);
        }
        if (step % 4 === 0) {
          this.playTone(
            bass[Math.floor(step / 4)],
            'triangle',
            0.25,
            0.18,
            now,
            this.radioGain,
            520,
          );
        }
        const pluck = [293.66, 349.23, 440, 392, 329.63, 349.23];
        if (step % 2 === 1) {
          this.playTone(
            pluck[step % pluck.length],
            'sine',
            0.13,
            0.09,
            now,
            this.radioGain,
            1800,
          );
        }
      } else if (this.currentStation === 'vicebass') {
        // Deep 808 night beat
        if (step === 0 || step === 7 || step === 10) {
          this.playKick(now, 0.3);
          this.playTone(46.25, 'sine', 0.32, 0.22, now, this.radioGain, 180);
        }
        if (step === 4 || step === 12) this.playHat(now, 0.14);
        if (step % 2 === 0 || step === 15) this.playHat(now, 0.045);
        const lead = [185, 0, 220, 0, 164.81, 0, 146.83, 185];
        const f = lead[step % lead.length];
        if (f > 0) {
          this.playTone(f, 'sawtooth', 0.12, 0.055, now, this.radioGain, 900);
        }
      }
    }, 160);
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    dur: number,
    vol: number,
    start: number,
    dest: AudioNode,
    cutoff = 2000,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private playKick(start: number, vol: number): void {
    if (!this.ctx || !this.radioGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, start);
    osc.frequency.exponentialRampToValueAtTime(38, start + 0.12);
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
    osc.connect(g);
    g.connect(this.radioGain);
    osc.start(start);
    osc.stop(start + 0.17);
  }

  private playHat(start: number, vol: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.radioGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.055);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.radioGain);
    src.start(start);
    src.stop(start + 0.06);
  }

  public playShot(weapon: WeaponId): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    if (weapon === 'fists') {
      this.playTone(95, 'triangle', 0.09, 0.25, now, this.masterGain, 320);
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = weapon === 'shotgun' ? 620 : weapon === 'smg' ? 1450 : 1080;
    const g = this.ctx.createGain();
    const dur = weapon === 'shotgun' ? 0.24 : weapon === 'smg' ? 0.075 : 0.13;
    const vol = weapon === 'shotgun' ? 0.42 : weapon === 'smg' ? 0.22 : 0.3;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.01);

    this.playTone(
      weapon === 'shotgun' ? 110 : 185,
      'triangle',
      0.08,
      0.16,
      now,
      this.masterGain,
      400,
    );
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(587.33, 'triangle', 0.1, 0.18, now, this.masterGain, 3000);
    this.playTone(880, 'triangle', 0.18, 0.2, now + 0.07, this.masterGain, 3000);
  }

  public playMissionComplete(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((n, i) => {
      this.playTone(n, 'triangle', 0.45, 0.18, now + i * 0.11, this.masterGain!, 2600);
    });
  }

  public playCrash(intensity = 0.5): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.45, 0.12 + intensity * 0.3), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  public playCarDoor(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(130, 'sine', 0.09, 0.24, now, this.masterGain, 260);
    this.playTone(75, 'triangle', 0.08, 0.18, now + 0.025, this.masterGain, 220);
  }

  public dispose(): void {
    if (this.radioTimer !== null) {
      clearInterval(this.radioTimer);
      this.radioTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
