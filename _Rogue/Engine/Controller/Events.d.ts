import type { Object3D } from 'three';
import type Component from '../Model/Component';
import type SceneController from '../Model/SceneController';
/** Subscribes to the object-added event, fired when an object gains a parent.
  @returns A handle with a `stop()` method to unsubscribe. */
export declare function onObjectAdded(callback: (object: Object3D, target: Object3D) => void): {
    stop: () => void;
};
/** Subscribes to the object-removed event, fired when an object loses its parent.
  @returns A handle with a `stop()` method to unsubscribe. */
export declare function onObjectRemoved(callback: (object: Object3D, target: Object3D) => void): {
    stop: () => void;
};
export declare function objectAdded(object: Object3D, target: Object3D): void;
export declare function objectRemoved(object: Object3D, target: Object3D): void;
/** Subscribes to the component-added event, fired when a component is added.
  @returns A handle with a `stop()` method to unsubscribe. */
export declare function onComponentAdded(callback: (component: Component, target: Object3D) => void): {
    stop: () => void;
};
/** Subscribes to the component-loaded event, fired when a component is loaded.
  @returns A handle with a `stop()` method to unsubscribe. */
export declare function onComponentLoaded(callback: (component: Component, target: Object3D) => void): {
    stop: () => void;
};
/** Subscribes to the component-removed event, fired when a component is removed.
  @returns A handle with a `stop()` method to unsubscribe. */
export declare function onComponentRemoved(callback: (component: Component, target: Object3D) => void): {
    stop: () => void;
};
export declare function componentAdded(component: Component, target: Object3D): void;
export declare function componentLoaded(component: Component, target: Object3D): void;
export declare function componentRemoved(component: Component, target: Object3D): void;
/** Subscribes to the before-update event, once per frame before component updates.
  @returns A handle with a `stop()` method to unsubscribe. */
export declare function onBeforeUpdate(callback: (sceneController: SceneController) => void): {
    stop: () => void;
};
/** Subscribes to scene-loading progress: models built so far, out of a scene's total.
  @returns A handle with a `stop()` method to unsubscribe. */
export declare function onSceneLoadProgress(callback: (loaded: number, total: number) => void): {
    stop: () => void;
};
/** Emits how many of a scene's models are built. */
export declare function sceneLoadProgress(loaded: number, total: number): void;
/** Subscribes to the update event, once per frame after component updates.
  @returns A handle with a `stop()` method to unsubscribe. */
export declare function onUpdate(callback: (sceneController: SceneController) => void): {
    stop: () => void;
};
/** Subscribes to the after-update event, once per frame after the scene is rendered.
  @returns A handle with a `stop()` method to unsubscribe. */
export declare function onAfterUpdate(callback: (sceneController: SceneController) => void): {
    stop: () => void;
};
/** Runs a callback once, on the next frame. */
export declare function onNextFrame(callback: (sceneController: SceneController) => void): void;
export declare function runBeforeUpdate(sceneController: SceneController): void;
export declare function runUpdate(sceneController: SceneController): void;
export declare function runAfterUpdate(sceneController: SceneController): void;
export declare function runNextFrame(sceneController: SceneController): void;
