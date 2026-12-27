import * as RE from '../../../rogue-engine';
/**
 * Automatically removes the object this component is attached to after a short
 * delay. Useful for temporary spawns like impact effects, projectiles, pickups,
 * decals, muzzle smoke, etc.
 *
 * The countdown only runs while the scene is playing, so objects don't vanish
 * while you're simply editing the scene in the editor.
 */
export default class SelfDestroy extends RE.Component {
    static isInternalComponent: boolean;
    /** Delay (in seconds) before the object is removed from the scene. */
    lifetime: number;
    private remaining;
    private destroyed;
    awake(): void;
    update(): void;
    /** Removes the host object (and its children) from the scene immediately. */
    destroy(): void;
}
