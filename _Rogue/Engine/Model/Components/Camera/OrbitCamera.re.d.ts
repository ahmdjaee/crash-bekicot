import * as RE from '../../../../rogue-engine';
import { OrbitControls } from "three/addons/controls/OrbitControls";
import * as THREE from 'three';
/**
 * A built-in component that attaches three.js `OrbitControls` to a camera.
 * All inspector properties map directly to the underlying controls.
 */
export default class OrbitCamera extends RE.Component {
    static isInternalComponent: boolean;
    /** The three.js OrbitControls instance (created in `start`). */
    controls: OrbitControls;
    private _target;
    /** Orbit focus point (an Object3D). */
    get target(): THREE.Object3D;
    set target(v: THREE.Object3D);
    private _autoRotate;
    /** Whether the camera auto-rotates. */
    get autoRotate(): boolean;
    set autoRotate(v: boolean);
    private _autoRotateSpeed;
    /** Auto-rotation speed. */
    get autoRotateSpeed(): number;
    set autoRotateSpeed(v: number);
    private _enableDamping;
    /** Whether inertia/damping is enabled. */
    get enableDamping(): boolean;
    set enableDamping(v: boolean);
    private _dampingFactor;
    /** Damping strength. */
    get dampingFactor(): number;
    set dampingFactor(v: number);
    private _enablePan;
    /** Whether panning is allowed. */
    get enablePan(): boolean;
    set enablePan(v: boolean);
    private _enableRotate;
    /** Whether rotating is allowed. */
    get enableRotate(): boolean;
    set enableRotate(v: boolean);
    private _enableZoom;
    /** Whether zooming is allowed. */
    get enableZoom(): boolean;
    set enableZoom(v: boolean);
    private _unlimitedAzimuth;
    /** If true, horizontal rotation has no angle limits. */
    get unlimitedAzimuth(): boolean;
    set unlimitedAzimuth(v: boolean);
    private _maxAzimuth;
    /** Maximum horizontal angle (degrees in the inspector). */
    get maxAzimuthAngle(): number;
    set maxAzimuthAngle(v: number);
    private _minAzimuth;
    /** Minimum horizontal angle (degrees in the inspector). */
    get minAzimuthAngle(): number;
    set minAzimuthAngle(v: number);
    private _maxPolar;
    /** Maximum vertical angle (degrees in the inspector). */
    get maxPolarAngle(): number;
    set maxPolarAngle(v: number);
    private _minPolar;
    /** Minimum vertical angle (degrees in the inspector). */
    get minPolarAngle(): number;
    set minPolarAngle(v: number);
    private _unlimitedDistance;
    /** If true, there is no maximum zoom-out distance. */
    get unlimitedDistance(): boolean;
    set unlimitedDistance(v: boolean);
    private _maxDistance;
    /** Maximum orbit distance. */
    get maxDistance(): number;
    set maxDistance(v: number);
    private _minDistance;
    /** Minimum orbit distance. */
    get minDistance(): number;
    set minDistance(v: number);
    private _unlimitedZoom;
    /** If true, there is no zoom limit. */
    get unlimitedZoom(): boolean;
    set unlimitedZoom(v: boolean);
    private _maxZoom;
    /** Maximum zoom. */
    get maxZoom(): number;
    set maxZoom(v: number);
    private _minZoom;
    /** Minimum zoom. */
    get minZoom(): number;
    set minZoom(v: number);
    private _panSpeed;
    /** Pan speed multiplier. */
    get panSpeed(): number;
    set panSpeed(v: number);
    private _rotateSpeed;
    /** Rotate speed multiplier. */
    get rotateSpeed(): number;
    set rotateSpeed(v: number);
    private _zoomSpeed;
    /** Zoom speed multiplier. */
    get zoomSpeed(): number;
    set zoomSpeed(v: number);
    private _keyPanSpeed;
    /** Keyboard pan speed. */
    get keyPanSpeed(): number;
    set keyPanSpeed(v: number);
    private _screenSpacePanning;
    /** Whether panning happens in screen space (vs object space). */
    get screenSpacePanning(): boolean;
    set screenSpacePanning(v: boolean);
    start(): void;
    update(): void;
}
