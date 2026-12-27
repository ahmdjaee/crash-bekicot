import { WebGLRenderer, Scene, Object3D, Camera } from 'three';
import * as THREE from 'three';
import Lifecycle from './Lifecycle';
import type Component from '../Model/Component';
/** Base class for scene controllers. Manages the render loop, camera, renderer and the
  component lifecycle. {@link Runtime} is the default implementation. */
export default abstract class SceneController extends Lifecycle {
    /** Custom render function; defaults to rendering the scene with the active camera. */
    renderFunc: () => void;
    /** Bounding rect of the render container. */
    domRect: DOMRect;
    /** Target resolution for render scaling. */
    resolution?: number;
    /** Fixed aspect ratio to apply to the render container. */
    aspectRatio?: number;
    /** Whether to apply {@link aspectRatio}. */
    useAspectRatio: boolean;
    private _timer;
    private _onPlayCallbacks;
    private _onStopCallbacks;
    /** Whether this controller has played a scene before. */
    private hasPlayed;
    protected _scene: THREE.Scene;
    protected _containerId: string;
    protected _rogueDOMContainer: HTMLElement;
    protected _camera: Camera;
    protected _renderer: WebGLRenderer;
    protected _isRunning: boolean;
    protected _isPaused: boolean;
    protected _width: number;
    protected _height: number;
    protected _isOffscreen: boolean;
    protected _request: number;
    protected _stop: () => void;
    private _deltaTime;
    private _flatComponents;
    constructor();
    get defaultRenderFunc(): () => void;
    /** Time in seconds since the last frame. */
    get deltaTime(): number;
    /** Current render height in pixels. */
    get height(): number;
    /** Current render width in pixels. */
    get width(): number;
    /** The id of the DOM container the canvas is attached to. */
    get containerId(): string;
    /** The active camera. */
    get camera(): Camera;
    set camera(value: Camera);
    /** The scene being rendered. */
    get scene(): Scene;
    /** The WebGL renderer. */
    get renderer(): WebGLRenderer;
    /** Whether the render loop is currently running. */
    get isRunning(): boolean;
    /** Whether the render loop is currently paused. */
    get isPaused(): boolean;
    /** The DOM element the canvas is attached to. */
    get rogueDOMContainer(): HTMLElement;
    /** The three.js timer driving the render loop. */
    get timer(): THREE.Timer;
    /** Registers a callback that runs when playback starts. Returns a `{stop}` handle. */
    onPlay(callback: () => any): {
        stop: () => void;
    };
    /** Registers a callback that runs when playback stops. Returns a `{stop}` handle. */
    onStop(callback: () => any): {
        stop: () => void;
    };
    private loadMaterials;
    /** Starts the render loop for a scene, loading materials and components first. */
    play(scene: Scene, renderer?: WebGLRenderer, componentsToLoad?: any): void;
    /** Runs a scene whose models are in place: renderer settings, textures, then the loop. */
    private startScene;
    /** Whether a scene arrived holding models that have to be built from their assets. */
    private hasModelStubs;
    /** Builds the models a scene file carries as stubs. Components wait for it: the pieces
      of a model are not there to be found while the model is still being built. */
    private hydrateModelStubs;
    /** Whether this controller batches the scene it runs: a play does, the editor
      viewport does not. */
    protected batchesScene(): boolean;
    /** What to hand the batcher when it schedules a build: which subtrees to leave alone,
      and how much rebuilding it may do when meshes turn up late. */
    protected batchingOptions(): {
        parent?: Object3D;
        exclude?: (object: Object3D) => boolean;
        rebuildBudget?: number;
        immediate?: boolean;
    };
    /** Whether this controller is the editor's viewport rather than a real play. */
    protected isEditorViewport(): boolean;
    /** Stops the render loop and fires the stop callbacks. */
    stop(): void;
    private updateEventsHandler;
    /** Pauses the render loop. */
    pause(): void;
    /** Resumes a paused render loop. */
    resume(): void;
    /** Toggles between paused and running. */
    togglePause(): void;
    protected traverseObject3d(object: Object3D, callback: (object3d: Object3D) => void): void;
    protected abstract traverseSceneComponents(callback: (component: Component) => void): void;
    protected awake(): void;
    protected start(): void;
    protected beforeUpdate(): void;
    protected update(): void;
    protected afterUpdate(): void;
    /** Creates or attaches the canvas and WebGL renderer. */
    startRenderer(renderer?: WebGLRenderer): void;
    /** Requests fullscreen for the render container and resizes the renderer. */
    setFullscreen(): void;
    protected doOnResize: (entries: any) => void;
    /** Resize hook called whenever the render container changes size. */
    onResize: () => void;
    resizeObserver: ResizeObserver;
    /** Sets the renderer and camera dimensions. */
    setSceneDimensions(width: number, height: number): void;
    private setCameraDimensions;
    protected adjustCameraAndRenderer(force?: boolean): void;
    /** Applies resolution scaling to the renderer's pixel ratio. */
    scaleResolution(): void;
    /** Applies the fixed aspect ratio to the render container. */
    setAspectRatio(): void;
    protected beginUpdateCycle(): void;
}
