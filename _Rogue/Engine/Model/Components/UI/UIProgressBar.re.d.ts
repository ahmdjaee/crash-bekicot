import UIElement from './UIElement.re';
/** A progress bar showing a fill fraction. */
export default class UIProgressBar extends UIElement {
    static isInternalComponent: boolean;
    protected _backgroundColor: string;
    protected _borderRadius: number;
    protected _minWidth: number;
    /** Fill fraction (0–1). */
    get progress(): number;
    set progress(value: number);
    protected _progress: number;
    /** Fill color. */
    get fillColor(): string;
    set fillColor(value: string);
    protected _fillColor: string;
    private _fill;
    awake(): void;
}
