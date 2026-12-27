import * as RE from '../../../rogue-engine';
import * as THREE from 'three';
/**
 * Plays and blends the animations assigned to an object.
 * Exposes a mixer, actions, and helpers to cross-fade between clips.
 */
export default class Animator extends RE.Component {
    static isInternalComponent: boolean;
    /** Named animation clips, keyed by clip name. */
    clips: Record<string, THREE.AnimationClip>;
    /** Built `THREE.AnimationAction`s, keyed by clip name. */
    actions: Record<string, THREE.AnimationAction>;
    /** The currently active animation action. */
    activeAction: THREE.AnimationAction;
    /** All assigned clips (empty until the component is ready). */
    get animations(): THREE.AnimationClip[];
    protected _selected: number;
    /** Index of the currently selected clip. */
    get selected(): number;
    set selected(value: number);
    /** Inspector select options (clip names). */
    selectedOptions: string[];
    /** The action for the currently selected clip. */
    get selectedAction(): THREE.AnimationAction;
    protected stopAction(): void;
    protected playAction(): void;
    /** Bones whose animation transforms should be preserved/excluded. */
    excludeBones: THREE.Bone[];
    /** Whether excluded bones apply recursively to their children. */
    excludeRecursive: boolean;
    previousBonePositions: Record<string, {
        p: THREE.Vector3;
        q: THREE.Quaternion;
    }>;
    editorUpdate: {
        stop: () => void;
    } | undefined;
    /** Label shown on the editor play button. */
    playLabel: string;
    /** Starts/stops animation preview in the editor. */
    play(): void;
    protected stopped: boolean;
    protected stopping: boolean;
    /** True while the animator is not stopped or stopping. */
    get isActive(): boolean;
    protected stopDuration: number;
    protected stopCounter: number;
    /** Begins stopping animations over the given duration. */
    stop(duration?: number): void;
    /** Cancels a stop and resumes playback. */
    resume(): void;
    protected _mixer: THREE.AnimationMixer;
    /** Lazily builds and returns the `THREE.AnimationMixer` for this object. */
    get mixer(): THREE.AnimationMixer<THREE.AnimationMixerEventMap>;
    /** Creates and (at runtime) plays a zero-weight action for the given clip. */
    addAction(key: string, clip: THREE.AnimationClip): void;
    protected animationsHaveChanged(): boolean;
    protected updateConfigs(): void;
    protected _baseAction: THREE.AnimationAction;
    /** The base action used as the blend target. */
    get baseAction(): THREE.AnimationAction;
    set baseAction(action: THREE.AnimationAction);
    /** Sets the base action by name. */
    setBaseAction(actionName: string): void;
    /** Sets the effective weight of an action (with optional smoothing). */
    setWeight(action: THREE.AnimationAction | string, weight: number, smooth?: number): void;
    /** Returns the action for a clip name. */
    getAction(name: string): THREE.AnimationAction;
    /** Returns the effective weight of an action (floored). */
    getWeight(action: THREE.AnimationAction | string): number;
    previousAction: THREE.AnimationAction;
    /**
     * Cross-fades from the current action to the named action.
     *
     * @param actionName - The clip name to blend to.
     * @param transitionTime - Duration of the cross-fade in seconds.
     * @param weight - Target weight of the new action (0-1).
     * @param warp - Whether to use warped time scaling during the cross-fade.
     */
    mix(actionName: string, transitionTime?: number, weight?: number, warp?: boolean): void;
    /** Returns the first bone found in the object hierarchy. */
    getRootBone(): THREE.Bone;
    protected findRootBone(object: THREE.Object3D): THREE.Bone | undefined;
    protected animationFinishedListeners: (() => void)[];
    /** Registers a callback that runs when an animation finishes. */
    onAnimationFinished(cb: () => void): void;
    protected animationFinished: () => void;
    awake(): void;
    start(): void;
    update(): void;
    protected setBoneTransform(bone: THREE.Object3D): void;
    protected saveExcludedBoneTransforms(): void;
    protected applyExludedBoneTransforms(): void;
    protected setBoneTransforms(bone: THREE.Object3D): void;
}
