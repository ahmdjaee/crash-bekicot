import { Object3D } from 'three';
import * as THREE from 'three';
import { assignModelImportIds } from './ModelImportIds';
import type { TileRefs } from '../Texture/TileSelection';
type ModelStub = {
    assetUUID?: string;
    rootImportId?: string;
    importIds?: string[];
    /** True when the scene wants rigid ghost hit proxies built for this model. */
    hitMesh?: boolean;
    materialOverrides?: {
        [importId: string]: string | string[];
    };
    /** Per-part texture-array tile per material slot, e.g. `{ map: 2, normalMap: 1 }`. */
    tileOverrides?: {
        [importId: string]: TileRefs;
    };
    componentOverrides?: {
        [importId: string]: any[];
    };
    shadowOverrides?: {
        [importId: string]: {
            castShadow: boolean;
            receiveShadow: boolean;
        };
    };
    /** What the scene hid or showed, by import id. */
    visibleOverrides?: {
        [importId: string]: boolean;
    };
    transformOverrides?: {
        [importId: string]: {
            position: number[];
            quaternion: number[];
            scale: number[];
        };
    };
    nameOverrides?: {
        [importId: string]: string;
    };
    uuidOverrides?: {
        [importId: string]: string;
    };
    /** The Group or Object3D status a part was given in the scene, by import id. */
    typeOverrides?: {
        [importId: string]: string;
    };
};
type RehydrateDeps = {
    loadAsset: (uuid: string) => Promise<any>;
    getAsset: (uuid: string) => any;
    logWarning: (message: string) => void;
};
/** Records the transform each node has in the asset it was just built from.
  A node with no record reads as unmoved, so its file transform is kept. */
export declare function stampAssetTransforms(root: Object3D): void;
/** Whether a node has been moved since the model was built.
  False for a node with no stamp, which reads as unmoved. */
export declare function movedFromAsset(object: any): boolean;
/** The geometry a stub placeholder carries until its model arrives.
  A tenth of a millimetre triangle, so a collider can read it without throwing. */
export declare function modelStubGeometry(): THREE.BufferGeometry<THREE.NormalBufferAttributes, THREE.BufferGeometryEventMap>;
export declare function rehydrateModelStubs(root: Object3D, deps: RehydrateDeps): Promise<void>;
/** The stub data a live model node implies: what a scene file would carry for it.
  Read-only, as it runs on the node that is on screen. */
export declare function stubFromModel(root: Object3D): ModelStub | undefined;
/** Rebuilds every instance of one model from the file as it is now.
  Keeps every override and rebuilds in place, as a reload would. */
export declare function refreshModelInstances(root: Object3D, assetUUID: string, deps: RehydrateDeps): Promise<number>;
/** The model-asset surface: how a model file lines up with what a scene holds of it.
  A scene keeps a copy of the model, and a stub remembers which file it came from. */
export declare const ModelAsset: {
    /** Names every node in a loaded model after where it sits in the file, as
      `model:<uuid>/<Name>:<index>`. Every stub and override is keyed on that name. */
    assignImportIds: typeof assignModelImportIds;
    /** Whether a scene has moved a node since the model was built.
      False for a node with no record, which reads as unmoved. */
    moved: typeof movedFromAsset;
    /** The geometry a placeholder carries until its model arrives.
      A mesh with no geometry answers every read with a crash or a lie. */
    stubGeometry: typeof modelStubGeometry;
    /** Rebuilds every instance of one model from the file as it is now, keeping overrides.
      In place, as a reload would: same uuid, same children, same place in the tree. */
    refreshInstances: (root: Object3D, assetUUID: string) => Promise<number>;
};
export {};
