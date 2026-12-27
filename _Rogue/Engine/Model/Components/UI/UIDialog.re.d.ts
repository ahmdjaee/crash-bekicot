import * as THREE from 'three';
import UIElement from './UIElement.re';
/** A modal-style dialog with a header, title, close button, and optional dragging. */
export default class UIDialog extends UIElement {
    static isInternalComponent: boolean;
    protected _capturePointer: boolean;
    protected _padding: THREE.Vector2;
    protected _minWidth: number;
    protected _blur: number;
    protected _borderRadius: number;
    protected _borderWidth: number;
    protected _borderColor: string;
    /** Show/hide the header bar. */
    get showHeader(): boolean;
    set showHeader(v: boolean);
    protected _showHeader: boolean;
    /** The dialog title text. */
    get title(): string;
    set title(v: string);
    protected _titleText: string;
    /** Show/hide the title. */
    get showTitle(): boolean;
    set showTitle(v: boolean);
    protected _showTitle: boolean;
    /** Title font size in rem. */
    get titleFontSize(): number;
    set titleFontSize(v: number);
    protected _titleFontSize: number;
    /** Title font weight. */
    get titleFontWeight(): string;
    set titleFontWeight(v: string);
    titleFontWeightOptions: {
        name: string;
        value: string;
    }[];
    protected _titleFontWeight: string;
    /** Title text color. */
    get titleColor(): string;
    set titleColor(v: string);
    protected _titleColor: string;
    /** Show/hide the close button. */
    get showCloseButton(): boolean;
    set showCloseButton(v: boolean);
    protected _showCloseButton: boolean;
    /** Close button font size in rem. */
    get closeButtonSize(): number;
    set closeButtonSize(v: number);
    protected _closeButtonSize: number;
    /** Close button color. */
    get closeButtonColor(): string;
    set closeButtonColor(v: string);
    protected _closeButtonColor: string;
    /** Allow dragging via the header. */
    get draggable(): boolean;
    set draggable(v: boolean);
    protected _draggable: boolean;
    /** Horizontal position (percent). */
    get positionX(): number;
    set positionX(v: number);
    protected _positionX: number;
    /** Vertical position (percent). */
    get positionY(): number;
    set positionY(v: number);
    protected _positionY: number;
    /** CSS z-index. */
    get zIndex(): number;
    set zIndex(v: number);
    protected _zIndex: number;
    private _header;
    private _titleEl;
    private _closeBtn;
    private _content;
    private _observer;
    private _drag;
    /** Hide the dialog (same as setting visible = false). */
    close(): void;
    /** Show the dialog (same as setting visible = true). */
    open(): void;
    awake(): void;
    private _buildDom;
    onBeforeRemoved(): void;
    onDisabled(): void;
    private _onHeaderPointerDown;
    private _onHeaderPointerMove;
    private _onHeaderPointerUp;
    private _stopDrag;
    private _applyPosition;
    private _applyHeader;
    private _fixContentOrder;
    /** Dialog manages its own child DOM placement. */
    protected attachChildren(): void;
    protected _getDisplayValue(): string;
    protected _placementTransform: string;
    protected _getPlacementTransform(): string;
}
