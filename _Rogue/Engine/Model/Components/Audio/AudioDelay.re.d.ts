import AudioEffect from './AudioEffect.re';
/**
 * Feedback delay (echo) effect inserted into an AudioPlayer's chain (dry/wet).
 */
export default class AudioDelay extends AudioEffect {
    static isInternalComponent: boolean;
    /** Delay time between repeats in seconds. */
    get time(): number;
    set time(value: number);
    /** Amount of the delayed signal fed back into itself (repeat count). */
    get feedback(): number;
    set feedback(value: number);
    /** Mix of the delayed (wet) signal. */
    get wet(): number;
    set wet(value: number);
    /** Mix of the original (dry) signal kept. */
    get dry(): number;
    set dry(value: number);
    private _time;
    private _feedback;
    private _wet;
    private _dry;
    private delayNode?;
    private feedbackNode?;
    private wetNode?;
    private dryNode?;
    buildNodes(context: BaseAudioContext): {
        input: GainNode;
        output: GainNode;
    };
}
