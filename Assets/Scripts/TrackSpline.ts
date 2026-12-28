// Single-source-of-truth 3D Catmull-Rom track spline for all tracks (elevation, ramps, pads, ice, bridges, tunnels, waters, boxes, colliders)
import * as THREE from "three";
import { getTrackById, TrackDef, TrackId, TrackSpanDef } from "./BekicotConfig";

export interface TrackSpanRange {
  tStart: number;
  tEnd: number;
  iStart: number;
  iEnd: number;
  style: string;
  waterY?: number;
}

export interface LaunchZone {
  idx: number;
  halfWidth: number;
  minSpeed: number;
  height: number;
}

export interface TrackZoneRect {
  t: number;
  idx: number;
  cx: number;
  cz: number;
  cy: number;
  tx: number;
  tz: number;
  w: number;
  l: number;
}

export interface ItemBoxDef {
  t: number;
  idx: number;
  x: number;
  y: number;
  z: number;
  lane: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

export interface NearestResult {
  idx: number;
  dist: number;
  lateral: number;
}

export interface GroundSample {
  gy: number;
  slope: number;
}

export interface GridSlot {
  pos: THREE.Vector3;
  heading: number; // -Z forward convention: atan2(-tx, -tz)
  idx: number;
}

export interface TrackSplineData {
  def: TrackDef;
  N: number;
  width: number;
  half: number;
  pts: THREE.Vector3[];
  tangents: THREE.Vector3[];
  normals: THREE.Vector3[]; // +normal = RIGHT side of track
  trackLen: number;
  maxRadius: number;
  launchZones: LaunchZone[];
  pads: TrackZoneRect[];
  iceZones: TrackZoneRect[];
  bridgeSpans: TrackSpanRange[];
  tunnelSpans: TrackSpanRange[];
  waterSpans: TrackSpanRange[];
  boxes: ItemBoxDef[];
  colliders: CircleCollider[];
  slot(k: number): GridSlot;
  nearest(x: number, z: number, hint: number): NearestResult;
  sampleTrackGround(x: number, z: number, idx: number): GroundSample;
  trackDistY(x: number, z: number): [number, number];
  trackDistIdxY(x: number, z: number): [number, number, number];
  groundHeightAt(x: number, z: number): number;
  zoneHit(zone: TrackZoneRect, x: number, z: number, kartRadius?: number): boolean;
  inBridge(idx: number): TrackSpanRange | null;
  inTunnel(idx: number): TrackSpanRange | null;
  inWater(idx: number): TrackSpanRange | null;
}

const _splineCache = new Map<TrackId, TrackSplineData>();

export function getTrackSpline(trackId: TrackId): TrackSplineData {
  let cached = _splineCache.get(trackId);
  if (!cached) {
    cached = buildTrackSpline(getTrackById(trackId));
    _splineCache.set(trackId, cached);
  }
  return cached;
}

export function getPantaiTrackSpline(): TrackSplineData {
  return getTrackSpline("pantai");
}

export function buildTrackSpline(def: TrackDef): TrackSplineData {
  const N = def.samples;
  const ctrl = def.pts.map((p) => new THREE.Vector3(p[0], p[2] || 0, p[1]));
  const curve = new THREE.CatmullRomCurve3(ctrl, true, "catmullrom", 0.6);
  const pts = curve.getSpacedPoints(N);
  pts.pop();

  // Bake asymmetric ski-jump ramps smoothly into centerline Y
  for (const [RI, RH, RW] of def.ramps) {
    for (let i = 0; i < N; i++) {
      let delta = i - RI;
      if (delta > N / 2) delta -= N;
      if (delta < -N / 2) delta += N;
      if (delta <= 0) {
        pts[i].y += RH * Math.exp(-(delta * delta) / (RW * RW));
      } else {
        const rwDown = RW * 0.34;
        const drop = RH * Math.exp(-(delta * delta) / (rwDown * rwDown));
        const dip = -0.42 * RH * Math.exp(-Math.pow((delta - RW * 0.75) / (RW * 0.55), 2));
        pts[i].y += drop + dip;
      }
    }
  }
  const toSpans = (list?: TrackSpanDef[]): TrackSpanRange[] =>
    (list || []).map((s) => ({
      tStart: s.tStart,
      tEnd: s.tEnd,
      iStart: Math.max(0, Math.min(N - 1, Math.floor(s.tStart * N))),
      iEnd: Math.max(0, Math.min(N - 1, Math.floor(s.tEnd * N))),
      style: s.style,
      waterY: s.waterY,
    }));

  const bridgeSpans = toSpans(def.bridges);
  const tunnelSpans = toSpans(def.tunnels);
  const waterSpans = toSpans(def.waters);

  const isInSubmergedTunnelZone = (idx: number): boolean => {
    for (const ts of tunnelSpans) {
      if (ts.style === "aqua" && idx >= ts.iStart - 8 && idx <= ts.iEnd + 8) return true;
    }
    return false;
  };
  for (let i = 0; i < N; i++) {
    if (!isInSubmergedTunnelZone(i) && pts[i].y < 0.25) pts[i].y = 0.25;
  }

  // Smoothly level shallow water crossing roadbed to realistic ankle-deep depth (~0.12m under waterY)
  // so karts splash cleanly through shallow flowing water without submerging their chassis!
  for (const w of def.waters || []) {
    if (w.style !== "shallow") continue;
    const wy = w.waterY ?? 0.74;
    const targetBedY = wy - 0.12;
    const iS = Math.floor(w.tStart * N);
    const iE = Math.floor(w.tEnd * N);
    const blend = 6;
    for (let i = iS; i <= iE; i++) {
      const k = ((i % N) + N) % N;
      const dEdge = Math.min(i - iS, iE - i);
      const u = Math.max(0, Math.min(1, dEdge / blend));
      const s = u * u * (3 - 2 * u);
      pts[k].y = pts[k].y * (1 - s) + targetBedY * s;
    }
  }

  let trackLen = 0;
  let maxRadius = 0;
  for (let i = 0; i < N; i++) {
    trackLen += pts[i].distanceTo(pts[(i + 1) % N]);
    const r = Math.hypot(pts[i].x, pts[i].z);
    if (r > maxRadius) maxRadius = r;
  }

  // Unified continuous S-shaped canyon river centerline + western river bay flowing RIGHT OVER the sunken underwater tunnel!
  let riverPts2D: [number, number][] = [];
  let riverBayPts2D: [number, number][] = [];
  if (def.id === "ngarai") {
    const rCtrl = [
      [380, -180], [280, -140], [198, -102], [115, -62], [35, -22],
      [-38, 35], [-74, -4], [-112, -55], [-132, -130], [-145, -205], [-168, -360],
    ].map(([rx, rz]) => new THREE.Vector3(rx, 0, rz));
    const rCurve = new THREE.CatmullRomCurve3(rCtrl, false, "catmullrom", 0.5);
    riverPts2D = rCurve.getSpacedPoints(120).map((v) => [v.x, v.z]);

    // Natural western river arm branching from the main canyon river directly over the submerged underwater tunnel!
    const bCtrl = [
      [-108, -42], [-168, -32], [-226, -24], [-292, -22], [-375, -28],
    ].map(([rx, rz]) => new THREE.Vector3(rx, 0, rz));
    const bCurve = new THREE.CatmullRomCurve3(bCtrl, false, "catmullrom", 0.5);
    riverBayPts2D = bCurve.getSpacedPoints(64).map((v) => [v.x, v.z]);
  }

  function polyDist(list: [number, number][], x: number, z: number): number {
    if (!list.length) return 1e9;
    let minD2 = 1e18;
    for (let i = 0; i < list.length; i++) {
      const dx = x - list[i][0];
      const dz = z - list[i][1];
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    return Math.sqrt(minD2);
  }

  function riverDist(x: number, z: number): number {
    return Math.min(polyDist(riverPts2D, x, z), polyDist(riverBayPts2D, x, z));
  }

  const matchSpan = (spans: TrackSpanRange[], idx: number): TrackSpanRange | null => {
    const k = ((idx % N) + N) % N;
    for (const s of spans) {
      if (s.iStart <= s.iEnd) {
        if (k >= s.iStart && k <= s.iEnd) return s;
      } else {
        if (k >= s.iStart || k <= s.iEnd) return s;
      }
    }
    return null;
  };
  const inBridge = (idx: number) => matchSpan(bridgeSpans, idx);
  const inTunnel = (idx: number) => matchSpan(tunnelSpans, idx);
  const inWater = (idx: number) => matchSpan(waterSpans, idx);

  const tangents: THREE.Vector3[] = [];
  const normals: THREE.Vector3[] = [];
  for (let i = 0; i < N; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % N];
    const t = new THREE.Vector3().subVectors(b, a);
    t.y = 0;
    t.normalize();
    tangents.push(t);
    normals.push(new THREE.Vector3(-t.z, 0, t.x));
  }

  const width = def.width;
  const half = width / 2;

  const launchZones: LaunchZone[] = def.ramps.map(([idx, height]) => ({
    idx,
    halfWidth: 7,
    minSpeed: 16,
    height,
  }));

  const pads: TrackZoneRect[] = def.pads.map((t) => {
    const idx = ((Math.floor(t * N) % N) + N) % N;
    const p = pts[idx];
    const tg = tangents[idx];
    return { t, idx, cx: p.x, cz: p.z, cy: p.y, tx: tg.x, tz: tg.z, w: width * 0.52, l: 7.5 };
  });

  const iceZones: TrackZoneRect[] = (def.ice || []).map((t) => {
    const idx = ((Math.floor(t * N) % N) + N) % N;
    const p = pts[idx];
    const tg = tangents[idx];
    return { t, idx, cx: p.x, cz: p.z, cy: p.y, tx: tg.x, tz: tg.z, w: width * 0.82, l: 15.0 };
  });

  // 4 random item boxes lined up side-by-side in 1 row across the road at every checkpoint
  const boxes: ItemBoxDef[] = [];
  const boxRowOffsets = [-1.5, -0.5, 0.5, 1.5];
  const boxSpacing = width * 0.205;
  for (const t of def.boxes) {
    const idx = ((Math.floor(t * N) % N) + N) % N;
    const p = pts[idx];
    const n = normals[idx];
    for (const off of boxRowOffsets) {
      const lane = off * boxSpacing;
      boxes.push({ t, idx, x: p.x + n.x * lane, y: p.y + 1.35, z: p.z + n.z * lane, lane });
    }
  }

  const colliders: CircleCollider[] = [];
  if (def.id === "pantai") {
    const li = ((Math.floor(0.32 * N) % N) + N) % N;
    colliders.push({ x: pts[li].x + normals[li].x * (half + 32), z: pts[li].z + normals[li].z * (half + 32), r: 3.8 });
    const si = ((Math.floor(0.23 * N) % N) + N) % N;
    for (const side of [-1, 1]) {
      colliders.push({ x: pts[si].x + normals[si].x * side * (half + 3.8), z: pts[si].z + normals[si].z * side * (half + 3.8), r: 2.2 });
    }
  }

  function trackDistIdxY(x: number, z: number): [number, number, number] {
    let minD2 = 1e18;
    let bestY = 0;
    let bestIdx = 0;
    for (let i = 0; i < N; i++) {
      const dx = x - pts[i].x;
      const dz = z - pts[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        bestY = pts[i].y;
        bestIdx = i;
      }
    }
    return [Math.sqrt(minD2), bestY, bestIdx];
  }

  function trackDistY(x: number, z: number): [number, number] {
    const [d, y] = trackDistIdxY(x, z);
    return [d, y];
  }

  const clampR = Math.max(354, maxRadius + 155);

  function groundHeightAt(x: number, z: number): number {
    const amp = def.reliefAmp;
    const h =
      amp * Math.sin(x * 0.02) * Math.cos(z * 0.017) +
      amp * 0.42 * Math.sin(x * 0.05 + 1) * Math.cos(z * 0.043);
    const [dist, baseRoadY, bestIdx] = trackDistIdxY(x, z);

    // Bridge gorge carving: deeply carve a scenic river chasm directly underneath elevated bridges!
    if (bridgeSpans.length > 0) {
      const bSpan = inBridge(bestIdx);
      if (bSpan) {
        const edgeDist = Math.min(bestIdx - bSpan.iStart, bSpan.iEnd - bestIdx);
        const fadeAlong = Math.max(0, Math.min(1, edgeDist / 7));
        const smoothAlong = fadeAlong * fadeAlong * (3 - 2 * fadeAlong);
        const fadeAcross = 1 - Math.max(0, Math.min(1, (dist - half - 18) / 36));
        const gorgeFloor = (bSpan.waterY ?? 0.72) - 4.2 + h * 0.25;
        const normalT = Math.max(0, Math.min(1, (dist - half - 8) / 18));
        const normalS = normalT * normalT * (3 - 2 * normalT);
        const normalG = baseRoadY + (h - baseRoadY) * normalS;
        const blend = smoothAlong * fadeAcross;
        return normalG * (1 - blend) + gorgeFloor * blend;
      }
    }

    const t = Math.max(0, Math.min(1, (dist - half - 8) / 18));
    const s = t * t * (3 - 2 * t);
    let g = baseRoadY + (h - baseRoadY) * s;

    // Unified continuous canyon river basin, sunken underwater tunnel river bay & mesa cliffs on Ngarai Tirta!
    if (def.id === "ngarai") {
      const wy = waterSpans[0]?.waterY ?? 0.74;
      const wSpan = inWater(bestIdx);
      const tSpan = inTunnel(bestIdx);
      const isUnderwaterMid = !!(tSpan && tSpan.style === "aqua" && baseRoadY + 8.4 < wy - 0.35);
      const isUnderwaterBank = !!(tSpan && tSpan.style === "aqua" && !isUnderwaterMid);
      const rd = riverDist(x, z);

      if (wSpan) {
        // Gentle natural riverbed flanking the shallow cobblestone ford
        const edgeAlong = Math.min(bestIdx - wSpan.iStart, wSpan.iEnd - bestIdx);
        const alongS = Math.max(0, Math.min(1, edgeAlong / 5));
        const outFromRoad = Math.max(0, Math.min(1, (dist - half - 2) / 28));
        const fordFloor = wy - 0.14 - 1.15 * Math.sin(outFromRoad * Math.PI * 0.65);
        const blend = alongS * (1 - Math.max(0, Math.min(1, (dist - half - 28) / 22)));
        g = g * (1 - blend) + fordFloor * blend;
      } else if (isUnderwaterMid) {
        // Deep submerged underwater tunnel channel: keep terrain cleanly below the sunken road inside the tube
        // and carved below river level across the flanking bay so the REAL river flows overhead!
        const tubeBlend = 1 - Math.max(0, Math.min(1, (dist - half - 2) / 14));
        const bayFloor = wy - 4.0 + h * 0.2;
        const tubeFloor = baseRoadY - 2.0;
        const outerFade = 1 - Math.max(0, Math.min(1, (dist - half - 42) / 36));
        const target = bayFloor * (1 - tubeBlend) + tubeFloor * tubeBlend;
        g = g * (1 - outerFade) + target * outerFade;
      } else if (isUnderwaterBank) {
        // Riverbank bluffs where the tunnel dives into / climbs out of the shore:
        // keep roadbed trench strictly clear of terrain while banks rise naturally around the portals!
        const inCut = 1 - Math.max(0, Math.min(1, (dist - half - 1.5) / 8.5));
        const bankHill = Math.max(wy + 3.2, baseRoadY + 5.5) + h * 0.35;
        g = bankHill * (1 - inCut) + (baseRoadY - 1.4) * inCut;
      } else {
        const outerMesa = Math.max(0, Math.min(1, (dist - half - 24) / 55));
        const canyonWall = outerMesa * outerMesa * (10.5 + 4.8 * Math.sin(x * 0.018 + z * 0.015));
        g += canyonWall;
      }

      // Carve the continuous valley river & western bay channel everywhere safely clear of dry roads & tunnel portals!
      const roadProtect = wSpan
        ? 0
        : isUnderwaterMid
          ? 0
          : isUnderwaterBank
            ? Math.max(0, Math.min(1, (dist - half - 16) / 16))
            : Math.max(0, Math.min(1, (dist - half - 5) / 16));
      if (rd < 56 && (wSpan || roadProtect > 0.01)) {
        const rT = Math.max(0, Math.min(1, (rd - 18) / 38));
        const rSmooth = 1 - rT * rT * (3 - 2 * rT);
        const riverFloor = wy - 3.6 + h * 0.25;
        const carve = rSmooth * (wSpan ? Math.max(0, Math.min(1, (dist - half - 2) / 14)) : roadProtect);
        g = g * (1 - carve) + riverFloor * carve;
      }
    } else if (Math.hypot(x, z) < clampR) {
      g = Math.max(-0.05, g);
    }

    const inW = !!inWater(bestIdx);
    const underRoad = inW ? 0 : Math.max(0, 1 - Math.max(0, (dist - half - 0.5) / 4.5));
    g -= underRoad * 0.72;
    return g;
  }

  function yAtF(f: number): number {
    const fw = ((f % N) + N) % N;
    const i1 = Math.floor(fw);
    const u = fw - i1;
    const i0 = (i1 - 1 + N) % N;
    const i2 = (i1 + 1) % N;
    const i3 = (i1 + 2) % N;
    const y0 = pts[i0].y;
    const y1 = pts[i1].y;
    const y2 = pts[i2].y;
    const y3 = pts[i3].y;
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      0.5 *
      (2 * y1 +
        (-y0 + y2) * u +
        (2 * y0 - 5 * y1 + 4 * y2 - y3) * u2 +
        (-y0 + 3 * y1 - 3 * y2 + y3) * u3)
    );
  }

  function sampleTrackGround(x: number, z: number, idx: number): GroundSample {
    const p0 = pts[idx];
    const pNext = pts[(idx + 1) % N];
    const pPrev = pts[(idx - 1 + N) % N];
    const vnx = pNext.x - p0.x;
    const vnz = pNext.z - p0.z;
    const ln2 = vnx * vnx + vnz * vnz;
    const dotN = (x - p0.x) * vnx + (z - p0.z) * vnz;
    let fIdx: number;
    if (dotN >= 0) {
      fIdx = idx + Math.min(1, dotN / (ln2 || 1));
    } else {
      const vpx = p0.x - pPrev.x;
      const vpz = p0.z - pPrev.z;
      const lp2 = vpx * vpx + vpz * vpz;
      const uPrev = Math.max(0, 1 + ((x - p0.x) * vpx + (z - p0.z) * vpz) / (lp2 || 1));
      fIdx = idx - 1 + uPrev;
    }
    const gy = yAtF(fIdx);
    const seg = trackLen / N;
    const stepNear = 1.2;
    const yBn = yAtF(fIdx - stepNear);
    const yAn = yAtF(fIdx + stepNear);
    const slope = (yAn - yBn) / (2 * stepNear * seg);
    return { gy, slope };
  }

  function nearest(x: number, z: number, hint: number): NearestResult {
    let best = 0;
    let bd = 1e18;
    for (let k = -18; k <= 18; k++) {
      const i = (((hint + k) % N) + N) % N;
      const dx = x - pts[i].x;
      const dz = z - pts[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bd) {
        bd = d2;
        best = i;
      }
    }
    if (bd > 60 * 60) {
      for (let i = 0; i < N; i += 2) {
        const dx = x - pts[i].x;
        const dz = z - pts[i].z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bd) {
          bd = d2;
          best = i;
        }
      }
    }
    const n = normals[best];
    const dx = x - pts[best].x;
    const dz = z - pts[best].z;
    const lateral = dx * n.x + dz * n.z;
    return { idx: best, dist: Math.sqrt(bd), lateral };
  }

  function slot(k: number): GridSlot {
    const back = 5 + Math.floor(k / 2) * 4;
    const side = (k % 2 === 0 ? -1 : 1) * (width * 0.22);
    const idx = ((N - back) % N + N) % N;
    const p = pts[idx];
    const n = normals[idx];
    const tg = tangents[idx];
    const pos = new THREE.Vector3(p.x + n.x * side, p.y, p.z + n.z * side);
    const heading = Math.atan2(-tg.x, -tg.z);
    return { pos, heading, idx };
  }

  function zoneHit(zone: TrackZoneRect, x: number, z: number, kartRadius = 1.1): boolean {
    const dx = x - zone.cx;
    const dz = z - zone.cz;
    const along = dx * zone.tx + dz * zone.tz;
    const rx = -zone.tz;
    const rz = zone.tx;
    const lat = dx * rx + dz * rz;
    return Math.abs(along) <= zone.l * 0.5 + kartRadius && Math.abs(lat) <= zone.w * 0.5 + kartRadius;
  }

  return {
    def, N, width, half, pts, tangents, normals, trackLen, maxRadius,
    launchZones, pads, iceZones, bridgeSpans, tunnelSpans, waterSpans, boxes, colliders,
    slot, nearest, sampleTrackGround, trackDistY, trackDistIdxY, groundHeightAt, zoneHit,
    inBridge, inTunnel, inWater,
  };
}
