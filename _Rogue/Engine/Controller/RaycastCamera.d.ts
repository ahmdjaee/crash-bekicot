/** The camera a ray needs for sprites. Set by the engine once a scene is running. */
export declare function setRaycastCameraProvider(provider: () => any): void;
/** Gives every world-space ray the camera sprite hit-testing needs.
  Without it, one sprite in a scene turns any such ray into a TypeError. */
export declare function patchRaycasterCamera(): void;
