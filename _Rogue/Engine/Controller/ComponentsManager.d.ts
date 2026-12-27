import { Object3D, Scene } from 'three';
import Component from '../Model/Component';
/** Runtime components keyed by the uuid of the Object3D they are attached to. */
export declare let components: {
    [objectId: string]: Component[];
};
/** Editor-only components keyed by the uuid of the Object3D they are attached to. */
export declare let editorComponents: {
    [objectId: string]: Component[];
};
/**
 * Returns every registered component class, user AND internal (e.g. Weapon),
 * keyed by class name. User classes override same-named internal ones, matching
 * the editor after `clearComponents()`. The result is a cached merged view: it
 * is safe to read/iterate, but never write to it to register a component: use
 * {@link registerComponent}.
 */
export declare function getComponentPrototypes(): {
    [className: string]: typeof Component;
};
/**
 * Returns the registered component class for `className`, including internal
 * components (equivalent to `getComponentPrototypes()[className]`).
 */
export declare function getComponentPrototype(className: string): typeof Component;
/** Clears registered component prototypes, restoring the built-in ones. */
export declare function clearComponents(): void;
/**
 * Registers a component class so it can be attached to objects and serialized.
 * Decorate your component class with `@registerComponent` to register it.
 */
export declare function registerComponent<T extends Component>(ComponentClass: new (...args: any[]) => T): void;
/** Builds runtime component instances from serialized component data for the given scene. */
export declare const initComponents: (scene: Scene, componentsToLoad?: Object) => void;
/** Rebuilds editor component instances from serialized editor component data. */
export declare const initEditorComponents: () => void;
/** Iterates over all runtime components, calling `fn` for each one. */
export declare function traverseComponents(fn: (component: Component, objectUUID: string, index: number) => void): void;
/** Instantiates serialized components onto an object and fires the component-loaded event for each. */
export declare const loadComponents: (object: Object3D, objectComponents: Component[]) => void;
/** Sets the serialized component map used by {@link initComponents}. */
export declare const setSerializedComponents: (componentsJSON: any) => void;
/** Serializes all runtime components and returns the resulting map. */
export declare const serializeComponents: () => {};
/**
 * Adds a component to its object's component list.
 * If the runtime is running, the component's {@link Component.awake} is called immediately.
 */
export declare const addComponent: (component: Component) => void;
/** Copies all components from one object to another via serialization. */
export declare function copyObjectComponents(object: Object3D, target: Object3D): void;
/** Removes a component from its object and fires the component-removed event. */
export declare const removeComponent: (component: Component) => boolean | undefined;
/** Removes all components on an object, optionally including those on its descendants. */
export declare const removeComponents: (object3d: Object3D, recursive?: boolean) => void;
/**
 * Finds a component by name.
 * Optionally scopes the search to an object (and its ancestors when `inAncestor` is true).
 */
export declare function getComponentByName(name: string, object3d?: Object3D, inAncestor?: boolean): any;
/**
 * Finds a component of the given class.
 * Optionally scopes the search to an object (and its ancestors when `inAncestor` is true).
 */
export declare const getComponent: <T extends Component>(ComponentClass: new (...args: any[]) => T, object3d?: Object3D, inAncestor?: boolean) => T;
/** Finds all components of the given class across the scene. */
export declare const getComponents: <T extends Component>(ComponentClass: new (...args: any[]) => T) => T[];
/** Returns the components attached to an object. */
export declare const getObjectComponents: (object3d: Object3D) => Component[];
