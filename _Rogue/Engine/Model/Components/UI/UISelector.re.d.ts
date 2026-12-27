import * as THREE from 'three';
import UIElement from './UIElement.re';
/** A selector with prev/next arrows to cycle between options. */
export default class UISelector extends UIElement {
    static isInternalComponent: boolean;
    protected _capturePointer: boolean;
    protected _navigable: boolean;
    protected _widthMode: string;
    protected _cursor: string;
    protected _padding: THREE.Vector2;
    /** Index of the selected option. */
    get selected(): number;
    set selected(value: number);
    /** Option names for the inspector select. */
    get selectedOptions(): string[];
    protected _selected: number;
    /** List of selectable options. */
    get options(): string[];
    set options(value: string[]);
    protected _options: string[];
    /** Wrap around at the ends. */
    get cycle(): boolean;
    set cycle(value: boolean);
    protected _cycle: boolean;
    /** Animate label transitions. */
    get animate(): boolean;
    set animate(value: boolean);
    protected _animate: boolean;
    /** Label animation duration. */
    get animSpeed(): number;
    set animSpeed(value: number);
    protected _animSpeed: number;
    /** Label font size in rem. */
    get fontSize(): number;
    set fontSize(value: number);
    protected _fontSize: number;
    /** Label font weight. */
    get fontWeight(): string;
    set fontWeight(value: string);
    fontWeightOptions: {
        name: string;
        value: string;
    }[];
    protected _fontWeight: string;
    /** Label/arrow color. */
    get fontColor(): string;
    set fontColor(value: string);
    protected _fontColor: string;
    /** Arrow size in em. */
    get arrowSize(): number;
    set arrowSize(value: number);
    protected _arrowSize: number;
    /** Arrow color. */
    get arrowColor(): string;
    set arrowColor(value: string);
    protected _arrowColor: string;
    /** Horizontal layout mode. */
    get justifyContent(): string;
    set justifyContent(value: string);
    justifyContentOptions: {
        name: string;
        value: string;
    }[];
    protected _justifyContent: string;
    /** Gap between arrows and label in rem. */
    get gap(): number;
    set gap(value: number);
    protected _gap: number;
    private _label;
    private _labelWrapper;
    private _arrowLeft;
    private _arrowRight;
    private _leftBtn;
    private _rightBtn;
    private _animFrame;
    protected _getDisplayValue(): string;
    awake(): void;
    protected _applyCursor(): void;
    private _applySelectorCursor;
    private _makeArrow;
    private _arrowCSS;
    private _redrawArrows;
    private _prev;
    private _next;
    private _updateLabel;
}
