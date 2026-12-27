import { DataArrayTexture, Texture } from 'three';
/** Per-array sampling settings. Stored inside the manifest file. */
export type TextureArraySettings = {
    /** `none` is three's NoColorSpace, i.e. sample the raw values. */
    colorSpace: "srgb" | "linear" | "none";
    /** `layers` keeps the wrap of the textures the array was built from. */
    wrapS: "layers" | "repeat" | "clamp" | "mirror";
    wrapT: "layers" | "repeat" | "clamp" | "mirror";
    magFilter: "linear" | "nearest";
    minFilter: "nearest" | "nearestMipmapNearest" | "nearestMipmapLinear" | "linear" | "linearMipmapNearest" | "linearMipmapLinear";
    premultiplyAlpha: boolean;
    /** Target layer size in pixels. 0 = first layer size, clamped to maxTextureSize. */
    size: number;
};
/** A sheet cut into one layer per cell, in reading order: across, then down.
 *  Every cell becomes a layer, so a frame is a layer index. */
export type TextureArraySlice = {
    /** Uuid of the sheet texture. */
    texture: string;
    /** Cells across. */
    columns: number;
    /** Cells down. */
    rows: number;
    /** Cells to take, in reading order. 0 or missing means every one of them. */
    frames?: number;
};
/** One layer entry: a texture's uuid, a colour for a swatch, or a sheet to cut up. */
export type TextureArrayLayer = string | TextureArraySlice;
/** Where a layer sits in the sheet it was cut from. */
export type TextureArrayCell = {
    column: number;
    row: number;
    columns: number;
    rows: number;
    /** Its index in reading order: its layer index minus where the sheet starts. */
    frame: number;
};
/** Serialized `*.textureArray` file. Layer order is the layer index. */
export type TextureArrayManifest = {
    uuid: string;
    type: "TextureArray";
    name?: string;
    /** One entry per layer, in layer order: a texture uuid, a sheet to cut up, or a colour
     *  swatch. A palette is one swatch per layer, so plain colours share a draw call. */
    layers: TextureArrayLayer[];
    settings: TextureArraySettings;
};
/** Whether a layer entry is a colour to generate rather than a texture asset to load. */
export declare function isSwatchLayer(layer: any): boolean;
/** Whether a layer entry is a sheet to cut up, rather than one texture. */
export declare function isSliceLayer(layer: any): layer is TextureArraySlice;
/** A slice's grid with numbers the build can trust. Undefined for anything else. */
type ResolvedSlice = {
    texture: string;
    columns: number;
    rows: number;
    frames: number;
};
/** A sheet entry with its grid worked out. A missing or nonsense grid is one cell.
 *  A frame count of 0 means every cell, clamped to what the grid holds. */
export declare function resolveSlice(layer: any): ResolvedSlice | undefined;
/** How many layers one entry makes: one, or one per cell of a sheet. */
export declare function layerCountOf(layer: TextureArrayLayer): number;
/** The pixels of an image, as a canvas hands them over. */
type SheetPixels = {
    width: number;
    height: number;
    data: Uint8ClampedArray | Uint8Array;
};
/** A grid of cells: how many across, and how many down. */
type SheetGrid = {
    columns: number;
    rows: number;
};
/** The grid a sheet is laid out on, read from its own pixels: the finest one whose every
 *  boundary falls between frames and whose every cell has something in it. */
export declare function detectSheetGrid(pixels: SheetPixels, maxColumns?: number, maxRows?: number): SheetGrid | undefined;
/** How a sheet's grid is worked out, when it is not read from the image. */
type SheetGridOptions = {
    /** Cells across, when it is being kept or set by hand. */
    across?: number;
    /** The cell's shape, height over width, to keep while the count across changes. */
    aspect?: number;
    /** The cell width the array is heading for, so a sheet that divides evenly fits. */
    width?: number;
};
/** The grid a sheet is cut into, from the sheet's size and the array's own layers.
 *  `across` overrides the count across; the rows follow from the sheet. */
export declare function sheetGrid(sheet: {
    width: number;
    height: number;
} | undefined, options?: SheetGridOptions): {
    columns: number;
    rows: number;
};
/** A colour as a layer key, or `undefined` when it is not one.
 *  The key is the colour itself, so `#F80` and `#ff8800` land on the same swatch. */
export declare function normalizeSwatch(color: any): string | undefined;
/** Adds colours to a palette, and answers the layer each one sits on.
 *  The answer is keyed by the colour, so running it again only appends slots. */
export declare function addSwatchLayers(manifest: TextureArrayManifest, colors: any[]): {
    [color: string]: number;
};
export declare function defaultTextureArraySettings(): TextureArraySettings;
/**
 * Every settings key with a fallback, dropping keys from older manifests. Settings
 * the UI does not know about would otherwise be written back forever.
 */
export declare function resolveSettings(settings: any): TextureArraySettings;
export declare function createTextureArrayManifest(uuid: string, name?: string): TextureArrayManifest;
export declare function isTextureArrayManifest(value: any): value is TextureArrayManifest;
export declare function getManifest(texture: any): TextureArrayManifest | undefined;
export declare function getLayers(texture: any): string[];
/** The sheet cell a layer was cut from, when it was cut from one. */
export declare function cellAt(texture: any, layerIndex: number): TextureArrayCell | undefined;
/** Whether an array uses a texture, as a layer of its own or as a sliced sheet. */
export declare function usesTexture(array: any, uuid: string): boolean;
/** Creates an empty one-layer array, so the asset exists before layers are added. */
export declare function createEmptyTextureArray(manifest: TextureArrayManifest): DataArrayTexture;
export type TextureArrayDeps = {
    resolveTexture: (uuid: string) => Promise<Texture | undefined>;
    maxTextureSize?: number;
    warn?: (message: string) => void;
};
export declare function imageSizeOf(texture: Texture | undefined): {
    width: any;
    height: any;
} | undefined;
/** Builds (or rebuilds) the GPU texture for a manifest.
 *  Missing layers become a placeholder, so stored layer indices never shift. */
export declare function buildTextureArray(manifest: TextureArrayManifest, deps: TextureArrayDeps): Promise<DataArrayTexture>;
export declare const TextureArray: {
    resolveSettings: typeof resolveSettings;
    createManifest: typeof createTextureArrayManifest;
    getManifest: typeof getManifest;
    getLayers: typeof getLayers;
    createEmpty: typeof createEmptyTextureArray;
    sizeOf: typeof imageSizeOf;
    build: typeof buildTextureArray;
    isSwatch: typeof isSwatchLayer;
    normalizeSwatch: typeof normalizeSwatch;
    /** Whether a layer entry is a sheet to cut into one layer per cell. */
    isSliceLayer: typeof isSliceLayer;
    resolveSlice: typeof resolveSlice;
    layerCountOf: typeof layerCountOf;
    sheetGrid: typeof sheetGrid;
    detectSheetGrid: typeof detectSheetGrid;
    cellAt: typeof cellAt;
    usesTexture: typeof usesTexture;
    /** Appends any colour a palette does not have yet, and answers the layer of each one. */
    addSwatches: typeof addSwatchLayers;
};
export {};
