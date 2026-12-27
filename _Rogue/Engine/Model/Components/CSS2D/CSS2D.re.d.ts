import * as THREE from 'three';
import * as RE from '../../../../rogue-engine';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer';
/** Renders an HTML label positioned in 3D space, through a CSS2D renderer. */
export default class CSS2D extends RE.Component {
    static isInternalComponent: boolean;
    static renderer: CSS2DRenderer;
    static hasRendered: boolean;
    /** The HTML content of the label. */
    get content(): string;
    set content(v: string);
    /** Local offset of the label from the object's origin. */
    offset: THREE.Vector3;
    /** Root DOM element of the label. */
    div: HTMLDivElement;
    /** Span holding the text content. */
    contentSpan: HTMLSpanElement;
    /** The three.js CSS2D object. */
    css2DObject: CSS2DObject;
    /** Attached UIElement component, if any. */
    htmlui: any;
    awake(): void;
    /** Attaches/refreshes the CSS2D label into the scene. */
    setupLabel(): void;
    /** Prepends and sizes the shared renderer DOM. */
    static setupLabelRenderer(): void;
    update(): void;
    onBeforeRemoved(): void;
    onDisabled(): void;
}
