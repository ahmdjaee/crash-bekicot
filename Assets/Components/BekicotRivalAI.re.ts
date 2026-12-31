// Competitive Crash Bekicot AI: apex cornering, pad/crate targeting, oil dodging, drift & mid-air tricks
import * as RE from "rogue-engine";
import { AI_PROFILES, DifficultyConfig } from "../Scripts/BekicotConfig";
import { KartInput, KartState } from "../Scripts/BekicotKartPhysics";
import { TrackSplineData } from "../Scripts/TrackSpline";
import { CrateEntry, HazardAvoidPoint, OilEntry } from "./BekicotItemSystem.re";

export type AvoidableEntry = OilEntry | HazardAvoidPoint;

export function computeAIInput(
  k: KartState,
  track: TrackSplineData,
  diffCfg: DifficultyConfig,
  playerProgress: number,
  racers: KartState[],
  hazards: AvoidableEntry[],
  crates: CrateEntry[],
  dt: number
): KartInput {
  const N = track.N;
  const prof = AI_PROFILES[k.char.id] || AI_PROFILES.turbo;

  if (k.startDelay > 0) {
    k.startDelay = Math.max(0, k.startDelay - dt);
    return { steer: 0, gas: false, brake: false, drift: false };
  }

  const t0 = track.tangents[k.lastIdx];
  const tH = track.tangents[(k.lastIdx + 14) % N];
  const curveAhead = Math.abs(t0.x * tH.z - t0.z * tH.x);

  const segLen = (track.trackLen || N * 3) / N;
  let lookM = 10 + Math.abs(k.speed) * 0.42;
  if (curveAhead > 0.28) lookM = Math.min(lookM, 18);
  const look = Math.max(3, lookM / segLen);
  const nearWall = Math.abs(k.lateral) > track.half - 2.4;
  const ti = Math.floor((k.lastIdx + (nearWall ? 4 : look)) % N);

  if (k.laneLap !== k.lap) {
    k.laneLap = k.lap;
    k.laneVar = (Math.random() - 0.5) * 1.6;
  }
  const target = track.pts[ti];
  const gap0 = playerProgress - k.progress;

  // 1. Character-personalized apex corner-cutting & racing style!
  const style = k.char.personality.animStyle;
  let laneTarget = k.aiLane * 0.45 + k.laneVar * 0.4;
  if (style === "astro") {
    // Luna: playful energetic lane flow!
    laneTarget += Math.sin(k.progress * 0.14 + k.seed * 6) * 0.85;
  }
  const tA = track.tangents[k.lastIdx];
  const tB = track.tangents[(k.lastIdx + 10) % N];
  // Cross product tA.x * tB.z - tA.z * tB.x > 0 means turning RIGHT (toward +normal!)
  const turnSign = tA.x * tB.z - tA.z * tB.x;
  if (curveAhead > (style === "shinobi" ? 0.15 : 0.18)) {
    const apexRatio = style === "shinobi" ? 0.48 : style === "pirate" ? 0.36 : 0.42;
    laneTarget = Math.sign(turnSign || 0.01) * track.half * apexRatio;
  }

  // 2. Target boost pads & active item crates (Luna & Turbo actively hunt pads!)
  if (!nearWall) {
    const padLook = style === "astro" || style === "pro" ? 20 : 16;
    for (const p of track.pads) {
      const di = (p.idx - k.lastIdx + N) % N;
      if (di >= 3 && di <= padLook && Math.abs(k.lateral) < track.half * 0.70) {
        laneTarget = 0;
        break;
      }
    }
  }
  if (!nearWall && !k.item && k.roulette <= 0) {
    let bestDi = 99;
    let bestLatDist = 1e9;
    let chosenLat: number | null = null;
    for (const b of crates) {
      if (!b.active) continue;
      const di = (b.idx - k.lastIdx + N) % N;
      if (di < 3 || di > 15) continue;
      const bLat =
        (b.obj.position.x - track.pts[b.idx].x) * track.normals[b.idx].x +
        (b.obj.position.z - track.pts[b.idx].z) * track.normals[b.idx].z;
      const latDist = Math.abs(bLat - k.lateral);
      if (latDist >= track.half * 0.82) continue;
      if (di < bestDi || (di === bestDi && latDist < bestLatDist)) {
        bestDi = di;
        bestLatDist = latDist;
        chosenLat = bLat;
      }
    }
    if (chosenLat !== null) laneTarget = chosenLat;
  }

  // 3. Aggressive side-by-side body check & blocking (Kapten Karang loves to bully rivals!)
  if (!nearWall && racers.length > 1) {
    const checkRadius = style === "pirate" ? 7.8 : 6.5;
    for (const r of racers) {
      if (r === k || r.finishTime !== null) continue;
      const gapR = r.progress - k.progress;
      if (Math.abs(gapR) < 3.5) {
        const dR = Math.hypot(r.pos.x - k.pos.x, r.pos.z - k.pos.z);
        if (dR < checkRadius && Math.abs(r.lateral) < track.half - 2.2) {
          const aggrStrength = Math.min(1, prof.aggr * diffCfg.aggrMul * (style === "pirate" ? 0.90 : 0.75));
          laneTarget += (r.lateral - laneTarget) * aggrStrength;
          break;
        }
      }
      if (r.isPlayer && gap0 < -2 && gap0 > -24 && prof.def > 0.35 && curveAhead < 0.25) {
        laneTarget += (r.lateral - laneTarget) * Math.min(0.8, prof.def * diffCfg.aggrMul * 0.62);
      }
    }
  }

  // 4. Dodge oil puddles, armed TNT mines, and active dynamic biome hazards ahead
  if (hazards.length > 0) {
    const fx = -Math.sin(k.heading);
    const fz = -Math.cos(k.heading);
    for (const h of hazards) {
      const hx = "mesh" in h ? h.mesh.position.x : h.x;
      const hz = "mesh" in h ? h.mesh.position.z : h.z;
      const hr = "mesh" in h ? 2.2 : h.r;
      const odx = hx - k.pos.x;
      const odz = hz - k.pos.z;
      const lookDist = 18 + hr;
      if (odx * odx + odz * odz < lookDist * lookDist && odx * fx + odz * fz > 0) {
        const oLat =
          (hx - track.pts[k.lastIdx].x) * track.normals[k.lastIdx].x +
          (hz - track.pts[k.lastIdx].z) * track.normals[k.lastIdx].z;
        const margin = Math.max(3.4, hr + 1.4);
        if (Math.abs(oLat - laneTarget) < margin) {
          laneTarget = oLat > 0 ? Math.max(-track.half + 2.5, oLat - (margin + 0.9)) : Math.min(track.half - 2.5, oLat + (margin + 0.9));
        }
      }
    }
  }

  laneTarget = Math.max(-(track.half - 2.2), Math.min(track.half - 2.2, laneTarget));
  const tx = target.x + track.normals[ti].x * laneTarget;
  const tz = target.z + track.normals[ti].z * laneTarget;
  const dx = tx - k.pos.x;
  const dz = tz - k.pos.z;

  // -Z forward convention: heading = atan2(-dx, -dz); steer > 0 turns right (decreases heading)
  const want = Math.atan2(-dx, -dz);
  const curDir = k.heading + k.driftOffset;
  let diff = want - curDir;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  let steer = Math.max(-1, Math.min(1, -diff * 2.4));

  // Human-like mistake chance on easy/normal
  k.errCd = Math.max(0, k.errCd - dt);
  if (k.errT > 0) {
    k.errT = Math.max(0, k.errT - dt);
    steer *= 0.35;
  } else if (curveAhead > 0.38 && k.errCd <= 0 && k.spinTime <= 0 && diffCfg.errMul > 0) {
    if (Math.random() < prof.err * diffCfg.errMul * dt * 1.6) {
      k.errT = 0.55;
      k.errCd = 7;
    }
  }

  const needSlow = curveAhead > 0.38 && Math.abs(k.speed) > diffCfg.aiTop * 0.88 && Math.abs(k.lateral) > track.half - 3.2;

  // Competitive rubber-banding
  let top = diffCfg.aiTop;
  if (gap0 > 55) top += diffCfg.rubber * 0.95;
  else if (gap0 > 22) top += diffCfg.rubber * 0.58;
  else if (gap0 > 4) top += diffCfg.rubber * 0.32;
  else if (gap0 < -75) top -= 3.5;
  else if (gap0 < -28) top -= 1.6;
  k.aiTop = top;
  k.aiBoostMul = diffCfg.boostMul;

  const wantBrake = needSlow && k.speed > 12;

  // Multi-tier drift + counter-steer + mid-air trick!
  k.aiDriftCd = Math.max(0, k.aiDriftCd - dt);
  let wantDrift = false;
  if (!k.grounded && k.airY > 0.48 && !k.airTricked && k.spinTime <= 0) {
    wantDrift = !k.prevDriftInp;
  } else if (k.drifting) {
    const targetCharge = curveAhead > 0.25 ? prof.driftTarget : 0.78;
    if (k.charge >= targetCharge || nearWall) {
      wantDrift = false;
      k.aiDriftCd = 0.55 + Math.random() * 0.75;
    } else {
      wantDrift = true;
      if (k.charge > 0.3 && Math.abs(diff) < 0.32) {
        steer = -k.driftDir * 0.45;
      }
    }
  } else if (
    curveAhead > 0.24 &&
    Math.abs(k.speed) > 16.5 &&
    Math.abs(steer) > 0.32 &&
    Math.abs(k.lateral) < track.half - 2.8 &&
    k.aiDriftCd <= 0 &&
    k.spinTime <= 0
  ) {
    wantDrift = true;
  }

  const effTop = k.boostTime > 0 ? top + (k.boostPower || 14) * k.aiBoostMul : top;
  return {
    steer,
    gas: !wantBrake && k.speed < effTop,
    brake: wantBrake,
    drift: wantDrift,
  };
}

@RE.registerComponent
export default class BekicotRivalAI extends RE.Component {
  @RE.props.group("Profil AI Rival")
  @RE.props.text() characterId = "gesit";
  @RE.props.num(1, 3, 1) gridSlot = 1;
  @RE.props.num(0.8, 1.25, 0.05) skillMultiplier = 1.0;

  // Driven by BekicotGameManager in fixed-step 60Hz loop for deterministic kart-vs-kart physics
  public kartState: KartState | null = null;
}
