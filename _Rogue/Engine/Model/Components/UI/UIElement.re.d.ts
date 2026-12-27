import * as RE from '../../../../rogue-engine';
import * as THREE from 'three';
/**
 * Base class for all UI widgets. Renders an HTML element into the runtime UI
 * and exposes common layout, appearance, and cursor properties.
 */
export default class UIElement extends RE.Component {
    static isInternalComponent: boolean;
    /** The root DOM element of the UI widget. */
    element: HTMLElement;
    /** Width sizing mode (auto, fit-content, percentages, or aspect ratios). */
    get widthMode(): string;
    set widthMode(value: string);
    widthModeOptions: {
        name: string;
        value: string;
    }[];
    protected _widthMode: string;
    /** Height sizing mode (auto, fit-content, percentages, or aspect ratios). */
    get heightMode(): string;
    set heightMode(value: string);
    heightModeOptions: {
        name: string;
        value: string;
    }[];
    protected _heightMode: string;
    /** Minimum width in rem. */
    get minWidth(): number;
    set minWidth(value: number);
    protected _minWidth: number;
    /** Size scale multiplier. */
    get scale(): number;
    set scale(value: number);
    protected _scale: number;
    /** Padding in rem (x = horizontal, y = vertical). */
    get padding(): THREE.Vector2;
    set padding(value: THREE.Vector2);
    protected _padding: THREE.Vector2;
    protected _paddingProxy: any;
    /** Margin in rem (x = horizontal, y = vertical). */
    get margin(): THREE.Vector2;
    set margin(value: THREE.Vector2);
    protected _margin: THREE.Vector2;
    protected _marginProxy: any;
    /** Rotation in degrees. */
    get rotation(): number;
    set rotation(value: number);
    protected _rotation: number;
    /** Transform-origin pivot point. */
    get pivot(): string;
    set pivot(value: string);
    pivotOptions: {
        name: string;
        value: string;
    }[];
    protected _pivot: string;
    protected _getPlacementTransform(): string;
    protected _applyRotation(): void;
    protected _makePaddingProxy(): any;
    protected _makeMarginProxy(): any;
    /** Background color. */
    get backgroundColor(): string;
    set backgroundColor(value: string);
    protected _backgroundColor: string;
    /** Backdrop blur amount in pixels. */
    get blur(): number;
    set blur(value: number);
    protected _blur: number;
    /** Background image texture. */
    get backgroundImage(): any;
    set backgroundImage(value: any);
    protected _backgroundImage: any;
    protected _applyBackgroundImage(): void;
    protected _applyBlur(): void;
    /** Border width in pixels. */
    get borderWidth(): number;
    set borderWidth(value: number);
    protected _borderWidth: number;
    /** Border color. */
    get borderColor(): string;
    set borderColor(value: string);
    protected _borderColor: string;
    /** Border radius in pixels. */
    get borderRadius(): number;
    set borderRadius(value: number);
    protected _borderRadius: number;
    /** Element opacity (0–1). */
    get opacity(): number;
    set opacity(value: number);
    protected _opacity: number;
    /** Font family choice. */
    get fontFamily(): string;
    set fontFamily(value: string);
    fontFamilyOptions: {
        name: string;
        value: string;
    }[];
    protected _fontFamily: string;
    /** Custom CSS font family string. */
    get customFont(): string;
    set customFont(value: string);
    protected _customFont: string;
    /** Show or hide the element. */
    get visible(): boolean;
    set visible(v: boolean);
    protected _visible: boolean;
    /** Subclasses that need a non-default display (e.g. flex) override this. */
    protected _getDisplayValue(): string;
    protected _applyScaledSize(): void;
    protected _applyMinWidth(): void;
    /** CSS classes applied to the element. */
    get classes(): string[];
    set classes(value: string[]);
    protected _classes: string[];
    /** Cursor shown for this element. */
    get cursor(): string;
    set cursor(value: string);
    cursorOptions: {
        name: string;
        value: string;
    }[];
    protected _cursor: string;
    /** Vertical offset for the div cursor (gamepad/keyboard nav).
     *  1 = top, 0 = center, -1 = bottom. */
    get cursorOffset(): number;
    set cursorOffset(v: number);
    protected _cursorOffset: number;
    private _buildCursorOptions;
    protected _applyCursor(): void;
    pointerUp: boolean;
    /** Stop pointer event propagation from this element. */
    get capturePointer(): boolean;
    set capturePointer(v: boolean);
    protected _capturePointer: boolean;
    protected _pointerBlock: ((e: Event) => void) | null;
    /** Include the element in keyboard/gamepad navigation. */
    get navigable(): boolean;
    set navigable(v: boolean);
    /** Subclasses that are interactive by default set this to true. */
    protected _navigable: boolean;
    private _applyCapturePointer;
    awake(): void;
    private _wiredVisibility;
    private _wireObjectVisibility;
    protected attachChildren(): void;
    /** Re-attach to DOM without resetting styles, used by editor for reordering */
    refreshDOM(): void;
    private attachToDOM;
    private findCSS2DAncestor;
    private attachToCSS2D;
    afterUpdate(): void;
    onDisabled(): void;
    protected _applyPaddingMargin(): void;
    /** Appends the element to the runtime or editor UI container. */
    addToContainer(): void;
    /** Inserts the element after the parent UI element's DOM node. */
    addToParent(): void;
    start(): void;
    private static _navInitialized;
    private static _navFrame;
    static _navFocused: HTMLElement | null;
    static _navActive: HTMLElement | null;
    static _navFocusColor: string;
    static _navFocusStyle: string;
    static _navFocusWidth: number;
    static _navActiveColor: string;
    static _navActiveStyle: string;
    static _navActiveWidth: number;
    static _navRepeatDelay: number;
    static _navRepeatRate: number;
    private static _navDir;
    private static _navTimer;
    private static _navPhase;
    private static _navBooted;
    private static _navStylesInjected;
    static _navUsingMouse: boolean;
    static _navInputEnabled: boolean;
    private static _navBoot;
    private static _initNav;
    private static _navOnMouseMove;
    private static _navOnContainerClick;
    private static _navOnNavInput;
    /** Re-applies navigation styles after config changes. */
    static refreshNavConfig(): void;
    private static _navInjectStyles;
    private static _navUpdateStyles;
    private static _navReadDir;
    private static _gpPrev;
    private static _navTick;
    private static _navCycleSelector;
    private static _navCycleTab;
    private static _navGetCandidates;
    private static _navBestCandidate;
    private static _navSetFocus;
    private static _navSubmit;
    private static _navCancel;
    private static _navBumper;
    private static _navDeactivate;
    private static _navDirToActive;
    private static _navClearFocus;
    private static _navNavigate;
}
