import { Scene, Object3D } from 'three';
import type SceneController from '../Model/SceneController';
/** Static entry point for the engine: project config, playback and scene loading. */
export declare class App {
    private static _title;
    private static _settings;
    private static _currentScene;
    private static _activeCamera;
    private static _scenes;
    private static _sceneController;
    private static _lanIP;
    private constructor();
    /** The uuid of the currently active camera. */
    static get activeCamera(): string;
    static set activeCamera(cameraId: string);
    /** The project settings object. */
    static get settings(): any;
    /** The project title. */
    static get title(): string;
    static set title(title: string);
    /** The currently loaded three.js scene. */
    static get currentScene(): Scene;
    static set currentScene(scene: Scene);
    /** The list of scenes in the project, with their names and uuids. */
    static get scenes(): {
        name: string;
        uuid: string;
    }[];
    /** The active scene controller (defaults to {@link Runtime}). */
    static get sceneController(): SceneController;
    static set sceneController(value: SceneController);
    /** The LAN IP used to serve static assets during development. */
    static get lanIP(): string;
    /** Serializes the project configuration: title, scenes, tags, input and asset paths. */
    static toJSON(options?: {
        assetPaths: {
            [uuid: string]: string;
        };
        namedPrefabUUIDs: {
            [name: string]: string;
        };
        namedModelUUIDs: {
            [name: string]: string;
        };
    }): {
        title: string;
        scenes: {
            name: string;
            uuid: string;
        }[];
        lanIP: string;
        assetPaths: {
            [uuid: string]: string;
        };
        namedPrefabUUIDs: {
            [name: string]: string;
        };
        namedModelUUIDs: {
            [name: string]: string;
        };
        tags: any;
        inputConfig: any;
    };
    /** Restores the project configuration from a serialized object. */
    static fromJSON(config: {
        title: string;
        scenes: {
            name: string;
            uuid: string;
        }[];
        assetPaths?: {
            [uuid: string]: string;
        };
        lanIP?: string;
        tags?: string[];
        inputConfig?: any;
        namedPrefabUUIDs?: {
            [name: string]: string;
        };
    }): void;
    /** Starts the engine with the given project config and loads the first scene. */
    static play(config: {
        title: string;
        scenes: {
            name: string;
            uuid: string;
        }[];
        assetPaths: {
            [uuid: string]: string;
        };
        namedPrefabUUIDs: {
            [name: string]: string;
        };
        namedModelUUIDs: {
            [name: string]: string;
        };
        tags?: string[];
        inputConfig?: any;
    }): void;
    /** Stops the runtime, disposes the scene and loads the one by name or index. */
    static loadScene(name: string | number, loading?: boolean): Promise<void>;
    private static loadSceneFunc;
    /** Gathers the components a rehydrated model's pieces brought, keyed by object uuid.
      The pieces do not exist when the scene's own component map is loaded. */
    static collectRehydratedComponents(scene: Scene, serializedComponents: any): {
        [uuid: string]: any[];
    };
    /** Clones an Object3D with its components, into a parent or the current scene. */
    static clone(object: Object3D, parent?: Object3D): Object3D<import("three").Object3DEventMap>;
    private static loadComponentsRecursive;
    private static loadAudioListeners;
}
