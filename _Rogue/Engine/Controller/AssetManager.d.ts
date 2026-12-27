import { Object3D, Material, Texture, AnimationClip } from 'three';
import { AudioAsset } from '../Model/AudioAsset';
import type SceneController from '../Model/SceneController';
type AssetConfig = {
    preload?: boolean;
    keepLoaded?: boolean;
    override?: boolean;
};
/** Manages the loading, registration and lookup of project assets.
  Accessed through the {@link AssetManager} singleton. */
declare class AssetManagerClass {
    private _assets;
    private _assetConfigs;
    private _assetPaths;
    private _loadingAssets;
    private _objectLoader;
    /** The active scene controller (used to init textures and access the renderer). */
    sceneController: SceneController;
    /** Map of all registered assets, keyed by uuid. */
    get assets(): {
        [uuid: string]: Object3D<import("three").Object3DEventMap> | Material<import("three").MaterialEventMap> | Texture<unknown, import("three").TextureEventMap> | AnimationClip | AudioAsset;
    };
    /** Map of asset configs (preload/keepLoaded/override), keyed by uuid. */
    get assetConfigs(): {
        [uuid: string]: AssetConfig;
    };
    /** Map of asset file paths, keyed by uuid. */
    get assetPaths(): {
        [uuid: string]: string;
    };
    /** Number of assets currently loading. */
    get totalLoadingAssets(): number;
    /** Subscribes to asset-registration events. Returns a `{stop}` handle. */
    onRegisterAsset(callback: (asset: Object3D | AudioAsset | Material | Texture | AnimationClip) => void): {
        stop: () => void;
    };
    /** Subscribes to asset-removal events. Returns a `{stop}` handle. */
    onRemoveAsset(callback: (asset: Object3D | AudioAsset | Material | Texture | AnimationClip) => void): {
        stop: () => void;
    };
    /** Subscribes to assets-cleared events. Returns a `{stop}` handle. */
    onClearAssets(callback: () => void): {
        stop: () => void;
    };
    /** Subscribes to asset-config-set events. Returns a `{stop}` handle. */
    onSetAssetConfig(callback: (uuid: string, config: AssetConfig) => void): {
        stop: () => void;
    };
    /** Subscribes to asset-config-removal events. Returns a `{stop}` handle. */
    onRemoveAssetConfig(callback: (uuid: string, config: AssetConfig) => void): {
        stop: () => void;
    };
    /** Subscribes to asset-configs-loaded events. Returns a `{stop}` handle. */
    onLoadAssetConfigs(callback: (uuid: string, config: AssetConfig) => void): {
        stop: () => void;
    };
    /** Subscribes to asset-path-set events. Returns a `{stop}` handle. */
    onSetAssetPath(callback: (uuid: string, assetPath: string) => void): {
        stop: () => void;
    };
    /** Subscribes to bulk asset-paths-set events. Returns a `{stop}` handle. */
    onSetAssetPaths(callback: (paths: {
        [uuid: string]: string;
    }) => void): {
        stop: () => void;
    };
    /** Subscribes to asset-path-removal events. Returns a `{stop}` handle. */
    onRemoveAssetPath(callback: (uuid: string, assetPath: string) => void): {
        stop: () => void;
    };
    /** Stores a config for an asset; deletes it if all flags are false. */
    setAssetConfig(uuid: string, config: {
        preload?: boolean;
        keepLoaded?: boolean;
        override?: boolean;
    }): void;
    /** Returns the config for the given asset uuid. */
    getAssetConfig(uuid: string): AssetConfig;
    /** Removes the config for the given asset uuid. */
    removeAssetConfig(uuid: string): void;
    /** Stores the file path for the given asset uuid. */
    setAssetPath(uuid: string, assetPath: string): void;
    /** Removes the file path for the given asset uuid. */
    removeAssetPath(uuid: string): void;
    /** Replaces the entire asset-paths map. */
    setAssetPaths(paths: {
        [uuid: string]: string;
    }): void;
    /** Returns the resolved file path for the given asset uuid. */
    getAssetPath(uuid: string): string | undefined;
    /** Registers an asset in the registry and emits the register event. */
    registerAsset(asset: Object3D | AudioAsset | Material | Texture | AnimationClip): void;
    /** Whether an asset uuid names a model: the type a scene holds copies of. */
    isModelAsset(uuid: string): boolean;
    /** Whether an asset uuid names a prefab.
      Prefab instances are not rebuilt on their own, so a refresh waits to be asked. */
    isPrefabAsset(uuid: string): boolean;
    /** Loads and registers the asset for the given uuid, dispatching by file extension. */
    loadAsset(uuid: string): Promise<Object3D<import("three").Object3DEventMap> | Material<import("three").MaterialEventMap> | Texture<unknown, import("three").TextureEventMap> | AnimationClip | AudioAsset | undefined>;
    /** Reads a small JSON asset, trying again when the request fails.
      A failure leaves the array missing for the session, so a retry is worth it. */
    private fetchJSON;
    private getExtension;
    private removeMetalness;
    /** Returns the registered asset for the given uuid. */
    getAsset(uuid: string): Object3D<import("three").Object3DEventMap> | Material<import("three").MaterialEventMap> | Texture<unknown, import("three").TextureEventMap> | AnimationClip | AudioAsset;
    /** Loads a serialized prefab/object from its file path. */
    loadObject(assetPath: string): Promise<Object3D>;
    private loadObjectFunction;
    private loadNestedPrefabs;
    private loadAudio;
    private loadAudioFunction;
    private loadAnimation;
    private loadAnimationFunction;
    /** Loads a material and its referenced textures from its file path. */
    loadMaterial(assetPath: string): Promise<Material>;
    private loadMaterialFunction;
    private loadTextureArray;
    private loadTextureArrayFunction;
    private loadTexture;
    private loadTextureFunction;
    private loadModel;
    private loadModelFunction;
    private textureLoader;
    /** The compressed-texture loader every `.ktx2` file is read by, and its renderer. */
    private ktx2;
    /** The compressed-texture loader, one per renderer: decoding is the renderer's answer.
      Loads that begin together share the one being built. */
    private getKTX2Loader;
    /** The renderer compressed textures are read with, built on demand at play time.
      The renderer is what says which formats can be decoded. */
    private compressedTextureRenderer;
    private createKTX2Loader;
    private loadCompressedTexture;
    /** Reads a texture's pixels. The browser handles the picture formats, and three's own
      decoders handle a tga, a tif and a ktx2. */
    private decodeTexture;
    private loadTextureFile;
    private addLoadingAsset;
    private removeLoadingAsset;
    /** Removes an asset from the registry and emits the remove event. */
    removeAsset(uuid: string): void;
    /** Subscribes to asset-invalidation events. Returns a `{stop}` handle. */
    onInvalidateAsset(callback: (uuid: string, asset: Material | Object3D | AudioAsset | Texture | AnimationClip) => void): {
        stop: () => void;
    };
    /** Forgets the loaded copy of an asset, so the next load reads the file again.
      @returns whether there was anything cached to forget. */
    invalidateAsset(uuid: string): boolean;
    /** The same, addressed by file path, which is what a file-manager operation has.
      A path with no registered asset has nothing to forget, and that is not an error. */
    invalidateAssetAtPath(filePath: string): boolean;
    /** Whether a loaded asset was assembled from another one, so it cannot outlive it. */
    private assembledFrom;
    /** Clears all registered assets and emits the clear event. */
    clear(): void;
    /** Returns whether no component, mesh, or material in the scene references the asset. */
    assetIsOrphan(uuid: string): boolean;
    /** Replaces asset configs, unloading assets that are not kept or preloaded. */
    loadAssetConfigs(configs?: {
        [uuid: string]: AssetConfig;
    }): void;
    /** Loads all assets set to preload, if not loaded already. */
    preloadAssets(): Promise<void>;
}
/** Singleton {@link AssetManagerClass} for loading and managing project assets. */
export declare let AssetManager: AssetManagerClass;
export {};
