import * as RE from '../../../../rogue-engine';
import * as THREE from 'three';
import Projectile from './Projectile.re';
/** Base weapon: fires {@link Projectile} prefabs from its barrels, manages the
  magazine, overheat and reload, and plays muzzle flash and audio. */
export default class Weapon extends RE.Component {
    static isInternalComponent: boolean;
    /** Fire behaviour while the trigger is held: 0 = Semi-Auto, 1 = Auto. */
    firingMode: number;
    firingModeOptions: string[];
    /** Damage applied per projectile hit. */
    damage: number;
    /** Projectiles fired per trigger pull. */
    shots: number;
    /** Random spread applied to each projectile's direction. */
    spread: number;
    /** Delay between shots while firing (ms). */
    fireRate: number;
    /** Prefab spawned per shot. It must carry a {@link Projectile} component. */
    projectilePrefab: RE.Prefab;
    /** Barrels projectiles and muzzle flashes spawn from. Empty = this object. */
    barrels: THREE.Object3D[];
    /** Whether all barrels fire at once or one at a time. */
    barrelFireMode: number;
    barrelFireModeOptions: string[];
    /** Prefab spawned as the muzzle flash on each firing barrel. */
    muzzleFlash: RE.Prefab;
    /** Scale applied to the muzzle flash instance. */
    muzzleFlashScale: THREE.Vector3;
    /** Roll (degrees) applied to the muzzle flash on each shot. */
    muzzleFlashRollDeg: number;
    /** Positional audio played on the firing barrel for each shot. */
    fireSFX: THREE.PositionalAudio;
    /** Random detune range (cents) applied to fireSFX per shot. */
    detuneRange: number;
    /** Rolloff factor of fireSFX (spatial attenuation with distance). */
    fireSFXRolloff: number;
    /** Positional audio played when a reload starts. */
    reloadSFX: THREE.PositionalAudio;
    /** Time a reload takes (ms). */
    reloadTime: number;
    /** Rounds per magazine. */
    magSize: number;
    /** Reserve rounds available across reloads. */
    totalRounds: number;
    /** Reserve rounds remaining. */
    curRounds: number;
    /** Rounds currently loaded in the magazine. */
    loadedRounds: number;
    /** Reload automatically when the trigger is pulled on an empty magazine. */
    autoReload: boolean;
    /** How sustained fire is limited: Rounds draws from a reloadable magazine, Overheat
      has endless rounds gated by heat, Rounds & Overheat does both. */
    magType: number;
    magTypeOptions: string[];
    /** Heat added per shot. */
    heatPerShot: number;
    /** Heat at which the weapon overheats and locks. */
    maxHeat: number;
    /** Heat cooled per second. */
    cooldownRate: number;
    /** Current heat level. */
    curHeat: number;
    /** Animation clips driving the weapon's view model (used by subclasses). */
    idleAnimation: THREE.AnimationClip;
    aimAnimation: THREE.AnimationClip;
    attackAnimation: THREE.AnimationClip;
    reloadAnimation: THREE.AnimationClip;
    /** Remaining time until the next shot is allowed (ms). */
    fireRateCounter: number;
    /** Remaining reload time (ms). Non-zero while reloading. */
    reloadCounter: number;
    /** True while the weapon is overheated (cannot fire). */
    overheated: boolean;
    /** Object holding the resolved aim point (world position). */
    aim: THREE.Object3D<THREE.Object3DEventMap>;
    /** Meshes ignored by aim and projectile raycasts. */
    ignore: Set<THREE.Object3D<THREE.Object3DEventMap>>;
    /** True while a reload is in progress. */
    get isReloading(): boolean;
    /** True when this weapon consumes rounds (magTypes Rounds and Rounds & Overheat). */
    get usesRounds(): boolean;
    /** True when this weapon is gated by heat (magTypes Overheat and Rounds & Overheat). */
    get usesOverheat(): boolean;
    /** True when the weapon can fire (cooldown, ammo, reload and overheat all allow it). */
    canShoot(): boolean;
    protected projectilesContainer: THREE.Object3D;
    private barrelNextIndex;
    private muzzleInstances;
    start(): void;
    /** Advances fire cooldown, reload, overheat and muzzle flash animation. */
    update(): void;
    /** Fires the weapon: consumes ammo and heat, spawns projectiles from the barrels,
      triggers the muzzle flash and plays the fire SFX. */
    shoot(refreshAim?: boolean): void;
    /** Starts a reload if reserve rounds exist and the magazine isn't full. */
    reload(): void;
    /** Casts a ray forward from the weapon and stores the first hit (filtered by
      {@link filterHits}) in `aim`. */
    setAim: () => void;
    /** Removes hits on ignored meshes and on live projectile instances. A batched hit
      reports the batch, so every hit is resolved to the mesh it stands for first. */
    filterHits(hits: THREE.Intersection[]): THREE.Intersection<THREE.Object3D<THREE.Object3DEventMap>>[];
    private isInsideProjectilesContainer;
    protected doIgnore: (object: THREE.Object3D) => void;
    /** Clears and rebuilds the meshes ignored by aim and projectile raycasts: the given
      objects, this weapon's own meshes and the muzzle flash instances. */
    setIgnoredMeshes(...ignored: THREE.Object3D[]): void;
    /** Team of the character firing this weapon, from the nearest ancestor Character. */
    get team(): string | undefined;
    /** Called when a spawned projectile hits something. Override to handle damage. */
    onHit: (projectile: Projectile, hits: THREE.Intersection[]) => void;
    /** Instantiates the projectile prefab at the barrel's world position and orientation,
      applies spread and wires the Projectile's onHit back to this weapon. */
    spawnProjectile(barrel: THREE.Object3D, refreshAim?: boolean): void;
    private getBarrelsToFire;
    private tickFireRate;
    private doReload;
    private tickOverheat;
    private rebuildMuzzleFlashInstances;
    private disposeMuzzleFlashInstances;
    private triggerMuzzleFlash;
    private animateMuzzleFlashes;
    onDisable(): void;
    onDestroy(): void;
}
