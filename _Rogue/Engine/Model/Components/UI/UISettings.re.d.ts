import * as RE from '../../../../rogue-engine';
import * as THREE from 'three';
/** Global settings for UI navigation focus, gamepad behavior, and cursors. */
export default class UISettings extends RE.Component {
    static isInternalComponent: boolean;
    /** Keyboard/gamepad focus color. */
    get focusColor(): string;
    set focusColor(v: string);
    protected _focusColor: string;
    /** Focus visual style (outline/glow/underline/background). */
    get focusStyle(): string;
    set focusStyle(v: string);
    focusStyleOptions: {
        name: string;
        value: string;
    }[];
    protected _focusStyle: string;
    /** Focus outline width in px. */
    get focusWidth(): number;
    set focusWidth(v: number);
    protected _focusWidth: number;
    /** Active-state color. */
    get activeColor(): string;
    set activeColor(v: string);
    protected _activeColor: string;
    /** Active-state visual style. */
    get activeStyle(): string;
    set activeStyle(v: string);
    activeStyleOptions: {
        name: string;
        value: string;
    }[];
    protected _activeStyle: string;
    /** Active-state outline width in px. */
    get activeWidth(): number;
    set activeWidth(v: number);
    protected _activeWidth: number;
    /** Nav key repeat delay in ms. */
    get navRepeatDelay(): number;
    set navRepeatDelay(v: number);
    protected _navRepeatDelay: number;
    /** Nav key repeat rate in ms. */
    get navRepeatRate(): number;
    set navRepeatRate(v: number);
    protected _navRepeatRate: number;
    /** Whether gamepad bumpers cycle selector options. */
    get bumperCyclesSelectors(): boolean;
    set bumperCyclesSelectors(v: boolean);
    protected _bumperCyclesSelectors: boolean;
    /** Named custom cursor textures. */
    get cursors(): Record<string, any>;
    set cursors(v: Record<string, any>);
    protected _cursors: Record<string, any>;
    /** Default cursor name. */
    get defaultCursor(): string;
    set defaultCursor(v: string);
    defaultCursorOptions: {
        name: string;
        value: string;
    }[];
    protected _defaultCursor: string;
    /** Per-cursor hotspot offsets. */
    get cursorHotspots(): Record<string, THREE.Vector2>;
    set cursorHotspots(v: Record<string, THREE.Vector2>);
    protected _cursorHotspots: Record<string, THREE.Vector2>;
    static _cursorsMap: Record<string, any>;
    static _cursorHotspotsMap: Record<string, THREE.Vector2>;
    static _currentCursor: string;
    static _defaultCursorName: string;
    static _cursorDiv: HTMLElement | null;
    static _cursorStyleEl: HTMLStyleElement | null;
    static _cursorNatW: number;
    static _cursorNatH: number;
    static _cursorUsingMouse: boolean;
    private static _cursorBooted;
    awake(): void;
    onBeforeRemoved(): void;
    /** Switch to a named cursor. Matches a key in the cursors map → custom image;
     *  otherwise applies the name as a CSS cursor keyword (e.g. "pointer"). */
    static setCursor(name: string): void;
    /** Returns the current cursor name. */
    static getCursor(): string;
    /** Returns the names of registered cursors. */
    static getCursorKeys(): string[];
    /** Returns the CSS cursor value for a named cursor, with hotspot resolved.
     *  Uses the entry from cursorHotspots map if present, else defaults to image center. */
    static getCursorCSS(name: string): string | null;
    static _bootCursor(): void;
    private static _teardownCursor;
    private static _loadCursorImage;
    /** Positions the custom cursor div so its hotspot lands on the element.
      `cursorOffset`: 1 = top, 0 = center, -1 = bottom. */
    static _positionCursor(el: HTMLElement, cursorOffset?: number): void;
    private static _savedCursors;
    static _onNavInput(): void;
    static _onMouseDetected(): void;
    static _showRealCursor(): void;
    static _hideCursor(): void;
    private static _applyCursor;
}
