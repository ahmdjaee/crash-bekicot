import { Object3D } from 'three';
import * as THREE from 'three';
/** Returns whether the project is running in development mode. */
export declare function isDev(): boolean;
/** Builds the URL to a static asset path.
  The dev static server in development, the bundled `Static` folder otherwise. */
export declare function getStaticPath(path: string): string;
export declare function loadComponentsRecursive(object: Object3D): void;
export declare function loadAudioListeners(object: Object3D): void;
/** Resolves model stub placeholders in a loaded object using the asset manager. */
export declare function rehydrateModelStubs(root: Object3D): Promise<void>;
/** Disposes an object's geometry, materials and skeletons, and detaches it.
  Useful to free GPU memory before removing objects. */
export declare function dispose(object: Object3D): void;
/** Returns whether the object itself is enabled. */
export declare function isEnabled(object: Object3D): boolean;
/** Returns whether the object and all of its ancestors are enabled. */
export declare function isActive(object: Object3D): boolean;
/** Enables or disables an object (and its components). */
export declare function setEnabled(object: Object3D, enabled: boolean): void;
/** Enables an object, awakes its components, and activates its children. */
export declare function enable(object: Object3D): void;
/** Disables an object and all of its descendants' components. */
export declare function disable(object: Object3D): void;
/** Raycasts from the current pointer position against the given objects.
  @returns The intersections sorted by distance, or an empty array. */
export declare function pick(targets: Object3D[]): THREE.Intersection<Object3D<THREE.Object3DEventMap>>[];
/** Converts screen coordinates into normalized device coordinates. */
export declare function getNormalizedDeviceCoordinates(x: number, y: number): {
    x: number;
    y: number;
};
/** Walks up the hierarchy and returns the nearest object with the given tag. */
export declare function getNearestWithTag(obj: Object3D, tag: string): Object3D | undefined;
/** Walks up the hierarchy and returns the nearest `THREE.Group`. */
export declare function getNearestGroup(obj: Object3D): THREE.Group | undefined;
/** Returns a random number between `min` (inclusive) and `max` (exclusive).
  Pass `floor = true` to round the result down. */
export declare function randomRange(min: number, max: number, floor?: boolean): number;
