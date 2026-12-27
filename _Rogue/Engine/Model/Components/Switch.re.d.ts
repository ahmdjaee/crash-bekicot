import * as RE from '../../../rogue-engine';
import * as THREE from 'three';
/**
 * A built-in component that switches between a set of objects,
 * activating one at a time by visibility or enabled state.
 */
export default class Switch extends RE.Component {
    static isInternalComponent: boolean;
    /** Toggle mode: `"visible"` or `"enabled"`. */
    mode: string;
    /** Inspector select options for mode. */
    modeOptions: {
        name: string;
        value: string;
    }[];
    /** Explicit list of objects to switch between. */
    objects: THREE.Object3D[];
    private _selected;
    /** The currently selected option (`"NONE"`, `"FIRST"`, index, or name). */
    get selected(): string;
    set selected(value: string);
    /** Inspector select options. */
    selectedOptions: {
        name: string;
        value: string;
    }[];
    /** Returns the configured objects, or the object's children when none are set. */
    getTargets(): THREE.Object3D[];
    /** Builds select options from the targets. */
    getSelectedOptions(): {
        name: string;
        value: string;
    }[];
    awake(): void;
    /** Parses the selected value and calls {@link Switch.select}. */
    applySelection(): void;
    /**
     * Activates a single target by index, name, `"FIRST"`, or `"NONE"`.
     */
    select(nameOrIndex: number | string): void;
    private setAllInactive;
    private activate;
}
