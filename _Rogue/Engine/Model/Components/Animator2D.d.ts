import * as RE from '../../../rogue-engine';
import * as THREE from 'three';
/** How a clip is played: a one shot, a flip, or a callback for when it ends. */
export type PlayConfig2D = {
    /** Play it through and stop on the last frame, instead of looping. */
    once?: boolean;
    /** Mirror the frames horizontally. A flip stays until it is changed again. */
    flipX?: boolean;
    /** Mirror the frames vertically. */
    flipY?: boolean;
    /** Runs when a one shot reaches its last frame. */
    onFinish?: () => void;
};
/** Plays frame animations on a texture array. An animation is a run of layers.
  The frame is a layer index picked per object, so animated sprites still batch. */
export default class Animator2D extends RE.Component {
    static isInternalComponent: boolean;
    /** Named animations, `x` the first frame and `y` the last, both included. */
    clips: Record<string, THREE.Vector2>;
    /** Frames per second. */
    fps: number;
    /** Play the selected animation when the scene starts. */
    playOnStart: boolean;
    /** Start on a random frame of the range, so copies are not in step. */
    randomStart: boolean;
    /** Fit the object's width to the frame's shape, so non-square cells are not squashed. */
    fitFrames: boolean;
    /** Object to animate. Empty = this object, or the first child that has a material. */
    target: THREE.Object3D;
    /** The mesh or sprite being animated. */
    protected mesh?: THREE.Mesh | THREE.Sprite;
    /** The material its frames are applied to. */
    protected material?: THREE.Material;
    /** Slots of that material a texture array drives. */
    protected slots: string[];
    /** First and last frame of the animation that is playing. */
    protected from: number;
    protected to: number;
    protected current: number;
    /** Frames still owed, below one. */
    protected accumulator: number;
    protected playing: boolean;
    /** Whether the play in progress is a one shot, set by the play call. */
    protected once: boolean;
    /** Runs when the one shot of the current play ends. */
    protected onFinish: (() => void) | undefined;
    protected finished: boolean;
    protected warned: boolean;
    /** Mirror the frames horizontally. Set here, or through the flip options of `play`.
      The mirror lands on this object's own geometry, so nothing else wearing it flips. */
    flipX: boolean;
    /** Mirror the frames vertically. */
    flipY: boolean;
    /** The flips last put on the mesh, so they are only applied when they change. */
    protected appliedFlipX: boolean;
    protected appliedFlipY: boolean;
    /** The width a fit replaced, and the quad that was measured for it. */
    protected unfittedX: number | undefined;
    protected measuredFor: THREE.BufferGeometry | undefined;
    protected measuredAspect: number;
    protected _selected: number;
    /** Index of the animation being previewed, matching `selectedOptions`. */
    get selected(): number;
    set selected(value: number);
    /** Inspector select options (animation names). */
    selectedOptions: string[];
    /** Label shown on the editor preview button. */
    previewLabel: string;
    protected editorUpdate: {
        stop: () => void;
    } | undefined;
    protected animationFinishedListeners: (() => void)[];
    /** Runs when a one shot reaches its last frame. */
    onAnimationFinished(callback: () => void): void;
    start(): void;
    update(): void;
    /** Starts an animation by name, or the selected one when no name is given.
      The flips stay on for later calls, so a clipped character keeps facing left. */
    play(name?: string, config?: PlayConfig2D): void;
    /** Stops on the frame it is showing. */
    stop(): void;
    /** The animation's frame range: by name, else the selection, else the first clip. */
    protected clipFor(name?: string): THREE.Vector2 | undefined;
    /** Moves the animation on by the time that has passed. */
    protected advance(deltaTime: number): void;
    /** Ends a one shot: the last frame stays, and whoever asked to hear about it is told. */
    protected endOneShot(): void;
    /** Finds what to animate: the target, this object, or the first child with one. */
    protected resolveTarget(): void;
    /** The object itself when it has a material, else the first one below it. */
    protected firstWithMaterial(object: THREE.Object3D): THREE.Mesh | THREE.Sprite | undefined;
    /** Puts one frame on the material, as the layer of every array it samples. */
    protected applyFrame(frame: number): void;
    /** Mirrors the frames this object samples. The uv is what carries them, so no negative
      scale is needed and a sprite flips the same way a mesh does. */
    protected applyFlip(): void;
    /** Fits the object's width to the frame's shape, so non-square cells are not squashed.
      Height is kept, so a character keeps its size on screen. */
    protected fitToFrame(): void;
    /** Width over height of the frames: the layer size of the array, which for a sheet
      is the size of a cell. */
    protected frameAspect(): number;
    /** Width over height of the quad being animated, measured once per geometry. */
    protected quadAspect(): number;
    /** Starts and stops the preview, which runs on the editor's clock. */
    preview(): void;
    /** Back to the first frame of the clip, which is where a stopped preview leaves it. */
    protected restartClip(): void;
    awake(): void;
}
