import * as RE from '../../../rogue-engine';
import * as THREE from 'three';
/**
 * A built-in component for directional lights.
 * Makes the light follow a target object's movement.
 */
export default class DirectionalLight extends RE.Component {
    static isInternalComponent: boolean;
    /** The object the light points at. */
    target: THREE.Object3D;
    /** Typed access to the underlying `THREE.DirectionalLight`. */
    get object3d(): THREE.DirectionalLight;
    previousPos: THREE.Vector3;
    delta: THREE.Vector3;
    curTarget: THREE.Object3D<THREE.Object3DEventMap>;
    trueTarget: THREE.Object3D<THREE.Object3DEventMap>;
    private _offset;
    private _hasOffset;
    private _targetWorld;
    private _lightPos;
    private _dir;
    private _right;
    private _up;
    private _upRef;
    private _altUp;
    start(): void;
    beforeUpdate(): void;
    /** Moves the light to follow the target's movement. */
    translateLight(): void;
    /** Re-binds to a new target, preserving the world-space offset. */
    changeTarget(): void;
    /**
     * Recompute the target->light world-space offset from the current positions.
     * Called once on start and whenever the target is re-bound. It must NOT be
     * recomputed every frame, otherwise the offset (and thus the light direction)
     * wobbles between frames.
     */
    private _updateOffset;
    /**
     * Snap the light (and its internal look-at target) to the shadow map's texel
     * grid. The shadow camera sits at the light and looks at the target, so when a
     * light follows a moving target the camera would otherwise translate every frame
     * by sub-texel amounts, which is exactly what makes shadows tremble and swim.
     * Quantizing the position to whole texels means the shadow map only ever shifts
     * by whole texels. Because the stored offset is reused, the light direction (and
     * therefore the lighting itself) stays exactly constant, so the shadows neither
     * shimmer nor rotate/swim.
     */
    private _snapShadowToTexelGrid;
}
