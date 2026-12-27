import * as THREE from 'three';
import UIElement from './UIElement.re';
/** A text input field. */
export default class UIInput extends UIElement {
    static isInternalComponent: boolean;
    protected _capturePointer: boolean;
    protected _navigable: boolean;
    protected _borderRadius: number;
    protected _padding: THREE.Vector2;
    protected _backgroundColor: string;
    protected _borderWidth: number;
    protected _borderColor: string;
    /** Placeholder text. */
    get placeholder(): string;
    set placeholder(value: string);
    protected _placeholder: string;
    /** The input value (bidirectional). */
    get value(): string;
    set value(val: string);
    protected _value: string;
    /** The HTML input type. */
    get inputType(): string;
    set inputType(value: string);
    inputTypeOptions: {
        name: string;
        value: string;
    }[];
    protected _inputType: string;
    /** Maximum input length. */
    get maxLength(): number;
    set maxLength(value: number);
    protected _maxLength: number;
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
    /** Text color. */
    get fontColor(): string;
    set fontColor(value: string);
    protected _fontColor: string;
    /** The underlying `<input>` element. */
    element: HTMLInputElement;
    awake(): void;
}
