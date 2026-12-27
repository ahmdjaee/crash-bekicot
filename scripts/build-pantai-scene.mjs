// Deterministic Semi-Realistic 3D Pantai Bekicot Rogue Engine scene generator (Three.js 0.185 -> scene.toJSON())
import fs from "fs";
import path from "path";
import crypto from "crypto";
import * as THREE from "three";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const TEMPLATE_PATH = path.join(ROOT, "scripts/templates/BekicotKartTemplate.json");
const SCENE_OUT = path.join(ROOT, "Assets/Scenes/PulauBekicot.rogueScene");

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise2D(seed) {
  const rng = mulberry32(seed);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const fade = (t) => t * t * (3 - 2 * t);
  const n2 = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const h = (X, Y) => p[(p[X & 255] + (Y & 255)) & 511] / 255;
    const u = fade(xf);
    const v = fade(yf);
    return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
  };
  return (x, y, oct = 3) => {
    let v = 0, amp = 0.5, f = 1, sum = 0;
    for (let i = 0; i < oct; i++) {
      v += n2(x * f, y * f) * amp;
      sum += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return v / sum;
  };
}

const fbm2 = makeNoise2D(1337);

// Exact Pantai Bekicot spline (matches Assets/Scripts/BekicotConfig.ts & TrackSpline.ts)
const N = 220;
const WIDTH = 22;
const HALF = WIDTH / 2;
const SPLINE_PTS = [
  [0, -90, 0],
  [70, -80, 1.5],
  [110, -40, 3.0],
  [105, 20, 4.0],
  [60, 55, 2.5],
  [10, 45, 1.0],
  [-40, 60, 2.0],
  [-90, 40, 3.0],
  [-110, -20, 1.5],
  [-70, -70, 0.5],
];
const RAMPS = [
  [52, 1.7, 7],
  [116, 2.5, 8],
];
const PADS = [0.22, 0.62];
const BOXES = [0.08, 0.20, 0.33, 0.46, 0.58, 0.71, 0.84, 0.94];

const curve = new THREE.CatmullRomCurve3(
  SPLINE_PTS.map((p) => new THREE.Vector3(p[0], p[2], p[1])),
  true,
  "catmullrom",
  0.6
);
const pts = curve.getSpacedPoints(N);
pts.pop();

for (const [RI, RH, RW] of RAMPS) {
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

const tangents = [];
const normals = [];
for (let i = 0; i < N; i++) {
  const t = new THREE.Vector3().subVectors(pts[(i + 1) % N], pts[i]);
  t.y = 0;
  t.normalize();
  tangents.push(t);
  normals.push(new THREE.Vector3(-t.z, 0, t.x)); // +normal = RIGHT side
}

function trackDistY(x, z) {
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
function trackDist(x, z) { return trackDistY(x, z)[0]; }

function groundH(x, z) {
  const reliefAmp = 1.25;
  const h =
    reliefAmp * Math.sin(x * 0.02) * Math.cos(z * 0.017) +
    reliefAmp * 0.4 * Math.sin(x * 0.05 + 1) * Math.cos(z * 0.043);
  const [dist, baseRoadY] = trackDistY(x, z);
  const t = Math.max(0, Math.min(1, (dist - HALF - 8) / 18));
  const s = t * t * (3 - 2 * t);
  let g = baseRoadY + (h - baseRoadY) * s;
  if (Math.hypot(x, z) < 354) g = Math.max(-0.05, g);
  const underRoad = Math.max(0, 1 - Math.max(0, (dist - HALF - 0.5) / 4.5));
  g -= underRoad * 0.72;
  return g;
}

function slot(k) {
  const back = 5 + Math.floor(k / 2) * 4;
  const side = (k % 2 === 0 ? -1 : 1) * (WIDTH * 0.22);
  const idx = ((N - back) % N + N) % N;
  const p = pts[idx];
  const n = normals[idx];
  const tg = tangents[idx];
  return {
    pos: new THREE.Vector3(p.x + n.x * side, p.y, p.z + n.z * side),
    heading: Math.atan2(-tg.x, -tg.z),
    idx,
  };
}

function at(t, side, dist) {
  const i = ((Math.floor(t * N) % N) + N) % N;
  const p = pts[i];
  const n = normals[i];
  const tg = tangents[i];
  const x = p.x + n.x * side * dist;
  const z = p.z + n.z * side * dist;
  return { i, x, y: groundH(x, z), z, heading: Math.atan2(tg.x, tg.z) };
}

// ============================================================
// Build Scene
// ============================================================
const SCENE_UUID = "45444f6d-4208-4740-b7a7-2ad6d246e6ff";
const CAMERA_UUID = "04718a52-515a-41e5-a728-5a674fc66b29";
const ARENA_UUID = "af954afd-78d1-4f8c-a2ea-401e52995729";
const OCEAN_UUID = "12853a58-8ea4-4eb4-992e-26cfbb7d85b8";
const PLAYER_UUID = "b8da8421-49ee-4bfe-855a-2a40200bb930";
const RIVAL1_UUID = "ea313522-ec38-4d28-9567-b6d1f575f4a1";
const RIVAL2_UUID = "84d326ee-1312-4cfe-ac90-3ee90dba43f2";
const RIVAL3_UUID = "7b82f9d1-4b23-41aa-919e-5d11b3b72f19";

const scene = new THREE.Scene();
scene.name = "PulauBekicot";
scene.uuid = SCENE_UUID;
scene.background = new THREE.Color(0x52b1eb);

// 1. Golden Tropical Afternoon Lighting
const skyLight = new THREE.HemisphereLight(0xbce6ff, 0x8a7450, 0.95);
skyLight.name = "SkyLight";
skyLight.position.set(0, 90, 0);
scene.add(skyLight);

const sunLight = new THREE.DirectionalLight(0xfff0cc, 2.45);
sunLight.name = "SunLight";
sunLight.position.set(110, 82, 58);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -80;
sunLight.shadow.camera.right = 80;
sunLight.shadow.camera.top = 80;
sunLight.shadow.camera.bottom = -80;
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 320;
sunLight.shadow.normalBias = 0.045;
scene.add(sunLight);

// 2. Main Camera (hero angle near start line for Rogue Editor preview)
const s0 = slot(0);
const cam = new THREE.PerspectiveCamera(58, 16 / 9, 0.4, 1500);
cam.name = "MainCamera";
cam.uuid = CAMERA_UUID;
const fx0 = -Math.sin(s0.heading);
const fz0 = -Math.cos(s0.heading);
cam.position.set(s0.pos.x - fx0 * 11, s0.pos.y + 4.4, s0.pos.z - fz0 * 11);
cam.lookAt(s0.pos.x + fx0 * 14, s0.pos.y + 1.8, s0.pos.z + fz0 * 14);
scene.add(cam);

// 3. TrackArena root
const arena = new THREE.Group();
arena.name = "TrackArena";
arena.uuid = ARENA_UUID;
scene.add(arena);

// 3a. Tropical Ocean
const oceanMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(2400, 2400, 8, 8),
  new THREE.MeshStandardMaterial({ color: 0x1284b5, roughness: 0.22, metalness: 0.12 })
);
oceanMesh.name = "Ocean";
oceanMesh.uuid = OCEAN_UUID;
oceanMesh.rotation.x = -Math.PI / 2;
oceanMesh.position.y = -0.38;
arena.add(oceanMesh);

// 3b. Sculpted Radial Coastal Island Terrain (warm coral sand + lush tropical dune grass + wet shoreline)
{
  const NR = 54;
  const NS = 112;
  const RD = 385;
  const edgeT = 0.91;
  const verts = [];
  const uvs = [];
  const cols = [];
  const idx = [];

  const cDry = new THREE.Color(0xead296);
  const cDry2 = new THREE.Color(0xd8b978);
  const cGrass = new THREE.Color(0x569641);
  const cGrassDeep = new THREE.Color(0x3c7830);
  const cWetS = new THREE.Color(0xb89a66);
  const cFoam = new THREE.Color(0xf6f3ea);
  const cShal = new THREE.Color(0x45d6d6);
  const cDeep = new THREE.Color(0x0f7aa6);
  const tmp = new THREE.Color();

  function gcol(x, z, h) {
    const SEA = -0.25;
    let hc = h;
    if (Math.hypot(x, z) < 338) hc = Math.max(hc, 1.0);
    if (hc < SEA - 0.08) {
      const d = Math.min(1, (SEA - hc) / 3.2);
      tmp.copy(cShal).lerp(cDeep, Math.pow(d, 0.8));
    } else if (hc < SEA + 0.12) {
      tmp.copy(cFoam).lerp(cWetS, Math.max(0, (hc - SEA) / 0.12) * 0.6);
    } else if (hc < SEA + 0.78) {
      tmp.copy(cWetS).lerp(cDry, (hc - SEA - 0.12) / 0.66);
    } else {
      const n = fbm2(x * 0.042, z * 0.042, 3);
      const n2 = fbm2(x * 0.015 + 40, z * 0.015 - 17, 2);
      const td = trackDist(x, z);
      tmp.copy(cDry).lerp(cDry2, Math.max(0, Math.min(1, (n - 0.4) * 2.8)));
      // Lush tropical grass patches on elevated dunes & interior island away from beach shore
      const distShore = Math.max(0, Math.min(1, (295 - Math.hypot(x, z)) / 95));
      const gr = Math.max(0, Math.min(1, (n2 - 0.44) * 3.4)) * distShore * Math.max(0, Math.min(1, (td - HALF - 5) / 14));
      tmp.lerp(n > 0.52 ? cGrass : cGrassDeep, gr * 0.82);
      tmp.lerp(cDry2, (1 - Math.max(0, Math.min(1, (td - HALF - 1) / 7))) * 0.45);
    }
    return [tmp.r, tmp.g, tmp.b];
  }

  function gxy(r, a) {
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    let h = groundH(x, z);
    if (r / RD > edgeT) {
      const u = (r / RD - edgeT) / (1 - edgeT);
      h = h * (1 - u) + -1.2 * u;
    }
    return [x, h - 0.1, z];
  }

  const h0 = groundH(0, 0);
  verts.push(0, h0 - 0.1, 0);
  uvs.push(0, 0);
  cols.push(...gcol(0, 0, h0));

  for (let j = 1; j <= NR; j++) {
    for (let i = 0; i < NS; i++) {
      const a = (i / NS) * Math.PI * 2;
      const r = (RD * j) / NR;
      const p = gxy(r, a);
      verts.push(p[0], p[1], p[2]);
      uvs.push(p[0] / 12, p[2] / 12);
      cols.push(...gcol(p[0], p[2], p[1] + 0.1));
    }
  }
  for (let j = 0; j < NR; j++) {
    for (let i = 0; i < NS; i++) {
      if (j === 0) {
        idx.push(0, 1 + i, 1 + ((i + 1) % NS));
      } else {
        const A = 1 + (j - 1) * NS + i;
        const B = 1 + j * NS + i;
        const C = 1 + (j - 1) * NS + ((i + 1) % NS);
        const D = 1 + j * NS + ((i + 1) % NS);
        idx.push(A, B, C, C, B, D);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 })
  );
  terrainMesh.name = "IslandTerrain";
  terrainMesh.receiveShadow = true;
  arena.add(terrainMesh);
}

// 3c. Coastal Turquoise Lagoons
{
  const lagMat = new THREE.MeshPhysicalMaterial({
    color: 0x1ec3d6,
    roughness: 0.12,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const wetMat = new THREE.MeshStandardMaterial({ color: 0xc4a972, roughness: 0.72 });
  for (const [lx, lz, lr] of [[28, -18, 17], [-32, -8, 15], [95, 78, 18], [-125, -75, 18]]) {
    if (trackDist(lx, lz) < HALF + lr + 10) continue;
    for (const [rad, mat, yOff] of [[lr + 3.2, wetMat, 0.03], [lr, lagMat, 0.07]]) {
      const g = new THREE.CircleGeometry(rad, 24);
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, groundH(lx + pos.getX(i), lz + pos.getZ(i)) + yOff);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.position.set(lx, 0, lz);
      m.receiveShadow = true;
      arena.add(m);
    }
  }
}

// 3d. Pantai Bekicot 3D Undulating Spline Road Ribbon (normals strictly +Y!)
{
  const verts = [];
  const uvs = [];
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const k = i % N;
    const p = pts[k];
    const n = normals[k];
    verts.push(
      p.x + n.x * HALF, p.y + 0.02, p.z + n.z * HALF,
      p.x - n.x * HALF, p.y + 0.02, p.z - n.z * HALF
    );
    uvs.push(i * 0.35, 0, i * 0.35, 1);
    if (i < N) {
      const a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  roadGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();

  const roadMesh = new THREE.Mesh(
    roadGeo,
    new THREE.MeshStandardMaterial({ color: 0x4c515c, roughness: 0.85, metalness: 0.05 })
  );
  roadMesh.name = "PantaiRoad";
  roadMesh.receiveShadow = true;
  arena.add(roadMesh);
}

// 3e. Red & White Concrete Apex Kerbs (normals strictly +Y!)
{
  const redV = [], redIdx = [], whtV = [], whtIdx = [];
  for (let i = 0; i < N; i++) {
    const tA = tangents[(i - 4 + N) % N];
    const tB = tangents[(i + 4) % N];
    const turn = tA.x * tB.z - tA.z * tB.x;
    if (Math.abs(turn) < 0.24) continue;
    const side = Math.sign(turn);
    const p0 = pts[i], p1 = pts[(i + 1) % N];
    const n0 = normals[i], n1 = normals[(i + 1) % N];
    const rIn = HALF - 0.85;
    const rOut = HALF + 0.35;
    const isRed = i % 2 === 0;
    const vArr = isRed ? redV : whtV;
    const iArr = isRed ? redIdx : whtIdx;
    const base = vArr.length / 3;
    vArr.push(
      p0.x + n0.x * side * rIn, p0.y + 0.055, p0.z + n0.z * side * rIn,
      p0.x + n0.x * side * rOut, p0.y + 0.14, p0.z + n0.z * side * rOut,
      p1.x + n1.x * side * rIn, p1.y + 0.055, p1.z + n1.z * side * rIn,
      p1.x + n1.x * side * rOut, p1.y + 0.14, p1.z + n1.z * side * rOut
    );
    // side > 0: base->base+1 is +n, base->base+2 is +tg => (+n) x (+tg) = +Y => (base, base+1, base+2)
    if (side > 0) iArr.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    else iArr.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  const makeKerb = (name, v, id, col) => {
    if (!v.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.setIndex(id);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, metalness: 0.05 }));
    m.name = name;
    m.receiveShadow = true;
    arena.add(m);
  };
  makeKerb("ApexKerbsRed", redV, redIdx, 0xd6362c);
  makeKerb("ApexKerbsWhite", whtV, whtIdx, 0xf3f1ea);
}

// 3f. Continuous Coastal Limestone & Sand Bank Ridges (FIXED upward +Y winding!)
function buildRockRidge(side, name) {
  const SUB = 2;
  const M_STEPS = N * SUB;
  const K = 7;
  const v = [];
  const uvs = [];
  const cols = [];
  const id = [];

  const cBase = new THREE.Color(0xead296);
  const cDrift = new THREE.Color(0xdcc182);
  const cRock1 = new THREE.Color(0xb8ab98);
  const cRock2 = new THREE.Color(0x9a8d7b);
  const cCap = new THREE.Color(0xe0d4bc);
  const tmpC = new THREE.Color();

  for (let m = 0; m < M_STEPS; m++) {
    const f = m / SUB;
    const i0 = Math.floor(f) % N;
    const i1 = (i0 + 1) % N;
    const u = f - Math.floor(f);
    const p0 = pts[i0], p1 = pts[i1], n0 = normals[i0], n1 = normals[i1];
    const px = p0.x + (p1.x - p0.x) * u;
    const py = p0.y + (p1.y - p0.y) * u;
    const pz = p0.z + (p1.z - p0.z) * u;
    let nx = n0.x + (n1.x - n0.x) * u;
    let nz = n0.z + (n1.z - n0.z) * u;
    const nl = Math.hypot(nx, nz) || 1;
    nx /= nl;
    nz /= nl;

    const ph = m * 0.28 + (side > 0 ? 0 : 4.7);
    const nA = 0.5 + 0.5 * (Math.sin(ph) * 0.55 + Math.sin(ph * 2.37 + 1.3) * 0.3 + Math.cos(ph * 4.13 + 0.7) * 0.15);
    const nB = 0.5 + 0.5 * (Math.cos(ph * 1.41 + 0.9) * 0.6 + Math.sin(ph * 3.17 + 2.1) * 0.4);
    const crag = Math.sin(ph * 3.7) * 0.16;

    const prof = [
      { off: HALF - 0.35, y: 0.025, col: cBase },
      { off: HALF + 0.05 + crag * 0.35, y: 0.26 + 0.14 * nB, col: tmpC.copy(cBase).lerp(cDrift, 0.55).clone() },
      { off: HALF + 0.44 + crag * 0.65, y: 0.66 + 0.28 * nA, col: tmpC.copy(cRock1).lerp(cDrift, nB * 0.22).clone() },
      { off: HALF + 0.98 + crag * 0.80, y: 0.80 + 0.34 * nA, col: tmpC.copy(cRock2).lerp(cCap, nA * 0.48).clone() },
      { off: HALF + 1.65 + crag * 0.60, y: 0.58 + 0.22 * nB, col: tmpC.copy(cRock1).lerp(cRock2, 0.45).clone() },
      { off: HALF + 2.45 + crag * 0.40, y: 0.22 + 0.12 * nB, col: cDrift },
      { off: HALF + 3.60, y: -0.45, col: cBase },
    ];

    for (let k = 0; k < K; k++) {
      const pr = prof[k];
      const d = side * pr.off;
      v.push(px + nx * d, py + pr.y, pz + nz * d);
      uvs.push(m * 0.28, k / (K - 1));
      cols.push(pr.col.r, pr.col.g, pr.col.b);
    }

    const rowA = m * K;
    const rowB = ((m + 1) % M_STEPS) * K;
    for (let k = 0; k < K - 1; k++) {
      const a = rowA + k, b = rowA + k + 1, c = rowB + k, d = rowB + k + 1;
      // Verified upward +Y winding: for side > 0, (b-a) = +n, (c-a) = +tg -> (+n) x (+tg) = +Y!
      if (side > 0) id.push(a, b, c, b, d, c);
      else id.push(a, c, b, b, c, d);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  g.setIndex(id);
  g.computeVertexNormals();

  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04 })
  );
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  arena.add(mesh);
}
buildRockRidge(1, "RockRidgeR");
buildRockRidge(-1, "RockRidgeL");

// 3g. Start/Finish Grand Tropical Racing Arch with Live Traffic Lights & Flags
{
  const gate = new THREE.Group();
  gate.name = "StartFinishGate";
  const p0 = pts[0];
  const tg0 = tangents[0];
  const h0 = Math.atan2(tg0.x, tg0.z);
  gate.position.set(p0.x, p0.y, p0.z);
  gate.rotation.y = h0;

  const lineGeo = new THREE.PlaneGeometry(WIDTH - 0.8, 4.2);
  lineGeo.rotateX(-Math.PI / 2);
  const line = new THREE.Mesh(lineGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }));
  line.name = "StartFinishLine";
  line.position.set(0, 0.055, 0);
  gate.add(line);

  const pillarGeo = new THREE.CylinderGeometry(0.58, 0.76, 10.8, 12);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4524, roughness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.32, metalness: 0.76 });
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72, side: THREE.DoubleSide });

  for (const side of [-1, 1]) {
    const pil = new THREE.Mesh(pillarGeo, woodMat);
    pil.name = "ShipWood";
    pil.position.set(side * (HALF + 1.3), 5.3, 0);
    pil.castShadow = true;
    gate.add(pil);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.55, 12), steelMat);
    ring.position.set(side * (HALF + 1.3), 10.1, 0);
    gate.add(ring);

    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 6), steelMat);
    flagPole.position.set(side * (HALF + 1.3), 12.1, 0);
    gate.add(flagPole);

    const flagPivot = new THREE.Group();
    flagPivot.position.set(side * (HALF + 1.3), 13.3, 0);
    flagPivot.userData = { kind: "flag" };
    const flagCloth = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.2), flagMat);
    flagCloth.position.set(1.25, 0, 0);
    flagPivot.add(flagCloth);
    gate.add(flagPivot);
  }

  const beam = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 4.0, 0.78, 0.86), steelMat);
  beam.position.set(0, 10.35, 0);
  beam.castShadow = true;
  gate.add(beam);

  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(15.6, 3.2, 0.36),
    new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.42 })
  );
  banner.name = "StartBannerBoard";
  banner.position.set(0, 8.25, 0);
  banner.castShadow = true;
  gate.add(banner);

  // Live 3-red + 1-green traffic light bar mounted cleanly under the banner
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(7.0, 1.15, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.38, metalness: 0.55 })
  );
  housing.position.set(0, 6.05, -0.36);
  gate.add(housing);

  const bulbGeo = new THREE.SphereGeometry(0.36, 12, 10);
  for (let k = 0; k < 3; k++) {
    const bulb = new THREE.Mesh(
      bulbGeo,
      new THREE.MeshStandardMaterial({ color: 0x451212, roughness: 0.2, metalness: 0.1 })
    );
    bulb.name = `StartLightRed_${k}`;
    bulb.position.set(-2.25 + k * 1.5, 6.05, -0.74);
    gate.add(bulb);
  }
  const greenBulb = new THREE.Mesh(
    bulbGeo,
    new THREE.MeshStandardMaterial({ color: 0x0d3618, roughness: 0.2, metalness: 0.1 })
  );
  greenBulb.name = "StartLightGreen";
  greenBulb.position.set(2.25, 6.05, -0.74);
  gate.add(greenBulb);

  arena.add(gate);
}

// 3h. Iconic Tanjung Mercusuar (Coastal Headland Lighthouse)
{
  const l = at(0.32, 1, HALF + 32);
  const lh = new THREE.Group();
  lh.name = "TanjungMercusuar";
  lh.position.set(l.x, groundH(l.x, l.z), l.z);

  const mound = new THREE.Mesh(
    new THREE.SphereGeometry(1, 18, 12),
    new THREE.MeshStandardMaterial({ color: 0xd9c286, roughness: 0.9 })
  );
  mound.scale.set(16, 5.4, 16);
  mound.position.y = -0.6;
  mound.receiveShadow = true;
  lh.add(mound);

  const baseY = 4.0;
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.72 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc83028, roughness: 0.68 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.45, metalness: 0.55 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, roughness: 0.08, transparent: true, opacity: 0.42, clearcoat: 1.0 });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 2.2, 14), new THREE.MeshStandardMaterial({ color: 0x9b9284, roughness: 0.9 }));
  plinth.name = "CoastalRock_LH";
  plinth.position.y = baseY + 1.0;
  plinth.castShadow = true;
  lh.add(plinth);

  for (const [rt, rb, hh, mat, yy] of [
    [3.1, 3.6, 4.4, whiteMat, baseY + 4.2],
    [2.6, 3.1, 4.4, redMat, baseY + 8.6],
    [2.15, 2.6, 4.4, whiteMat, baseY + 13.0],
    [1.8, 2.15, 3.6, redMat, baseY + 17.0],
  ]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, hh, 16), mat);
    m.position.y = yy;
    m.castShadow = true;
    m.receiveShadow = true;
    lh.add(m);
  }

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.1, 0.55, 16), darkMat);
  deck.position.y = baseY + 19.0;
  lh.add(deck);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.08, 6, 24), darkMat);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = baseY + 20.0;
  lh.add(rail);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 2.4, 14), glassMat);
  glass.position.y = baseY + 20.4;
  lh.add(glass);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd23f, emissiveIntensity: 1.8, roughness: 0.15 })
  );
  beacon.name = "LighthouseBeacon";
  beacon.userData = { kind: "beacon" };
  beacon.position.y = baseY + 20.4;
  lh.add(beacon);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 2.5, 14), darkMat);
  roof.position.y = baseY + 22.8;
  roof.castShadow = true;
  lh.add(roof);

  arena.add(lh);
}

// 3i. Iconic Gapura Bangkai Kapal (Pirate Shipwreck Arch at t = 0.23)
{
  const idxS = ((Math.floor(0.23 * N) % N) + N) % N;
  const pS = pts[idxS];
  const tgS = tangents[idxS];
  const hS = Math.atan2(tgS.x, tgS.z);

  const shipArch = new THREE.Group();
  shipArch.name = "GapuraBangkaiKapal";
  shipArch.position.set(pS.x, pS.y, pS.z);
  shipArch.rotation.y = hS;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4c28, roughness: 0.85 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4b2c15, roughness: 0.88 });
  const coralMat = new THREE.MeshStandardMaterial({ color: 0xc2b6a3, roughness: 0.9 });

  const hullGeo = new THREE.CylinderGeometry(2.6, 3.6, 13.5, 12, 1, false, 0, Math.PI * 1.15);
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, woodMat);
  hull.name = "ShipWood";
  hull.rotation.set(0.12, 0, -1.02);
  hull.position.set(-(HALF + 6.4), 1.4, 0);
  hull.castShadow = true;
  shipArch.add(hull);

  for (const [z, k] of [[-4.2, 0], [-1.5, 1], [1.4, 2]]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(2.9 - k * 0.22, 0.22, 6, 14, Math.PI * 0.78), darkWoodMat);
    rib.position.set(-(HALF + 8.0), 0.2, z);
    rib.rotation.z = 0.26;
    rib.castShadow = true;
    shipArch.add(rib);
  }

  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  for (const [ox, oy, oz, rad] of [[0, 2.2, 0, 3.3], [0.5, 5.6, -0.3, 2.6], [-0.3, 8.4, 0.2, 2.1]]) {
    const rk = new THREE.Mesh(rockGeo, coralMat);
    rk.name = "CoralPillarRock";
    rk.position.set(HALF + 4.8 + ox, oy, oz);
    rk.scale.set(rad, rad * 1.15, rad * 0.95);
    rk.rotation.set(ox * 0.7, oy * 0.3, oz);
    rk.castShadow = true;
    rk.receiveShadow = true;
    shipArch.add(rk);
  }

  const sparCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-(HALF + 5.2), 5.2, 0),
    new THREE.Vector3(-1.2, 12.8, 0),
    new THREE.Vector3(HALF + 4.4, 9.8, 0)
  );
  const spar = new THREE.Mesh(new THREE.TubeGeometry(sparCurve, 22, 0.44, 8, false), darkWoodMat);
  spar.name = "ShipWood";
  spar.castShadow = true;
  shipArch.add(spar);

  const sail = new THREE.Mesh(
    new THREE.PlaneGeometry(10.2, 3.9),
    new THREE.MeshStandardMaterial({ color: 0xefe3ca, roughness: 0.85, side: THREE.DoubleSide })
  );
  sail.name = "ShipSail";
  sail.position.set(-0.3, 9.6, 0.15);
  sail.rotation.z = -0.08;
  shipArch.add(sail);

  const lantGeo = new THREE.OctahedronGeometry(0.62, 0);
  const lantMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xf59e0b, emissiveIntensity: 1.3, roughness: 0.2 });
  for (const side of [-1, 1]) {
    const lant = new THREE.Mesh(lantGeo, lantMat);
    lant.userData = { kind: "lantern" };
    lant.position.set(side * (HALF - 2.2), 8.9 + (side > 0 ? 1.2 : -0.4), 0);
    shipArch.add(lant);
  }
  arena.add(shipArch);
}

// Helper: road-hugging strip
function makeRoadStrip(centerIdx, halfSamples, halfWidth, yOff, name, mat) {
  const segs = halfSamples * 2;
  const v = [], uvs = [], id = [];
  for (let s = 0; s <= segs; s++) {
    const k = ((centerIdx - halfSamples + s) % N + N) % N;
    const p = pts[k], n = normals[k];
    v.push(
      p.x + n.x * halfWidth, p.y + yOff, p.z + n.z * halfWidth,
      p.x - n.x * halfWidth, p.y + yOff, p.z - n.z * halfWidth
    );
    const vv = s / segs;
    uvs.push(0, vv, 1, vv);
    if (s < segs) {
      const a = s * 2, b = s * 2 + 1, c = (s + 1) * 2, d = (s + 1) * 2 + 1;
      id.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(id);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = name;
  return mesh;
}

// 3j. Glowing Boost Pads & Ramp Launch Chevrons
{
  const padsGrp = new THREE.Group();
  padsGrp.name = "BoostPads";
  const padMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x38bdf8, emissiveIntensity: 0.9, roughness: 0.25 });
  for (const t of PADS) {
    const idx = ((Math.floor(t * N) % N) + N) % N;
    padsGrp.add(makeRoadStrip(idx, 1, WIDTH * 0.25, 0.06, "BoostPadSurface", padMat));
  }
  arena.add(padsGrp);

  const rampGrp = new THREE.Group();
  rampGrp.name = "RampChevrons";
  const rampMat = new THREE.MeshBasicMaterial({ color: 0xffaa22, transparent: true, opacity: 0.9 });
  for (const [ri] of RAMPS) {
    rampGrp.add(makeRoadStrip((ri - 2 + N) % N, 2, WIDTH * 0.36, 0.075, "RampChevron", rampMat));
  }
  arena.add(rampGrp);
}

// 3k. Spinning PBR Item Crates
{
  const cratesGrp = new THREE.Group();
  cratesGrp.name = "ItemCrates";
  const boxGeo = new THREE.BoxGeometry(1.85, 1.85, 1.85);
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x1d6fe8, emissive: 0x1e40af, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.18 });
  const rimGeo = new THREE.BoxGeometry(1.94, 1.94, 1.94);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, wireframe: true });

  BOXES.forEach((t, k) => {
    const idx = ((Math.floor(t * N) % N) + N) % N;
    const p = pts[idx], n = normals[idx];
    const lane = [0, -1, 1][k % 3] * (WIDTH * 0.2);
    const holder = new THREE.Group();
    holder.name = `ItemCrate_${k}`;
    holder.userData = { kind: "itemCrate", trackIdx: idx };
    holder.position.set(p.x + n.x * lane, p.y + 1.35, p.z + n.z * lane);

    const core = new THREE.Mesh(boxGeo, crateMat);
    core.name = "CrateCore";
    core.castShadow = true;
    holder.add(core);
    holder.add(new THREE.Mesh(rimGeo, rimMat));
    cratesGrp.add(holder);
  });
  arena.add(cratesGrp);
}

// 3l. Turn Warning Signs
{
  const signsGrp = new THREE.Group();
  signsGrp.name = "TurnSigns";
  const postGeo = new THREE.CylinderGeometry(0.14, 0.16, 3.6, 6);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 0.88 });
  const boardGeo = new THREE.BoxGeometry(3.8, 1.8, 0.18);
  const faceGeo = new THREE.PlaneGeometry(3.65, 1.65);
  const backMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });

  const bends = pts.map((_, i) => {
    const b = tangents[(i + N - 4) % N];
    const a = tangents[(i + 4) % N];
    return b.x * a.z - b.z * a.x;
  });
  const sites = [];
  const minGap = Math.ceil((52 * N) / trackLen);
  const cands = bends
    .map((turn, i) => ({ turn, i }))
    .filter((c) => Math.abs(c.turn) > 0.32)
    .sort((a, b) => Math.abs(b.turn) - Math.abs(a.turn));

  for (const { turn, i } of cands) {
    if (sites.some((j) => Math.min(Math.abs(i - j), N - Math.abs(i - j)) < minGap)) continue;
    const side = -Math.sign(turn) * (HALF + 6.5);
    const p = pts[i], n = normals[i];
    const x = p.x + n.x * side, z = p.z + n.z * side;
    if (trackDist(x, z) < HALF + 4.5) continue;
    const app = pts[(i + N - 7) % N];
    const sign = new THREE.Group();
    sign.position.set(x, groundH(x, z), z);
    sign.rotation.y = Math.atan2(app.x - x, app.z - z);

    for (const px of [-1.2, 1.2]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, 1.8, 0);
      post.castShadow = true;
      sign.add(post);
    }
    const board = new THREE.Mesh(boardGeo, backMat);
    board.position.set(0, 3.2, 0);
    board.castShadow = true;
    sign.add(board);

    const face = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }));
    face.name = turn > 0 ? "TurnSignFaceR" : "TurnSignFaceL";
    face.position.set(0, 3.2, 0.11);
    sign.add(face);

    signsGrp.add(sign);
    sites.push(i);
  }
  arena.add(signsGrp);
}

// 3m. Lush Tropical Palm Trees (curated hero groves framing Start Line + scattered island groves!)
{
  const palmsGrp = new THREE.Group();
  palmsGrp.name = "PalmTrees";
  const rng = mulberry32(4207);

  const trunkSegGeo = new THREE.CylinderGeometry(0.32, 0.42, 2.0, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5634, roughness: 0.92 });
  const nutGeo = new THREE.SphereGeometry(0.28, 7, 6);
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x5c3818, roughness: 0.85 });
  const frondMat1 = new THREE.MeshStandardMaterial({ color: 0x2b8438, roughness: 0.58, side: THREE.DoubleSide });
  const frondMat2 = new THREE.MeshStandardMaterial({ color: 0x3ea044, roughness: 0.54, side: THREE.DoubleSide });

  // Sculpted arched palm frond quad with proper 0..1 UVs for feathered pinnate palm leaflet alpha texture!
  const frondGeo = new THREE.PlaneGeometry(1.75, 5.2, 4, 10);
  frondGeo.translate(0, 2.6, 0);
  frondGeo.rotateX(Math.PI / 2);
  const fp = frondGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const z = fp.getZ(i);
    const x = fp.getX(i);
    const u = Math.max(0, Math.min(1, z / 5.2));
    // Natural graceful palm arch + V-crease along central rachis
    fp.setY(i, 0.55 * Math.sin(u * Math.PI * 0.78) - 0.95 * u * u - Math.abs(x) * 0.22);
  }
  frondGeo.computeVertexNormals();

  const placed = [];
  function addPalm(x, z, sc, rotY) {
    placed.push([x, z]);
    const palm = new THREE.Group();
    palm.name = `PalmTree_${placed.length}`;
    palm.position.set(x, groundH(x, z) - 0.25, z);
    palm.scale.setScalar(sc);
    palm.rotation.y = rotY;

    const segCount = 5;
    let cx = 0, cy = 0;
    const lean = 0.09 + rng() * 0.12;
    for (let s = 0; s < segCount; s++) {
      const seg = new THREE.Mesh(trunkSegGeo, trunkMat);
      seg.name = "TrunkSeg";
      const ang = lean * s;
      seg.position.set(cx + Math.sin(ang) * 0.85, cy + 0.95, 0);
      seg.rotation.z = -ang;
      const taper = 1 - s * 0.11;
      seg.scale.set(taper, 1.02, taper);
      seg.castShadow = true;
      palm.add(seg);
      cx += Math.sin(ang) * 1.75;
      cy += Math.cos(ang) * 1.82;
    }

    const crown = new THREE.Group();
    crown.position.set(cx, cy, 0);
    crown.userData = { kind: "palmCrown" };

    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2;
      const nut = new THREE.Mesh(nutGeo, nutMat);
      nut.position.set(Math.cos(ca) * 0.35, -0.25, Math.sin(ca) * 0.35);
      crown.add(nut);
    }
    for (let f = 0; f < 8; f++) {
      const fa = (f / 8) * Math.PI * 2 + (rng() - 0.5) * 0.18;
      const fr = new THREE.Mesh(frondGeo, f % 2 === 0 ? frondMat1 : frondMat2);
      fr.name = "PalmFrond";
      fr.rotation.y = fa;
      fr.rotation.x = -0.15 + (f % 2) * 0.14;
      fr.castShadow = true;
      crown.add(fr);
    }
    palm.add(crown);
    palmsGrp.add(palm);
  }

  // Curated hero palms framing Start/Finish straight & key corners so menu + start look lush!
  const heroSpecs = [
    [0.96, 1, HALF + 9], [0.98, -1, HALF + 10], [0.02, 1, HALF + 11], [0.03, -1, HALF + 10],
    [0.07, 1, HALF + 12], [0.10, -1, HALF + 11], [0.15, 1, HALF + 13], [0.19, -1, HALF + 12],
    [0.27, 1, HALF + 13], [0.36, -1, HALF + 12], [0.48, 1, HALF + 13], [0.60, -1, HALF + 12],
    [0.72, 1, HALF + 13], [0.85, -1, HALF + 12], [0.92, 1, HALF + 11],
  ];
  for (const [t, side, dist] of heroSpecs) {
    const p = at(t, side, dist);
    if (trackDist(p.x, p.z) >= HALF + 7.5) {
      addPalm(p.x, p.z, 0.95 + rng() * 0.42, rng() * Math.PI * 2);
    }
  }

  // Additional lush coastal palms scattered across island dunes
  let guard = 0;
  while (placed.length < 56 && guard++ < 1000) {
    const ti = Math.floor(rng() * N);
    const side = rng() < 0.5 ? -1 : 1;
    const dist = HALF + 11 + rng() * 64;
    const x = pts[ti].x + normals[ti].x * side * dist + (rng() - 0.5) * 14;
    const z = pts[ti].z + normals[ti].z * side * dist + (rng() - 0.5) * 14;
    if (Math.hypot(x, z) > 290 || trackDist(x, z) < HALF + 8.5) continue;
    if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 11)) continue;
    addPalm(x, z, 0.85 + rng() * 0.55, rng() * Math.PI * 2);
  }
  arena.add(palmsGrp);
}

// 3n. Coastal Rocks, Tropical Bush Tufts, Beach Huts, Parasols & Pier
{
  const rng = mulberry32(8192);
  const rocksGrp = new THREE.Group();
  rocksGrp.name = "CoastalRocks";
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rockMats = [
    new THREE.MeshStandardMaterial({ color: 0xc2b8a8, roughness: 0.90 }),
    new THREE.MeshStandardMaterial({ color: 0xa89d8d, roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ color: 0xd1c8b6, roughness: 0.88 }),
  ];

  for (let i = 0; i < 52; i++) {
    const ti = Math.floor(rng() * N);
    const side = rng() < 0.5 ? -1 : 1;
    const dist = HALF + 9.5 + rng() * 88;
    const x = pts[ti].x + normals[ti].x * side * dist + (rng() - 0.5) * 16;
    const z = pts[ti].z + normals[ti].z * side * dist + (rng() - 0.5) * 16;
    if (Math.hypot(x, z) > 335 || trackDist(x, z) < HALF + 7.5) continue;
    const s = 1.1 + rng() * 3.4;
    const rk = new THREE.Mesh(rockGeo, rockMats[i % rockMats.length]);
    rk.name = `CoastalRock_${i}`;
    rk.position.set(x, groundH(x, z) + s * 0.3, z);
    rk.scale.set(s * (0.9 + rng() * 0.5), s * (0.55 + rng() * 0.45), s * (0.9 + rng() * 0.5));
    rk.rotation.set(rng() * 0.6, rng() * Math.PI * 2, rng() * 0.6);
    rk.castShadow = true;
    rk.receiveShadow = true;
    rocksGrp.add(rk);
  }
  arena.add(rocksGrp);

  // Botanical multi-blade tropical fern & coastal pandan rosette clusters (replaces smooth blob bushes!)
  const bushGrp = new THREE.Group();
  bushGrp.name = "TropicalFoliage";
  const fernBladeGeo = new THREE.PlaneGeometry(0.55, 1.65, 2, 5);
  fernBladeGeo.translate(0, 0.82, 0);
  const fbp = fernBladeGeo.attributes.position;
  for (let i = 0; i < fbp.count; i++) {
    const y = fbp.getY(i);
    const u = y / 1.65;
    fbp.setX(i, fbp.getX(i) * (1 - u * 0.75) * Math.sin(Math.min(1, u * 1.45) * Math.PI * 0.5));
    fbp.setZ(i, 0.65 * u * u);
  }
  fernBladeGeo.computeVertexNormals();
  const fernMats = [
    new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.62, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x459a3f, roughness: 0.58, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x24662a, roughness: 0.66, side: THREE.DoubleSide }),
  ];
  const flowerGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.55 });
  for (let i = 0; i < 58; i++) {
    const ti = Math.floor(rng() * N);
    const side = rng() < 0.5 ? -1 : 1;
    const dist = HALF + 6.5 + rng() * 44;
    const x = pts[ti].x + normals[ti].x * side * dist + (rng() - 0.5) * 8;
    const z = pts[ti].z + normals[ti].z * side * dist + (rng() - 0.5) * 8;
    if (trackDist(x, z) < HALF + 5.5) continue;
    const s = 0.72 + rng() * 0.75;
    const tuft = new THREE.Group();
    tuft.position.set(x, groundH(x, z) - 0.05, z);
    tuft.scale.setScalar(s);
    tuft.rotation.y = rng() * Math.PI * 2;
    const mat = fernMats[i % fernMats.length];
    for (let b = 0; b < 7; b++) {
      const blade = new THREE.Mesh(fernBladeGeo, mat);
      blade.rotation.y = (b / 7) * Math.PI * 2 + (b % 2) * 0.2;
      blade.rotation.x = 0.42 + (b % 3) * 0.16;
      blade.castShadow = true;
      tuft.add(blade);
    }
    if (i % 4 === 0) {
      const fl = new THREE.Mesh(flowerGeo, flowerMat);
      fl.position.set(0.15, 0.78, 0.1);
      tuft.add(fl);
    }
    bushGrp.add(tuft);
  }
  arena.add(bushGrp);

  // Beach Huts, Parasols & Pier
  const propsGrp = new THREE.Group();
  propsGrp.name = "BeachProps";
  const hutPostGeo = new THREE.CylinderGeometry(0.16, 0.18, 3.2, 6);
  const hutRoofGeo = new THREE.ConeGeometry(4.0, 2.35, 8);
  const hutDeckGeo = new THREE.BoxGeometry(4.6, 0.35, 4.6);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7b5230, roughness: 0.86 });
  const thatchMat = new THREE.MeshStandardMaterial({ color: 0xc9a861, roughness: 0.95 });

  for (const hs of [
    at(0.05, -1, HALF + 16),
    at(0.08, 1, HALF + 18),
    at(0.45, 1, HALF + 20),
    at(0.76, -1, HALF + 19),
    at(0.92, -1, HALF + 17),
  ]) {
    if (trackDist(hs.x, hs.z) < HALF + 11) continue;
    const hut = new THREE.Group();
    hut.position.set(hs.x, groundH(hs.x, hs.z), hs.z);
    hut.rotation.y = hs.heading;
    const deck = new THREE.Mesh(hutDeckGeo, woodMat);
    deck.name = "HutWood";
    deck.position.y = 0.25;
    deck.receiveShadow = true;
    hut.add(deck);
    for (const px of [-1.8, 1.8]) {
      for (const pz of [-1.8, 1.8]) {
        const post = new THREE.Mesh(hutPostGeo, woodMat);
        post.name = "HutWood";
        post.position.set(px, 1.8, pz);
        post.castShadow = true;
        hut.add(post);
      }
    }
    const roof = new THREE.Mesh(hutRoofGeo, thatchMat);
    roof.position.y = 4.35;
    roof.castShadow = true;
    hut.add(roof);
    propsGrp.add(hut);
  }

  const poleGeo = new THREE.CylinderGeometry(0.07, 0.08, 3.1, 6);
  const umbGeo = new THREE.ConeGeometry(2.15, 0.85, 8);
  const umbColors = [0xe11d48, 0x0284c7, 0xf59e0b, 0x10b981];
  [
    at(0.02, 1, HALF + 14),
    at(0.04, 1, HALF + 18),
    at(0.56, -1, HALF + 15),
    at(0.58, -1, HALF + 19),
    at(0.84, 1, HALF + 15),
    at(0.97, 1, HALF + 14),
  ].forEach((ps, idx) => {
    if (trackDist(ps.x, ps.z) < HALF + 8.5) return;
    const p = new THREE.Group();
    p.position.set(ps.x, groundH(ps.x, ps.z), ps.z);
    p.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.1;
    const pole = new THREE.Mesh(poleGeo, woodMat);
    pole.position.y = 1.5;
    p.add(pole);
    const umb = new THREE.Mesh(umbGeo, new THREE.MeshStandardMaterial({ color: umbColors[idx % umbColors.length], roughness: 0.65 }));
    umb.position.y = 3.1;
    umb.castShadow = true;
    p.add(umb);
    propsGrp.add(p);
  });

  const pier = new THREE.Group();
  pier.name = "WoodenPier";
  pier.position.set(328, 0.85, -135);
  pier.rotation.y = -0.4;
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.35, 36), woodMat);
  pierDeck.name = "PierWood";
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  pier.add(pierDeck);
  const pilingGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.4, 7);
  for (let z = -15; z <= 15; z += 6) {
    for (const x of [-2.3, 2.3]) {
      const pil = new THREE.Mesh(pilingGeo, woodMat);
      pil.name = "PierWood";
      pil.position.set(x, -1.2, z);
      pier.add(pil);
    }
  }
  propsGrp.add(pier);
  arena.add(propsGrp);
}

// 3o. Sculpted Distant Volcanic Archipelago Ridges on Horizon (organic displaced peaks, not sharp pyramids!)
{
  const distGrp = new THREE.Group();
  distGrp.name = "DistantIslands";
  const islMat = new THREE.MeshStandardMaterial({ color: 0x4a7b85, roughness: 0.94, metalness: 0.02 });

  function makeVolcanicIslandGeo(rad, h, seed) {
    const g = new THREE.CylinderGeometry(rad * 0.14, rad, h, 24, 6, false);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const u = (vy + h * 0.5) / h; // 0 at base, 1 at summit
      const ang = Math.atan2(vz, vx);
      const ridge =
        Math.sin(ang * 3 + seed) * 0.18 +
        Math.cos(ang * 5 - seed * 1.7) * 0.11 +
        Math.sin(ang * 7 + seed * 0.5) * 0.06;
      const radialScale = 1 + ridge * (0.35 + 0.65 * (1 - u));
      // Smooth volcanic slope profile (wider flared coastal skirts + gentle rounded caldera top)
      const flare = 1 + Math.pow(1 - u, 2.2) * 0.35;
      pos.setX(i, vx * radialScale * flare);
      pos.setZ(i, vz * radialScale * flare);
      pos.setY(i, vy + ridge * h * 0.16 * u);
    }
    g.computeVertexNormals();
    return g;
  }

  [
    [700, -310, 120, 48, 1.1],
    [580, 520, 145, 58, 2.4],
    [-680, 420, 130, 52, 3.7],
    [-740, -350, 150, 62, 5.0],
    [90, -800, 140, 46, 6.2],
    [-140, 780, 125, 42, 7.5],
  ].forEach(([ix, iz, rad, h, sd]) => {
    const m = new THREE.Mesh(makeVolcanicIslandGeo(rad, h, sd), islMat);
    m.position.set(ix, h * 0.40 - 3.5, iz);
    m.scale.set(1.45, 1.0, 0.85);
    m.rotation.y = sd;
    distGrp.add(m);
  });
  arena.add(distGrp);
}

// 3p. Fluffy Sunlit Tropical Clouds
{
  const cloudGrp = new THREE.Group();
  cloudGrp.name = "TropicalClouds";
  const rng = mulberry32(9901);
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, emissive: 0xeef6ff, emissiveIntensity: 0.32 });

  for (let i = 0; i < 11; i++) {
    const cl = new THREE.Group();
    cl.userData = { kind: "cloud", speed: 0.7 + rng() * 0.9 };
    for (let j = 0; j < 4; j++) {
      const s = new THREE.Mesh(puffGeo, cloudMat);
      const r = 8 + rng() * 8;
      s.scale.set(r * 1.4, r * 0.52, r * 0.95);
      s.position.set((j - 1.5) * 10 + (rng() - 0.5) * 4, (rng() - 0.5) * 2.5, (rng() - 0.5) * 5);
      cl.add(s);
    }
    cl.position.set((rng() - 0.5) * 760, 78 + rng() * 44, (rng() - 0.5) * 760);
    cloudGrp.add(cl);
  }
  arena.add(cloudGrp);
}

// ============================================================
// 4. Sculpt Semi-Realistic Aerodynamic Kart Body + Mount Sculpted Organic BekicotDriver!
// ============================================================
const tplJson = JSON.parse(fs.readFileSync(TEMPLATE_PATH, "utf8"));
const loader = new THREE.ObjectLoader();
const rawTemplate = loader.parse(tplJson);
const baseDriver = rawTemplate.getObjectByName("BekicotDriver");
if (!baseDriver) throw new Error("BekicotDriver not found in template");

// Shared sculpted kart geometries (beveled aerodynamic bodywork, curved fenders, 5-spoke alloy rims, twin headers!)
const kartGeos = (() => {
  // Aerodynamic sculpted floor tub / body silhouette (extruded horizontally, nose at -Z)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.52, -1.68);
  bodyShape.quadraticCurveTo(0, -1.98, 0.52, -1.68); // curved aero nose
  bodyShape.lineTo(0.86, -0.82);
  bodyShape.quadraticCurveTo(1.06, -0.58, 1.06, -0.15); // sculpted right sidepod
  bodyShape.lineTo(1.04, 0.85);
  bodyShape.quadraticCurveTo(1.02, 1.38, 0.72, 1.48); // tapered rear cowl
  bodyShape.lineTo(-0.72, 1.48);
  bodyShape.quadraticCurveTo(-1.02, 1.38, -1.04, 0.85);
  bodyShape.lineTo(-1.06, -0.15);
  bodyShape.quadraticCurveTo(-1.06, -0.58, -0.86, -0.82);
  bodyShape.closePath();

  const mainBody = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.30,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.09,
    bevelSegments: 4,
    curveSegments: 12,
  });
  mainBody.rotateX(Math.PI / 2); // now lies flat in XZ with nose at -Z!

  // Sculpted raised nose cowling
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.42, -1.62);
  noseShape.quadraticCurveTo(0, -1.86, 0.42, -1.62);
  noseShape.lineTo(0.56, -0.68);
  noseShape.lineTo(-0.56, -0.68);
  noseShape.closePath();
  const noseHood = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 3,
    curveSegments: 10,
  });
  noseHood.rotateX(Math.PI / 2);

  // Sidepod sculpted accent fairing
  const podGeo = new THREE.BoxGeometry(0.28, 0.28, 1.18);
  // Front aero chin spoiler + tubular bumper
  const bumperTube = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.92, 0.34, -1.52),
      new THREE.Vector3(-0.62, 0.30, -1.86),
      new THREE.Vector3(0, 0.28, -1.94),
      new THREE.Vector3(0.62, 0.30, -1.86),
      new THREE.Vector3(0.92, 0.34, -1.52),
    ]),
    20,
    0.065,
    8,
    false
  );
  // Rear tubular crash bar
  const rearBar = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.96, 0.38, 1.48),
      new THREE.Vector3(-0.75, 0.38, 1.66),
      new THREE.Vector3(0.75, 0.38, 1.66),
      new THREE.Vector3(0.96, 0.38, 1.48),
    ]),
    16,
    0.06,
    8,
    false
  );

  // Sculpted bucket seat + backrest
  const seatBase = new THREE.BoxGeometry(0.96, 0.16, 0.92);
  const seatBack = new THREE.BoxGeometry(0.94, 0.72, 0.18);

  // Steering column & curved steering wheel
  const steerCol = new THREE.CylinderGeometry(0.05, 0.055, 0.72, 8);
  const steerWheel = new THREE.TorusGeometry(0.24, 0.04, 8, 18);

  // Aerodynamic twin-pillar GT rear spoiler wing + sculpted endplates
  const wingBlade = new THREE.BoxGeometry(1.92, 0.09, 0.44);
  const wingEnd = new THREE.BoxGeometry(0.07, 0.44, 0.56);
  const wingStrut = new THREE.BoxGeometry(0.08, 0.62, 0.28);

  // Twin angled chrome exhaust pipes + glowing inner flame cones
  const exPipe = new THREE.CylinderGeometry(0.11, 0.14, 0.76, 12);
  const exTip = new THREE.TorusGeometry(0.115, 0.022, 8, 16);
  const flameCone = new THREE.ConeGeometry(0.14, 0.85, 10, 1, true);
  flameCone.rotateX(Math.PI / 2); // point backward (+Z)

  // Headlight pods & rear LED tail light strip
  const headLamp = new THREE.SphereGeometry(0.12, 10, 8);
  const tailStrip = new THREE.BoxGeometry(1.12, 0.08, 0.06);

  // Wide low-profile racing tire + recessed 5-spoke metallic alloy rim + red brake caliper!
  const tireFront = new THREE.CylinderGeometry(0.41, 0.41, 0.36, 20);
  tireFront.rotateZ(Math.PI / 2);
  const tireRear = new THREE.CylinderGeometry(0.48, 0.48, 0.48, 22);
  tireRear.rotateZ(Math.PI / 2);

  const rimFront = new THREE.CylinderGeometry(0.25, 0.25, 0.38, 16);
  rimFront.rotateZ(Math.PI / 2);
  const rimRear = new THREE.CylinderGeometry(0.30, 0.30, 0.50, 16);
  rimRear.rotateZ(Math.PI / 2);

  const spokeGeo = new THREE.BoxGeometry(0.40, 0.46, 0.07);
  const hubCap = new THREE.CylinderGeometry(0.09, 0.09, 0.42, 10);
  hubCap.rotateZ(Math.PI / 2);

  const shadowGeo = new THREE.CircleGeometry(1.85, 22);
  shadowGeo.rotateX(-Math.PI / 2);

  return {
    mainBody, noseHood, podGeo, bumperTube, rearBar, seatBase, seatBack,
    steerCol, steerWheel, wingBlade, wingEnd, wingStrut, exPipe, exTip,
    flameCone, headLamp, tailStrip, tireFront, tireRear, rimFront, rimRear,
    spokeGeo, hubCap, shadowGeo,
  };
})();

function makeWheelGroup(name, isFront, tireMat, rimMat, hubMat) {
  const g = new THREE.Group();
  g.name = name;
  const tire = new THREE.Mesh(isFront ? kartGeos.tireFront : kartGeos.tireRear, tireMat);
  tire.name = "TireMesh";
  tire.castShadow = true;
  g.add(tire);

  const rim = new THREE.Mesh(isFront ? kartGeos.rimFront : kartGeos.rimRear, rimMat);
  rim.name = "RimMesh";
  g.add(rim);

  // 5-spoke alloy detail
  const spokeScale = isFront ? 0.85 : 1.05;
  for (let s = 0; s < 5; s++) {
    const sp = new THREE.Mesh(kartGeos.spokeGeo, rimMat);
    sp.name = "RimMesh";
    sp.rotation.x = (s / 5) * Math.PI;
    sp.scale.set(isFront ? 0.96 : 1.25, spokeScale, 1);
    g.add(sp);
  }
  const cap = new THREE.Mesh(kartGeos.hubCap, hubMat);
  cap.scale.x = isFront ? 0.98 : 1.22;
  g.add(cap);
  return g;
}

function makeRacerKart(name, uuid, gridIdx, preset) {
  const root = new THREE.Group();
  root.name = name;
  root.uuid = uuid;

  const chassisMat = new THREE.MeshStandardMaterial({ color: preset.chassisHex, roughness: 0.22, metalness: preset.isIron ? 0.58 : 0.34 });
  const noseMat = new THREE.MeshStandardMaterial({ color: preset.noseHex, roughness: 0.24, metalness: 0.28 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.45, metalness: 0.35 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.12, metalness: 0.94 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.82, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d8e2, roughness: 0.16, metalness: 0.92 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 1.6, roughness: 0.1 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.4, roughness: 0.2 });
  const flameMat = new THREE.MeshBasicMaterial({ color: preset.flameHex, transparent: true, opacity: 0.9 });

  const bodyPivot = new THREE.Group();
  bodyPivot.name = "KartBodyPivot";
  root.add(bodyPivot);

  // Main beveled aerodynamic hull
  const bodyMesh = new THREE.Mesh(kartGeos.mainBody, chassisMat);
  bodyMesh.name = "KartChassis";
  bodyMesh.position.set(0, 0.56, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyPivot.add(bodyMesh);

  // Raised sleek race nose cowling
  const noseMesh = new THREE.Mesh(kartGeos.noseHood, noseMat);
  noseMesh.name = "KartNose";
  noseMesh.position.set(0, 0.72, -0.02);
  noseMesh.castShadow = true;
  bodyPivot.add(noseMesh);

  // Sculpted sidepod vents & accents
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(kartGeos.podGeo, noseMat);
    pod.name = "KartNose";
    pod.position.set(side * 1.04, 0.48, 0.16);
    pod.castShadow = true;
    bodyPivot.add(pod);

    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.48), carbonMat);
    vent.position.set(side * 1.15, 0.48, -0.18);
    bodyPivot.add(vent);
  }

  // Tubular chrome front & rear nerf bars
  const fBump = new THREE.Mesh(kartGeos.bumperTube, chromeMat);
  fBump.name = "ExhaustPipe";
  fBump.castShadow = true;
  bodyPivot.add(fBump);
  const rBump = new THREE.Mesh(kartGeos.rearBar, chromeMat);
  rBump.name = "ExhaustPipe";
  bodyPivot.add(rBump);

  // Cockpit bucket seat & steering column
  const seatB = new THREE.Mesh(kartGeos.seatBase, carbonMat);
  seatB.position.set(0, 0.60, 0.22);
  bodyPivot.add(seatB);
  const seatBk = new THREE.Mesh(kartGeos.seatBack, carbonMat);
  seatBk.position.set(0, 0.92, 0.66);
  seatBk.rotation.x = -0.22;
  bodyPivot.add(seatBk);

  const sCol = new THREE.Mesh(kartGeos.steerCol, carbonMat);
  sCol.position.set(0, 0.86, -0.68);
  sCol.rotation.x = 0.52;
  bodyPivot.add(sCol);
  const sWheel = new THREE.Mesh(kartGeos.steerWheel, carbonMat);
  sWheel.position.set(0, 1.16, -0.48);
  sWheel.rotation.x = 0.52;
  bodyPivot.add(sWheel);

  // Aerodynamic twin-pillar GT rear wing
  const wing = new THREE.Mesh(kartGeos.wingBlade, noseMat);
  wing.name = "KartNose";
  wing.position.set(0, 1.38, 1.34);
  wing.rotation.x = 0.14;
  wing.castShadow = true;
  bodyPivot.add(wing);
  for (const side of [-1, 1]) {
    const endp = new THREE.Mesh(kartGeos.wingEnd, chassisMat);
    endp.name = "KartChassis";
    endp.position.set(side * 0.96, 1.36, 1.32);
    endp.castShadow = true;
    bodyPivot.add(endp);
    const strut = new THREE.Mesh(kartGeos.wingStrut, carbonMat);
    strut.position.set(side * 0.52, 0.96, 1.24);
    strut.rotation.x = 0.18;
    bodyPivot.add(strut);
  }

  // Glowing LED Headlights & Ruby Tail Light Strip
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(kartGeos.headLamp, lampMat);
    hl.position.set(side * 0.44, 0.60, -1.64);
    hl.scale.set(1.2, 0.85, 0.65);
    bodyPivot.add(hl);
  }
  const tl = new THREE.Mesh(kartGeos.tailStrip, tailMat);
  tl.position.set(0, 0.66, 1.54);
  bodyPivot.add(tl);

  // Twin angled chrome exhaust pipes + exhaust boost flames
  for (const [side, fname] of [[-1, "ExhaustFlameL"], [1, "ExhaustFlameR"]]) {
    const pipe = new THREE.Mesh(kartGeos.exPipe, chromeMat);
    pipe.name = "ExhaustPipe";
    pipe.position.set(side * 0.44, 0.72, 1.56);
    pipe.rotation.x = 1.28;
    pipe.rotation.z = side * 0.14;
    pipe.castShadow = true;
    bodyPivot.add(pipe);

    const tip = new THREE.Mesh(kartGeos.exTip, chromeMat);
    tip.name = "ExhaustPipe";
    tip.position.set(side * 0.48, 0.82, 1.92);
    bodyPivot.add(tip);

    const flame = new THREE.Mesh(kartGeos.flameCone, flameMat);
    flame.name = fname;
    flame.position.set(side * 0.48, 0.84, 2.38);
    flame.visible = false;
    bodyPivot.add(flame);
  }

  // Mount the sculpted organic BekicotDriver snail rig cleanly into the cockpit!
  const driver = baseDriver.clone(true);
  const dMatCache = new Map();
  driver.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    const key = `${obj.material.uuid}|${obj.name}`;
    let m = dMatCache.get(key);
    if (!m) {
      m = obj.material.clone();
      if (obj.name === "SnailShellReal") m.color.setHex(preset.shellHex);
      else if (obj.name === "SnailSkinReal") m.color.setHex(preset.skinHex);
      else if (obj.name === "ScarfTail") m.color.setHex(preset.scarfHex);
      dMatCache.set(key, m);
    }
    obj.material = m;
    if (obj.name === "SnailShellReal") obj.userData = { ...obj.userData, shellTone: preset.shellTone };
    else if (obj.name === "SnailSkinReal") obj.userData = { ...obj.userData, skinTone: preset.skinTone };
  });
  driver.position.set(0, 0.08, 0.04);
  bodyPivot.add(driver);

  // 4 Wheels with front steering pivots
  const steerFL = new THREE.Group();
  steerFL.name = "SteerFL";
  steerFL.position.set(-1.14, 0.41, -1.06);
  steerFL.add(makeWheelGroup("WheelFL", true, tireMat, rimMat, chassisMat));
  root.add(steerFL);

  const steerFR = new THREE.Group();
  steerFR.name = "SteerFR";
  steerFR.position.set(1.14, 0.41, -1.06);
  steerFR.add(makeWheelGroup("WheelFR", true, tireMat, rimMat, chassisMat));
  root.add(steerFR);

  const wheelRL = makeWheelGroup("WheelRL", false, tireMat, rimMat, chassisMat);
  wheelRL.position.set(-1.20, 0.48, 1.02);
  root.add(wheelRL);

  const wheelRR = makeWheelGroup("WheelRR", false, tireMat, rimMat, chassisMat);
  wheelRR.position.set(1.20, 0.48, 1.02);
  root.add(wheelRR);

  // Soft contact shadow disc
  const blob = new THREE.Mesh(
    kartGeos.shadowGeo,
    new THREE.MeshBasicMaterial({ color: 0x09111f, transparent: true, opacity: 0.36, depthWrite: false })
  );
  blob.name = "BlobShadow";
  blob.position.set(0, 0.05, 0);
  root.add(blob);

  const gs = slot(gridIdx);
  root.position.copy(gs.pos);
  root.rotation.order = "YXZ";
  root.rotation.set(0, gs.heading, 0);
  root.scale.setScalar(preset.scale);
  return root;
}

const playerKart = makeRacerKart("BekicotKart", PLAYER_UUID, 0, {
  chassisHex: 0xc81e1e, noseHex: 0xf59e0b, scarfHex: 0xdc2626,
  shellHex: 0x9c5a2b, skinHex: 0x9c8b68, flameHex: 0x38bdf8,
  shellTone: "amber", skinTone: "natural", scale: 1.0,
});
const rival1 = makeRacerKart("RivalKart_1", RIVAL1_UUID, 1, {
  chassisHex: 0x3b4454, noseHex: 0xf97316, scarfHex: 0xd97706,
  shellHex: 0x626e7e, skinHex: 0x7a9668, flameHex: 0xff9f1c,
  shellTone: "iron", skinTone: "olive", scale: 1.08, isIron: true,
});
const rival2 = makeRacerKart("RivalKart_2", RIVAL2_UUID, 2, {
  chassisHex: 0x4c1d95, noseHex: 0xc084fc, scarfHex: 0xa855f7,
  shellHex: 0x7e22ce, skinHex: 0xbcb0ee, flameHex: 0xc26bff,
  shellTone: "spectral", skinTone: "ghost", scale: 0.98,
});
const rival3 = makeRacerKart("RivalKart_3", RIVAL3_UUID, 3, {
  chassisHex: 0x1d4ed8, noseHex: 0xfb923c, scarfHex: 0xf97316,
  shellHex: 0x2a7688, skinHex: 0xb6a27c, flameHex: 0xfacc15,
  shellTone: "coastal", skinTone: "sandy", scale: 1.04,
});

scene.add(playerKart, rival1, rival2, rival3);

// CRITICAL: Bake EVERY object's local & world matrix before serializing toJSON()!
scene.updateMatrixWorld(true);

const sceneJson = scene.toJSON();

const rogueScene = {
  initialCameraId: CAMERA_UUID,
  assetConfigs: {},
  scene: sceneJson,
  skybox: {
    _enabled: true,
    _mode: "procedural",
    layers: 1,
    inclination: 0.35,
    azimuth: 0.22,
    mieDirectionalG: 0.99,
    mieCoefficient: 0.004,
    turbidity: 2.6,
    rayleigh: 1.8,
    luminance: 0.95,
    cloudScale: 2.2,
    cloudSpeed: 0.22,
    cloudCoverage: 0.35,
    cloudDensity: 0.35,
    cloudElevation: 0.54,
    showSunDisc: true,
    _sunSpeed: 0,
  },
  components: {
    [ARENA_UUID]: [
      {
        uuid: crypto.randomUUID().toUpperCase(),
        name: "RealisticEnvironment",
        componentPrototypeName: "RealisticEnvironment",
        interface: {
          exposure: "Number",
          envIntensity: "Number",
          sunIntensity: "Number",
          fogDensity: "Number",
        },
        interfaceRefs: {
          exposure: 1.02,
          envIntensity: 1.18,
          sunIntensity: 2.45,
          fogDensity: 0.00085,
        },
        enabled: true,
      },
      {
        uuid: crypto.randomUUID().toUpperCase(),
        name: "BekicotTrackFX",
        componentPrototypeName: "BekicotTrackFX",
        interface: {
          crateSpinSpeed: "Number",
          palmSwayStrength: "Number",
          cloudDriftSpeed: "Number",
        },
        interfaceRefs: {
          crateSpinSpeed: 2.1,
          palmSwayStrength: 0.048,
          cloudDriftSpeed: 1.3,
        },
        enabled: true,
      },
      {
        uuid: crypto.randomUUID().toUpperCase(),
        name: "BekicotItemSystem",
        componentPrototypeName: "BekicotItemSystem",
        interface: {
          boxRespawnTime: "Number",
          missileSpeed: "Number",
          spinDuration: "Number",
          shieldDuration: "Number",
        },
        interfaceRefs: {
          boxRespawnTime: 5.0,
          missileSpeed: 48,
          spinDuration: 1.25,
          shieldDuration: 8.0,
        },
        enabled: true,
      },
      {
        uuid: crypto.randomUUID().toUpperCase(),
        name: "BekicotGameManager",
        componentPrototypeName: "BekicotGameManager",
        interface: {
          totalLaps: "Number",
          enableMusic: "Boolean",
          enableAudio: "Boolean",
          smokeIntensity: "Number",
          effectsIntensity: "Number",
        },
        interfaceRefs: {
          totalLaps: 4,
          enableMusic: true,
          enableAudio: true,
          smokeIntensity: 1.0,
          effectsIntensity: 1.0,
        },
        enabled: true,
      },
    ],
    [OCEAN_UUID]: [
      {
        uuid: crypto.randomUUID().toUpperCase(),
        name: "RealisticOcean",
        componentPrototypeName: "RealisticOcean",
        interface: {
          waveHeight: "Number",
          waveSpeed: "Number",
          foamIntensity: "Number",
          sunGlint: "Number",
          waterClarity: "Number",
          islandRadius: "Number",
        },
        interfaceRefs: {
          waveHeight: 0.52,
          waveSpeed: 1.15,
          foamIntensity: 1.15,
          sunGlint: 1.45,
          waterClarity: 1.05,
          islandRadius: 365,
        },
        enabled: true,
      },
    ],
    [PLAYER_UUID]: [
      {
        uuid: crypto.randomUUID().toUpperCase(),
        name: "BekicotKartController",
        componentPrototypeName: "BekicotKartController",
        interface: {
          maxSpeed: "Number",
          acceleration: "Number",
          brakeForce: "Number",
          turnSpeed: "Number",
          driftTurnMul: "Number",
          boostPower: "Number",
          cameraDistance: "Number",
          cameraHeight: "Number",
          cameraLookAhead: "Number",
        },
        interfaceRefs: {
          maxSpeed: 36,
          acceleration: 30,
          brakeForce: 42,
          turnSpeed: 2.5,
          driftTurnMul: 1.75,
          boostPower: 14,
          cameraDistance: 8.4,
          cameraHeight: 3.55,
          cameraLookAhead: 6.0,
        },
        enabled: true,
      },
    ],
    [RIVAL1_UUID]: [
      {
        uuid: crypto.randomUUID().toUpperCase(),
        name: "BekicotRivalAI",
        componentPrototypeName: "BekicotRivalAI",
        interface: { characterId: "String", gridSlot: "Number", skillMultiplier: "Number" },
        interfaceRefs: { characterId: "besi", gridSlot: 1, skillMultiplier: 1.0 },
        enabled: true,
      },
    ],
    [RIVAL2_UUID]: [
      {
        uuid: crypto.randomUUID().toUpperCase(),
        name: "BekicotRivalAI",
        componentPrototypeName: "BekicotRivalAI",
        interface: { characterId: "String", gridSlot: "Number", skillMultiplier: "Number" },
        interfaceRefs: { characterId: "hantu", gridSlot: 2, skillMultiplier: 1.0 },
        enabled: true,
      },
    ],
    [RIVAL3_UUID]: [
      {
        uuid: crypto.randomUUID().toUpperCase(),
        name: "BekicotRivalAI",
        componentPrototypeName: "BekicotRivalAI",
        interface: { characterId: "String", gridSlot: "Number", skillMultiplier: "Number" },
        interfaceRefs: { characterId: "gesit", gridSlot: 3, skillMultiplier: 1.0 },
        enabled: true,
      },
    ],
  },
};

fs.writeFileSync(SCENE_OUT, JSON.stringify(rogueScene));
const sizeMB = (fs.statSync(SCENE_OUT).size / (1024 * 1024)).toFixed(2);
console.log(
  `Generated semi-realistic PulauBekicot.rogueScene (${sizeMB} MB): ${sceneJson.geometries.length} geometries, ${sceneJson.materials.length} materials, trackLen=${trackLen.toFixed(1)}m`
);
