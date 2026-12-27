import * as THREE from 'three';
import UIElement from './UIElement.re';
type Place = 'fill' | 'top' | 'bottom' | 'left' | 'right' | 'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
/** A layout container for UI widgets. Supports placement, flow, gap and scrolling. */
export default class UIContainer extends UIElement {
    static isInternalComponent: boolean;
    protected _padding: THREE.Vector2;
    /** Placement within the parent (fill, top, bottom, left, right, center, corners). */
    get place(): Place;
    set place(value: Place);
    placeOptions: {
        name: string;
        value: string;
    }[];
    protected _place: Place;
    /** Flex direction: `"column"` (stack) or `"row"`. */
    get flow(): string;
    set flow(value: string);
    flowOptions: {
        name: string;
        value: string;
    }[];
    protected _flow: string;
    /** Gap between children in rem. */
    get gap(): number;
    set gap(value: number);
    protected _gap: number;
    /** Cross-axis alignment (`flex-start`, `center`, `flex-end`, `stretch`). */
    get align(): string;
    set align(value: string);
    alignOptions: {
        name: string;
        value: string;
    }[];
    protected _align: string;
    /** Scroll mode (never/always/vertical/horizontal/both). */
    get scroll(): string;
    set scroll(value: string);
    scrollOptions: {
        name: string;
        value: string;
    }[];
    protected _scroll: string;
    /** Allow keyboard/gamepad navigation into children. */
    get allowChildNav(): boolean;
    set allowChildNav(v: boolean);
    protected _allowChildNav: boolean;
    protected _applyScroll(): void;
    protected _onWheel: (e: WheelEvent) => void;
    applyPlacement(): void;
    protected _placementTransform: string;
    protected _getPlacementTransform(): string;
    protected _getDisplayValue(): string;
    awake(): void;
    onBeforeRemoved(): void;
}
export {};
