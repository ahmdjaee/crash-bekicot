import { Object3D } from 'three';
/** Marks a model's nodes with the import ids that refer to them.
  `fileSceneRoot` says `object` is the loader's scene rather than a node. */
export declare function assignModelImportIds(object: Object3D, assetUUID: string, assetPath: string, fileSceneRoot?: boolean): void;
/** How far an id sits below the asset's own id: `model:<uuid>` is 0, a root node is 1.
  Zero is the file itself, so the two are what says file rather than part. */
export declare function importIdDepth(importId: string): number;
/** Finds the node an import id refers to.
  Falls back to the id with the file's level dropped, the shape ids had before. */
export declare function findNodeByImportId(root: Object3D | undefined, importId: string): Object3D | undefined;
