import { BufferGeometry, Material, Object3D, Texture, Vector4 } from 'three';
/** Which tile an object renders: a layer index, or a layer texture's uuid. */
export type TileRef = number | string;
/** Per-object tile per material slot, e.g. `{ map: 2, normalMap: 1 }`. */
export type TileRefs = {
    [slot: string]: TileRef;
};
/** Mirror of an object's frames, one flag per axis. */
export type Flip = {
    x: boolean;
    y: boolean;
};
type SlotState = {
    array: Texture;
    /** offset.xy + repeat.zw, per layer, taken from the layer's own texture. */
    layerUv: Vector4[];
};
type MaterialState = {
    slots: {
        [slot: string]: SlotState;
    };
    /** A geometry with baked tangents has been seen for this material. */
    hasTangents?: boolean;
    /** A geometry without them has been seen, so the derivative frame is the safe answer. */
    missingTangents?: boolean;
};
declare function isSupportedSlot(slot: string): boolean;
/** Unknown slots sort after the known ones. */
declare function slotRank(slot: string): number;
/** Names carried by the injected shader, one set per slot. */
declare function layerAttribute(slot: string): string;
declare function arrayLayerCount(array: Texture | undefined): number;
/** A tile ref as a layer index that cannot point outside the array. */
declare function clampLayer(array: Texture | undefined, ref: TileRef | undefined): number;
/** Points a material slot at a texture array instead of a single texture. */
declare function apply(material: Material, slot: string, arrayTexture: Texture): MaterialState | undefined;
/** Repairs objects whose geometry is missing the attribute for a slot they use.
 *  Returns the paths repaired, the incomplete ones, and the ones on layer 0. */
export declare function audit(root?: Object3D): {
    repaired: string[];
    incomplete: string[];
    defaulted: string[];
};
/** Runs the audit once, on the frame after a material gained or lost a slot.
 *  The flag is only set by `apply` and `remove`, so the walk is not per frame. */
export declare function tick(root?: Object3D): void;
/** Detaches one slot's array, or every slot when no slot is given. */
declare function remove(material: Material, slot?: string): void;
/** Slot -> array uuid recorded on the material, including the older single-key form. */
declare function referencedArrays(material: Material): {
    [slot: string]: string;
};
/** Accepts the current slot map and the older single-tile value. */
declare function normalizeTiles(value: any): TileRefs;
/** Reads the tiles an object renders: `{ map: 2, normalMap: 1 }`. */
declare function getTiles(object: Object3D): TileRefs;
/** Declares the layer an object renders from, per slot. */
declare function setTiles(object: Object3D, tiles: TileRefs | undefined): void;
/** Swaps a material's texture slots for array lookups, so each object picks a layer.
 *  A uuid per slot sits on the material, a tile per slot on the object. */
export declare const TileSelection: {
    /** Patches `material` so `slot` is sampled from `arrayTexture`. */
    apply: typeof apply;
    /** Detaches one slot's array, or every slot when no slot is given. */
    remove: typeof remove;
    /** Slot -> array uuid as stored on the material, including legacy materials. */
    referencedArrays: typeof referencedArrays;
    isSupportedSlot: typeof isSupportedSlot;
    slotRank: typeof slotRank;
    normalizeTiles: typeof normalizeTiles;
    /** Declares which layer an object renders per slot. */
    setTiles: typeof setTiles;
    /** Releases the tiled objects of a scene that is being thrown away. Without this the
      bookkeeping keeps every retired scene alive, since those objects keep their parents. */
    forget(root: Object3D): void;
    /** Installs an object's own tiles onto the geometry it has now, for a whole subtree. */
    refresh(root: Object3D): void;
    /** Moves objects naming one of `array`'s layers onto a new key, and returns how many.
     *  A stale key resolves to layer 0, so an edited layer would silently repaint. */
    retile(root: Object3D, array: Texture, from: TileRef, to: TileRef): number;
    /** Declares which layer an object renders in one slot. */
    setTile(object: Object3D, slot: string, ref: TileRef | undefined): void;
    getTiles: typeof getTiles;
    /** Mirrors the frames an object samples, one axis at a time.
     *  Per object, so a flip never reaches another object on the same quad or geometry. */
    setFlip(object: Object3D, flip: Flip | undefined): void;
    /** The geometry a mesh samples from: the original, not the per-tile clone.
     *  Batching groups by this, so two objects on different tiles can share a batch.
     *  A flipped object hands back the mirrored base, so its batch draws the mirror too. */
    baseGeometry(object: Object3D): BufferGeometry | undefined;
    /** The layer each array-driven slot of the material samples, clamped to the array. */
    layersOf(object: Object3D): {
        [slot: string]: number;
    };
    /** How many layers an array holds. */
    layerCount: typeof arrayLayerCount;
    /** Installs tiles a late-patched material missed. Returns the paths it repaired. */
    audit: typeof audit;
    /** Runs the audit once, on the frame after a material gained or lost a slot. */
    tick: typeof tick;
    /** The vertex attribute a slot's tile is read from.
     *  A batch supplies it per instance: 4 bytes per object, not per vertex. */
    tileAttribute: typeof layerAttribute;
    /** A tile ref as a layer index that cannot point outside the array. */
    clampLayer: typeof clampLayer;
};
export {};
