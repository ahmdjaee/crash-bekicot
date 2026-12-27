import UIElement from './UIElement.re';
/** Displays styled text. */
export default class UIText extends UIElement {
    static isInternalComponent: boolean;
    protected _widthMode: string;
    /** The displayed text. */
    get text(): string;
    set text(value: string);
    protected _text: string;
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
    /** Text alignment (left/center/right/justify). */
    get textAlign(): string;
    set textAlign(value: string);
    textAlignOptions: {
        name: string;
        value: string;
    }[];
    protected _textAlign: string;
    /** Line height multiplier. */
    get lineHeight(): number;
    set lineHeight(value: number);
    protected _lineHeight: number;
    awake(): void;
}
