import { Camera, DirectionalLight, Object3D } from 'three';
/**
 * Cascaded shadow maps for a directional light, as an opt-in per light.
 *
 * Splits the lit area by distance, so the near slice gets a dense map and the far one a coarse map.
 * `maxFar` is where the shadows stop, faded out rather than cut off.
 *
 * Wraps three's `three/examples/jsm/csm/CSM` rather than copying it:
 * - Its constructor patches the global `ShaderChunk` and its `dispose` does not restore them, so the
 *   chunks are captured before the first set and put back when the last one goes.
 * - Its `setupMaterial` would take over `material.onBeforeCompile`; the per-material half is a
 *   `ShaderPatch` contributor instead, and the uniforms are shared per frame.
 * - Its cascade lights own the lighting, so they carry the real light's colour, intensity and
 *   direction, and no other directional light may cast a shadow while this is on - the chunk pairs
 *   light *i* with `CSM_cascades[i]` and with shadow map *i*.
 *
 * One light at a time: the shader composites a single cascade set.
 */
export type CascadedShadowSettings = {
    cascades?: number;
    /** Distance past which nothing is shadowed. */
    maxFar?: number;
    /** Fade the shadows out towards `maxFar` instead of cutting them off. */
    fade?: boolean;
    /** How the distance is split between cascades. 'practical' mixes even and logarithmic. */
    mode?: 'practical' | 'uniform' | 'logarithmic';
    shadowMapSize?: number;
    /** How far past the view, along the light, casters still count. Tall scenery needs more. */
    lightMargin?: number;
    /** Near plane of the cascade cameras. */
    lightNear?: number;
    /** Far plane of the cascade cameras: casters further than this from the light are clipped. */
    lightFar?: number;
};
/**
 * Starting settings for a light, derived from the shadow camera it already has: a hard-coded distance is
 * wrong for any project whose units are not metres, and wrong silently.
 */
export declare function defaultsFor(light: DirectionalLight): Required<CascadedShadowSettings>;
/** The settings on a light, or undefined when cascades are not enabled for it. */
export declare function settingsOf(light: Object3D): CascadedShadowSettings | undefined;
/**
 * Turns cascades on for a light, or updates what they use. Saved with the scene.
 *
 * Anything left out comes from the light and its shadow camera, so a partial call changes only what it
 * names.
 *
 * ```ts
 * RE.CascadedShadows.enable(sun, { cascades: 3, maxFar: 300 });
 * RE.CascadedShadows.settingsOf(sun).maxFar;   // 300
 * RE.CascadedShadows.disable(sun);             // back to a plain shadow map
 * ```
 */
export declare function configure(light: DirectionalLight, settings?: CascadedShadowSettings): void;
/** Turns them off. The light and the materials are handed back at once. */
export declare function disable(light: DirectionalLight): void;
/**
 * Every frame, before the draw: matches the lights that want cascades to the sets that exist, hands the
 * cascade lights the real light's value, and patches the materials that receive shadows.
 *
 * A failure puts everything back and stops rather than throwing out of the render loop.
 */
export declare function update(scene: Object3D, camera: Camera): void;
/**
 * Puts back, in the copy being written, anything this module changed about someone else's objects.
 *
 * Call it wherever a scene or prefab is serialised, alongside `Batching.prepareForSerialization`: three
 * writes `visible` and `castShadow` only when they differ from the default, so a sun this module hid
 * saves as hidden and its rivals save as never casting. The live scene is untouched.
 */
export declare function prepareForSerialization(root: any): void;
export declare const CascadedShadows: {
    /** The settings on this light, or undefined when it does not use cascades. */
    settingsOf: typeof settingsOf;
    /**
     * Turns them on for a light, or updates what they use. Saved with the scene. A call that names only
     * some of the values changes only those.
     */
    configure: typeof configure;
    enable: (light: DirectionalLight, settings?: CascadedShadowSettings) => void;
    /** Turns them off, handing the light and the materials back. */
    disable: typeof disable;
    /** Puts back, in the copy being written, what this module changed on other objects. */
    prepareForSerialization: typeof prepareForSerialization;
    update: typeof update;
    DEFAULTS: {
        cascades: number;
        maxFar: number;
        fade: boolean;
        mode: "practical";
        shadowMapSize: number;
        lightMargin: number;
        lightNear: number;
        lightFar: number;
    };
    /** The fewest and the most cascades a light can have. */
    minCascades: number;
    maxCascades: number;
    /** Where a light keeps its settings on its userData. */
    SETTINGS_KEY: string;
};
