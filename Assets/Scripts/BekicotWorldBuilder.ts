// Dynamic Semi-Realistic Multi-Track World Builder (Blender .glb landmarks + CC0 photographic PBR maps + CTR bridges/tunnels/water!)
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BekicotAssetLibrary } from "./BekicotAssetLoader";
import { buildCanyonSetPiecesAndScenery } from "./BekicotCanyonBuilder";
import { TrackDef } from "./BekicotConfig";
import { TrackSplineData } from "./TrackSpline";
import RealisticEnvironment from "../Components/RealisticEnvironment.re";

export interface KartWaterSample {
  x: number;
  z: number;
  speedNorm: number;
  inWater: boolean;
}

export interface BuiltTrackWorld {
  root: THREE.Group;
  crates: { obj: THREE.Object3D; idx: number; baseY: number; phase: number }[];
  setStartLights: (stage: number) => void;
  update: (dt: number, elapsed: number, karts?: KartWaterSample[]) => void;
  dispose: () => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise2D(seed: number) {
  const rng = mulberry32(seed);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const fade = (t: number) => t * t * (3 - 2 * t);
  const n2 = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const h = (X: number, Y: number) => p[(p[X & 255] + (Y & 255)) & 511] / 255;
    const u = fade(xf), v = fade(yf);
    return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
  };
  return (x: number, y: number, oct = 3) => {
    let v = 0, amp = 0.5, f = 1, sum = 0;
    for (let i = 0; i < oct; i++) { v += n2(x * f, y * f) * amp; sum += amp; amp *= 0.5; f *= 2.03; }
    return v / sum;
  };
}

function makeBannerTex(trackDef: TrackDef): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d")!;
  const bgMap: Record<string, [string, string]> = {
    pantai: ["#0c4a6e", "#0284c7"],
    hutan: ["#14532d", "#15803d"],
    kawah: ["#450a0a", "#9a3412"],
    salju: ["#1e3a8a", "#0369a1"],
    ngarai: ["#0f4c5c", "#0d9488"],
  };
  const [c0, c1] = bgMap[trackDef.id] || bgMap.pantai;
  const gr = g.createLinearGradient(0, 0, 512, 128);
  gr.addColorStop(0, c0);
  gr.addColorStop(0.5, c1);
  gr.addColorStop(1, c0);
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = "#fbbf24";
  g.lineWidth = 8;
  g.strokeRect(5, 5, 502, 118);
  g.fillStyle = "#fde047";
  g.textAlign = "center";
  g.font = "900 44px system-ui, Arial, sans-serif";
  g.fillText("CRASH BEKICOT", 256, 60);
  g.fillStyle = "#f8fafc";
  g.font = "800 24px system-ui, Arial, sans-serif";
  g.fillText(`${trackDef.name.toUpperCase()} · GRAND PRIX`, 256, 100);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeRoadSurfaceTexture(trackDef: TrackDef, pbrColor?: THREE.Texture): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  const rng = mulberry32(trackDef.id.charCodeAt(0) * 131);

  // Draw photographic CC0 base if loaded, else crisp procedural base
  const img = pbrColor?.image as HTMLImageElement | undefined;
  if (img && img.width > 0) {
    g.drawImage(img, 0, 0, 512, 256);
    // Tint subtly to match biome lighting
    const tint =
      trackDef.id === "hutan" ? "rgba(105,78,44,0.28)" :
      trackDef.id === "kawah" ? "rgba(38,28,36,0.42)" :
      trackDef.id === "salju" ? "rgba(48,58,72,0.22)" :
      trackDef.id === "ngarai" ? "rgba(86,68,50,0.24)" :
      "rgba(58,64,74,0.18)";
    g.fillStyle = tint;
    g.fillRect(0, 0, 512, 256);
  } else {
    g.fillStyle = trackDef.id === "hutan" ? "#7a5e3c" : trackDef.id === "kawah" ? "#3c3742" : "#4a4f59";
    g.fillRect(0, 0, 512, 256);
  }

  // Darker rubber tire grooves along U
  for (const vy of [256 * 0.30, 256 * 0.70]) {
    const gr = g.createLinearGradient(0, vy - 24, 0, vy + 24);
    gr.addColorStop(0, "rgba(15,16,20,0)");
    gr.addColorStop(0.5, "rgba(15,16,20,0.28)");
    gr.addColorStop(1, "rgba(15,16,20,0)");
    g.fillStyle = gr;
    g.fillRect(0, vy - 24, 512, 48);
  }

  // Biome shoulder encroachment (golden beach sand / forest moss / volcanic ash / alpine snow)
  const edgeCol =
    trackDef.id === "pantai" ? "rgba(226,204,150,0.85)" :
    trackDef.id === "hutan" ? "rgba(66,104,45,0.82)" :
    trackDef.id === "kawah" ? "rgba(56,34,42,0.86)" :
    trackDef.id === "ngarai" ? "rgba(182,126,82,0.84)" :
    "rgba(232,244,255,0.92)";
  for (const [y0, dir] of [[0, 1], [256, -1]] as [number, number][]) {
    const gr = g.createLinearGradient(0, y0, 0, y0 + dir * 42);
    gr.addColorStop(0, edgeCol);
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, Math.min(y0, y0 + dir * 42), 512, 42);
  }

  // Painted edge lines & dashed gold/stone centerline
  if (trackDef.id !== "hutan") {
    g.fillStyle = trackDef.id === "kawah" ? "rgba(255,155,60,0.85)" : "rgba(246,245,238,0.88)";
    g.fillRect(0, 19, 512, 8);
    g.fillRect(0, 229, 512, 8);
    for (let i = 0; i < 180; i++) {
      g.fillStyle = "rgba(60,64,72,0.45)";
      const y = rng() < 0.5 ? 19 : 229;
      g.fillRect(rng() * 512, y + rng() * 8, 3 + rng() * 4, 2);
    }
    g.fillStyle = trackDef.id === "kawah" ? "rgba(255,120,40,0.88)" : "rgba(251,191,36,0.88)";
    g.fillRect(60, 124, 140, 8);
    g.fillRect(316, 124, 140, 8);
  } else {
    // Stepping stone center pavers on rainforest dirt trail
    g.fillStyle = "rgba(182,172,150,0.55)";
    for (let x = 24; x < 512; x += 64) {
      g.beginPath();
      g.ellipse(x, 128, 16, 10, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 12;
  return tex;
}

function makeRoadStripGeo(track: TrackSplineData, centerIdx: number, halfSamples: number, halfWidth: number, yOff: number): THREE.BufferGeometry {
  const N = track.N;
  const segs = halfSamples * 2;
  const v: number[] = [];
  const uvs: number[] = [];
  const id: number[] = [];
  for (let s = 0; s <= segs; s++) {
    const k = (((centerIdx - halfSamples + s) % N) + N) % N;
    const p = track.pts[k];
    const n = track.normals[k];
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
  return g;
}

export function buildTrackWorld(
  scene: THREE.Scene,
  track: TrackSplineData,
  assets: BekicotAssetLibrary,
  envComp: RealisticEnvironment | null
): BuiltTrackWorld {
  const def = track.def;
  const N = track.N;
  const HALF = track.half;
  const root = new THREE.Group();
  root.name = `TrackWorld_${def.id}`;
  scene.add(root);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { disposableGeos.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { disposableMats.push(m); return m; };
  const trackTex = <T extends THREE.Texture>(t: T): T => { disposableTex.push(t); return t; };

  // Apply biome sky, lighting & ocean visibility
  envComp?.applyBiomeAtmosphere(def);

  const rng = mulberry32(def.id.split("").reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
  const fbm2 = makeNoise2D(1337 + def.id.charCodeAt(0) * 19);

  const at = (t: number, side: number, dist: number) => {
    const i = (((Math.floor(t * N) % N) + N) % N);
    const p = track.pts[i];
    const n = track.normals[i];
    const tg = track.tangents[i];
    const x = p.x + n.x * side * dist;
    const z = p.z + n.z * side * dist;
    return { i, x, y: track.groundHeightAt(x, z), z, heading: Math.atan2(tg.x, tg.z) };
  };

  // 1. 3D Undulating Road Ribbon with CC0 Photographic Normal + Roughness + Painted Markings!
  {
    const verts: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const k = i % N;
      const p = track.pts[k], n = track.normals[k];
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
    const g = trackGeo(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();

    const pbrKey = def.id === "hutan" ? "dirt" : "asphalt";
    const pack = assets.pbr.get(pbrKey);
    const roadMap = trackTex(makeRoadSurfaceTexture(def, pack?.color));
    const mat = trackMat(new THREE.MeshStandardMaterial({
      map: roadMap,
      normalMap: pack?.normal || null,
      normalScale: new THREE.Vector2(def.id === "hutan" ? 1.35 : 1.25, def.id === "hutan" ? 1.35 : 1.25),
      roughnessMap: pack?.roughness || null,
      roughness: def.id === "salju" ? 0.65 : 0.86,
      metalness: 0.05,
    }));
    const roadMesh = new THREE.Mesh(g, mat);
    roadMesh.name = "TrackRoadSurface";
    roadMesh.receiveShadow = true;
    root.add(roadMesh);
  }

  // 2. Red-White Apex Kerbs (Pantai, Kawah, Salju, Ngarai — skipped on bridges & water crossings!)
  if (def.id !== "hutan") {
    const redV: number[] = [], redId: number[] = [], whtV: number[] = [], whtId: number[] = [];
    for (let i = 0; i < N; i++) {
      if (track.inBridge(i) || track.inWater(i)) continue;
      const tA = track.tangents[(i - 4 + N) % N];
      const tB = track.tangents[(i + 4) % N];
      const turn = tA.x * tB.z - tA.z * tB.x;
      if (Math.abs(turn) < 0.24) continue;
      const side = Math.sign(turn);
      const p0 = track.pts[i], p1 = track.pts[(i + 1) % N];
      const n0 = track.normals[i], n1 = track.normals[(i + 1) % N];
      const rIn = HALF - 0.85, rOut = HALF + 0.35;
      const isRed = i % 2 === 0;
      const vArr = isRed ? redV : whtV;
      const iArr = isRed ? redId : whtId;
      const base = vArr.length / 3;
      vArr.push(
        p0.x + n0.x * side * rIn, p0.y + 0.055, p0.z + n0.z * side * rIn,
        p0.x + n0.x * side * rOut, p0.y + 0.14, p0.z + n0.z * side * rOut,
        p1.x + n1.x * side * rIn, p1.y + 0.055, p1.z + n1.z * side * rIn,
        p1.x + n1.x * side * rOut, p1.y + 0.14, p1.z + n1.z * side * rOut
      );
      if (side > 0) iArr.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      else iArr.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    const addK = (v: number[], id: number[], col: number) => {
      if (!v.length) return;
      const g = trackGeo(new THREE.BufferGeometry());
      g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
      g.setIndex(id);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.68, metalness: 0.06 })));
      m.receiveShadow = true;
      root.add(m);
    };
    addK(redV, redId, def.id === "kawah" ? 0xf97316 : def.id === "salju" ? 0x0284c7 : 0xd6362c);
    addK(whtV, whtId, 0xf3f1ea);
  }

  // 3. Continuous Natural Biome Rock/Moss/Basalt/Snow/Canyon Ridges (upward +Y winding, cleanly skipped on Bridges & Tunnels!)
  {
    const palettes: Record<string, [number, number, number, number, number]> = {
      pantai: [0xead296, 0xdcc182, 0xb8ab98, 0x9a8d7b, 0xe0d4bc],
      hutan:  [0x6b5438, 0x4b6e34, 0x736c5e, 0x566448, 0x4f7836],
      kawah:  [0x3c242c, 0x4e2b34, 0x3b2a34, 0x261922, 0x5e343c],
      salju:  [0xe8f3ff, 0xf4f9ff, 0x89a0b8, 0x6f869e, 0xf8fbff],
      ngarai: [0xc79263, 0xa87148, 0x8a6448, 0x624d3b, 0x5c8543],
    };
    const [bH, dH, r1H, r2H, capH] = palettes[def.id] || palettes.pantai;
    const cBase = new THREE.Color(bH), cDrift = new THREE.Color(dH), cR1 = new THREE.Color(r1H), cR2 = new THREE.Color(r2H), cCap = new THREE.Color(capH);
    const tmpC = new THREE.Color();
    const rockPack = assets.pbr.get(def.id === "kawah" ? "basalt" : def.id === "salju" ? "snow" : "rock");
    const ridgeMat = trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: rockPack?.normal || null,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: rockPack?.roughness || null,
      roughness: 0.88,
      metalness: def.id === "kawah" ? 0.12 : 0.04,
    }));

    for (const side of [1, -1]) {
      const SUB = 2, M_STEPS = N * SUB, K = 7;
      const v: number[] = [], uvs: number[] = [], cols: number[] = [], id: number[] = [];
      for (let m = 0; m < M_STEPS; m++) {
        const f = m / SUB, i0 = Math.floor(f) % N, i1 = (i0 + 1) % N, u = f - Math.floor(f);
        const p0 = track.pts[i0], p1 = track.pts[i1], n0 = track.normals[i0], n1 = track.normals[i1];
        const px = p0.x + (p1.x - p0.x) * u, py = p0.y + (p1.y - p0.y) * u, pz = p0.z + (p1.z - p0.z) * u;
        let nx = n0.x + (n1.x - n0.x) * u, nz = n0.z + (n1.z - n0.z) * u;
        const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        const ph = m * 0.28 + (side > 0 ? 0 : 4.7);
        const nA = 0.5 + 0.5 * (Math.sin(ph) * 0.55 + Math.sin(ph * 2.37 + 1.3) * 0.3 + Math.cos(ph * 4.13 + 0.7) * 0.15);
        const nB = 0.5 + 0.5 * (Math.cos(ph * 1.41 + 0.9) * 0.6 + Math.sin(ph * 3.17 + 2.1) * 0.4);
        const crag = Math.sin(ph * 3.7) * 0.16;
        const inW = !!track.inWater(i0);
        const hMul = inW ? 0.42 : 1.0;
        const prof = [
          { off: HALF - 0.35, y: 0.025, col: cBase },
          { off: HALF + 0.05 + crag * 0.35, y: (0.26 + 0.14 * nB) * hMul, col: tmpC.copy(cBase).lerp(cDrift, 0.55).clone() },
          { off: HALF + 0.44 + crag * 0.65, y: (0.66 + 0.28 * nA) * hMul, col: tmpC.copy(cR1).lerp(cDrift, nB * 0.25).clone() },
          { off: HALF + 0.98 + crag * 0.80, y: (0.82 + 0.34 * nA) * hMul, col: tmpC.copy(cR2).lerp(cCap, nA * 0.52).clone() },
          { off: HALF + 1.65 + crag * 0.60, y: (0.58 + 0.22 * nB) * hMul, col: tmpC.copy(cR1).lerp(cR2, 0.45).clone() },
          { off: HALF + 2.45 + crag * 0.40, y: (0.22 + 0.12 * nB) * hMul, col: cDrift },
          { off: HALF + 3.60, y: -0.45, col: cBase },
        ];
        for (let k = 0; k < K; k++) {
          const pr = prof[k];
          const d = side * pr.off;
          v.push(px + nx * d, py + pr.y, pz + nz * d);
          uvs.push(m * 0.28, k / (K - 1));
          cols.push(pr.col.r, pr.col.g, pr.col.b);
        }
        const nearAquaApproach = track.tunnelSpans.some(
          (ts) => ts.style === "aqua" && ((i0 >= ts.iStart - 8 && i0 <= ts.iEnd + 7) || (i1 >= ts.iStart - 8 && i1 <= ts.iEnd + 7))
        );
        const skipSeg = !!(
          track.inBridge(i0) || track.inBridge(i1) ||
          track.inTunnel(i0) || track.inTunnel(i1) ||
          track.inWater(i0) || track.inWater(i1) ||
          nearAquaApproach
        );
        if (!skipSeg) {
          const rowA = m * K, rowB = ((m + 1) % M_STEPS) * K;
          for (let k = 0; k < K - 1; k++) {
            const a = rowA + k, b = rowA + k + 1, c = rowB + k, d = rowB + k + 1;
            if (side > 0) id.push(a, b, c, b, d, c);
            else id.push(a, c, b, b, c, d);
          }
        }
      }
      const g = trackGeo(new THREE.BufferGeometry());
      g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex(id);
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, ridgeMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }

  // 4. Sculpted Radial Biome Terrain (with CC0 photographic detail normal/roughness maps!)
  {
    const isLarge = track.maxRadius > 160;
    const NR = isLarge ? 66 : 50;
    const NS = isLarge ? 128 : 104;
    const RD = Math.max(385, Math.ceil(track.maxRadius + 195));
    const edgeT = 0.91;
    const verts: number[] = [], uvs: number[] = [], cols: number[] = [], idx: number[] = [];
    const tmp = new THREE.Color();

    const pDry = new THREE.Color(0xead296), pDry2 = new THREE.Color(0xd8b978), pGrass = new THREE.Color(0x569641),
          pWet = new THREE.Color(0xb89a66), pFoam = new THREE.Color(0xf6f3ea), pShal = new THREE.Color(0x45d6d6), pDeep = new THREE.Color(0x0f7aa6);
    const hSoil = new THREE.Color(0x5e4930), hMoss = new THREE.Color(0x3f7a34), hFern = new THREE.Color(0x2b5d28);
    const kBas = new THREE.Color(0x30202a), kAsh = new THREE.Color(0x4a2f38), kWarm = new THREE.Color(0x6e3124);
    const sSnow = new THREE.Color(0xf0f6ff), sIce = new THREE.Color(0xb8ddf5), sRock = new THREE.Color(0x9fb5cc);
    const nDeepBed = new THREE.Color(0x7caea9), nShoal = new THREE.Color(0xbcd9ce), nSand = new THREE.Color(0xe3d6b6),
          nMoss = new THREE.Color(0x46883e), nTerra = new THREE.Color(0xbd7a4e), nMesa = new THREE.Color(0x914f32);

    const gcol = (x: number, z: number, h: number): [number, number, number] => {
      const n = fbm2(x * 0.04, z * 0.04, 3);
      const n2 = fbm2(x * 0.015 + 31, z * 0.015 - 19, 2);
      const [td] = track.trackDistY(x, z);
      if (def.id === "pantai") {
        let hc = Math.hypot(x, z) < 338 ? Math.max(h, 1.0) : h;
        const SEA = -0.25;
        if (hc < SEA - 0.08) tmp.copy(pShal).lerp(pDeep, Math.min(1, (SEA - hc) / 3.2));
        else if (hc < SEA + 0.12) tmp.copy(pFoam).lerp(pWet, Math.max(0, (hc - SEA) / 0.12) * 0.6);
        else if (hc < SEA + 0.78) tmp.copy(pWet).lerp(pDry, (hc - SEA - 0.12) / 0.66);
        else {
          tmp.copy(pDry).lerp(pDry2, Math.max(0, Math.min(1, (n - 0.4) * 2.8)));
          const distShore = Math.max(0, Math.min(1, (295 - Math.hypot(x, z)) / 95));
          const gr = Math.max(0, Math.min(1, (n2 - 0.44) * 3.4)) * distShore * Math.max(0, Math.min(1, (td - HALF - 5) / 14));
          tmp.lerp(pGrass, gr * 0.8);
        }
      } else if (def.id === "hutan") {
        tmp.copy(hSoil).lerp(hMoss, Math.max(0, Math.min(1, (n - 0.32) * 2.4)));
        tmp.lerp(hFern, Math.max(0, Math.min(1, (n2 - 0.5) * 3.0)) * 0.65);
      } else if (def.id === "kawah") {
        tmp.copy(kBas).lerp(kAsh, n).lerp(kWarm, Math.max(0, Math.min(1, (0.45 - h) * 0.8)) * 0.6);
      } else if (def.id === "ngarai") {
        // Rich sunlit sandy riverbed -> crystalline shallow shoal -> deep blue canyon channel (gives vivid water gradation!)
        if (h < -1.2) {
          tmp.copy(nDeepBed);
        } else if (h < 0.30) {
          tmp.copy(nDeepBed).lerp(nShoal, Math.max(0, Math.min(1, (h + 1.2) / 1.5)));
        } else if (h < 1.15) {
          tmp.copy(nShoal).lerp(nSand, Math.max(0, Math.min(1, (h - 0.30) / 0.85)));
        } else if (h < 3.2) {
          tmp.copy(nSand).lerp(nMoss, Math.max(0, Math.min(1, (h - 1.15) / 2.05)));
        } else if (h < 13.5) {
          tmp.copy(nTerra).lerp(nMoss, Math.max(0, Math.min(1, (n2 - 0.36) * 2.6)) * 0.78);
        } else {
          const strata = Math.sin(h * 0.9 + n * 3.0) * 0.5 + 0.5;
          tmp.copy(nMesa).lerp(nTerra, strata * 0.75).lerp(nMoss, Math.max(0, Math.min(1, (h - 21) / 8)) * 0.6);
        }
      } else {
        tmp.copy(sSnow).lerp(sIce, Math.max(0, Math.min(1, (n - 0.5) * 2.2)) * 0.55);
        tmp.lerp(sRock, Math.max(0, Math.min(1, (n2 - 0.68) * 3.0)) * 0.5);
      }
      return [tmp.r, tmp.g, tmp.b];
    };

    const gxy = (r: number, a: number): [number, number, number] => {
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      let h = track.groundHeightAt(x, z);
      if (r / RD > edgeT && def.id === "pantai") {
        const u = (r / RD - edgeT) / (1 - edgeT);
        h = h * (1 - u) + -1.2 * u;
      }
      return [x, h - 0.1, z];
    };

    const h0 = track.groundHeightAt(0, 0);
    verts.push(0, h0 - 0.1, 0);
    uvs.push(0, 0);
    cols.push(...gcol(0, 0, h0));
    for (let j = 1; j <= NR; j++) {
      for (let i = 0; i < NS; i++) {
        const a = (i / NS) * Math.PI * 2;
        const p = gxy((RD * j) / NR, a);
        verts.push(p[0], p[1], p[2]);
        uvs.push(p[0] / 14, p[2] / 14);
        cols.push(...gcol(p[0], p[2], p[1] + 0.1));
      }
    }
    for (let j = 0; j < NR; j++) {
      for (let i = 0; i < NS; i++) {
        if (j === 0) idx.push(0, 1 + i, 1 + ((i + 1) % NS));
        else {
          const A = 1 + (j - 1) * NS + i, B = 1 + j * NS + i, C = 1 + (j - 1) * NS + ((i + 1) % NS), D = 1 + j * NS + ((i + 1) % NS);
          idx.push(A, B, C, C, B, D);
        }
      }
    }
    const g = trackGeo(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    g.computeVertexNormals();

    const tKey = def.id === "hutan" ? "moss" : def.id === "kawah" ? "basalt" : def.id === "salju" ? "snow" : def.id === "ngarai" ? "rock" : "ground";
    const tPack = assets.pbr.get(tKey);
    const tMat = trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: tPack?.normal || null,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: tPack?.roughness || null,
      roughness: def.id === "salju" ? 0.65 : 0.90,
      metalness: 0.02,
    }));
    const terrainMesh = new THREE.Mesh(g, tMat);
    terrainMesh.receiveShadow = true;
    root.add(terrainMesh);
  }

  // 5. Grand Start/Finish Arch (Blender prop_start_gate.glb!) + Live Traffic Lights + Checkered Line
  const startLightsRed: THREE.Mesh[] = [];
  let startLightGreen: THREE.Mesh | null = null;
  const flags: { obj: THREE.Object3D; phase: number }[] = [];
  const beacons: THREE.Mesh[] = [];
  const lanterns: THREE.Mesh[] = [];
  const palmCrowns: { obj: THREE.Object3D; phase: number }[] = [];
  const lavaPools: THREE.Mesh[] = [];
  const clouds: { obj: THREE.Object3D; speed: number }[] = [];

  {
    const p0 = track.pts[0];
    const tg0 = track.tangents[0];
    const h0 = Math.atan2(tg0.x, tg0.z);
    const gateHolder = new THREE.Group();
    gateHolder.position.set(p0.x, p0.y, p0.z);
    gateHolder.rotation.y = h0;
    const widthScale = def.width / 22;

    const lineGeo = trackGeo(new THREE.PlaneGeometry(def.width - 0.8, 4.2));
    lineGeo.rotateX(-Math.PI / 2);
    const checkerTex = envComp?.getCheckerTexture() || null;
    const line = new THREE.Mesh(lineGeo, trackMat(new THREE.MeshStandardMaterial({
      map: checkerTex,
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })));
    line.position.set(0, 0.055, 0);
    line.receiveShadow = true;
    gateHolder.add(line);

    const gateModel = assets.cloneModel("prop_start_gate");
    if (gateModel) {
      gateModel.scale.set(widthScale, 1, 1);
      // Note: Blender +Y -> glTF -Z. In build_props.py, traffic lights were at -Y -> +Z in glTF.
      // Rotating gateModel by PI around Y makes lights face -Z (toward grid racers standing behind pts[0])!
      gateModel.rotation.y = Math.PI;
      const bannerTex = trackTex(makeBannerTex(def));
      bannerTex.flipY = false;
      const woodPack = assets.pbr.get("planks");
      gateModel.traverse((o) => {
        if (o.name.startsWith("FlagPivot_")) flags.push({ obj: o, phase: flags.length * 1.6 });
        if (!(o instanceof THREE.Mesh)) return;
        if (o.name.startsWith("StartBannerBoard")) {
          o.material = trackMat(new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.42, metalness: 0.08 }));
        } else if (o.name.startsWith("ShipWood") && woodPack) {
          o.material = trackMat(new THREE.MeshStandardMaterial({
            map: woodPack.color || null, normalMap: woodPack.normal || null, roughnessMap: woodPack.roughness || null, roughness: 0.85,
          }));
        } else if (o.name.startsWith("StartLightRed_")) {
          const m = trackMat(new THREE.MeshStandardMaterial({ color: 0x451212, roughness: 0.2 }));
          o.material = m;
          startLightsRed.push(o);
        } else if (o.name.startsWith("StartLightGreen")) {
          const m = trackMat(new THREE.MeshStandardMaterial({ color: 0x0d3618, roughness: 0.2 }));
          o.material = m;
          startLightGreen = o;
        }
      });
      startLightsRed.sort((a, b) => a.name.localeCompare(b.name));
      gateHolder.add(gateModel);
    }
    root.add(gateHolder);
  }

  const setStartLights = (stage: number) => {
    startLightsRed.forEach((mesh, k) => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const on = stage > 0 && k < 4 - stage;
      mat.color.setHex(on ? 0xff2a2a : 0x451212);
      mat.emissive.setHex(on ? 0xff1e1e : 0x000000);
      mat.emissiveIntensity = on ? 2.6 : 0;
    });
    if (startLightGreen) {
      const mat = startLightGreen.material as THREE.MeshStandardMaterial;
      const go = stage === 0;
      mat.color.setHex(go ? 0x22ff55 : 0x0d3618);
      mat.emissive.setHex(go ? 0x22ff55 : 0x000000);
      mat.emissiveIntensity = go ? 3.0 : 0;
    }
  };
  setStartLights(-1);

  // 6. Boost Pads, Ramp Launch Chevrons & Slippery Ice Zones
  {
    const boostTex = envComp?.getBoostTexture() || null;
    const rampTex = envComp?.getRampTexture() || null;
    const padMat = trackMat(new THREE.MeshStandardMaterial({
      map: boostTex,
      emissiveMap: boostTex,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.25,
      roughness: 0.24,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }));
    for (const p of track.pads) {
      root.add(new THREE.Mesh(trackGeo(makeRoadStripGeo(track, p.idx, 1, def.width * 0.25, 0.06)), padMat));
    }

    const rampMat = trackMat(new THREE.MeshBasicMaterial({
      map: rampTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }));
    for (const [ri] of def.ramps) {
      root.add(new THREE.Mesh(trackGeo(makeRoadStripGeo(track, (ri - 2 + N) % N, 2, def.width * 0.36, 0.075)), rampMat));
    }

    if (track.iceZones.length > 0) {
      const iceMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.22,
        roughness: 0.08,
        metalness: 0.14,
        transparent: true,
        opacity: 0.78,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }));
      for (const iz of track.iceZones) {
        root.add(new THREE.Mesh(trackGeo(makeRoadStripGeo(track, iz.idx, 3, def.width * 0.42, 0.05)), iceMat));
      }
    }
  }

  // 7. Spinning Blender Item Crates (prop_crate.glb!) — shared material for zero shader bloat!
  const crates: { obj: THREE.Object3D; idx: number; baseY: number; phase: number }[] = [];
  {
    const crateTex = envComp?.getCrateTexture() || null;
    const sharedCrateCoreMat = crateTex
      ? trackMat(new THREE.MeshStandardMaterial({
          map: crateTex,
          roughness: 0.32,
          metalness: 0.18,
          emissive: new THREE.Color(0x1e40af),
          emissiveIntensity: 0.38,
        }))
      : null;
    track.boxes.forEach((b, k) => {
      const holder = assets.cloneModel("prop_crate") || new THREE.Group();
      holder.name = `ItemCrate_${k}`;
      holder.userData = { kind: "itemCrate", trackIdx: b.idx };
      holder.position.set(b.x, b.y, b.z);
      if (sharedCrateCoreMat) {
        holder.traverse((o) => {
          if (o instanceof THREE.Mesh && o.name.startsWith("CrateCore")) {
            o.material = sharedCrateCoreMat;
          }
        });
      }
      root.add(holder);
      crates.push({ obj: holder, idx: b.idx, baseY: b.y, phase: Math.floor(k / 4) * 0.85 + (k % 4) * 0.38 });
    });
  }

  // 8. Turn Warning Signs
  {
    const postGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 6));
    const postMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 0.88 }));
    const boardGeo = trackGeo(new THREE.BoxGeometry(3.8, 1.8, 0.18));
    const faceGeo = trackGeo(new THREE.PlaneGeometry(3.65, 1.65));
    const backMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 }));
    const matR = trackMat(new THREE.MeshStandardMaterial({ map: envComp?.getTurnSignTexture(true) || null, roughness: 0.45 }));
    const matL = trackMat(new THREE.MeshStandardMaterial({ map: envComp?.getTurnSignTexture(false) || null, roughness: 0.45 }));

    const bends = track.pts.map((_, i) => {
      const b = track.tangents[(i + N - 4) % N];
      const a = track.tangents[(i + 4) % N];
      return b.x * a.z - b.z * a.x;
    });
    const sites: number[] = [];
    const minGap = Math.ceil((52 * N) / track.trackLen);
    const cands = bends.map((turn, i) => ({ turn, i })).filter((c) => Math.abs(c.turn) > 0.33).sort((a, b) => Math.abs(b.turn) - Math.abs(a.turn));
    for (const { turn, i } of cands) {
      if (track.inBridge(i) || track.inTunnel(i)) continue;
      if (sites.some((j) => Math.min(Math.abs(i - j), N - Math.abs(i - j)) < minGap)) continue;
      const side = -Math.sign(turn) * (HALF + 6.5);
      const p = track.pts[i], n = track.normals[i];
      const x = p.x + n.x * side, z = p.z + n.z * side;
      if (track.trackDistY(x, z)[0] < HALF + 4.5) continue;
      const app = track.pts[(i + N - 7) % N];
      const sign = new THREE.Group();
      sign.position.set(x, track.groundHeightAt(x, z), z);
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
      const face = new THREE.Mesh(faceGeo, turn > 0 ? matR : matL);
      face.position.set(0, 3.2, 0.11);
      sign.add(face);
      root.add(sign);
      sites.push(i);
    }
  }

  // 9. Biome-Specific Hero Landmarks (Blender .glb!) & Scenery
  const addGroundDisc = (cx: number, cz: number, r: number, mat: THREE.Material, yOff: number) => {
    if (track.trackDistY(cx, cz)[0] < HALF + r + 6) return null;
    const g = trackGeo(new THREE.CircleGeometry(r, 24));
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, track.groundHeightAt(cx + pos.getX(i), cz + pos.getZ(i)) + yOff);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.position.set(cx, 0, cz);
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  const rockPack = assets.pbr.get(def.id === "kawah" ? "basalt" : "rock");
  const barkPack = assets.pbr.get("bark");
  const plankPack = assets.pbr.get("planks");
  const thatchPack = assets.pbr.get("thatch");
  const palmFrondTex = envComp?.getPalmFrondTexture() || null;

  // Shared PBR prop materials (1 material per type so static batching merges ALL palms, trunks, huts & rocks!)
  const sharedPalmFrondMat = palmFrondTex
    ? trackMat(new THREE.MeshStandardMaterial({ map: palmFrondTex, alphaTest: 0.35, roughness: 0.56, side: THREE.DoubleSide }))
    : null;
  const sharedBarkMat = barkPack
    ? trackMat(new THREE.MeshStandardMaterial({ map: barkPack.color || null, normalMap: barkPack.normal || null, roughnessMap: barkPack.roughness || null, roughness: 0.92 }))
    : null;
  const sharedPlankMat = plankPack
    ? trackMat(new THREE.MeshStandardMaterial({ map: plankPack.color || null, normalMap: plankPack.normal || null, roughnessMap: plankPack.roughness || null, roughness: 0.85 }))
    : null;
  const sharedThatchMat = thatchPack
    ? trackMat(new THREE.MeshStandardMaterial({ map: thatchPack.color || null, normalMap: thatchPack.normal || null, roughnessMap: thatchPack.roughness || null, roughness: 0.92 }))
    : null;
  const sharedRockMat = rockPack
    ? trackMat(new THREE.MeshStandardMaterial({ map: rockPack.color || null, normalMap: rockPack.normal || null, roughnessMap: rockPack.roughness || null, roughness: 0.9 }))
    : null;

  const enhancePropPBR = (obj: THREE.Object3D) => {
    obj.traverse((o) => {
      if (o.name.startsWith("PalmCrown")) palmCrowns.push({ obj: o, phase: palmCrowns.length * 1.13 });
      if (!(o instanceof THREE.Mesh)) return;
      if (o.name.startsWith("LighthouseBeacon")) beacons.push(o);
      if (o.name.startsWith("ShipLanternGlow")) lanterns.push(o);
      if (o.name.startsWith("PalmFrond") && sharedPalmFrondMat) {
        o.material = sharedPalmFrondMat;
      } else if (o.name.startsWith("TrunkSeg") && sharedBarkMat) {
        o.material = sharedBarkMat;
      } else if ((o.name.startsWith("ShipWood") || o.name.startsWith("HutWood")) && sharedPlankMat) {
        o.material = sharedPlankMat;
      } else if (o.name.startsWith("ThatchRoof") && sharedThatchMat) {
        o.material = sharedThatchMat;
      } else if ((o.name.startsWith("CoralPillarRock") || o.name.startsWith("CoastalRock_")) && sharedRockMat) {
        o.material = sharedRockMat;
      }
    });
  };

  if (def.id === "pantai") {
    // 1. Coastal Turquoise Lagoons
    const lagMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1ec3d6, roughness: 0.10, metalness: 0.18 }));
    const wetMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc4a972, roughness: 0.72 }));
    for (const [lx, lz, lr] of [[28, -18, 17], [-32, -8, 15], [95, 78, 18], [-125, -75, 18]]) {
      addGroundDisc(lx, lz, lr + 3.2, wetMat, 0.03);
      addGroundDisc(lx, lz, lr, lagMat, 0.07);
    }

    // 2. Blender Tanjung Mercusuar seated solidly on sandy headland mound (zero floating gap!)
    const l = at(0.32, 1, HALF + 32);
    const mound = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(1, 18, 12)),
      trackMat(new THREE.MeshStandardMaterial({
        color: 0xd9c286,
        normalMap: assets.pbr.get("ground")?.normal || null,
        roughness: 0.9,
      }))
    );
    mound.scale.set(16, 5.2, 16);
    mound.position.set(l.x, track.groundHeightAt(l.x, l.z) - 0.5, l.z);
    mound.receiveShadow = true;
    root.add(mound);
    const lh = assets.cloneModel("prop_lighthouse");
    if (lh) {
      enhancePropPBR(lh);
      lh.position.set(l.x, track.groundHeightAt(l.x, l.z) + 3.4, l.z);
      root.add(lh);
    }

    // 3. Blender Gapura Bangkai Kapal spanning the track at t = 0.23
    const idxS = ((Math.floor(0.23 * N) % N) + N) % N;
    const pS = track.pts[idxS], tgS = track.tangents[idxS];
    const ship = assets.cloneModel("prop_shipwreck_arch");
    if (ship) {
      enhancePropPBR(ship);
      ship.position.set(pS.x, pS.y, pS.z);
      ship.rotation.y = Math.atan2(tgS.x, tgS.z);
      root.add(ship);
    }

    // 4. Blender Coconut Palm Groves (framing start line + island dunes)
    const placed: [number, number][] = [];
    const spawnPalm = (x: number, z: number, sc: number, ry: number) => {
      const palm = assets.cloneModel("prop_palm_tree");
      if (!palm) return;
      enhancePropPBR(palm);
      palm.position.set(x, track.groundHeightAt(x, z) - 0.25, z);
      palm.scale.setScalar(sc);
      palm.rotation.y = ry;
      root.add(palm);
      placed.push([x, z]);
    };
    for (const [t, side, dist] of [
      [0.96, 1, HALF + 9], [0.98, -1, HALF + 10], [0.02, 1, HALF + 11], [0.03, -1, HALF + 10],
      [0.07, 1, HALF + 12], [0.10, -1, HALF + 11], [0.16, 1, HALF + 13], [0.27, 1, HALF + 13],
      [0.36, -1, HALF + 12], [0.48, 1, HALF + 13], [0.60, -1, HALF + 12], [0.74, 1, HALF + 13], [0.88, -1, HALF + 12],
    ]) {
      const p = at(t, side, dist);
      if (track.trackDistY(p.x, p.z)[0] >= HALF + 7.5) spawnPalm(p.x, p.z, 0.95 + rng() * 0.38, rng() * Math.PI * 2);
    }
    let guard = 0;
    while (placed.length < 44 && guard++ < 800) {
      const ti = Math.floor(rng() * N), side = rng() < 0.5 ? -1 : 1, dist = HALF + 11 + rng() * 64;
      const x = track.pts[ti].x + track.normals[ti].x * side * dist + (rng() - 0.5) * 14;
      const z = track.pts[ti].z + track.normals[ti].z * side * dist + (rng() - 0.5) * 14;
      if (Math.hypot(x, z) > 290 || track.trackDistY(x, z)[0] < HALF + 8.5) continue;
      if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 12)) continue;
      spawnPalm(x, z, 0.85 + rng() * 0.5, rng() * Math.PI * 2);
    }

    // 5. Blender Tropical Beach Cabanas
    for (const hs of [at(0.05, -1, HALF + 16), at(0.09, 1, HALF + 18), at(0.45, 1, HALF + 20), at(0.76, -1, HALF + 19)]) {
      if (track.trackDistY(hs.x, hs.z)[0] < HALF + 11) continue;
      const hut = assets.cloneModel("prop_beach_hut");
      if (hut) {
        enhancePropPBR(hut);
        hut.position.set(hs.x, track.groundHeightAt(hs.x, hs.z), hs.z);
        hut.rotation.y = hs.heading;
        root.add(hut);
      }
    }

    // 6. Sculpted Distant Volcanic Archipelago Peaks on Horizon
    const islMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4a7b85, roughness: 0.94 }));
    for (const [ix, iz, rad, h, sd] of [
      [700, -310, 125, 48, 1.1], [580, 520, 145, 58, 2.4], [-680, 420, 130, 52, 3.7],
      [-740, -350, 150, 62, 5.0], [90, -800, 140, 46, 6.2], [-140, 780, 125, 42, 7.5],
    ]) {
      const g = trackGeo(new THREE.CylinderGeometry(rad * 0.14, rad, h, 20, 5));
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const u = (vy + h * 0.5) / h;
        const ang = Math.atan2(vz, vx);
        const ridge = Math.sin(ang * 3 + sd) * 0.18 + Math.cos(ang * 5 - sd) * 0.11;
        const flare = (1 + ridge * (0.35 + 0.65 * Math.max(0, 1 - u))) * (1 + Math.pow(Math.max(0, 1 - u), 2.2) * 0.35);
        pos.setX(i, vx * flare); pos.setZ(i, vz * flare); pos.setY(i, vy + ridge * h * 0.16 * u);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, islMat);
      m.position.set(ix, h * 0.40 - 3.5, iz);
      m.scale.set(1.45, 1, 0.85);
      root.add(m);
    }
  } else if (def.id === "hutan") {
    // Rimba Jamur: Rainforest Lagoons + 32 Semi-Realistic Blender Giant Mushrooms + 30 Blender Broadleaf Rainforest Trees!
    // Single unified `placed` collision array guarantees ZERO mushroom-tree overlaps (AGENTS.md Rule 3)!
    const riverMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2e8c7a, roughness: 0.12, metalness: 0.16 }));
    const mudMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4f3d28, roughness: 0.85 }));
    const lagoons: [number, number, number][] = [[52, -25, 15], [-45, 72, 14], [145, 0, 16], [-138, -20, 16]];
    for (const [lx, lz, lr] of lagoons) {
      addGroundDisc(lx, lz, lr + 3.0, mudMat, 0.03);
      addGroundDisc(lx, lz, lr, riverMat, 0.07);
    }
    const inLagoon = (x: number, z: number) => lagoons.some(([lx, lz, lr]) => Math.hypot(x - lx, z - lz) < lr + 5.0);
    const placed: [number, number][] = [];
    let g1 = 0;
    while (placed.length < 32 && g1++ < 800) {
      const ti = Math.floor(rng() * N), side = rng() < 0.5 ? -1 : 1, dist = HALF + 8.8 + rng() * 50;
      const x = track.pts[ti].x + track.normals[ti].x * side * dist + (rng() - 0.5) * 10;
      const z = track.pts[ti].z + track.normals[ti].z * side * dist + (rng() - 0.5) * 10;
      if (track.trackDistY(x, z)[0] < HALF + 8.0 || inLagoon(x, z)) continue;
      if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 11.5)) continue;
      const mush = assets.cloneModel("prop_mushroom_giant");
      if (mush) {
        mush.position.set(x, track.groundHeightAt(x, z) - 0.15, z);
        mush.scale.setScalar(0.76 + rng() * 0.88);
        mush.rotation.y = rng() * Math.PI * 2;
        root.add(mush);
        placed.push([x, z]);
      }
    }
    // Semi-Realistic Blender Broadleaf Rainforest Canopy Trees (replaces cartoon Icosahedron balls!)
    let treeCount = 0;
    let gTree = 0;
    while (treeCount < 30 && gTree++ < 900) {
      const ti = Math.floor(rng() * N), side = rng() < 0.5 ? -1 : 1, dist = HALF + 13 + rng() * 58;
      const x = track.pts[ti].x + track.normals[ti].x * side * dist + (rng() - 0.5) * 12;
      const z = track.pts[ti].z + track.normals[ti].z * side * dist + (rng() - 0.5) * 12;
      if (track.trackDistY(x, z)[0] < HALF + 10.5 || inLagoon(x, z)) continue;
      if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 12.0)) continue;
      const tree = assets.cloneModel("prop_rainforest_tree");
      if (tree) {
        tree.position.set(x, track.groundHeightAt(x, z) - 0.25, z);
        tree.scale.setScalar(0.95 + rng() * 0.65);
        tree.rotation.y = rng() * Math.PI * 2;
        root.add(tree);
        placed.push([x, z]);
        treeCount++;
      }
    }
  } else if (def.id === "kawah") {
    // Kawah Panas: Rich Textured Magma Lakes + 2 High-Detail Basalt Lava Arches + Columnar Basalt Spires + Horizon Volcanoes!
    const rimMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x24151c,
      map: rockPack?.color || null,
      normalMap: rockPack?.normal || null,
      roughness: 0.9,
    }));
    const lavaTexClone = assets.lavaTex ? trackTex(assets.lavaTex.clone()) : null;
    if (lavaTexClone) {
      lavaTexClone.needsUpdate = true;
      lavaTexClone.repeat.set(3, 3);
    }
    const lavaMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0xc22c00,
      map: lavaTexClone,
      emissiveMap: lavaTexClone,
      emissive: new THREE.Color(0xff4500),
      emissiveIntensity: lavaTexClone ? 1.35 : 2.0,
      roughness: 0.30,
    }));
    const coreMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffb300, emissive: 0xff9500, emissiveIntensity: 2.2, roughness: 0.24 }));
    const magmaLakes: [number, number, number][] = [[0, 0, 15], [130, -10, 18], [-130, 25, 16], [25, 108, 16], [-25, -108, 15]];
    for (const [lx, lz, lr] of magmaLakes) {
      addGroundDisc(lx, lz, lr + 2.5, rimMat, 0.04);
      const p = addGroundDisc(lx, lz, lr, lavaMat, 0.09);
      if (p) lavaPools.push(p);
      addGroundDisc(lx, lz, lr * 0.44, coreMat, 0.14);
    }
    const inMagma = (x: number, z: number) => magmaLakes.some(([lx, lz, lr]) => Math.hypot(x - lx, z - lz) < lr + 6.0);
    // 2 Dramatic Craggy Obsidian Basalt Lava Arches spanning the circuit!
    for (const tArch of [0.24, 0.68]) {
      const idxA = ((Math.floor(tArch * N) % N) + N) % N;
      const pA = track.pts[idxA], tgA = track.tangents[idxA];
      const arch = assets.cloneModel("prop_volcano_arch");
      if (arch) {
        arch.position.set(pA.x, pA.y - 0.12, pA.z);
        arch.rotation.y = Math.atan2(tgA.x, tgA.z);
        arch.scale.set(def.width / 22, 1, 1);
        root.add(arch);
      }
    }
    // Semi-Realistic Blender Columnar Basalt Spires (replaces cartoon 6-sided ConeGeometry pyramids!)
    const placedSpires: [number, number][] = [];
    let gSp = 0;
    while (placedSpires.length < 38 && gSp++ < 900) {
      const ti = Math.floor(rng() * N), side = rng() < 0.5 ? -1 : 1, dist = HALF + 11 + rng() * 64;
      const x = track.pts[ti].x + track.normals[ti].x * side * dist + (rng() - 0.5) * 10;
      const z = track.pts[ti].z + track.normals[ti].z * side * dist + (rng() - 0.5) * 10;
      if (track.trackDistY(x, z)[0] < HALF + 9.0 || inMagma(x, z)) continue;
      if (placedSpires.some((p) => Math.hypot(p[0] - x, p[1] - z) < 11.5)) continue;
      const sp = assets.cloneModel("prop_basalt_spire");
      if (sp) {
        const s = 0.85 + rng() * 1.45;
        sp.position.set(x, track.groundHeightAt(x, z) - 0.25, z);
        sp.scale.set(s, s * (0.95 + rng() * 0.55), s);
        sp.rotation.y = rng() * Math.PI * 2;
        root.add(sp);
        placedSpires.push([x, z]);
      }
    }
    const volcMat = trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: rockPack?.normal || null,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.92,
    }));
    const vDark = new THREE.Color(0x23141d), vRim = new THREE.Color(0x52211e), vLava = new THREE.Color(0xff5e14);
    for (const [mx, mz, mh, sd] of [[285, 130, 96, 1.2], [-290, 70, 108, 2.5], [130, -310, 102, 3.8], [-250, -270, 90, 4.9], [0, 300, 94, 6.1]]) {
      const vg = trackGeo(new THREE.CylinderGeometry(mh * 0.24, mh * 1.02, mh * 1.12, 22, 7, false));
      const pos = vg.attributes.position;
      const vc: number[] = [];
      const tc = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const u = (vy + mh * 0.56) / (mh * 1.12);
        const ang = Math.atan2(vz, vx);
        const ridge = Math.sin(ang * 4 + sd) * 0.16 + Math.cos(ang * 7 - sd * 1.3) * 0.10 + Math.sin(ang * 11 + u * 6) * 0.05;
        const flare = (1 + ridge * (0.4 + 0.6 * Math.max(0, 1 - u))) * (1 + Math.pow(Math.max(0, 1 - u), 2.0) * 0.28);
        const craterDip = u > 0.94 && Math.hypot(vx, vz) < mh * 0.19 ? -mh * 0.12 : 0;
        pos.setX(i, vx * flare);
        pos.setZ(i, vz * flare);
        pos.setY(i, vy + ridge * mh * 0.14 * u + craterDip);
        if (u > 0.86) tc.copy(vRim).lerp(vLava, Math.min(1, (u - 0.86) / 0.14));
        else tc.copy(vDark).lerp(vRim, Math.max(0, (u - 0.55) * 1.4) + Math.max(0, ridge) * 0.45);
        vc.push(tc.r, tc.g, tc.b);
      }
      vg.setAttribute("color", new THREE.Float32BufferAttribute(vc, 3));
      vg.computeVertexNormals();
      const v = new THREE.Mesh(vg, volcMat);
      v.position.set(mx, mh * 0.40, mz);
      root.add(v);
      const glow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(mh * 0.22, 16)), coreMat);
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(mx, mh * 0.90, mz);
      root.add(glow);
    }
  } else if (def.id === "salju") {
    // Puncak Salju: Frozen Glacial Lakes + 48 Blender Snow-Capped Pines + Alpine Mountain Peaks!
    const snowRim = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.6 }));
    const iceLake = trackMat(new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.08, metalness: 0.18 }));
    for (const [lx, lz, lr] of [[0, 0, 15], [125, -12, 17], [-125, 25, 16], [22, 106, 15], [-22, -106, 14]]) {
      addGroundDisc(lx, lz, lr + 2.5, snowRim, 0.03);
      addGroundDisc(lx, lz, lr, iceLake, 0.07);
    }
    const placed: [number, number][] = [];
    let g2 = 0;
    while (placed.length < 48 && g2++ < 800) {
      const ti = Math.floor(rng() * N), side = rng() < 0.5 ? -1 : 1, dist = HALF + 9 + rng() * 64;
      const x = track.pts[ti].x + track.normals[ti].x * side * dist + (rng() - 0.5) * 12;
      const z = track.pts[ti].z + track.normals[ti].z * side * dist + (rng() - 0.5) * 12;
      if (track.trackDistY(x, z)[0] < HALF + 7.5) continue;
      if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 10)) continue;
      const pine = assets.cloneModel("prop_pine_snow");
      if (pine) {
        pine.position.set(x, track.groundHeightAt(x, z) - 0.25, z);
        pine.scale.setScalar(0.85 + rng() * 0.75);
        pine.rotation.y = rng() * Math.PI * 2;
        root.add(pine);
        placed.push([x, z]);
      }
    }
    const mtnMat = trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: rockPack?.normal || null,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.82,
    }));
    const mRock = new THREE.Color(0x637b96), mIce = new THREE.Color(0xa6c4de), mSnow = new THREE.Color(0xf6faff);
    for (const [mx, mz, mh, sd] of [[275, 125, 94, 1.4], [-285, 65, 104, 2.7], [125, -305, 98, 3.9], [-245, -265, 88, 5.1], [0, 295, 98, 6.4]]) {
      const mg = trackGeo(new THREE.CylinderGeometry(mh * 0.02, mh * 1.05, mh * 1.16, 22, 7, true));
      const pos = mg.attributes.position;
      const mc: number[] = [];
      const tc = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const u = (vy + mh * 0.58) / (mh * 1.16);
        const ang = Math.atan2(vz, vx);
        const crag = Math.sin(ang * 3 + sd) * 0.22 + Math.cos(ang * 6 - sd * 1.4) * 0.13 + Math.sin(ang * 9 + u * 5) * 0.06;
        const tipTaper = Math.max(0, Math.min(1, (0.96 - u) * 5));
        const flare = (1 + crag * (0.35 + 0.65 * Math.max(0, 1 - u))) * (1 + Math.pow(Math.max(0, 1 - u), 1.8) * 0.25);
        pos.setX(i, vx * flare);
        pos.setZ(i, vz * flare);
        pos.setY(i, vy + crag * mh * 0.14 * u * tipTaper);
        const snowLine = 0.44 + crag * 0.26;
        if (u > snowLine + 0.14) tc.copy(mSnow);
        else if (u > snowLine) tc.copy(mIce).lerp(mSnow, (u - snowLine) / 0.14);
        else tc.copy(mRock).lerp(mIce, Math.max(0, u / Math.max(0.1, snowLine)) * 0.6);
        mc.push(tc.r, tc.g, tc.b);
      }
      mg.setAttribute("color", new THREE.Float32BufferAttribute(mc, 3));
      mg.computeVertexNormals();
      const m = new THREE.Mesh(mg, mtnMat);
      m.position.set(mx, mh * 0.40, mz);
      root.add(m);
    }
  }

  // 9B. CTR Architectural Set-Pieces (Bridges, Tunnels, Shallow Water Crossings, Waterfalls & Canyon Scenery!)
  const setPieceRuntime =
    track.bridgeSpans.length > 0 || track.tunnelSpans.length > 0 || track.waterSpans.length > 0 || def.id === "ngarai"
      ? buildCanyonSetPiecesAndScenery({
          root,
          track,
          assets,
          rng,
          trackGeo,
          trackMat,
          trackTex,
          enhancePropPBR,
          lanterns,
          beacons,
        })
      : { dynamicRoots: [], waterWheels: [], shaderUniforms: [], waterKartUniforms: [], bubbleClouds: [], mistSprites: [] };

  // 10. Sculpted CC0-Textured Boulders around all tracks
  {
    const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(1.0, 1));
    const bMat = trackMat(new THREE.MeshStandardMaterial({
      color: def.id === "kawah" ? 0x452d36 : def.id === "salju" ? 0xc2d8ee : def.id === "ngarai" ? 0xa3785a : 0xcbc2b2,
      map: rockPack?.color || null,
      normalMap: rockPack?.normal || null,
      roughnessMap: rockPack?.roughness || null,
      roughness: 0.9,
    }));
    const boulderMaxR = Math.max(330, track.maxRadius + 110);
    const boulderCount = def.id === "ngarai" ? 56 : 42;
    for (let i = 0; i < boulderCount; i++) {
      const ti = Math.floor(rng() * N);
      if (track.inBridge(ti) || track.inTunnel(ti)) continue;
      const side = rng() < 0.5 ? -1 : 1, dist = HALF + 10 + rng() * 76;
      const x = track.pts[ti].x + track.normals[ti].x * side * dist + (rng() - 0.5) * 14;
      const z = track.pts[ti].z + track.normals[ti].z * side * dist + (rng() - 0.5) * 14;
      if (Math.hypot(x, z) > boulderMaxR || track.trackDistY(x, z)[0] < HALF + 8.5) continue;
      const gy = track.groundHeightAt(x, z);
      if (def.id === "ngarai" && gy < 1.35) continue;
      const s = 1.1 + rng() * 3.2;
      const rk = new THREE.Mesh(boulderGeo, bMat);
      rk.position.set(x, gy + s * 0.28, z);
      rk.scale.set(s * (0.9 + rng() * 0.5), s * (0.55 + rng() * 0.45), s * (0.9 + rng() * 0.5));
      rk.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5);
      rk.castShadow = true;
      rk.receiveShadow = true;
      root.add(rk);
    }
  }

  // 11. Atmospheric Particles (Fireflies in Rimba Jamur, Rising Embers in Kawah Panas, Falling Snow in Puncak Salju) + Fluffy Clouds
  let weatherPts: { geo: THREE.BufferGeometry; mode: "snow" | "ember" | "firefly" } | null = null;
  if (def.id === "salju" || def.id === "kawah" || def.id === "hutan") {
    const count = def.id === "salju" ? 260 : 120;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const p = track.pts[(i * 7) % N];
      arr[i * 3] = p.x + (rng() - 0.5) * 180;
      arr[i * 3 + 1] = def.id === "hutan" ? p.y + 1.2 + rng() * 7 : rng() * 55;
      arr[i * 3 + 2] = p.z + (rng() - 0.5) * 180;
    }
    const wg = trackGeo(new THREE.BufferGeometry());
    wg.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    const spriteCanvas = document.createElement("canvas");
    spriteCanvas.width = 64;
    spriteCanvas.height = 64;
    const sctx = spriteCanvas.getContext("2d")!;
    const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.42, "rgba(255,255,255,0.85)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 64, 64);
    const spriteTex = trackTex(new THREE.CanvasTexture(spriteCanvas));

    const col = def.id === "salju" ? 0xffffff : def.id === "kawah" ? 0xff8c2b : 0xecff78;
    const wm = trackMat(new THREE.PointsMaterial({
      color: col,
      map: spriteTex,
      size: def.id === "salju" ? 2.1 : 3.2,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: def.id === "salju" ? THREE.NormalBlending : THREE.AdditiveBlending,
    }));
    root.add(new THREE.Points(wg, wm));
    weatherPts = { geo: wg, mode: def.id === "salju" ? "snow" : def.id === "kawah" ? "ember" : "firefly" };
  }

  if (def.id !== "kawah") {
    // Semi-realistic soft layered cumulus sky clouds (replaces chunky low-poly 4-sphere blob clouds!)
    const makeSkyCloudTex = (): THREE.Texture => {
      if (typeof document === "undefined") {
        const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
        t.needsUpdate = true;
        return t;
      }
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 128;
      const ctx = c.getContext("2d")!;
      ctx.clearRect(0, 0, 256, 128);
      let s = 31337;
      const rr = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
      // Soft flat cloud base + sunlit billowing upper cumulus puffs
      for (let k = 0; k < 28; k++) {
        const u = rr();
        const cx = 42 + u * 172;
        const arch = Math.sin(u * Math.PI);
        const cy = 78 - arch * (16 + rr() * 26) + (rr() - 0.5) * 14;
        const rad = 20 + arch * 24 + rr() * 14;
        const topLit = Math.min(1, Math.max(0, (96 - cy) / 70));
        const rC = Math.round(218 + topLit * 37);
        const gC = Math.round(226 + topLit * 29);
        const bC = Math.round(238 + topLit * 17);
        const g = ctx.createRadialGradient(cx, cy - rad * 0.15, 2, cx, cy, rad);
        g.addColorStop(0.0, `rgba(${rC}, ${gC}, ${bC}, 0.42)`);
        g.addColorStop(0.55, `rgba(${Math.round(rC * 0.94)}, ${Math.round(gC * 0.95)}, ${Math.round(bC * 0.97)}, 0.18)`);
        g.addColorStop(1.0, "rgba(220, 232, 246, 0.0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    };
    const skyCloudTex = trackTex(makeSkyCloudTex());
    const skyCloudMat = trackMat(new THREE.SpriteMaterial({
      map: skyCloudTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: true,
    }));
    for (let i = 0; i < 12; i++) {
      const sp = new THREE.Sprite(skyCloudMat);
      const w = 52 + rng() * 58;
      sp.scale.set(w, w * (0.36 + rng() * 0.14), 1);
      sp.position.set((rng() - 0.5) * 760, 88 + rng() * 48, (rng() - 0.5) * 760);
      root.add(sp);
      clouds.push({ obj: sp, speed: 0.7 + rng() * 0.9 });
    }
  }

  // 12. Performance Batching: Merge static scattered props by material & trim distant shadow casters (10x fewer draw calls!)
  {
    root.updateMatrixWorld(true);
    const dynamicRoots = new Set<THREE.Object3D>();
    for (const c of crates) dynamicRoots.add(c.obj);
    for (const f of flags) dynamicRoots.add(f.obj);
    for (const cl of clouds) dynamicRoots.add(cl.obj);
    for (const b of beacons) dynamicRoots.add(b);
    for (const l of lanterns) dynamicRoots.add(l);
    for (const lp of lavaPools) dynamicRoots.add(lp);
    for (const sl of startLightsRed) dynamicRoots.add(sl);
    if (startLightGreen) dynamicRoots.add(startLightGreen);
    for (const dr of setPieceRuntime.dynamicRoots) dynamicRoots.add(dr);
    // Keep palm sway lightweight: only animate 8 hero roadside palms, batch ALL other 36+ palms statically!
    const keptPalmCrowns: { obj: THREE.Object3D; phase: number }[] = [];
    const tmpPos = new THREE.Vector3();
    for (const p of palmCrowns) {
      p.obj.getWorldPosition(tmpPos);
      const distRoad = track.trackDistY(tmpPos.x, tmpPos.z)[0];
      if (distRoad < HALF + 16 && keptPalmCrowns.length < 8) {
        keptPalmCrowns.push(p);
        dynamicRoots.add(p.obj);
      }
    }
    palmCrowns.length = 0;
    palmCrowns.push(...keptPalmCrowns);

    const isInsideDynamic = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur && cur !== root) {
        if (dynamicRoots.has(cur)) return true;
        cur = cur.parent;
      }
      return false;
    };

    const buckets = new Map<string, { mat: THREE.Material; castShadow: boolean; receiveShadow: boolean; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.name === "TrackRoadSurface" || obj.name === "IslandTerrain" || obj.name === "StartFinishLine") return;
      if (Array.isArray(obj.material)) return;
      if (isInsideDynamic(obj)) {
        // Distant/animated props like clouds & leaves don't need expensive shadow-map draws
        obj.castShadow = false;
        return;
      }
      obj.getWorldPosition(tmpPos);
      const distRoad = track.trackDistY(tmpPos.x, tmpPos.z)[0];
      // Only props right next to the road cast shadows onto the asphalt!
      const wantShadow = obj.castShadow && distRoad < HALF + 18 && obj.geometry.attributes.position.count < 8000;
      obj.castShadow = wantShadow;

      const geo = obj.geometry;
      if (!geo || !geo.attributes.position) return;
      const hasNorm = !!geo.attributes.normal;
      const hasUv = !!geo.attributes.uv;
      const hasCol = !!geo.attributes.color;
      const key = `${obj.material.uuid}|${wantShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${hasNorm ? 1 : 0}${hasUv ? 1 : 0}${hasCol ? 1 : 0}`;
      let b = buckets.get(key);
      if (!b) {
        b = { mat: obj.material, castShadow: wantShadow, receiveShadow: obj.receiveShadow, geos: [], meshes: [] };
        buckets.set(key, b);
      }
      const cloned = geo.index ? geo.toNonIndexed() : geo.clone();
      cloned.applyMatrix4(obj.matrixWorld);
      // Strip any non-standard attributes so mergeGeometries succeeds cleanly across GLB clones
      for (const attrName of Object.keys(cloned.attributes)) {
        if (attrName !== "position" && attrName !== "normal" && attrName !== "uv" && attrName !== "color") {
          cloned.deleteAttribute(attrName);
        }
      }
      b.geos.push(cloned);
      b.meshes.push(obj);
    });

    for (const b of buckets.values()) {
      if (b.geos.length < 2) {
        for (const g of b.geos) g.dispose();
        continue;
      }
      const merged = mergeGeometries(b.geos, false);
      for (const g of b.geos) g.dispose();
      if (!merged) continue;
      trackGeo(merged);
      const batchMesh = new THREE.Mesh(merged, b.mat);
      batchMesh.name = "StaticPropBatch";
      batchMesh.castShadow = b.castShadow;
      batchMesh.receiveShadow = b.receiveShadow;
      root.add(batchMesh);
      for (const m of b.meshes) {
        if (m.parent) m.parent.remove(m);
      }
    }
  }

  const update = (dt: number, elapsed: number, karts?: KartWaterSample[]) => {
    for (const c of crates) {
      if (!c.obj.visible) continue;
      c.obj.rotation.y += 2.1 * dt;
      c.obj.rotation.x = Math.sin(elapsed * 2 + c.phase) * 0.14;
      c.obj.position.y = c.baseY + Math.sin(elapsed * 3.1 + c.phase) * 0.2;
    }
    for (const p of palmCrowns) {
      p.obj.rotation.z = Math.sin(elapsed * 1.45 + p.phase) * 0.048;
      p.obj.rotation.x = Math.cos(elapsed * 1.15 + p.phase) * 0.032;
    }
    for (const f of flags) {
      f.obj.rotation.y = Math.sin(elapsed * 4.2 + f.phase) * 0.35;
    }
    for (const cl of clouds) {
      cl.obj.position.x += cl.speed * 1.3 * dt;
      if (cl.obj.position.x > 460) cl.obj.position.x = -460;
    }
    const bp = 1.5 + Math.sin(elapsed * 3.2) * 0.8;
    for (const b of beacons) {
      if (b.material instanceof THREE.MeshStandardMaterial) b.material.emissiveIntensity = bp;
    }
    const lp = 1.6 + Math.sin(elapsed * 4.5) * 0.5;
    for (const l of lanterns) {
      if (l.material instanceof THREE.MeshStandardMaterial) l.material.emissiveIntensity = lp;
    }
    for (let k = 0; k < lavaPools.length; k++) {
      const s = 1 + Math.sin(elapsed * 2.2 + k * 1.7) * 0.04;
      lavaPools[k].scale.set(s, 1, s);
    }
    for (const w of setPieceRuntime.waterWheels) {
      w.rotation.x += dt * 1.45;
    }
    for (const u of setPieceRuntime.shaderUniforms) {
      u.uTime.value = elapsed;
    }
    if (setPieceRuntime.waterKartUniforms.length > 0) {
      for (const wu of setPieceRuntime.waterKartUniforms) {
        const arr = wu.uKarts.value;
        for (let i = 0; i < 4; i++) {
          const ks = karts && karts[i];
          if (ks && ks.inWater) {
            arr[i].set(ks.x, ks.z, ks.speedNorm, 1.0);
          } else {
            arr[i].w *= Math.max(0, 1 - dt * 5.0);
          }
        }
      }
    }
    for (const bc of setPieceRuntime.bubbleClouds) {
      const attr = bc.geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + bc.speeds[i] * dt;
        if (y > bc.maxY) y = bc.minY;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
    for (const ms of setPieceRuntime.mistSprites) {
      ms.obj.position.y = ms.baseY + Math.sin(elapsed * 1.45 + ms.phase) * 0.65;
    }
    const boostTex = envComp?.getBoostTexture();
    if (boostTex) boostTex.offset.y -= dt * 1.65;

    if (weatherPts) {
      const attr = weatherPts.geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i);
        if (weatherPts.mode === "snow") {
          y -= dt * 8.5;
          if (y < 0) y = 52;
        } else if (weatherPts.mode === "ember") {
          y += dt * 4.2;
          if (y > 48) y = 1;
        } else {
          y += Math.sin(elapsed * 2.4 + i) * dt * 0.8;
        }
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  };

  const dispose = () => {
    if (root.parent) root.parent.remove(root);
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
    for (const t of disposableTex) t.dispose();
  };

  return { root, crates, setStartLights, update, dispose };
}
