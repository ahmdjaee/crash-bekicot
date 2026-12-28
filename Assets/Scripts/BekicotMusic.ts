// Bulletproof Offline Multi-Track MP3 Soundtrack Player for Crash Bekicot (Rogue Engine Static/)
// Features per-biome racing anthems, global synchronous user-gesture unlock (zero lost music on Enter/keyboard!),
// smooth crossfade, pause volume ducking, and instant mute/volume slider sync.
import * as RE from "rogue-engine";
import { TrackId } from "./BekicotConfig";

export type MusicState = "none" | "menu" | "race" | "final" | "finish";

const RACE_TRACKS: Record<TrackId, string> = {
  pantai: "audio/music/race_pantai.mp3",
  hutan: "audio/music/race_hutan.mp3",
  kawah: "audio/music/race_kawah.mp3",
  salju: "audio/music/race_salju.mp3",
  ngarai: "audio/music/race_ngarai.mp3",
};

const STATE_TRACKS: Record<Exclude<MusicState, "none" | "race">, string> = {
  menu: "audio/music/menu.mp3",
  final: "audio/music/final.mp3",
  finish: "audio/music/finish.mp3",
};

export class BekicotMusicPlayer {
  private current: HTMLAudioElement | null = null;
  private currentKey = "";
  private desiredState: MusicState = "none";
  private desiredTrackId: TrackId = "pantai";
  private volume = 0.65;
  private muted = false;
  private ducked = false;
  private fadeProgress = 1;
  private pendingAutoplay = false;
  private cache = new Map<string, HTMLAudioElement>();
  private fadeTimer: number | null = null;
  private gestureHandler: (() => void) | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      this.gestureHandler = () => {
        if (this.pendingAutoplay || (this.desiredState !== "none" && (!this.current || this.current.paused))) {
          this.unlock();
        }
      };
      window.addEventListener("pointerdown", this.gestureHandler, { capture: true, passive: true });
      window.addEventListener("keydown", this.gestureHandler, { capture: true, passive: true });
      window.addEventListener("touchstart", this.gestureHandler, { capture: true, passive: true });
    }
  }

  private getEffectiveVolume(): number {
    if (this.muted) return 0;
    const duckMul = this.ducked ? 0.35 : 1.0;
    return Math.max(0, Math.min(1, this.volume * duckMul * this.fadeProgress));
  }

  private syncVolume() {
    if (this.current) {
      this.current.volume = this.getEffectiveVolume();
    }
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    this.syncVolume();
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    this.syncVolume();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setDucked(d: boolean) {
    this.ducked = d;
    this.syncVolume();
  }

  public getState(): { state: MusicState; trackKey: string; playing: boolean; volume: number } {
    return {
      state: this.desiredState,
      trackKey: this.currentKey,
      playing: !!(this.current && !this.current.paused),
      volume: this.current ? this.current.volume : 0,
    };
  }

  public unlock() {
    if (this.desiredState === "none") return;
    if (this.current && this.current.paused) {
      const p = this.current.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          this.pendingAutoplay = false;
          this.fadeIn(this.current!);
        }).catch(() => {
          this.pendingAutoplay = true;
        });
      } else {
        this.pendingAutoplay = false;
        this.fadeIn(this.current);
      }
    } else if (!this.current) {
      this.play(this.desiredState, this.desiredTrackId);
    }
  }

  private resolveRelPath(state: Exclude<MusicState, "none">, trackId: TrackId): string {
    if (state === "race") {
      return RACE_TRACKS[trackId] || RACE_TRACKS.pantai;
    }
    return STATE_TRACKS[state];
  }

  private getAudioElement(rel: string, loop: boolean): HTMLAudioElement {
    let audio = this.cache.get(rel);
    if (!audio) {
      const sameOriginStatic =
        typeof window !== "undefined" && window.location && window.location.port && window.location.port !== "3110";
      const url = sameOriginStatic
        ? `./Static/${rel}`
        : typeof RE.getStaticPath === "function"
          ? RE.getStaticPath(rel)
          : `./Static/${rel}`;
      audio = new Audio(url);
      audio.preload = "auto";
      this.cache.set(rel, audio);
    }
    audio.loop = loop;
    return audio;
  }

  public play(state: MusicState, trackId?: TrackId) {
    if (trackId) this.desiredTrackId = trackId;
    this.desiredState = state;
    if (state === "none") {
      this.stop();
      return;
    }

    const rel = this.resolveRelPath(state, this.desiredTrackId);
    if (rel === this.currentKey && this.current && !this.current.paused) {
      this.pendingAutoplay = false;
      this.syncVolume();
      return;
    }

    const audio = this.getAudioElement(rel, state !== "finish");

    if (this.current && this.current !== audio) {
      this.current.pause();
      try {
        this.current.currentTime = 0;
      } catch {
        // ignore if metadata not yet loaded
      }
    }

    this.current = audio;
    this.currentKey = rel;
    try {
      audio.currentTime = 0;
    } catch {
      // ignore if metadata not yet loaded
    }

    this.fadeProgress = 0;
    audio.volume = 0;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === "function") {
      playPromise
        .then(() => {
          this.pendingAutoplay = false;
          this.fadeIn(audio);
        })
        .catch(() => {
          // Browser blocked autoplay before user gesture; global pointerdown/keydown listener will unlock cleanly!
          this.pendingAutoplay = true;
        });
    } else {
      this.pendingAutoplay = false;
      this.fadeIn(audio);
    }
  }

  private fadeIn(audio: HTMLAudioElement) {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    const start = performance.now();
    const dur = 600;
    this.fadeProgress = 0.05;
    this.syncVolume();

    this.fadeTimer = window.setInterval(() => {
      if (this.current !== audio) {
        if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        return;
      }
      this.fadeProgress = Math.min(1, (performance.now() - start) / dur);
      this.syncVolume();
      if (this.fadeProgress >= 1 && this.fadeTimer !== null) {
        window.clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
    }, 30);
  }

  public stop() {
    this.pendingAutoplay = false;
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.current) {
      this.current.pause();
      try {
        this.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    this.current = null;
    this.currentKey = "";
  }

  public dispose() {
    this.stop();
    if (typeof window !== "undefined" && this.gestureHandler) {
      window.removeEventListener("pointerdown", this.gestureHandler, { capture: true });
      window.removeEventListener("keydown", this.gestureHandler, { capture: true });
      window.removeEventListener("touchstart", this.gestureHandler, { capture: true });
      this.gestureHandler = null;
    }
    this.cache.forEach((a) => {
      a.pause();
      a.src = "";
    });
    this.cache.clear();
  }
}
