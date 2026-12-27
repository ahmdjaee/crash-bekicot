import { Component } from "../../rogue-engine";
/**
 * The set of prop types that can be declared with {@link Prop}, {@link PropList},
 * or the {@link props} fluent API.
 */
export type propType = 'String' | 'Number' | 'Boolean' | 'Select' | 'Vector2' | 'Vector3' | 'Object3D' | 'Prefab' | 'Model' | 'Texture' | 'Material' | 'Audio' | 'PositionalAudio' | 'Color' | 'AnimationClip' | 'Button' | 'Component';
/**
 * Property decorator that declares a single prop of the given type,
 * exposing it in the inspector.
 *
 * @example
 * ```ts
 * @Prop("Number") health = 100;
 * ```
 */
export declare function Prop(type: propType): (target: Object, propertyKey: string) => void;
/**
 * Property decorator that declares a list prop of the given type.
 * The decorated property holds an array of values editable in the inspector.
 *
 * @example
 * ```ts
 * @PropList("Object3D") targets: Object3D[] = [];
 * ```
 */
export declare function PropList(type: propType): (target: Object, propertyKey: string) => void;
declare function decoratorFunc(target: Object, propertyKey: string): void;
declare class Decorators {
    /** Declares a number prop, optionally constrained by min/max and a step. */
    num(min?: number, max?: number, step?: number): typeof decoratorFunc;
    /** Declares a boolean prop shown as a checkbox. */
    checkbox(): typeof decoratorFunc;
    /** Declares a string prop, optionally rendered as a text area. */
    text(isTextArea?: boolean): typeof decoratorFunc;
    /** Declares a code prop with syntax highlighting for the given language. */
    code(lang: 'json' | 'html' | 'glsl'): typeof decoratorFunc;
    /** Declares a select prop whose options are provided by a `selectedOptions` getter. */
    select(): typeof decoratorFunc;
    /** Declares a two-dimensional vector prop. */
    vector2(): typeof decoratorFunc;
    /** Declares a three-dimensional vector prop. */
    vector3(): typeof decoratorFunc;
    /** Declares a prop that references a prefab asset. */
    prefab(): typeof decoratorFunc;
    /**
     * Declares a prop that references a 3D model file (glb/gltf/fbx/drc).
     * Pass true to get a `Model` spawn handle.
     */
    model(spawnable?: boolean): typeof decoratorFunc;
    /** Declares a prop that references a material asset. */
    material(): typeof decoratorFunc;
    /** Declares a prop that references a texture asset. */
    texture(): typeof decoratorFunc;
    /** Declares a prop that references another Object3D in the scene. */
    object3d(): typeof decoratorFunc;
    /** Declares a prop that references another component (by class or name). */
    component<T extends Component>(componentClass: (new (...args: any[]) => T) | string, name?: string): typeof decoratorFunc;
    /** Declares an audio prop, optionally positional. */
    audio(isPositional?: boolean): typeof decoratorFunc;
    /** Declares a color prop. Pass `true` to store the value as a hex string. */
    color(asString?: boolean): typeof decoratorFunc;
    /** Declares a prop that references an animation clip. */
    animation(): typeof decoratorFunc;
    /** Declares a button prop that triggers the decorated method from the inspector. */
    button(): typeof decoratorFunc;
}
declare class ListProp extends Decorators {
}
declare class MapProp extends Decorators {
}
declare class Props extends Decorators {
    protected _list: ListProp;
    protected _map: MapProp;
    /** Switches to list mode; the following prop is declared as a list. */
    get list(): ListProp;
    /** Switches to map mode; the following prop is declared as a map. */
    get map(): MapProp;
    /** Defines a named group in the inspector for the props that follow it. */
    group(name: string, foldable?: boolean): (target: Object, key: any) => void;
    /** Declares an arbitrary data prop. */
    data(): typeof decoratorFunc;
}
/**
 * Fluent decorator factory for declaring component props.
 *
 * @example
 * ```ts
 * class Player extends Component {
 *   @props.num(0, 100) health = 100;
 *   @props.text() nickname = "";
 * }
 * ```
 */
export declare const props: Props;
export {};
