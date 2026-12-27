import UIElement from './UIElement.re';
/** Renders inline HTML or HTML loaded from a static path. */
export default class UIHTML extends UIElement {
    static isInternalComponent: boolean;
    /** Static asset path to load HTML from. */
    get staticPath(): string;
    set staticPath(value: string);
    protected _staticPath: string;
    /** Reloads the HTML content. */
    refresh: () => Promise<void>;
    /** Inline HTML content. */
    get html(): string;
    set html(value: string);
    protected _html: string;
    awake(): void;
    /** Fetches/sets the element's inner HTML. */
    setHTMLContent(): Promise<void>;
}
