// Microphone: records one utterance and stops on its own after 2 s of silence.
// Also exposes the live loudness so the waveform and barge-in detector can use it.

const TICK_MS = 50;

function pickMimeType() {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  return types.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) ?? '';
}

export class Mic {
  constructor() {
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
    this.buffer = null;
    this.noiseFloor = 0.01;
    this.current = null; // active recording
  }

  get ready() {
    return Boolean(this.stream);
  }

  async init() {
    if (this.stream) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('This browser cannot use the microphone. Open the app over https in Chrome.');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.buffer = new Float32Array(this.analyser.fftSize);
    source.connect(this.analyser);
    await this.calibrate();
  }

  /** Loudness right now (RMS, roughly 0 to 0.5). */
  level() {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.buffer);
    let sum = 0;
    for (const v of this.buffer) sum += v * v;
    return Math.sqrt(sum / this.buffer.length);
  }

  /** Listen to the room for 400 ms to learn how noisy it is (TV, traffic, fan). */
  async calibrate() {
    const samples = [];
    for (let i = 0; i < 8; i++) {
      samples.push(this.level());
      await new Promise((r) => setTimeout(r, TICK_MS));
    }
    samples.sort((a, b) => a - b);
    this.noiseFloor = Math.max(0.004, samples[Math.floor(samples.length / 2)]);
  }

  speechThreshold() {
    return Math.max(0.015, this.noiseFloor * 3);
  }

  /**
   * Record one utterance.
   * Resolves { blob, reason } where reason is "silence" | "manual" | "max" | "nospeech" (blob null).
   */
  record({ silenceMs = 2000, noSpeechMs = 8000, maxMs = 20000, onLevel } = {}) {
    if (this.current) this.current.stop('manual');
    return new Promise((resolve) => {
      const chunks = [];
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined);
      const started = Date.now();
      let speechMs = 0;
      let quietMs = 0;
      let heardSpeech = false;
      let reason = 'manual';

      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        clearInterval(timer);
        this.current = null;
        // Tapping stop before saying anything is a cancel, not "send silence" (which came back as "it's noisy").
        if (!heardSpeech) return resolve({ blob: null, reason: reason === 'manual' ? 'cancelled' : 'nospeech' });
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        resolve({ blob: blob.size > 1500 ? blob : null, reason: blob.size > 1500 ? reason : 'nospeech' });
      };

      const stop = (why) => {
        reason = why;
        if (recorder.state !== 'inactive') recorder.stop();
      };

      const timer = setInterval(() => {
        const lvl = this.level();
        onLevel?.(lvl);
        const loud = lvl > this.speechThreshold();
        if (loud) {
          speechMs += TICK_MS;
          quietMs = 0;
          if (speechMs >= 150) heardSpeech = true;
        } else {
          quietMs += TICK_MS;
        }
        const elapsed = Date.now() - started;
        if (heardSpeech && quietMs >= silenceMs) stop('silence');
        else if (!heardSpeech && elapsed >= noSpeechMs) stop('nospeech');
        else if (elapsed >= maxMs) stop('max');
      }, TICK_MS);

      recorder.start(250);
      this.current = { stop };
    });
  }

  stop() {
    this.current?.stop('manual');
  }
}

/**
 * While the app is speaking, watch the mic. 400 ms of clear speech near the mic = the user
 * is interrupting. Background voices (TV, people far away) are quieter, so they don't trigger it.
 * Returns a function that stops watching.
 */
export function watchForBargeIn(mic, onBargeIn, { holdMs = 400 } = {}) {
  let loudMs = 0;
  const timer = setInterval(() => {
    // Higher bar than normal speech: the phone's own speaker leaks into the mic.
    const loud = mic.level() > mic.speechThreshold() * 2.2;
    loudMs = loud ? loudMs + TICK_MS : Math.max(0, loudMs - TICK_MS);
    if (loudMs >= holdMs) {
      clearInterval(timer);
      onBargeIn();
    }
  }, TICK_MS);
  return () => clearInterval(timer);
}
