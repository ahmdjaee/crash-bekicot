// Comprehensive 15-Race Headless Physics & AI Simulation Verifier (ALL 5 Tracks x 3 Difficulties!)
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
      export { default as BekicotItemSystem } from "./Assets/Components/BekicotItemSystem.re.ts";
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
            export const isDev = () => false;
            export const getStaticPath = (p) => p;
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

console.log(`=== ${sim.TRACK_LIST.length * 3}-RACE HEADLESS VERIFICATION (${sim.TRACK_LIST.length} Tracks x 3 Difficulties, ${LAPS} Laps each) ===`);
let totalIceTriggers = 0;
let totalWaterTriggers = 0;
let totalTunnelTriggers = 0;
let totalBridgeTriggers = 0;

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

    let maxLat = 0, maxAirY = 0, airTricks = 0, boosts = 0, iceTicks = 0, waterTicks = 0, tunnelTicks = 0, bridgeTicks = 0;
    const cb = {
      onBoost: () => { boosts++; },
      onAirTrick: () => { airTricks++; },
      onLapComplete: (k, newLap) => {
        if (newLap > LAPS && k.finishTime === null) k.finishTime = t;
      },
    };

    let t = 0;
    const maxT = Math.max(220, Math.ceil((track.trackLen * LAPS) / 22));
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
        if (k.inWater) waterTicks++;
        if (k.inTunnel) tunnelTicks++;
        if (k.onBridge) bridgeTicks++;
        maxLat = Math.max(maxLat, Math.abs(k.lateral));
        maxAirY = Math.max(maxAirY, k.airY);
      }
      sim.resolveKartCollisions(racers, DT, t, cb, track);
    }

    const allFinished = racers.every((r) => r.finishTime !== null);
    const mean = racers.reduce((a, r) => a + (r.finishTime || 999), 0) / racers.length;
    avgFinish[diffId] = mean;
    totalIceTriggers += iceTicks;
    totalWaterTriggers += waterTicks;
    totalTunnelTriggers += tunnelTicks;
    totalBridgeTriggers += bridgeTicks;
    const extras = [
      iceTicks ? `ice=${iceTicks}` : "",
      waterTicks ? `water=${waterTicks}` : "",
      tunnelTicks ? `tunnel=${tunnelTicks}` : "",
      bridgeTicks ? `bridge=${bridgeTicks}` : "",
    ].filter(Boolean).join(" ");
    console.log(
      `  [${diffId.padEnd(6)}] ok=${allFinished} avg=${mean.toFixed(1)}s | maxLat=${maxLat.toFixed(1)}/${track.half}m | maxAirY=${maxAirY.toFixed(2)}m | tricks=${airTricks} | boosts=${boosts}${extras ? ` | ${extras}` : ""}`
    );
    if (!allFinished) throw new Error(`DNF on ${trackDef.id} (${diffId})`);
  }

  if (!(avgFinish.easy > avgFinish.normal && avgFinish.normal > avgFinish.hard)) {
    throw new Error(`Difficulty ordering broken on ${trackDef.id}: ${JSON.stringify(avgFinish)}`);
  }
}

if (totalIceTriggers === 0) throw new Error("Expected Puncak Salju ice zones to trigger during simulation!");
if (totalWaterTriggers === 0) throw new Error("Expected Ngarai Tirta water crossing to trigger during simulation!");
if (totalTunnelTriggers === 0) throw new Error("Expected Ngarai Tirta tunnels to trigger during simulation!");
if (totalBridgeTriggers === 0) throw new Error("Expected Ngarai Tirta bridges to trigger during simulation!");
console.log(`\nALL ${sim.TRACK_LIST.length * 3} RACES PASSED 100%! (ice=${totalIceTriggers}, water=${totalWaterTriggers}, tunnel=${totalTunnelTriggers}, bridge=${totalBridgeTriggers})`);

// --- ITEM SYSTEM (7 ITEMS) & BIOME HAZARDS (5 TRACKS) HEADLESS VERIFICATION ---
console.log("\n=== 7-ITEM ARSENAL & 5-BIOME HAZARD VERIFICATION ===");
const itemScene = new THREE.Scene();
const itemSys = new sim.BekicotItemSystem();
itemSys.object3d = itemScene;
// Inject scene container directly for headless test
itemSys.fxGroup = new THREE.Group();
itemSys.hazardGroup = new THREE.Group();
itemScene.add(itemSys.fxGroup);
itemScene.add(itemSys.hazardGroup);

const metrics = { explosions: 0, rocketTrails: 0, fuseSparks: 0, oilSplashes: 0, boostIgnitions: 0, lightningStrikes: 0, shieldBreaks: 0, sporePuffs: 0 };
const itemCb = {
  onExplosion: () => { metrics.explosions++; },
  onRocketTrail: () => { metrics.rocketTrails++; },
  onFuseSparks: () => { metrics.fuseSparks++; },
  onOilSplash: () => { metrics.oilSplashes++; },
  onBoostIgnition: () => { metrics.boostIgnitions++; },
  onLightningStrike: () => { metrics.lightningStrikes++; },
  onShieldBreak: () => { metrics.shieldBreaks++; },
  onSporePuff: () => { metrics.sporePuffs++; },
};

const pantaiTrack = sim.getTrackSpline("pantai");
const testRacers = sim.BEKICOT_CHARACTERS.map((char, idx) => {
  const k = sim.createKartState(char.id, idx === 0, char, new THREE.Group());
  sim.placeKartOnGrid(k, pantaiTrack, idx);
  return k;
});

// 1. Test boost3 (3 charges -> 0)
testRacers[0].item = "boost3";
testRacers[0].itemCharges = 3;
itemSys.useItem(testRacers[0], testRacers, itemCb);
if (testRacers[0].itemCharges !== 2 || testRacers[0].item !== "boost3") throw new Error("boost3 charge decrement failed!");
itemSys.useItem(testRacers[0], testRacers, itemCb);
itemSys.useItem(testRacers[0], testRacers, itemCb);
if (testRacers[0].item !== null || testRacers[0].itemCharges !== 0) throw new Error("boost3 exhaustion failed!");

// 2. Test oil + missile + TNT forward throw + TNT backward drop + shield + storm!
testRacers[0].item = "oil";
itemSys.useItem(testRacers[0], testRacers, itemCb);
testRacers[0].item = "missile";
itemSys.useItem(testRacers[0], testRacers, itemCb);
testRacers[0].item = "tnt";
itemSys.useItem(testRacers[0], testRacers, itemCb, false); // forward throw
testRacers[0].item = "tnt";
itemSys.useItem(testRacers[0], testRacers, itemCb, true); // backward drop
testRacers[1].item = "shield";
itemSys.useItem(testRacers[1], testRacers, itemCb); // shield protects racer 1 from storm!
testRacers[0].item = "storm";
itemSys.useItem(testRacers[0], testRacers, itemCb);

// Step 3.5s to verify missile trail, TNT arc+bounce+detonation, and storm telegraph+strike+shield block!
for (let i = 0; i < 210; i++) {
  itemSys.stepItems(DT, testRacers, pantaiTrack, tuning, itemCb);
}
if (metrics.boostIgnitions < 3) throw new Error("Expected >=3 boost ignitions!");
if (metrics.oilSplashes < 1) throw new Error("Expected oil splash FX!");
if (metrics.rocketTrails < 1) throw new Error("Expected rocket contrail FX!");
if (metrics.fuseSparks < 1) throw new Error("Expected TNT fuse sparks!");
if (metrics.explosions < 1) throw new Error("Expected TNT/missile explosion!");
if (metrics.lightningStrikes < 3) throw new Error(`Expected 3 lightning strikes, got ${metrics.lightningStrikes}`);
if (metrics.shieldBreaks < 1) throw new Error("Expected shielded rival to block storm strike!");
if (!(testRacers[2].shockTime > 0)) throw new Error("Expected unprotected rival to be shocked by storm!");

// 3. Verify biome track hazards are disabled by default across all 5 tracks
for (const td of sim.TRACK_LIST) {
  const tr = sim.getTrackSpline(td.id);
  itemSys.buildBiomeHazards(tr);
  if (itemSys.hazards.length !== 0) throw new Error(`Expected biome hazards to be disabled on ${td.id}, got ${itemSys.hazards.length}`);
}

// 4. Verify natural OBB kart-to-kart collisions (gentle rub stays planted, rear-end transfers forward speed cleanly, zero invisible side forcefield!)
{
  const kA = sim.createKartState("a", true, sim.BEKICOT_CHARACTERS[0], new THREE.Group());
  const kB = sim.createKartState("b", false, sim.BEKICOT_CHARACTERS[1], new THREE.Group());
  // 4A. Side-by-side at 2.45m apart (outside 2*1.08=2.16m tire width, inside old 2.76m circle!) -> must NOT collide!
  kA.pos.set(0, 0, 0); kB.pos.set(2.45, 0, 0); kA.heading = 0; kB.heading = 0; kA.speed = 26; kB.speed = 26;
  let hits = 0;
  sim.resolveKartCollisions([kA, kB], DT, 1.0, { onKartBump: () => { hits++; } });
  if (hits !== 0) throw new Error("OBB should not collide across empty side gap!");

  // 4B. Gentle side-by-side fender brush (2.02m apart, gentle 0.8 m/s closing) -> smooth lateral nudge, NO air-launch, NO pinball blast!
  kA.pos.set(0, 0, 0); kB.pos.set(2.02, 0, 0); kA.bumpVx = 0.8; kB.bumpVx = 0; kA.grounded = true; kB.grounded = true;
  sim.resolveKartCollisions([kA, kB], DT, 2.0, { onKartBump: () => { hits++; } });
  if (!kA.grounded || !kB.grounded) throw new Error("Gentle side brush must NOT launch karts into the air!");
  if (Math.abs(kA.bumpVx) > 4.5 || Math.abs(kB.bumpVx) > 4.5) throw new Error(`Gentle side brush pinballed too hard: ${kA.bumpVx}, ${kB.bumpVx}`);

  // 4C. Rear-ending (kart A directly behind slower kart B at 3.0m < 3.24m bumper length) -> smooth forward momentum transfer!
  kA.pos.set(0, 0, 3.0); kB.pos.set(0, 0, 0); kA.heading = 0; kB.heading = 0; kA.speed = 32; kB.speed = 22;
  kA.bumpVx = kA.bumpVz = kB.bumpVx = kB.bumpVz = 0; kA.bumpCd = kB.bumpCd = 0;
  sim.resolveKartCollisions([kA, kB], DT, 3.0, { onKartBump: () => { hits++; } });
  if (!(kB.speed > 23.0 && kA.speed < 31.0 && kA.speed > 20.0)) {
    throw new Error(`Rear-end momentum transfer failed: kA.speed=${kA.speed}, kB.speed=${kB.speed}`);
  }
  console.log(`OBB KART COLLISIONS VERIFIED! (gentleBumpVx=${kB.bumpVx.toFixed(2)}, rearEndSpeeds=${kA.speed.toFixed(1)}/${kB.speed.toFixed(1)})`);
}
itemSys.onRemoved();
console.log(`ALL 7 ITEMS VERIFIED & BIOME HAZARDS CLEANLY DISABLED! (${JSON.stringify(metrics)})`);
