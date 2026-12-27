// Comprehensive 12-Race Headless Physics & AI Simulation Verifier (ALL 4 Tracks x 3 Difficulties!)
import * as THREE from "three";
import esbuild from "esbuild";
import path from "path";
import fs from "fs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

const res = await esbuild.build({
  stdin: {
    contents: `
      export * from "./Assets/Scripts/BekicotConfig.ts";
      export * from "./Assets/Scripts/TrackSpline.ts";
      export * from "./Assets/Scripts/BekicotKartPhysics.ts";
      export { computeAIInput } from "./Assets/Components/BekicotRivalAI.re.ts";
    `,
    resolveDir: ROOT,
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "node",
  external: ["three"],
  plugins: [
    {
      name: "stub-rogue",
      setup(build) {
        build.onResolve({ filter: /^rogue-engine$/ }, () => ({ path: "rogue-engine", namespace: "stub" }));
        build.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
          contents: `
            export class Component { object3d = null; }
            export const registerComponent = (cls) => cls;
            const noop = () => () => {};
            export const props = new Proxy({}, { get: () => noop });
            export const Runtime = { deltaTime: 1/60, scene: null, camera: null };
          `,
          loader: "js",
        }));
      },
    },
  ],
  write: false,
});

const tmpMod = path.join(ROOT, "scripts/.sim-bundle.mjs");
fs.writeFileSync(tmpMod, res.outputFiles[0].text);
const sim = await import(tmpMod);
fs.unlinkSync(tmpMod);

const tuning = sim.DEFAULT_PHYSICS_TUNING;
const DT = 1 / 60;
const LAPS = 4;

console.log("=== 12-RACE HEADLESS VERIFICATION (4 Tracks x 3 Difficulties, 4 Laps each) ===");
let totalIceTriggers = 0;

for (const trackDef of sim.TRACK_LIST) {
  const track = sim.getTrackSpline(trackDef.id);
  console.log(`\n--- ${trackDef.name} (${trackDef.id}, len=${track.trackLen.toFixed(1)}m, width=${track.width}m) ---`);
  const avgFinish = {};

  for (const diffId of ["easy", "normal", "hard"]) {
    const diffCfg = sim.DIFFICULTIES[diffId];
    const racers = sim.BEKICOT_CHARACTERS.map((char, idx) => {
      const k = sim.createKartState(char.id, idx === 0, char, new THREE.Group());
      sim.placeKartOnGrid(k, track, idx);
      k.seed = 0.2 + idx * 0.2;
      k.aiLane = (idx - 1.5) * 2.0;
      k.startDelay = 0.1;
      return k;
    });

    let maxLat = 0, maxAirY = 0, airTricks = 0, boosts = 0, iceTicks = 0;
    const cb = {
      onBoost: () => { boosts++; },
      onAirTrick: () => { airTricks++; },
      onLapComplete: (k, newLap) => {
        if (newLap > LAPS && k.finishTime === null) k.finishTime = t;
      },
    };

    let t = 0;
    const maxT = 220;
    while (t < maxT && racers.some((r) => r.finishTime === null)) {
      t += DT;
      const pProg = racers[0].progress;
      for (const k of racers) {
        if (k.finishTime !== null) continue;
        const inp = sim.computeAIInput(k, track, diffCfg, pProg, racers, [], [], DT);
        sim.stepKartPhysics(k, track, inp, tuning, DT, t, cb);
        if (k.boostTime <= 0 && k.aiTop !== null && k.speed > k.aiTop) {
          k.speed += (k.aiTop - k.speed) * Math.min(1, 3.2 * DT);
        }
        if (Number.isNaN(k.pos.x) || Number.isNaN(k.pos.z) || Number.isNaN(k.worldY)) {
          throw new Error(`NaN on ${trackDef.id}/${diffId} ${k.name} at t=${t}`);
        }
        if (k.onIce) iceTicks++;
        maxLat = Math.max(maxLat, Math.abs(k.lateral));
        maxAirY = Math.max(maxAirY, k.airY);
      }
      sim.resolveKartCollisions(racers, DT, t, cb);
    }

    const allFinished = racers.every((r) => r.finishTime !== null);
    const mean = racers.reduce((a, r) => a + (r.finishTime || 999), 0) / racers.length;
    avgFinish[diffId] = mean;
    totalIceTriggers += iceTicks;
    console.log(
      `  [${diffId.padEnd(6)}] ok=${allFinished} avg=${mean.toFixed(1)}s | maxLat=${maxLat.toFixed(1)}/${track.half}m | maxAirY=${maxAirY.toFixed(2)}m | tricks=${airTricks} | boosts=${boosts}${iceTicks ? ` | iceTicks=${iceTicks}` : ""}`
    );
    if (!allFinished) throw new Error(`DNF on ${trackDef.id} (${diffId})`);
  }

  if (!(avgFinish.easy > avgFinish.normal && avgFinish.normal > avgFinish.hard)) {
    throw new Error(`Difficulty ordering broken on ${trackDef.id}: ${JSON.stringify(avgFinish)}`);
  }
}

if (totalIceTriggers === 0) throw new Error("Expected Puncak Salju ice zones to trigger during simulation!");
console.log(`\nALL 12 RACES PASSED 100%! (Ice zone ticks verified: ${totalIceTriggers})`);
