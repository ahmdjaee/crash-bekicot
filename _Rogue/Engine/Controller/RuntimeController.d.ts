import type Component from '../Model/Component';
import SceneController from '../Model/SceneController';
import { WebGLRenderer, Scene } from 'three';
/**
 * The default scene controller, exposed as the {@link Runtime} singleton.
 * Manages the runtime UI container and the play/stop lifecycle.
 */
export declare class RuntimeController extends SceneController {
    /** The DOM container (`#rogue-ui`) that holds runtime UI components. */
    uiContainer: HTMLDivElement;
    private onPlayCbsFlaggedForRemoval;
    private onStopCbsFlaggedForRemoval;
    /** Starts playing the given scene, resolving the main camera and creating the UI container. */
    play(scene: Scene, renderer?: WebGLRenderer, componentsToLoad?: any): void;
    /** Registers a callback that runs when playback starts. Returns a `{stop}` handle. */
    onPlay(callback: () => any): {
        stop: () => void;
    };
    /** Registers a callback that runs when playback stops. Returns a `{stop}` handle. */
    onStop(callback: () => any): {
        stop: () => void;
    };
    /** Stops scene audio, removes the UI container, and stops the runtime loop. */
    stop(): void;
    private createUIContainer;
    private removeUIContainer;
    protected afterUpdate(): void;
    protected traverseSceneComponents(callback: (component: Component) => void): void;
    protected beginUpdateCycle(): void;
}
/**
 * Singleton {@link RuntimeController} instance that drives the runtime game loop.
 */
export declare const Runtime: RuntimeController;
