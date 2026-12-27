import * as RE from '../../../rogue-engine';
import * as THREE from 'three';
/** Marks a surface with bullet holes, scorches and burns. Spawn it at the impact point,
  facing the surface normal (+Z), and it marks the surface below on spawn. */
export default class Decal extends RE.Component {
    static isInternalComponent: boolean;
    /** Material for the mark. Empty = a default soft dark disc. */
    material: THREE.Material;
    /** Width/height of the mark in world units. */
    size: number;
    /** Seconds before the mark fades out. 0 = stays until the scene resets. */
    life: number;
    /** How long the fade-out takes (seconds). 0 = disappears instantly. */
    fadeTime: number;
    /** Randomly roll each mark around the surface normal so repeats don't line up. */
    randomRotate: boolean;
    /** How the mark is placed. `auto` draws a flat quad where the surface is flat. */
    placement: string;
    /** Inspector select options for placement. */
    placementOptions: {
        name: string;
        value: string;
    }[];
    /** How far the surface may tilt across the mark before `auto` conforms (degrees). */
    flatness: number;
    /** Layers of the material's texture array to draw from, one picked at random per mark.
     *  Empty, or a material with no array, leaves the material as it is. */
    frames: number[];
    private decal?;
    /** The mark's matrix, so the fade can scale it exactly. */
    private markMatrix?;
    start(): void;
    /** A flat quad on the surface, placed in its host's space so it rides along. */
    private makeFlatMark;
    /** Clips the surface's triangles to the projector box, so the mark follows it. */
    private makeConformingMark;
    /** The nearest ancestor the renderer draws: a hidden one hides its children too. */
    private drawnHost;
    /** Whether the surface holds the mark's normal to within `flatness` degrees. */
    private isFlatEnough;
    /** Finds the solid surface sitting under the decal's spawn point. */
    private findSurface;
    /** True if `object` is `root` or a descendant of it. */
    private isPartOf;
    /** True if `object` is (or sits on) a decal we spawned. */
    private isDecal;
    /** Derives a reliable world normal from a surface mesh at a point (three's raycast
     *  `.normal` is object-space / missing without baked normals). Never throws. */
    private surfaceWorldNormal;
    /** Pins a flat mark to the nearest bone of a skinned mesh, so it rides the limb. */
    private makeSkinnedSticker;
    /** The bone of a skinned mesh nearest to the given world point. */
    private nearestBone;
    /** Drops triangles nearly perpendicular to the surface, which DecalGeometry would
     *  clip into stretched slivers around edges and corners. Mutates `geometry`. */
    private cullGrazing;
    /** Puts the mark on one of the frames this component lists. */
    private pickFrameFromArray;
    private makeMaterial;
    /** Shrinks the mark out and removes it after `life` seconds (survives SelfDestroy).
     *  Fades by scaling the mark, so the shared material is never touched per decal. */
    private scheduleLife;
    private remove;
}
