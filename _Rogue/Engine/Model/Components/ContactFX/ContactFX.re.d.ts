import * as RE from '../../../../rogue-engine';
import * as THREE from 'three';
export default class ContactFX extends RE.Component {
    static isInternalComponent: boolean;
    sfx: THREE.PositionalAudio;
    volume: number;
    life: number;
    sustained: boolean;
    play(intensity?: number): void;
    stop(): void;
}
