import * as RE from '../../../../rogue-engine';
import AudioPlayer from './AudioPlayer.re';
export type EffectNodes = {
    input: AudioNode;
    output: AudioNode;
};
/**
 * Base class for audio effects that connect to an `AudioPlayer`.
 *
 * The effect looks up the first sibling/parent `AudioPlayer` (the same pattern
 * colliders use to find a `RapierBody`) and registers with it in `awake`, so it
 * is inserted into the player's chain. Premium plugin effects extend this class.
 */
export default class AudioEffect extends RE.Component {
    static isInternalComponent: boolean;
    player?: AudioPlayer;
    awake(): void;
    private findPlayer;
    /** Build this effect's nodes for the given context. Return null to skip. */
    buildNodes(context: BaseAudioContext): EffectNodes | null;
}
