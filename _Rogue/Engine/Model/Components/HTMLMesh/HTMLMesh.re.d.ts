import * as THREE from 'three';
import * as RE from '../../../../rogue-engine';
import { HTMLMesh } from 'three/addons/interactive/HTMLMesh';
import { InteractiveGroup } from 'three/addons/interactive/InteractiveGroup';
/**
 * A built-in component that renders an HTML DOM element as a 3D mesh
 * (a three.js `HTMLMesh`).
 */
export default class HTMLMeshComponent extends RE.Component {
    static isInternalComponent: boolean;
    /** Whether pointer interaction with the rendered HTML is enabled. */
    get interactive(): boolean;
    set interactive(value: boolean);
    private _interactive;
    /** Local position offset of the mesh. */
    get offset(): THREE.Vector3;
    set offset(value: THREE.Vector3);
    private _offset;
    private _offsetProxy;
    private _makeOffsetProxy;
    private _applyOffset;
    /** XY scale of the mesh. */
    get scale(): THREE.Vector2;
    set scale(value: THREE.Vector2);
    private _scale;
    private _scaleProxy;
    private _makeScaleProxy;
    private _applyScale;
    /** The source DOM element rendered into the mesh. */
    div: HTMLDivElement;
    /** The generated `HTMLMesh`. */
    mesh: HTMLMesh | null;
    /** Attached UIElement component, if any. */
    htmlui: any;
    /** Three.js interactive group for pointer/XR events. */
    interactiveGroup?: InteractiveGroup;
    private _awakeRan;
    private _settingUpMesh;
    private _stopHandle;
    awake(): void;
    /** Builds/rebuilds the HTMLMesh and its interaction wiring. */
    setupMesh(): void;
    private _raycaster;
    private _mouse;
    private _onPointerDown;
    private _onPointerUp;
    private _onPointerMove;
    private _hovered;
    private _active;
    private _captured;
    private _lastUvX;
    private _lastUvY;
    private _updateTimeout;
    private _updateIsRaf;
    private _continuousUpdate;
    private _continuousTimer;
    private _domObserver;
    update(): void;
    private _startContinuous;
    private _scheduleTextureUpdate;
    private _setupInteraction;
    private _processHit;
    private _handlePointer;
    private static INTERACTIVE_CLASSES;
    /** Walk up DOM to find the nearest interactive component root.
     *  Stops at the HTMLMesh root div, returns null if none found. */
    private _nearestInteractive;
    private _clearHover;
    private _onStop;
    /**
     * Find the deepest child at the given pixel coordinates within the div.
     * px,py are in div-local space (div is at viewport 0,0).
     */
    private _findTarget;
    private _walkChildren;
    onBeforeRemoved(): void;
}
