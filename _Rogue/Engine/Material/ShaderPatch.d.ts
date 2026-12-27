import { Material } from 'three';
/**
 * One owner of a material's shader hook, however many systems want to patch it.
 *
 * `material.onBeforeCompile` is a single slot and assigning it is last-one-wins, so two systems that
 * patch the same material - texture arrays and cascaded shadows, say - would each silently disable the
 * other, and a game that patches a shader of its own would disable both. This module keeps the list.
 *
 * The rules it enforces:
 *
 * - The material's own hook always runs first. Whatever was in the slot when the first system attached
 *   is kept as the base, whether that is a game's patch, a loader's, or a third party's.
 * - Anything assigned to the slot later is adopted as the new base and stacked underneath, so an
 *   assignment made after the fact is repaired rather than obeyed. The comparison is on the function's
 *   source, which is also what three keys programs by, so a fresh closure with an unchanged body is
 *   not a change and recompiles nothing.
 * - Contributors run in `order`, lowest first, so the result does not depend on which system loaded
 *   first.
 * - `customProgramCacheKey` is composed from every contributor's `key()`, plus the base's. three caches
 *   compiled programs by that string, so a contributor whose output depends on a setting has to say so
 *   in `key()` or two materials can be handed each other's program.
 *
 * A contributor is a plain object and can be removed without touching the others.
 */
export type PatchContributor = {
    /** Stable name: used for ordering, for removal, and as part of the program cache key. */
    id: string;
    /** Lower runs first. Defaults to 0. */
    order?: number;
    /** Injects into the shader three is about to compile. */
    hook(shader: any, material: Material): void;
    /** Everything about this contributor's output the compile depends on. */
    key?(material: Material): string;
};
/**
 * Claims the material's shader hook for `contributor`, adding it to whatever is already attached.
 *
 * The first contributor captures the material's own hook and key. Later contributors join the same
 * stack, so a material can carry several engine patches and a game's own at once.
 */
export declare function attach(material: Material, contributor: PatchContributor): void;
/**
 * Removes one contributor. The material keeps the others, and the slot is handed back only when the
 * last one leaves.
 */
export declare function detach(material: Material, id: string): void;
/**
 * Re-reads a contributor's `key()` after its state changed, and recompiles only if the composed key
 * actually differs.
 *
 * A contributor's injected source has to be a function of its `key()` for this to be safe: if the
 * source changes while the key does not, three will hand back the program it already compiled.
 */
export declare function refresh(material: Material): void;
/**
 * Settles every attached material, immediately before the draw.
 *
 * Materials rather than objects, so this is a handful of identity comparisons per frame rather than a
 * scene walk. The only work it does is on the frame after something else assigned the slot.
 */
export declare function sync(): void;
/** What is patching this material, in the order it runs. For diagnostics. */
export declare function contributors(material: Material): string[];
export declare const ShaderPatch: {
    attach: typeof attach;
    detach: typeof detach;
    refresh: typeof refresh;
    sync: typeof sync;
    contributors: typeof contributors;
};
