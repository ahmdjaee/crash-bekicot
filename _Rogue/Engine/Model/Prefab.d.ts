import * as THREE from 'three';
/**
 * References a prefab asset and lets you instantiate it into the scene.
 * Prefabs are cloned from a source object stored in the asset manager.
 */
export declare class Prefab {
    private _uuid;
    /** When true, cloning strips asset/reference markers from the instantiated object. */
    unlinked: boolean;
    constructor(uuid: string);
    /** The prefab asset uuid. */
    get uuid(): string;
    /** The resolved asset file path (or an empty string). */
    get path(): string;
    /** The file name derived from the asset path (without extension). */
    get name(): string;
    /** Registry mapping prefab names to uuids. */
    static namedPrefabUUIDs: Record<string, string>;
    /** Fetches a prefab by name and instantiates it. */
    static instantiate(name: string): Promise<THREE.Object3D<THREE.Object3DEventMap>>;
    /** Loads a prefab's asset by name and returns a {@link Prefab} for it. */
    static fetch(name: string): Promise<Prefab>;
    /** Returns a {@link Prefab} reference by name without loading its asset. */
    static get(name: string): Prefab;
    /**
     * Clones the prefab object and attaches it to the given parent (or the current scene),
     * loading its components and nested prefabs.
     */
    instantiate(parent?: THREE.Object3D): THREE.Object3D<THREE.Object3DEventMap>;
}
