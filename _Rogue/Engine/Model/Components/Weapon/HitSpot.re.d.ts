import * as RE from '../../../../rogue-engine';
/**
 * A hit region on a damageable object that multiplies incoming damage. Place on
 * sub-objects (head, limbs, ...) to give body parts different damage factors;
 * the nearest ancestor {@link RE.Character} receives the applied damage.
 */
export default class HitSpot extends RE.Component {
    static isInternalComponent: boolean;
    /** Damage multiplier applied to hits on this spot. */
    multiplier: number;
    /** Applies `damage * multiplier` to the nearest Character in an ancestor. */
    applyDamage(damage: number, attackerTeam?: string): void;
}
