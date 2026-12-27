import UIElement from './UIElement.re';
/** A slider for numeric values within a min/max range. */
export default class UISlider extends UIElement {
    static isInternalComponent: boolean;
    protected _capturePointer: boolean;
    protected _navigable: boolean;
    protected _cursor: string;
    protected _borderRadius: number;
    protected _minWidth: number;
    /** Current value, clamped to min/max. */
    get value(): number;
    set value(val: number);
    protected _value: number;
    /** Minimum value. */
    get min(): number;
    set min(value: number);
    protected _min: number;
    /** Maximum value. */
    get max(): number;
    set max(value: number);
    protected _max: number;
    /** Step increment. */
    get step(): number;
    set step(value: number);
    protected _step: number;
    /** Fill/track color. */
    get trackColor(): string;
    set trackColor(value: string);
    protected _trackColor: string;
    /** Thumb color. */
    get thumbColor(): string;
    set thumbColor(value: string);
    protected _thumbColor: string;
    /** Show the numeric value label. */
    get showValue(): boolean;
    set showValue(v: boolean);
    protected _showValue: boolean;
    /** Show step tick marks. */
    get showMarks(): boolean;
    set showMarks(v: boolean);
    protected _showMarks: boolean;
    /** Label position (`thumb`/`right`/`left`). */
    get valuePosition(): string;
    set valuePosition(v: string);
    valuePositionOptions: {
        name: string;
        value: string;
    }[];
    protected _valuePosition: string;
    /** Decimal places for the value label. */
    get valuePrecision(): number;
    set valuePrecision(v: number);
    protected _valuePrecision: number;
    /** Value label color. */
    get valueColor(): string;
    set valueColor(v: string);
    protected _valueColor: string;
    /** Track background color. */
    get trackBackground(): string;
    set trackBackground(v: string);
    protected _trackBackground: string;
    /** Value label font size. */
    get fontSize(): number;
    set fontSize(v: number);
    protected _fontSize: number;
    /** Track height in rem. */
    get trackHeight(): number;
    set trackHeight(v: number);
    protected _trackHeight: number;
    private _track;
    private _fill;
    private _thumb;
    private _labelWrapper;
    private _label;
    private _marksContainer;
    private _dragging;
    awake(): void;
    private _updateFill;
    private _updateLabel;
    private _rebuildMarks;
    private _valueFromEvent;
    private _onPointerDown;
    private _onPointerMove;
    private _onPointerUp;
}
