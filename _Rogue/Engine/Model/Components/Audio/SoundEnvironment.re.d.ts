import * as RE from '../../../../rogue-engine';
import AudioPlayer from './AudioPlayer.re';
/**
 * Central environment audio controller ("audio zone"), like the Contact system:
 * put one in a room/prefab, connect `AudioPlayer`s to it, and activate it (or
 * call {@link SoundEnvironment.switchTo}) to switch the soundscape (reverb,
 * bus sends, and which tracks play) with an optional crossfade.
 *
 * `AudioPlayer`s under it connect automatically and register themselves.
 * Only one environment is `active` at a time; switching crossfades the mixer
 * values (lerped) and the players (ambience crossfades, music fades in/out).
 * Only the SFX, Ambience and Voice buses feed the zone reverb; Music and the
 * other buses stay dry.
 */
export default class SoundEnvironment extends RE.Component {
    static isInternalComponent: boolean;
    /** The currently active sound environment (the one driving the mixer). */
    static active?: SoundEnvironment;
    /** Switches the active environment, crossfading between them. */
    static switchTo(next: SoundEnvironment, transition?: number): void;
    /** Reverb tail length (s) for this zone. */
    get reverbDecay(): number;
    set reverbDecay(value: number);
    /** Reverb wet level (0..1). */
    get reverbWet(): number;
    set reverbWet(value: number);
    /** Delay between echo repeats (s). */
    get echoTime(): number;
    set echoTime(value: number);
    /** How much of each echo repeat feeds back (0..0.95). */
    get echoFeedback(): number;
    set echoFeedback(value: number);
    /** Echo mix (0..1). 0 = no echo. */
    get echoWet(): number;
    set echoWet(value: number);
    /** How much of the SFX bus feeds the zone reverb. */
    get sfxSend(): number;
    set sfxSend(value: number);
    /** How much of the Ambience bus feeds the zone reverb. */
    get ambienceSend(): number;
    set ambienceSend(value: number);
    /** How much of the Voice bus feeds the zone reverb. */
    get voiceSend(): number;
    set voiceSend(value: number);
    /** Default crossfade duration (s) when switching to/from this zone. */
    transition: number;
    /** Overall volume for this zone. */
    get masterVolume(): number;
    set masterVolume(value: number);
    private _reverbDecay;
    private _reverbWet;
    private _sfxSend;
    private _ambienceSend;
    private _voiceSend;
    private _masterVolume;
    private _echoTime;
    private _echoFeedback;
    private _echoWet;
    private context?;
    private players;
    private isEnabled;
    private transitionTween?;
    private lastAppliedReverbDecay;
    /**
     * Inspector checkbox: is this the active environment? Toggling it switches
     * to/away from it with a crossfade. Reflects the class-level active state.
     */
    get active(): boolean;
    set active(value: boolean);
    awake(): void;
    start(): void;
    update(): void;
    onDisabled(): void;
    /** Called by an `AudioPlayer` when it connects to this environment. */
    addPlayer(player: AudioPlayer): void;
    /** Activates this environment immediately (no crossfade). */
    enable(): void;
    /** Deactivates this environment immediately (no crossfade). */
    disable(): void;
    /** Makes this the active environment, optionally crossfading into it. */
    activate(transition?: number): void;
    /** Leaves the active state, fading players out over `transition` (0 = instant). */
    deactivate(transition?: number): void;
    setReverb(decay: number, wet: number): void;
    setBusSend(bus: string, amount: number): void;
    setMasterVolume(value: number): void;
    private playPlayer;
    private stopPlayer;
    private getTargets;
    private beginTransition;
    private stepTransition;
    private applyValues;
    private lerp;
    /**
     * Safety net: re-applies any prop that differs from the mixer, so values
     * written without going through their setters still take effect.
     */
    private syncMixer;
    private getActiveContext;
}
