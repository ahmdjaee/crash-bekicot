import { Mesh, Object3D } from 'three';
/** A mesh a palette swatch can stand in for. */
export type PaletteTarget = {
    object: Mesh;
    material: any;
    /** The layer key: the colour itself, so a later collapse never renumbers it. */
    swatch: string;
    /** Everything a swatch cannot carry. Only like shapes collapse together. */
    shape: string;
};
/** Everything about a material a colour swatch cannot carry, as a key to group by.
 *  Undefined for a material a swatch cannot stand in for, like one with a texture. */
export declare function paletteShape(material: any): string | undefined;
/** The swatch key for a material that is only a colour, or `undefined` when it is more.
 *  The colour is the key, so a new swatch never renumbers the ones already there. */
export declare function paletteSwatch(material: any): string | undefined;
/** The meshes under these objects whose material a swatch can stand in for.
 *  A subtree is walked, since a selection is usually a group. */
export declare function paletteTargets(objects: Object3D[]): PaletteTarget[];
export declare const Palette: {
    shape: typeof paletteShape;
    swatch: typeof paletteSwatch;
    targets: typeof paletteTargets;
};
