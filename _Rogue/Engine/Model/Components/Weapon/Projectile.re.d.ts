import * as RE from '../../../../rogue-engine';
import * as THREE from 'three';
import HitSpot from './HitSpot.re';
import Weapon from './Weapon.re';
import SurfaceFXManager from '../ContactFX/SurfaceFXManager.re';
/** Projectile that sweeps a ray from its previous to its new position each frame.
  Skips invisible geometry unless it carries a HitSpot. */
export default class Projectile extends RE.Component {
    static isInternalComponent: boolean;
    /** Speed of the projectile in world units per second. */
    speed: number;
    /** Seconds of flight before a projectile that hit nothing is removed.
      Counted only while it travels, so a `speed` 0 projectile stays put. 0 = never. */
    lifetime: number;
    /** Effect spawned at the hit point, aimed out from the surface. Empty = none. */
    hitFX: RE.Prefab;
    /** Scale multiplier applied to the spawned contact/hit FX at the impact point. */
    intensity: number;
    /** Name of the SurfaceFXManager used to resolve hit contact effects.
     *  Leave blank to use the first SurfaceFXManager found in the scene. */
    surfaceFXName: string;
    /** Resolved SurfaceFXManager. Public so it can be swapped at runtime. */
    surfaceFX?: SurfaceFXManager;
    /** Objects the projectile raycasts against. Defaults to the whole scene. */
    hitObjects?: THREE.Object3D[];
    /** Meshes ignored by the projectile's raycast. */
    ignore: Set<THREE.Object3D<THREE.Object3DEventMap>>;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    direction: THREE.Vector3;
    /** Weapon that fired this projectile (assigned on spawn). */
    weapon?: Weapon;
    /** Team of the character that fired this projectile (assigned by Weapon on spawn). */
    team?: string;
    /** Closest HitSpot hit on the target (if any). */
    hitSpot?: HitSpot;
    /** Seconds this projectile has been travelling, against `lifetime`. */
    private elapsed;
    private _surfaceFXResolved;
    awake(): void;
    private getSurfaceFX;
    /** Advances the projectile and resolves the first meaningful hit. */
    update(): void;
    /** Removes hits on ignored meshes. A batched hit reports the batch, so the hit is
      resolved to the mesh it stands for first. */
    filterHits(hits: THREE.Intersection[]): THREE.Intersection<THREE.Object3D<THREE.Object3DEventMap>>[];
    protected doIgnore: (object: THREE.Object3D) => void;
    /** Rebuilds the set of meshes ignored by this projectile's raycast. */
    setIgnoredMeshes(...ignored: THREE.Object3D[]): void;
    private playImpactFX;
    /** Called with the meaningful hits when the projectile connects. */
    onHit: (hits: THREE.Intersection[]) => void;
}
