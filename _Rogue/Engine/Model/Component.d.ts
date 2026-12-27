import Lifecycle from './Lifecycle';
import { Object3D } from 'three';
/** Base class for all Rogue Engine components. Extend it and add lifecycle hooks,
  then register the subclass with {@link registerComponent}. */
export default class Component extends Lifecycle {
    private _name;
    private _object3d;
    private _isReady;
    private _enabled;
    _isDestroyed: boolean;
    /** Unique identifier for this component instance. */
    uuid: string;
    /** The props declared on this component, keyed by prop name.
      Filled in by the prop decorators, see {@link Prop} and {@link props}. */
    interface: ComponentInterface;
    constructor(name: string, object3d: Object3D);
    /** Finds a component of type `T` in the scene. Call it on a component class, as
      `MyComponent.get()`. Overloads take an Object3D, a name, and an ancestors flag. */
    static get<T>(this: {
        new (...args: any[]): T;
    }): T;
    static get<T>(this: {
        new (...args: any[]): T;
    }, object3d: Object3D): T;
    static get<T>(this: {
        new (...args: any[]): T;
    }, object3d: Object3D, inAncestor?: boolean): T;
    static get<T>(this: {
        new (...args: any[]): T;
    }, name: string, object3d?: Object3D): T;
    static get<T>(this: {
        new (...args: any[]): T;
    }, name: string, object3d: Object3D, inAncestor?: boolean): T;
    /** Property decorator that lazily resolves a reference to another component and caches
      it on the decorated property. `nameOrRef` picks by name, else by class. */
    static require(inAncestor?: boolean): any;
    static require(name: string, inAncestor?: boolean): any;
    /** The name by which to search a component. Keep names unique within an Object3D. */
    get name(): string;
    set name(newName: string);
    /** The Object3D this component is attached to. Set by the engine only. */
    get object3d(): Object3D;
    /** True once every asset referenced by this component's interface is loaded. */
    get isReady(): boolean;
    /** Whether this component is enabled. Disabled ones stop getting lifecycle callbacks. */
    get enabled(): boolean;
    set enabled(value: boolean);
    /** Serializes the component's name, props and prop references for scene saving. */
    toJSON(): {
        name: string;
        componentPrototypeName: string;
        interface: ComponentInterface;
        interfaceRefs: {
            [propName: string]: any;
        };
    };
    /** Restores the component's name, props and references from a serialized object. */
    fromJSON(json: any): void;
    private serializePropRef;
    private serializeInterfaceRefs;
    private loadInterfaceRefs;
    private readyNotifier;
    private loadPropRef;
    /** Called when the component is first created (or re-enabled after being disabled). */
    awake(): void;
    /** Called once before the first {@link update}. */
    start(): void;
    /** Called every frame, before {@link update}. */
    beforeUpdate(): void;
    /** Called every frame. */
    update(): void;
    /** Called every frame, after the scene has been rendered. */
    afterUpdate(): void;
    /** Called right before the component is removed from its object. */
    onBeforeRemoved(): void;
    /** Called after the component has been removed from its object. */
    onRemoved(): void;
    /** Called right before the object this component is attached to is removed. */
    onBeforeObjectRemoved(): void;
    /** Called after the object this component is attached to has been removed. */
    onObjectRemoved(): void;
    /** Called when the component (or its object) is disabled. */
    onDisabled(): void;
}
type ComponentInterfaceType = 'String' | 'Number' | 'Boolean' | 'Select' | 'Vector2' | 'Vector3' | 'Object3D' | 'Prefab' | 'Model' | 'Texture' | 'Material' | 'Component' | 'Audio' | 'Color' | 'ColorString' | 'PositionalAudio' | 'AnimationClip' | 'Button' | 'Data' | 'Code';
/** Describes the props declared on a component, keyed by prop name.
  Filled in by the prop decorators, see {@link Prop} and {@link props}. */
export type ComponentInterface = {
    [propName: string]: ComponentInterfaceType | {
        type: ComponentInterfaceType;
        isMap?: boolean;
        options?: any;
    };
};
export {};
