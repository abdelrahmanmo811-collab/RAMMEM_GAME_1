// Web Audio API synthesizer for original Egyptian-inspired ambient soundscape and tactile SFX

class AudioService {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private musicEnabled = true;
  private ambientRunning = false;
  private ambientNodes: AudioNode[] = [];
  private ambientTimer: number | null = null;
  private masterMusicGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public configure(sfxEnabled: boolean, musicEnabled: boolean): void {
    this.sfxEnabled = sfxEnabled;
    this.musicEnabled = musicEnabled;

    if (!musicEnabled) {
      this.stopAmbient();
    } else if (this.ambientRunning && this.masterMusicGain && this.ctx) {
      this.masterMusicGain.gain.setTargetAtTime(0.055, this.ctx.currentTime, 0.25);
    }
  }

  public startAmbient(): void {
    if (!this.musicEnabled || this.ambientRunning) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.ambientRunning = true;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 1.8);
    master.connect(ctx.destination);
    this.masterMusicGain = master;

    // Warm D-A low temple drone
    const freqs = [73.42, 110.0, 146.83];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const oscGain = ctx.createGain();

      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, ctx.currentTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, ctx.currentTime);

      oscGain.gain.setValueAtTime(idx === 0 ? 0.5 : 0.2, ctx.currentTime);

      osc.connect(filter);
      filter.connect(oscGain);
      oscGain.connect(master);
      osc.start();
      this.ambientNodes.push(osc, filter, oscGain);
    });

    // Subtle Hijaz-scale temple harp motif every few seconds
    const hijazScale = [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 554.37, 587.33];
    let step = 0;

    const scheduleNote = () => {
      if (!this.ambientRunning || !this.musicEnabled || !this.ctx || !this.masterMusicGain) {
        return;
      }
      const now = this.ctx.currentTime;
      const noteFreq = hijazScale[(step * 3 + 1) % hijazScale.length];
      step += 1;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(noteFreq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

      osc.connect(gain);
      gain.connect(this.masterMusicGain);
      osc.start(now);
      osc.stop(now + 2.5);
    };

    this.ambientTimer = window.setInterval(scheduleNote, 3600);
  }

  public stopAmbient(): void {
    this.ambientRunning = false;
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.masterMusicGain && this.ctx) {
      try {
        this.masterMusicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
      } catch {
        // Ignore teardown race
      }
    }
    this.ambientNodes.forEach((node) => {
      if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
        try {
          (node as OscillatorNode).stop(this.ctx ? this.ctx.currentTime + 0.25 : 0);
        } catch {
          // Ignore already stopped oscillator
        }
      }
    });
    this.ambientNodes = [];
    this.masterMusicGain = null;
  }

  public playPickup(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(392, now);
    osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playSnapSuccess(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.035);

      gain.gain.setValueAtTime(0.001, now + idx * 0.035);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.035 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.035 + 0.55);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.035);
      osc.stop(now + idx * 0.035 + 0.6);
    });
  }

  public playError(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.18);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playVictory(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const arpeggio = [293.66, 369.99, 440.0, 554.37, 587.33, 739.99, 880.0];
    arpeggio.forEach((freq, idx) => {
      const start = now + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === arpeggio.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.13, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 1.1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.15);
    });
  }
}

export const audioService = new AudioService();
