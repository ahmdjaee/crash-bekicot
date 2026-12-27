import * as RE from '../../../../rogue-engine';
import * as THREE from 'three';
import UIElement from './UIElement.re';
/** A dropdown menu with selectable options. */
export default class UIDropdown extends UIElement {
    static isInternalComponent: boolean;
    protected _capturePointer: boolean;
    protected _navigable: boolean;
    protected _borderRadius: number;
    protected _borderWidth: number;
    protected _widthMode: string;
    protected _padding: THREE.Vector2;
    protected _cursor: string;
    protected _cursorOffset: number;
    /** Index of the selected option. */
    get selected(): number;
    set selected(value: number);
    /** Option names for the inspector select. */
    get selectedOptions(): string[];
    protected _selected: number;
    /** List of dropdown options. */
    get options(): string[];
    set options(value: string[]);
    protected _options: string[];
    /** Font size in rem. */
    get fontSize(): number;
    set fontSize(value: number);
    protected _fontSize: number;
    /** Font weight. */
    get fontWeight(): string;
    set fontWeight(value: string);
    fontWeightOptions: {
        name: string;
        value: string;
    }[];
    protected _fontWeight: string;
    /** Text/arrow color. */
    get fontColor(): string;
    set fontColor(value: string);
    protected _fontColor: string;
    private _value;
    private _trigger;
    private _menu;
    private _arrowDown;
    private _arrowUp;
    private _open;
    static _openSet: Set<RE.UIDropdown>;
    private _makeArrow;
    private _updateArrowColor;
    awake(): void;
    private _highlightIndex;
    private _openMenu;
    private _rebuildMenu;
    private _highlightSelected;
    private _commitSelection;
    private _select;
    private _toggle;
    private _close;
    onBeforeRemoved(): void;
    private _resolveCursor;
}
