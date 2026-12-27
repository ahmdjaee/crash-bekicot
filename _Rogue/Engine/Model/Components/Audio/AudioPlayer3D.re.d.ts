import * as RE from '../../../../rogue-engine';
import * as THREE from 'three';
/**
 * Plays a single 3D-positioned audio file (spatial, attenuates with distance)
 * routed through the AudioMixer buses + reverb. Put it on the emitting object.
 */
export default class AudioPlayer3D extends RE.Component {
    static isInternalComponent: boolean;
    /** The positioned audio clip to play. */
    sound: THREE.PositionalAudio;
    /** Output volume (0..2). */
    get volume(): number;
    set volume(value: number);
    private _volume;
    /** Playback speed (0..2). */
    get playbackRate(): number;
    set playbackRate(value: number);
    private _playbackRate;
    /** Loop this clip. */
    get loop(): boolean;
    set loop(value: boolean);
    private _loop;
    /** Start playing on scene start. */
    autoplay: boolean;
    /** Down-mix stereo clips to mono (recommended for positional audio). */
    mono: boolean;
    /** Mixer bus to route into. */
    get bus(): number;
    set bus(value: number);
    busOptions: string[];
    private _bus;
    /** The sound that is currently audible (editor preview first, else the real one). */
    private get activeSound();
    /** Attenuation model: inverse, linear or exponential. */
    get distanceModel(): "linear" | "inverse" | "exponential";
    set distanceModel(value: "linear" | "inverse" | "exponential");
    distanceModelOptions: {
        name: string;
        value: string;
    }[];
    private _distanceModel;
    /** Distance at which volume reduction starts taking effect. */
    get refDistance(): number;
    set refDistance(value: number);
    private _refDistance;
    /** How quickly volume drops with distance (higher = faster falloff). */
    get rolloffFactor(): number;
    set rolloffFactor(value: number);
    private _rolloffFactor;
    /** Distance beyond which volume is no longer reduced (linear model only). */
    get maxDistance(): number;
    set maxDistance(value: number);
    private _maxDistance;
    /** Inner cone angle (deg) with no attenuation. 360 = omnidirectional. */
    get coneInnerAngle(): number;
    set coneInnerAngle(value: number);
    private _coneInnerAngle;
    /** Outer cone angle (deg); beyond it, volume is reduced to coneOuterGain. */
    get coneOuterAngle(): number;
    set coneOuterAngle(value: number);
    private _coneOuterAngle;
    /** Volume outside the outer cone (0 = silent outside the cone). */
    get coneOuterGain(): number;
    set coneOuterGain(value: number);
    private _coneOuterGain;
    /** Panning algorithm: HRTF (best for headphones) or equalpower. */
    get panningModel(): "equalpower" | "HRTF";
    set panningModel(value: "equalpower" | "HRTF");
    panningModelOptions: {
        name: string;
        value: string;
    }[];
    private _panningModel;
    /** Applies the directional cone to the currently audible sound. */
    private applyDirectionalCone;
    /** Down-mixes a stereo buffer to mono (positional audio should be mono). */
    private ensureMono;
    /** Configures any positional sound with every setting on this component. */
    private applySettings;
    start(): void;
    play(): void;
    stop(): void;
    pause(): void;
    setVolume(value: number): void;
    /** True while the sound (or its editor preview) is playing. */
    get isPlaying(): boolean;
    /** Inspector button that also auditions the clip while editing. */
    togglePlay(): void;
    togglePlayLabel: string;
    /** Keeps the button label in sync with what is actually playing. */
    private updateButtonLabel;
    /** Temporary sound used to audition the clip in the editor. */
    private preview?;
    private previewLoading;
    private previewCleanup?;
    /** Loads the real asset behind the placeholder and plays it. */
    private playPreview;
    /** Stops the audition preview when the editor enters play mode. */
    private ensurePreviewCleanup;
    /** Stops and detaches the audition preview (unless `audio` no longer is it). */
    private removePreview;
    onRemoved(): void;
}
