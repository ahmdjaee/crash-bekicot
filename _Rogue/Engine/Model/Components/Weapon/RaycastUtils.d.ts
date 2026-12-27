import * as THREE from 'three';
export type SkinnedRefreshRegion = {
    origin: THREE.Vector3;
    /** Must be normalized. */
    direction: THREE.Vector3;
    /** Distance from `origin` along `direction` that the upcoming raycast covers. */
    maxDistance: number;
};
/**
 * three.js computes a SkinnedMesh's `boundingSphere` lazily from whatever pose
 * the mesh is in the first time it is needed (raycast or frustum culling) and
 * then caches it forever. Once an animated character moves away from that cached
 * pose, scene raycasts keep testing the outdated bound and can miss the mesh
 * entirely, while static (regular) meshes stay hittable.
 *
 * Nulling the bound makes three recompute it from the current pose on the next
 * raycast. Call this right before a scene raycast that needs to be able to hit
 * animated skinned meshes (e.g. weapon aim, projectile sweeps).
 *
 * COST: three's SkinnedMesh.raycast recomputes a nulled bound BEFORE its sphere
 * cull, and the raycaster visits every object in the scene. Nulling every
 * skinned mesh therefore forces an O(all skinned vertices) bone-skinning pass on
 * the next raycast even for characters nowhere near the ray, which wrecks
 * performance in rigged scenes (the browser especially).
 *
 * Pass a `region` to scope the invalidation to skinned meshes the ray can
 * reach: a mesh is only nulled when its (conservative) current reach overlaps
 * the region. Meshes outside keep a cached bound, so the raycaster culls them
 * with a cheap sphere test instead of a full recompute. Omit `region` for the
 * old whole-scene refresh behaviour.
 *
 * The refresh is deduplicated to once per frame via the runtime timer's elapsed
 * time: all weapons/projectiles raycast in the same frame share one refresh, so
 * three only pays the (lazy, on-raycast) bound recompute cost once per frame.
 */
export declare function refreshSkinnedMeshBounds(objects: THREE.Object3D[], elapsedTime?: number, region?: SkinnedRefreshRegion): void;
/**
 * Builds a cached bind-pose BVH for a skinned geometry (once per geometry).
 * Safe no-op otherwise. Returns true when a tree is available afterwards.
 */
export declare function ensureSkinnedBoundsTree(mesh: THREE.SkinnedMesh): boolean;
/** Warms every large skinned mesh under `root` with a cached bind-pose BVH. */
export declare function warmSkinnedBounds(root: THREE.Object3D): number;
