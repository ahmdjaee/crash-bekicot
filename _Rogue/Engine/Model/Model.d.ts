import * as THREE from 'three';
/** Skeleton-aware clone of a model root, safe to add to the scene. Carries animations over. */
export declare function cloneModel(source: THREE.Object3D): THREE.Object3D;
/** A model asset reference you can instantiate copies from (a `props.model(true)` prop). */
export declare class Model {
    private _uuid;
    constructor(uuid: string);
    /** The model asset uuid. */
    get uuid(): string;
    /** The resolved asset file path (or an empty string). */
    get path(): string;
    /** The file name derived from the asset path (without extension). */
    get name(): string;
    /**
     * Registry mapping model names to uuids. Names are paths relative to the
     * project's `Models` folder, including the extension, e.g.
     * `"Enemies/SuperEnemy.glb"` for `Assets/Models/Enemies/SuperEnemy.glb`.
     * Populated at play/build time from the registered asset paths.
     */
    static namedModelUUIDs: Record<string, string>;
    /** Loads a model by name and returns a ready {@link Model} handle. */
    static fetch(name: string): Promise<Model | undefined>;
    /** Loads a model by name and instantiates a copy, optionally under `parent`. */
    static instantiate(name: string, parent?: THREE.Object3D): Promise<THREE.Object3D<THREE.Object3DEventMap> | undefined>;
    /** Returns a {@link Model} handle by name without loading it. */
    static get(name: string): Model;
    /** The shared model asset source. Don't add it to the scene, use {@link instantiate}. */
    get source(): THREE.Object3D | undefined;
    /** Instantiates a fresh copy and attaches it to `parent` (or the current scene). */
    instantiate(parent?: THREE.Object3D): THREE.Object3D | undefined;
}
