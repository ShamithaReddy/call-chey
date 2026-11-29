// Plays the app's voice. Can be paused (barge-in) and resumed (if it was only "hmm").

export class Player {
  constructor() {
    this.audio = null;
    this.url = null;
    this.resolveEnd = null;
  }

  get playing() {
    return Boolean(this.audio && !this.audio.paused && !this.audio.ended);
  }

  /** Plays a blob. Resolves "ended" | "stopped" when it finishes or is stopped. */
  play(blob) {
    this.stop();
    this.url = URL.createObjectURL(blob);
    this.audio = new Audio(this.url);
    return new Promise((resolve) => {
      this.resolveEnd = resolve;
      this.audio.onended = () => this.finish('ended');
      this.audio.onerror = () => this.finish('ended');
      this.audio.play().catch(() => this.finish('ended'));
    });
  }

  pause() {
    this.audio?.pause();
  }

  resume() {
    if (this.audio && this.audio.paused && !this.audio.ended) this.audio.play().catch(() => this.finish('ended'));
  }

  stop() {
    if (this.audio) {
      this.audio.pause();
      this.finish('stopped');
    }
  }

  finish(how) {
    const resolve = this.resolveEnd;
    this.resolveEnd = null;
    if (this.url) URL.revokeObjectURL(this.url);
    this.audio = null;
    this.url = null;
    resolve?.(how);
  }
}
