import AudioEffect from './AudioEffect.re';
/**
 * Convolution reverb effect inserted into an AudioPlayer's chain (dry/wet).
 */
export default class AudioReverb extends AudioEffect {
    static isInternalComponent: boolean;
    /** Reverb tail length in seconds. */
    get decay(): number;
    set decay(value: number);
    /** Mix of the processed (wet) signal. */
    get wet(): number;
    set wet(value: number);
    /** Mix of the original (dry) signal kept. */
    get dry(): number;
    set dry(value: number);
    private _decay;
    private _wet;
    private _dry;
    private context?;
    private convolver?;
    private wetNode?;
    private dryNode?;
    buildNodes(context: BaseAudioContext): {
        input: GainNode;
        output: GainNode;
    };
}
