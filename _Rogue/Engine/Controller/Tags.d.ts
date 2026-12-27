import type * as THREE from 'three';
/**
 * Utility for tagging objects and finding them by tag.
 * Tags can be used to query and organize objects in the scene.
 */
export declare class Tags {
    private static tagsMap;
    private static objectTagsMap;
    /** Returns all registered tag names. */
    static getTags(): string[];
    /** Returns all objects that have the given tag. */
    static getObjects(tag: string): THREE.Object3D<THREE.Object3DEventMap>[];
    /** Returns objects that have all of the given tags. */
    static getWithAll(...tags: string[]): THREE.Object3D<THREE.Object3DEventMap>[];
    /** Returns objects that have any of the given tags. */
    static getWithAny(...tags: string[]): THREE.Object3D<THREE.Object3DEventMap>[];
    /** Returns whether the object has any of the given tags. */
    static hasAny(object: THREE.Object3D, ...tags: string[]): boolean;
    /** Returns whether the object has all of the given tags. */
    static hasAll(object: THREE.Object3D, ...tags: string[]): boolean;
    /** Returns whether the object has none of the given tags. */
    static hasNone(object: THREE.Object3D, ...tags: string[]): boolean;
    /** Returns whether the object is missing at least one of the given tags. */
    static isMissingAll(object: THREE.Object3D, ...tags: string[]): boolean;
    /** Returns the tags currently on an object. */
    static get(object: THREE.Object3D): string[];
    /** Adds tags to an object, creating the tags if they don't exist yet. */
    static set(object: THREE.Object3D, ...tags: string[]): void;
    /** Removes tags from an object. */
    static remove(object: THREE.Object3D, ...tags: string[]): void;
    /** Registers new tag names. */
    static create(...tags: string[]): void;
    /** Deletes tags and removes them from all objects. */
    static delete(...tags: string[]): void;
    /** Removes an object from all tag mappings. */
    static removeObjectMapping(object: THREE.Object3D): void;
    /** Empties all tag-to-object lists (keeps tag names). */
    static clearMaps(): void;
    /** Removes all tags and mappings. */
    static clear(): void;
}
