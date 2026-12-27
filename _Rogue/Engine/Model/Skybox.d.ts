import { Mesh, Texture, CubeTexture } from "three";
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky';
/**
 * Controls the scene skybox: procedural, cubemap, or 360 modes.
 * Accessed through the {@link Skybox} singleton.
 */
declare class SkyboxClass {
    private _enabled;
    private _mode;
    private _sky;
    private _cubemapSky;
    private _directionalLight;
    private _inclination;
    private _azimuth;
    private _sunPosition;
    private _lastSunPosition;
    private _hasLastSunPosition;
    private _lastCloudTime;
    private _serializedSkybox;
    private _onUpdate;
    private _onStop;
    private _onPlay;
    private _cubemapTop;
    private _cubemapBottom;
    private _cubemapFront;
    private _cubemapBack;
    private _cubemapRight;
    private _cubemapLeft;
    private _cubemapColorSpace;
    private _cubemapMagFilter;
    private _cubemapMinFilter;
    private _cubemapMapping;
    private _cubemapWrapS;
    private _cubemapWrapT;
    private _cubemapFlipY;
    private _cubemapPremultiplyAlpha;
    private _cubeTexture;
    private _layers;
    /** Sun movement speed used by the procedural sky update loop. */
    sunSpeed: number;
    private _cloudScale;
    private _cloudSpeed;
    private _cloudCoverage;
    private _cloudDensity;
    private _cloudElevation;
    private _showSunDisc;
    /** Layer mask applied to the sky objects. */
    get layers(): number;
    set layers(layers: number);
    /** The procedural sky mesh. */
    get sky(): Sky;
    /** The cubemap sky mesh. */
    get cubemapSky(): Mesh<THREE.BufferGeometry<THREE.NormalBufferAttributes, THREE.BufferGeometryEventMap>, THREE.Material<THREE.MaterialEventMap> | THREE.Material<THREE.MaterialEventMap>[], THREE.Object3DEventMap>;
    /** Enables or disables the skybox. */
    get enabled(): boolean;
    set enabled(value: boolean);
    /** The current skybox mode: `"procedural"`, `"cubemap"`, or `"360"`. */
    get mode(): "procedural" | "cubemap" | "360";
    set mode(value: 'procedural' | 'cubemap' | '360');
    /** Top cubemap face texture. */
    get cubemapTop(): Texture;
    set cubemapTop(value: Texture);
    /** Bottom cubemap face texture. */
    get cubemapBottom(): Texture;
    set cubemapBottom(value: Texture);
    /** Front cubemap face texture. */
    get cubemapFront(): Texture;
    set cubemapFront(value: Texture);
    /** Back cubemap face texture. */
    get cubemapBack(): Texture;
    set cubemapBack(value: Texture);
    /** Right cubemap face texture. */
    get cubemapRight(): Texture;
    set cubemapRight(value: Texture);
    /** Left cubemap face texture. */
    get cubemapLeft(): Texture;
    set cubemapLeft(value: Texture);
    /** Cubemap texture color space. */
    get cubemapColorSpace(): string;
    set cubemapColorSpace(value: string);
    /** Cubemap texture magnification filter. */
    get cubemapMagFilter(): THREE.MagnificationTextureFilter;
    set cubemapMagFilter(value: THREE.MagnificationTextureFilter);
    /** Cubemap texture minification filter. */
    get cubemapMinFilter(): THREE.MinificationTextureFilter;
    set cubemapMinFilter(value: THREE.MinificationTextureFilter);
    /** Cubemap texture mapping. */
    get cubemapMapping(): THREE.CubeTextureMapping;
    set cubemapMapping(value: THREE.CubeTextureMapping);
    /** Cubemap texture horizontal wrapping. */
    get cubemapWrapS(): THREE.Wrapping;
    set cubemapWrapS(value: THREE.Wrapping);
    /** Cubemap texture vertical wrapping. */
    get cubemapWrapT(): THREE.Wrapping;
    set cubemapWrapT(value: THREE.Wrapping);
    /** Whether the cubemap textures are flipped vertically. */
    get cubemapFlipY(): boolean;
    set cubemapFlipY(value: boolean);
    /** Whether the cubemap textures are premultiplied with alpha. */
    get cubemapPremultiplyAlpha(): boolean;
    set cubemapPremultiplyAlpha(value: boolean);
    /** Procedural sky Mie directional scattering value. */
    get mieDirectionalG(): number;
    set mieDirectionalG(value: number);
    /** Procedural sky Mie coefficient. */
    get mieCoefficient(): number;
    set mieCoefficient(value: number);
    /** Procedural sky turbidity. */
    get turbidity(): number;
    set turbidity(value: number);
    /** Procedural sky Rayleigh coefficient. */
    get rayleigh(): number;
    set rayleigh(value: number);
    /** Procedural sky cloud scale. */
    get cloudScale(): number;
    set cloudScale(value: number);
    /** Procedural sky cloud animation speed. */
    get cloudSpeed(): number;
    set cloudSpeed(value: number);
    /** Procedural sky cloud coverage (0 - 1). */
    get cloudCoverage(): number;
    set cloudCoverage(value: number);
    /** Procedural sky cloud density (0 - 1). */
    get cloudDensity(): number;
    set cloudDensity(value: number);
    /** Procedural sky cloud elevation (0 - 1). */
    get cloudElevation(): number;
    set cloudElevation(value: number);
    /** Procedural sky sun disc visibility. */
    get showSunDisc(): boolean;
    set showSunDisc(value: boolean);
    /** Procedural sky luminance. */
    get luminance(): number;
    set luminance(value: number);
    /** Sun inclination; updates the sun position when in procedural mode. */
    get inclination(): number;
    set inclination(value: number);
    /** Sun azimuth; updates the sun position when in procedural mode. */
    get azimuth(): number;
    set azimuth(value: number);
    /** (Re)builds the skybox from optional serialized state or defaults. */
    init(json?: SkyboxSerialization | SkyboxClass): void;
    private initProceduralSkybox;
    private placeholderTexture;
    /** Cube texture backing the cubemap sky. */
    cubeTexture: CubeTexture<unknown>;
    private initCubemapSkybox;
    private setCubemapImages;
    /** Serializes the current skybox state. */
    toJSON(): SkyboxSerialization;
    /** Restores skybox state, loading referenced texture assets asynchronously. */
    fromJSON(json: SkyboxSerialization | SkyboxClass): void;
    private initWithDefaultValues;
    private getDefaultJSON;
    private setSunPosition;
}
/**
 * Singleton {@link SkyboxClass} instance controlling the scene skybox.
 */
export declare let Skybox: SkyboxClass;
/** Serialized form of the skybox state. */
export type SkyboxSerialization = {
    _enabled: boolean;
    _mode: 'procedural' | 'cubemap' | '360';
    layers: number;
    inclination?: number;
    azimuth?: number;
    mieDirectionalG?: number;
    mieCoefficient?: number;
    turbidity?: number;
    rayleigh?: number;
    luminance?: number;
    cloudScale?: number;
    cloudSpeed?: number;
    cloudCoverage?: number;
    cloudDensity?: number;
    cloudElevation?: number;
    showSunDisc?: boolean;
    _sunSpeed?: number;
    _cubemapTop?: Texture | undefined;
    _cubemapBottom?: Texture | undefined;
    _cubemapFront?: Texture | undefined;
    _cubemapBack?: Texture | undefined;
    _cubemapRight?: Texture | undefined;
    _cubemapLeft?: Texture | undefined;
    _cubemapColorSpace?: string;
    _cubemapMagFilter?: number;
    _cubemapMinFilter?: number;
    _cubemapMapping?: number;
    _cubemapWrapS?: number;
    _cubemapWrapT?: number;
    _cubemapFlipY?: boolean;
    _cubemapPremultiplyAlpha?: boolean;
};
export {};
