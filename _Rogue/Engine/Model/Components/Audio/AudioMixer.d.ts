/** Shared audio routing: master, buses, and an environment reverb with per-bus sends.
  {@link AudioMixer.route} is a no-op until the mixer is initialized. */
export declare class AudioMixer {
    static isInternalComponent: boolean;
    static context?: AudioContext;
    static master?: GainNode;
    static buses: Map<string, GainNode>;
    static sends: Map<string, GainNode>;
    static reverb?: ConvolverNode;
    static reverbWetGain?: GainNode;
    static echoDelay?: DelayNode;
    static echoFeedbackGain?: GainNode;
    static echoWetGain?: GainNode;
    static bus: {
        SFX: string;
        Music: string;
        Ambience: string;
        Voice: string;
        Dialogue: string;
        Stinger: string;
        UI: string;
    };
    private static _reverbDecay;
    private static _reverbWet;
    private static _echoTime;
    private static _echoFeedback;
    private static _echoWet;
    /** Builds a decaying-noise convolution impulse response. */
    static createImpulseResponse(context: BaseAudioContext, seconds: number): AudioBuffer;
    /** Master output level (0..1). */
    static get masterVolume(): number;
    static set masterVolume(value: number);
    /** Wet level of the shared environment reverb (0..1). */
    static get reverbWet(): number;
    static set reverbWet(value: number);
    /** Decay (seconds) of the shared environment reverb; rebuilds the impulse when set. */
    static get reverbDecay(): number;
    static set reverbDecay(value: number);
    /** Echo delay time (s) between repeats. */
    static get echoTime(): number;
    static set echoTime(value: number);
    /** Echo feedback (0..0.95): how much of each repeat feeds back. */
    static get echoFeedback(): number;
    static set echoFeedback(value: number);
    /** Echo wet/mix (0..1). 0 = no echo. */
    static get echoWet(): number;
    static set echoWet(value: number);
    /** Sets echo time, feedback and wet level together. */
    static setEcho(time: number, feedback: number, wet: number): void;
    static ensure(context: AudioContext): void;
    static getBus(name: string, context?: AudioContext): GainNode | undefined;
    static setVolume(name: string, value: number): void;
    static getVolume(name: string): number;
    static setMasterVolume(value: number): void;
    /** How much of a bus feeds the environment reverb (0..1). */
    static setBusSend(name: string, amount: number): void;
    /** Current reverb-send level for a bus (0..1). */
    static getBusSend(name: string): number;
    /** Rebuilds the environment reverb impulse and wet level. */
    static setReverb(decay: number, wet: number): void;
    /** Reroutes an audio node's output (its gain node) into a bus.
      No-op if the mixer has not been initialized. */
    static route(node: {
        gain: GainNode;
    }, bus?: string): void;
}
