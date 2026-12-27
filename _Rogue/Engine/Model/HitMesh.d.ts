import * as THREE from 'three';
/**
 * Hit Mesh proxies.
 *
 * Splits a skinned mesh into RIGID invisible pieces, one per bone, that follow
 * the bones, so projectiles/decals raycast them like any mesh: fast, pose-exact,
 * and bullet holes ride the limb. Static meshes get one exact ghost clone.
 * Public API is the `HitMesh` object. See project docs for the full workflow
 * (generate → attach → rehydrate → HitSpot).
 */
export type BoneHitPiece = {
    /** Bone the piece is parented under. */
    bone: THREE.Bone;
    /** Bone name, used as the asset node name / for re-dressing by name. */
    boneName: string;
    /** Piece geometry in the bone's BIND-LOCAL space. */
    geometry: THREE.BufferGeometry;
};
export type StaticHitPiece = {
    /** Geometry identical to the source mesh (its local space). */
    geometry: THREE.BufferGeometry;
};
/** One model-level generation result (rigged + static pieces), un-attached. */
export type ModelHitGeneration = {
    rigged: {
        mesh: THREE.SkinnedMesh;
        pieces: BoneHitPiece[];
    }[];
    static: {
        mesh: THREE.Mesh;
        piece: StaticHitPiece;
    }[];
};
/** Builds (does NOT attach) hit pieces for every generatable mesh under `root`. */
declare function generate(root: THREE.Object3D): ModelHitGeneration;
/** Attaches generated pieces: rigged → under their live bones, static → under the source mesh. */
declare function attach(root: THREE.Object3D, gen: ModelHitGeneration): THREE.Mesh[];
/** Removes every attached ghost under `root` (used before regenerating). */
declare function remove(root: THREE.Object3D): void;
/** Exportable scene: bone-named identity nodes, each with its ghost mesh child. */
declare function exportScene(gen: ModelHitGeneration): THREE.Group;
/** True when `object` is one of our generated ghosts. */
declare function isGhost(object: THREE.Object3D): object is THREE.Mesh;
/** Hit Mesh API. */
export declare const HitMesh: {
    /** userData marker on generated ghosts. */
    TAG: string;
    /** True when `object` is one of our generated ghosts. */
    isMesh: typeof isGhost;
    /** Build (do not attach) hit pieces for every mesh under `root`. */
    generate: typeof generate;
    /** Attach generated pieces under their bones / source meshes. */
    attach: typeof attach;
    /** Remove every attached ghost under `root` (before regenerating). */
    remove: typeof remove;
    /** Build the exportable scene (bone-named nodes with ghost mesh children). */
    exportScene: typeof exportScene;
};
export {};
