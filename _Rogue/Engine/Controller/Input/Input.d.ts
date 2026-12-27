import { Mouse } from './Mouse';
import { Keyboard } from './Keyboard';
import { TouchController } from './Touch';
import { GamepadController } from './GamepadController';
type GamepadAxesObj = {
    x?: number;
    y?: number;
    mult?: [x: number, y: number];
};
type GamepadAxesArray = [up?: number, down?: number, left?: number, right?: number, mult?: [xMult: number, yMult: number]];
type TouchAxesObj = {
    area: "left" | "right" | "view";
    mult?: [x: number, y: number];
    normalize?: [radiusX: number, radiusY: number];
};
type TouchAxesArray = [up?: number, down?: number, left?: number, right?: number, mult?: [xMult: number, yMult: number]];
type GamepadAxes = GamepadAxesObj | GamepadAxesArray;
type KeyboardAxes = [up?: string, down?: string, left?: string, right?: string, mult?: [xMult: number, yMult: number]];
type MouseAxes = [xMult: number, yMult: number];
type TouchAxes = TouchAxesObj | TouchAxesArray;
/** Binding configuration for an axis action, mapping input devices to an X/Y value. */
export type InputAxesBinds = {
    type: "Axes";
    Keyboard?: KeyboardAxes;
    Mouse?: MouseAxes;
    Gamepad?: GamepadAxes;
    Touch?: TouchAxes;
};
/** Binding configuration for a button action, mapping input devices to a pressed state. */
export type InputBinds = {
    type: "Button";
    Keyboard?: string;
    Mouse?: number | "WheelUp" | "WheelDown";
    Gamepad?: number;
    Touch?: number | "Tap";
};
/** A map of action names to their bindings. */
export type InputAction = {
    [name: string]: InputAxesBinds | InputBinds;
};
type GamepadMapping = {
    [key: string]: {
        name: string;
        key?: "x" | "y" | number;
    };
};
type TouchMapping = {
    [key: string]: {
        name: string;
        key?: "area" | number;
    };
};
type MouseMapping = {
    [key: string]: {
        name: string;
        key?: number | "WheelUp" | "WheelDown";
    };
};
type Mapping = {
    [key: string]: {
        name: string;
        key?: number;
    };
};
type InputMapping = {
    Gamepad: GamepadMapping;
    Mouse: MouseMapping;
    Keyboard: Mapping;
    Touch: TouchMapping;
};
type InputMap = {
    [mapName: string]: InputMapping;
};
/**
 * Static API for reading and binding player input across keyboard, mouse, touch, and gamepads.
 *
 * @example
 * ```ts
 * if (Input.getDown("Jump")) { }
 * const move = Input.getAxes("Move");
 * ```
 */
export declare abstract class Input {
    private static _mouse;
    private static _keyboard;
    private static _touch;
    private static _gamepads;
    /** The mouse input controller. */
    static get mouse(): Mouse;
    /** The keyboard input controller. */
    static get keyboard(): Keyboard;
    /** The touch input controller. */
    static get touch(): TouchController;
    /** The connected gamepad controllers. */
    static get gamepads(): GamepadController[];
    /** Maps player indices to their input sources. */
    static playerInputs: {
        MouseAndKeyboard: number;
        Gamepads: number[];
    };
    /** The current action bindings, keyed by action name. */
    static actionMap: InputAction;
    /** Per-device input key maps used internally by the binding system. */
    static inputMaps: InputMap;
    /** Returns the default action bindings (a deep clone). */
    static getDefaultActionMap(): InputAction;
    /** Replaces the action map with the given bindings and rebinds all actions. */
    static setActionMap(bindings: InputAction): void;
    private static getGamepadKey;
    private static copyGamepadConfig;
    /** Renames an action and rebuilds the map. */
    static renameAction(actionName: string, newName: string): void;
    /** Binds an axis action to devices for the given player. */
    static bindAxes(actionName: string, bind: {
        Gamepad?: GamepadAxes;
        Keyboard?: KeyboardAxes;
        Mouse?: MouseAxes;
        Touch?: TouchAxes;
    }, player?: number): void;
    private static dedupeKeyboardInput;
    private static dedupeGamepadInput;
    private static dedupeTouchInput;
    /** Binds a button action to devices for the given player. */
    static bindButton(actionName: string, bind: {
        Gamepad?: number;
        Keyboard?: string;
        Mouse?: number | "WheelUp" | "WheelDown";
        Touch?: number | "Tap";
    }, player?: number): void;
    private static getMapping;
    /** Returns a deep-cloned copy of an action's bindings. */
    static getBindings(actionName: string): any;
    /** Reads the current axis values for a named action, as `{x, y}`. */
    static getAxes(name: string, player?: number): {
        x: number;
        y: number;
    };
    /** Returns whether a button action was pressed this frame. */
    static getDown(name: string, player?: number): boolean;
    /** Returns whether a button action was released this frame. */
    static getUp(name: string, player?: number): boolean;
    /** Returns whether a button action is currently held (1 when pressed). */
    static getPressed(name: string, player?: number): number | true;
    /** Resolves which devices control the given player. */
    static getPlayerConfig(player?: number): {
        gamepadIndex: number | undefined;
        useMouseAndKeyboard: boolean;
    };
    private static getButtonConfig;
}
export {};
