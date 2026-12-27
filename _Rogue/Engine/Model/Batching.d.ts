import { BufferGeometry, Material, Matrix4, Mesh, Object3D } from 'three';
/** `static` batches only under a `userData.isStatic` root; `auto` walks everything. */
export type BatchingMode = 'static' | 'auto';
/** Marks a subtree as final geometry: its transforms are trusted and not synced. */
export declare function isStatic(object: Object3D): boolean;
export declare function setStatic(object: Object3D, value: boolean): void;
export declare function includeTransparent(value: boolean): void;
export declare function includeMultiDraw(value: boolean): void;
/** Whether an object is off limits to batching, asked by the caller that owns the tree.
  The editor excludes its gizmos this way, so the batcher need not know editors. */
type Exclude = (object: Object3D) => boolean;
/** One batch rendered as a single `InstancedMesh`, plus what it takes to undo it.
  Sources stay in the graph, hidden but untouched, so rays hit the real geometry. */
export type ActiveBatch = {
    batch: any;
    /** What the batch stands for, so a mesh arriving later can be matched to it. */
    key: string;
    /** Instances it has room for: built with, plus the slots reserved for arrivals. */
    capacity: number;
    /** The geometry the batch draws: the source attributes plus the per-instance tiles.
      `undefined` for a multi-draw batch, which owns and disposes a merged buffer. */
    geometry: BufferGeometry | undefined;
    sources: BatchSource[];
    /** World -> batch, so a source's world matrix converts to an instance matrix. */
    toBatch: Matrix4;
    /** Whether this batch merges different geometries into one draw, not repeating one.
      A `BatchedMesh` writes to a texture, an `InstancedMesh` to an attribute. */
    multiDraw: boolean;
    /** Whether the sources are drawing themselves because the batch could not be drawn.
      The batch owns their visibility, so this is what has to be undone and redone. */
    handedBack: boolean;
};
/** One instance of a batch, and the state that keeps it in step with its source mesh. */
type BatchSource = {
    object: Mesh;
    /** The base geometry it was built from, so a swap under the mesh is noticed. */
    geometry: BufferGeometry;
    /** The material it was built with, so one assigned since is noticed. */
    material: any;
    /** Cast, receive, renderOrder and layers as they were: they decide the group. */
    flags: string;
    /** The layers it was built with, resolved, so a change to them is noticed.
      Resolved, not the tile refs: the batch stores a layer index, so changes show. */
    layers: string;
    /** Draws itself again, because its layers move and this batch cannot carry them. */
    retired: boolean;
    wasVisible: boolean;
    /** The matrix last written, to detect movement without recalculating every frame. */
    matrix: Matrix4;
    /** Inside a flagged `isStatic` subtree, so it is not checked for movement. */
    trusted: boolean;
    /** Set when its mesh left the scene, so its slot can be handed to something alive. */
    freed?: boolean;
};
/** Whether the game last asked for this object to be shown.
  For a batched source this is the game's answer, not the renderer's. */
export declare function userVisible(object: Object3D): boolean;
/** Whether this object reaches the screen, by itself or as one instance of a batch.
  Use this in a raycast filter: a batched source reads as hidden on screen. */
export declare function isDrawn(object: Object3D): boolean;
/** The source mesh a hit belongs to, when the hit object is a batch. */
export declare function sourceOf(object: Object3D, instanceId?: number): Mesh<BufferGeometry<import("three").NormalBufferAttributes, import("three").BufferGeometryEventMap>, Material<import("three").MaterialEventMap> | Material<import("three").MaterialEventMap>[], import("three").Object3DEventMap> | undefined;
/** The source mesh behind an intersection, when the hit object is a batch.
  A `BatchedMesh` writes `batchId`, an `InstancedMesh` writes `instanceId`. */
export declare function sourceOfHit(hit: {
    object: Object3D;
    batchId?: number;
    instanceId?: number;
}): Mesh<BufferGeometry<import("three").NormalBufferAttributes, import("three").BufferGeometryEventMap>, Material<import("three").MaterialEventMap> | Material<import("three").MaterialEventMap>[], import("three").Object3DEventMap> | undefined;
export declare function isBatched(object: Object3D): boolean;
/** Swaps the groups that batch for one instanced draw, and hides the meshes behind it.
  Nothing is deleted or modified, so raycasts, colliders and navmesh bakes work. */
export declare function apply(options?: {
    root?: Object3D;
    mode?: BatchingMode;
    parent?: Object3D;
    exclude?: Exclude;
    trustStatic?: boolean;
    rebuildBudget?: number;
}): undefined;
/** Queues a build for as soon as the scene stops changing, not this instant.
  Use this at the start of a run; `apply` builds right away, given the meshes. */
export declare function schedule(options?: {
    root?: Object3D;
    mode?: BatchingMode;
    parent?: Object3D;
    exclude?: Exclude;
    trustStatic?: boolean;
    rebuildBudget?: number;
    immediate?: boolean;
}): void;
/** Rebuilds from the scene as it is now, picking up anything that appeared since. */
export declare function rebuild(): undefined;
/** Puts every source mesh back and drops the batches. Safe when nothing is batched. */
export declare function clear(): boolean;
/** Once a frame, before rendering: settle, sync, and pick up late arrivals.
  `renderer` is optional and only asked what it can draw, which gates multi-draw. */
export declare function update(renderer?: any): void;
/** Brings every batch back in step with the meshes behind its instances, once a frame.
  @returns how many instances were updated. A trusted subtree skips the check. */
export declare function sync(): number;
/** Takes the traces this module leaves off a tree that is about to be written out.
  Batch objects, `userData[TAG]` on every source, and the `visible: false` flag. */
export declare function prepareForSerialization(root: any): void;
/** What the batcher knows right now, for when meshes are not where they should be.
  Counts hidden with no batch drawing them, or by something else. `root` optional. */
export declare function state(root?: Object3D): {
    batches: number;
    batchesNotDrawn: number;
    owned: number;
    drawn: number;
    stranded: number;
    stillOwnsVisible: number;
    markedButUnowned: number;
    hiddenElsewhere: number;
    visible: number;
};
/** Undoes the traces the batcher left on meshes it no longer owns, on demand.
  The same repair the engine runs once a second, for a scene missing meshes. */
export declare function repair(root?: Object3D): number;
export declare const Batching: {
    isStatic: typeof isStatic;
    setStatic: typeof setStatic;
    /** Swaps what can batch for instanced draws, and hides the meshes it replaced. */
    apply: typeof apply;
    /** Queues a build for when the scene stops changing. Use this at the start of a run. */
    schedule: typeof schedule;
    /** Rebuilds from the scene as it is now, picking up anything that appeared since. */
    rebuild: typeof rebuild;
    /** Whether transparent meshes batch. They blend in order, so sorting is rough. */
    includeTransparent: typeof includeTransparent;
    /** Whether meshes with a geometry each are merged by material, which copies geometry. */
    includeMultiDraw: typeof includeMultiDraw;
    /** Restores every source mesh and drops the batches. */
    clear: typeof clear;
    /** Writes any moved source back into its instance. Run once a frame while playing. */
    sync: typeof sync;
    /** settle + sync + growth check. Runs once a frame from the scene controller. */
    update: typeof update;
    /** The source mesh behind a batch instance, for picking. */
    sourceOf: typeof sourceOf;
    /** The source mesh behind a raycast intersection, when the hit object is a batch.
      Use it on anything acting on a hit: the hit reports the batch, not the mesh. */
    sourceOfHit: typeof sourceOfHit;
    isBatched: typeof isBatched;
    /** Whether this object reaches the screen, by itself or as one instance of a batch.
      Use it in a raycast filter: a batched source reads as hidden on screen. */
    isDrawn: typeof isDrawn;
    /** What the game last asked for, where `visible` answers for the renderer instead. */
    userVisible: typeof userVisible;
    /** What the batcher holds right now: batches, meshes it hid, meshes hidden elsewhere.
      For when part of a scene is not where it should be. */
    state: typeof state;
    /** Restores meshes the batcher hid and then lost track of. Says if it finds none. */
    repair: typeof repair;
    /** Cleans a scene tree before it is saved: no batches, no marker, the game's visibility.
      Call it on the JSON, before it is parsed back. */
    prepareForSerialization: typeof prepareForSerialization;
};
export {};
