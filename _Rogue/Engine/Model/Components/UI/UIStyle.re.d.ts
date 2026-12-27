import * as RE from '../../../../rogue-engine';
/** Injects raw CSS (or HTML) into the runtime UI. */
export default class UIStyle extends RE.Component {
    static isInternalComponent: boolean;
    /** Raw CSS/HTML style content. */
    get css(): string;
    set css(value: string);
    protected _css: string;
    /** DOM container for the style. */
    element: HTMLElement;
    awake(): void;
}
