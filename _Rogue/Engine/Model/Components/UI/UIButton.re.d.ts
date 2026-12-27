import * as THREE from 'three';
import UIElement from './UIElement.re';
/** A clickable button with a text label. */
export default class UIButton extends UIElement {
    static isInternalComponent: boolean;
    protected _capturePointer: boolean;
    protected _navigable: boolean;
    protected _widthMode: string;
    protected _borderRadius: number;
    protected _padding: THREE.Vector2;
    protected _cursor: string;
    protected _cursorOffset: number;
    /** The button label text. */
    get label(): string;
    set label(value: string);
    protected _label: string;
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
    /** Label text color. */
    get fontColor(): string;
    set fontColor(value: string);
    protected _fontColor: string;
    /** The underlying `<button>` element. */
    element: HTMLButtonElement;
    awake(): void;
    protected _labelSpan: HTMLSpanElement | null;
    private _savedFontColor;
    private _savedBorderColor;
    private _savedBgColor;
    private _dimColor;
}
