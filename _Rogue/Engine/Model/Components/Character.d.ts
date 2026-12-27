import * as RE from '../../../rogue-engine';
/** Adds health, shield, armor and stamina, plus regen and damage helpers, to an object. */
export default class Character extends RE.Component {
    static isInternalComponent: boolean;
    /** Global armor curve constant: mitigation is armor / (armor + armorConstant). */
    static armorConstant: number;
    /** Lookup of the team ids, to reference teams in code: `Character.team.Team1`.
      Pass them to `setFriendly(Character.team.Team1, Character.team.Team2)`. */
    static team: {
        Team1: string;
        Team2: string;
        Team3: string;
        Team4: string;
        Team5: string;
        Team6: string;
    };
    /** The team this character belongs to. Same or friendly teams take no damage
      while friendly fire is left at the default "None". */
    team: "Team1" | "Team2" | "Team3" | "Team4" | "Team5" | "Team6";
    teamOptions: {
        name: string;
        value: string;
    }[];
    /** Maximum health. */
    hp: number;
    /** Maximum shield. */
    shield: number;
    /** Flat damage reduction applied to health. */
    armor: number;
    /** Maximum stamina. */
    stamina: number;
    /** Health regenerated per second. */
    hpRegen: number;
    /** Shield regenerated per second. */
    shieldRegen: number;
    /** Stamina regenerated per second. */
    staminaRegen: number;
    /** Delay before health regen starts. */
    hpRegenWait: number;
    /** Delay before shield regen starts. */
    shieldRegenWait: number;
    /** Delay before stamina regen starts. */
    staminaRegenWait: number;
    /** Current health. */
    curHP: number;
    /** Current shield. */
    curShield: number;
    /** Current stamina. */
    curStamina: number;
    curHpRegenWait: number;
    curShieldRegenWait: number;
    curStaminaRegenWait: number;
    afterUpdate(): void;
    /** Deducts stamina and resets its regen delay. */
    spendStamina(amount: number): void;
    /** Adds stamina, clamped to max. */
    recoverStamina(amount: number): void;
    /** Adds shield, clamped to max. */
    recoverShield(amount: number): void;
    /** Adds health, clamped to max. */
    heal(amount: number): void;
    /** Applies damage to the shield first, then to armor-mitigated health.
      Omit `attackerTeam` to skip the friendly fire check. */
    applyDamage(damage: number, attackerTeam?: string): void;
    /** Who may damage this character: "None" hostiles only, "Friendly" plus friendlies,
      "All" everyone including teammates. Checked in `applyDamage` when a team is passed. */
    static friendlyFire: "None" | "Friendly" | "All";
    /** Friendly teams of each team. Everyone else is hostile (non-friendly). */
    static friendlies: Map<string, Set<string>>;
    /** The friendly teams of a team, creating its entry on first use. */
    static getFriendlies(team: string): Set<string>;
    /** Makes the given teams friendly with each other. Additive and symmetric,
      so repeating a team adds nothing and earlier friendlies are kept. */
    static setFriendly(...teams: string[]): void;
    /** Removes the friendly relationship among the given teams, which makes them hostile. */
    static setHostile(...teams: string[]): void;
    /** True when both teams are friendly, or are the same team. */
    static areFriendly(teamA: string, teamB: string): boolean;
    /** True when the teams are not friendly (hostile). */
    static areHostile(teamA: string, teamB: string): boolean;
    /** True when this character's team is friendly with `target`'s team. */
    isFriendly(target: string | Character): boolean;
    /** True when this character's team is hostile to `target`'s team. */
    isHostile(target: string | Character): boolean;
}
