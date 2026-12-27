// Single-source-of-truth 3D Catmull-Rom track spline for all 4 tracks (elevation, ramps, pads, ice, boxes, colliders)
import * as THREE from "three";
import { getTrackById, TrackDef, TrackId } from "./BekicotConfig";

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
  launchZones: LaunchZone[];
  pads: TrackZoneRect[];
  iceZones: TrackZoneRect[];
  boxes: ItemBoxDef[];
  colliders: CircleCollider[];
  slot(k: number): GridSlot;
  nearest(x: number, z: number, hint: number): NearestResult;
  sampleTrackGround(x: number, z: number, idx: number): GroundSample;
  trackDistY(x: number, z: number): [number, number];
  groundHeightAt(x: number, z: number): number;
  zoneHit(zone: TrackZoneRect, x: number, z: number, kartRadius?: number): boolean;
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
  for (let i = 0; i < N; i++) {
    if (pts[i].y < 0.25) pts[i].y = 0.25;
  }

  let trackLen = 0;
  for (let i = 0; i < N; i++) trackLen += pts[i].distanceTo(pts[(i + 1) % N]);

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

  const boxes: ItemBoxDef[] = def.boxes.map((t, k) => {
    const idx = ((Math.floor(t * N) % N) + N) % N;
    const p = pts[idx];
    const n = normals[idx];
    const lane = [0, -1, 1][k % 3] * (width * 0.2);
    return { t, idx, x: p.x + n.x * lane, y: p.y + 1.35, z: p.z + n.z * lane, lane };
  });

  const colliders: CircleCollider[] = [];
  if (def.id === "pantai") {
    const li = ((Math.floor(0.32 * N) % N) + N) % N;
    colliders.push({ x: pts[li].x + normals[li].x * (half + 32), z: pts[li].z + normals[li].z * (half + 32), r: 3.8 });
    const si = ((Math.floor(0.23 * N) % N) + N) % N;
    for (const side of [-1, 1]) {
      colliders.push({ x: pts[si].x + normals[si].x * side * (half + 3.8), z: pts[si].z + normals[si].z * side * (half + 3.8), r: 2.2 });
    }
  }

  function trackDistY(x: number, z: number): [number, number] {
    let minD2 = 1e18;
    let bestY = 0;
    for (let i = 0; i < N; i++) {
      const dx = x - pts[i].x;
      const dz = z - pts[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        bestY = pts[i].y;
      }
    }
    return [Math.sqrt(minD2), bestY];
  }

  function groundHeightAt(x: number, z: number): number {
    const amp = def.reliefAmp;
    const h =
      amp * Math.sin(x * 0.02) * Math.cos(z * 0.017) +
      amp * 0.42 * Math.sin(x * 0.05 + 1) * Math.cos(z * 0.043);
    const [dist, baseRoadY] = trackDistY(x, z);
    const t = Math.max(0, Math.min(1, (dist - half - 8) / 18));
    const s = t * t * (3 - 2 * t);
    let g = baseRoadY + (h - baseRoadY) * s;
    if (Math.hypot(x, z) < 354) g = Math.max(-0.05, g);
    const underRoad = Math.max(0, 1 - Math.max(0, (dist - half - 0.5) / 4.5));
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
    for (let k = -14; k <= 14; k++) {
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
    def, N, width, half, pts, tangents, normals, trackLen,
    launchZones, pads, iceZones, boxes, colliders,
    slot, nearest, sampleTrackGround, trackDistY, groundHeightAt, zoneHit,
  };
}
