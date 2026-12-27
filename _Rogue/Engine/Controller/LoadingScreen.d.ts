/** What a screen is: three calls, whether it is the engine's own or yours. */
type Screen = {
    /** A load that wants a screen has begun. `name` is the scene being loaded, if any. */
    show(name?: string): void;
    /** The scene is up and running, so there is nothing left to cover. */
    hide(): void;
    /** How many of the scene's models are built, out of how many it has. */
    progress(loaded: number, total: number): void;
};
/** The loading screen: one object with everything a screen needs.
  The engine shows its own, filling the element the game is drawn in. */
export declare const LoadingScreen: {
    /** Shows the screen, and waits for it to be painted before returning.
      A load that follows does not yield, so the screen needs a painted frame first. */
    show(name?: string): Promise<void>;
    /** Takes the screen down, once the scene is running. */
    hide(): void;
    /** How far the load has got, forwarded to whichever screen is showing. */
    progress(loaded: number, total: number): void;
    /** Replaces the engine's screen with yours, or with `false` for no screen at all. */
    set(screen?: Screen | false): void;
    /** Whether a screen is showing right now. */
    readonly isShowing: boolean;
    /** Whether a screen of your own is set. */
    readonly hasCustom: boolean;
};
export {};
