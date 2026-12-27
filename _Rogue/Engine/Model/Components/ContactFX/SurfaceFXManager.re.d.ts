import * as RE from '../../../../rogue-engine';
import * as THREE from 'three';
export default class SurfaceFXManager extends RE.Component {
    static isInternalComponent: boolean;
    /** Fallback contact prefab for a surface with no match in `contacts`.
      Empty = surfaces without a tag produce no contact FX. */
    defaultContact: RE.Prefab;
    /** Map of tag name to contact prefab, spawned when a surface with that tag is hit.
      Falls back to `defaultContact` for untagged surfaces. */
    contacts: {
        [name: string]: RE.Prefab;
    };
    /** Direct lookup of a contact prefab by name. */
    getContact(name: string): RE.Prefab | undefined;
    /** Resolve the contact prefab for a surface object by walking its ancestors for tags. */
    getContactFor(object: THREE.Object3D): RE.Prefab | undefined;
    /** Default: instantiate the contact prefab for a surface, orient it to the normal,
      and play it. */
    playContact(object: THREE.Object3D, point: THREE.Vector3, normal?: THREE.Vector3, intensity?: number): THREE.Object3D | undefined;
}
