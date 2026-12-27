import UIContainer from './UIContainer.re';
/** A checkbox with an optional label. */
export default class UICheckbox extends UIContainer {
    static isInternalComponent: boolean;
    protected _capturePointer: boolean;
    protected _navigable: boolean;
    protected _gap: number;
    protected _cursor: string;
    protected _cursorOffset: number;
    /** The checked state. */
    get checked(): boolean;
    set checked(value: boolean);
    protected _checked: boolean;
    /** Box/check color. */
    get accentColor(): string;
    set accentColor(value: string);
    protected _accentColor: string;
    /** Label side (`"right"` or `"left"`). */
    get labelPosition(): string;
    set labelPosition(value: string);
    labelPositionOptions: {
        name: string;
        value: string;
    }[];
    protected _labelPosition: string;
    private _box;
    private _boxCheck;
    awake(): void;
}
