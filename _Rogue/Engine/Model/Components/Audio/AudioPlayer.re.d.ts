import * as RE from '../../../../rogue-engine';
import * as THREE from 'three';
import AudioEffect from './AudioEffect.re';
import SoundEnvironment from './SoundEnvironment.re';
/**
 * Non-positional playlist/music player routed through the AudioMixer buses,
 * with per-track fades and playback modes. AudioEffects on the same object
 * insert into its chain; under a SoundEnvironment it's zone-controlled.
 * Has an editor Play button for previewing tracks.
 */
export default class AudioPlayer extends RE.Component {
    static isInternalComponent: boolean;
    /** Audio files to play, in playlist order. */
    sounds: THREE.Audio[];
    /** Output volume (0..2). */
    get volume(): number;
    set volume(value: number);
    private _volume;
    /** Stereo pan (-1 = left, 1 = right). */
    get pan(): number;
    set pan(value: number);
    private _pan;
    /** Playback speed (0..2). */
    get playbackRate(): number;
    set playbackRate(value: number);
    private _playbackRate;
    /** Fade-in time (s) applied on every track start. 0 = none. */
    fadeIn: number;
    /** Fade-out time (s) applied on every track end/stop. 0 = none. */
    fadeOut: number;
    /** Gap between tracks: negative overlaps the fade-out, positive delays after it. */
    transition: number;
    /** Playback mode. */
    get mode(): string;
    set mode(value: string);
    modeOptions: {
        name: string;
        value: string;
    }[];
    private _mode;
    /** Start playing automatically in Play mode (editor uses the Play button). */
    autoplay: boolean;
    /** Track to play. Changing it while playing jumps to it. */
    get currentTrack(): number;
    set currentTrack(value: number);
    currentTrackOptions: string[];
    private _currentTrack;
    /** Mixer bus to route into. */
    get bus(): number;
    set bus(value: number);
    busOptions: string[];
    private _bus;
    effects: AudioEffect[];
    environment?: SoundEnvironment;
    private panNode?;
    private chainTail?;
    busName: string;
    private currentIndex;
    private currentAudio?;
    private endToken;
    private endFadeToken;
    private previewAudio?;
    private previewLoading;
    private previewEpoch;
    private playCleanupRegistered;
    private playCleanupStop?;
    private stopCleanupRegistered;
    start(): void;
    /**
     * Builds the audio chain and routes every sound. Idempotent, and can be
     * triggered from the Play button so playback works in the editor too.
     */
    private ensureSetup;
    addEffect(effect: AudioEffect): void;
    /** True while the current track is playing (bus pipeline or editor preview). */
    get isPlaying(): boolean;
    /** Inspector button: play/stop the current track (works in the editor too). */
    togglePlay(): void;
    togglePlayLabel: string;
    /** Registers a handler so the editor Play button stops this preview. */
    private ensurePlayCleanup;
    onRemoved(): void;
    /**
     * Starts a track from a clean state (no outgoing track to fade). Used for the
     * first play, the Play button, playlist auto-advance, and environment plays.
     */
    private startTrack;
    /** Plays a track; pass `fadeIn` to override the fade-in prop for this call. */
    play(index?: number, fadeIn?: number): void;
    /** Switches tracks honoring the `transition` gap (fade out, then fade in). */
    private switchTrack;
    stop(): void;
    pause(): void;
    /** Stops the editor preview and invalidates any in-flight preview load. */
    private stopPreview;
    /** Editor preview: loads and plays the real audio asset so tracks can be auditioned. */
    private playPreview;
    /**
     * Called when an editor-preview track finishes on its own. Sequencing for
     * list/loopList is driven by {@link scheduleTrackTransition} (which honors the
     * `transition` gap); here we only clean up when there's no next track.
     */
    private onPreviewEnded;
    next(): void;
    previous(): void;
    /** Fades the currently playing sound out to 0 over `duration` seconds, then stops it. */
    fadeOutNow(duration?: number): void;
    /** Fades the currently playing sound in from 0 to the player volume. */
    fadeInNow(duration?: number): void;
    /** Sets the output volume. */
    setVolume(value: number): void;
    /** Sets the stereo pan. */
    setPan(value: number): void;
    /** Sets the playback rate. */
    setPlaybackRate(value: number): void;
    /** Switches the playback mode. */
    setMode(value: string): void;
    /** Reroutes this player to another bus by name at runtime. */
    setBus(name: string): void;
    /** Ramps the playing track's gain toward the volume value. */
    private applyVolume;
    /** Applies the loop flag implied by the current mode to all sounds. */
    private applyLoop;
    private startAudio;
    private stopCurrent;
    private rampTo;
    /** Fades `audio` to silence over `duration` seconds (0 = instant), then stops it. */
    private fadeOutAudio;
    /** Schedules a fade-out so the sound's tail ducks before it ends naturally. */
    private scheduleEndFade;
    /**
     * Schedules the next track to start `transition` seconds after this one ends
     * (< 0 = overlap into the fade-out, > 0 = delay, 0 = right after). Only for
     * list/loopList modes. Timing is computed from the track start so negative
     * gaps can fire before the track actually ends.
     */
    private scheduleTrackTransition;
    /** Advances to the next track per the mode (list ends, loopList wraps). */
    private playNextInSequence;
    /**
     * Called when a track finishes playing on its own. Sequencing for
     * list/loopList is driven by {@link scheduleTrackTransition} (which honors the
     * `transition` gap); here we only clean up when there's no next track.
     */
    private onSoundEnded;
    /** Keeps the Play/Stop button label in sync with the player state. */
    private updateButtonLabel;
    /**
     * AudioEffects to insert into the chain: same-object components from the
     * runtime AND editor maps (getObjectComponents only sees the runtime ones),
     * plus any that registered from a descendant object via AudioEffect.awake().
     */
    private getOrderedEffects;
    private findEnvironment;
}
