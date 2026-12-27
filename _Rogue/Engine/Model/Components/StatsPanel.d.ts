import * as RE from '../../../rogue-engine';
import Stats from 'three/examples/jsm/libs/stats.module';
/** Shows a three.js performance monitor (FPS, frame time) in the runtime UI. */
export default class StatsPanel extends RE.Component {
    static isInternalComponent: boolean;
    /** The three.js performance monitor instance. */
    stats: Stats;
    /** Draw calls and triangles per frame, read straight off the renderer.
      Click the panel to cycle to them. */
    private draws;
    private tris;
    /** JS heap in use, from the browser's own counter. */
    private memory;
    start(): void;
    update(): void;
}
