import * as THREE from 'three';
/** Builds a tree for a rigid mesh now (e.g. at load). Respects opt-outs/exclusions. */
declare function prepare(mesh: THREE.Mesh): boolean;
/** Refits an existing tree after in-place vertex edits. */
declare function refit(mesh: THREE.Mesh): boolean;
/** Drops a mesh's tree (falls back to stock raycast). */
declare function dispose(mesh: THREE.Mesh): boolean;
/** Drops a geometry's tree. */
declare function disposeGeometry(geometry: THREE.BufferGeometry): boolean;
/** Makes an object and its children invisible to raycasts, for decoration like a decal.
  It still draws, this only stops picking. */
declare function unpickable(object: THREE.Object3D): void;
/** BVH raycast controls. */
export declare const BVH: {
    /** Auto-build trees lazily on first reachable raycast. Default true. */
    auto: boolean;
    /** Build a tree for a rigid mesh now. */
    prepare: typeof prepare;
    /** Refit after in-place vertex edits. */
    refit: typeof refit;
    /** Drop a mesh's tree (back to stock). */
    dispose: typeof dispose;
    /** Drop a geometry's tree. */
    disposeGeometry: typeof disposeGeometry;
    /** Keep an object and its children out of every raycast. */
    unpickable: typeof unpickable;
};
export {};
