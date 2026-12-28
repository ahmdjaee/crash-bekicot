// CTR-Style Architectural Set-Piece Builder for Crash Bekicot (Ngarai Tirta & future complex tracks)
// Builds spline-conforming Suspension & Stone Viaduct Bridges, Rock Cavern & Underwater Aqua Glass Tunnels,
// semi-realistic Fresnel/specular rivers with terrain-aware shoreline foam, wet caustic water crossings,
// turbulent waterfalls with animated plunge pools & mist, underwater bubbles, and Blender hero landmarks!

import * as THREE from "three";
import { BekicotAssetLibrary } from "./BekicotAssetLoader";
import { TrackSplineData, TrackSpanRange } from "./TrackSpline";

export interface SetPieceBuildContext {
  root: THREE.Group;
  track: TrackSplineData;
  assets: BekicotAssetLibrary;
  rng: () => number;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
  enhancePropPBR: (obj: THREE.Object3D) => void;
  lanterns: THREE.Mesh[];
  beacons: THREE.Mesh[];
}

export interface SetPieceRuntime {
  dynamicRoots: THREE.Object3D[];
  waterWheels: THREE.Object3D[];
  shaderUniforms: { uTime: { value: number } }[];
  waterKartUniforms: { uKarts: { value: THREE.Vector4[] } }[];
  bubbleClouds: { geo: THREE.BufferGeometry; minY: number; maxY: number; speeds: Float32Array }[];
  mistSprites: { obj: THREE.Object3D; baseY: number; phase: number }[];
}

// =========================================================================
// 1. SEMI-REALISTIC CANYON RIVER & SHALLOW WATER SHADER
//    Analytic 5-wave flowing surface normals, Schlick Fresnel sky reflection,
//    sparkling golden sunlight glints, depth-based color absorption & real shoreline foam!
// =========================================================================
const RIVER_WATER_VERT = /* glsl */ `
  attribute float aDepth;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vDepth;
  varying float vWaveElev;
  uniform float uTime;
  uniform float uWaveAmp;
  uniform vec2 uFlowDir;

  void main() {
    vUv = uv;
    vDepth = aDepth;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float t = uTime;
    vec2 fp = wp.xz - uFlowDir * (t * 4.2);
    float w1 = sin(dot(fp, vec2(0.19, 0.14)) + t * 1.9) * 0.50;
    float w2 = cos(dot(fp, vec2(-0.15, 0.24)) - t * 1.5) * 0.32;
    float w3 = sin(dot(fp, vec2(0.31, -0.27)) + t * 2.5) * 0.18;
    float elev = (w1 + w2 + w3) * uWaveAmp;
    float calm = smoothstep(0.0, 1.2, max(0.0, aDepth));
    wp.y += elev * (0.25 + 0.75 * calm);
    vWorldPos = wp.xyz;
    vWaveElev = elev;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const RIVER_WATER_FRAG = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vDepth;
  varying float vWaveElev;

  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uMidColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyColor;
  uniform vec3 uSunDir;
  uniform vec2 uFlowDir;
  uniform float uFlowSpeed;
  uniform float uBaseOpacity;
  uniform float uSunGlint;
  uniform float uFoamAmt;
  uniform vec4 uKarts[4]; // (x, z, speedNorm, activeInWater)

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm2(vec2 p) {
    return noise(p) * 0.65 + noise(p * 2.13 + vec2(3.7, 8.1)) * 0.35;
  }

  // Crisp procedural tiny water bubbles & expanding micro-ripple rings for lively shallow flowing road water!
  float shallowBubbleField(vec2 p, float t) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float acc = 0.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 n = vec2(float(x), float(y));
        vec2 cell = i + n;
        float h1 = hash(cell);
        float h2 = hash(cell + vec2(37.2, 19.7));
        float h3 = hash(cell + vec2(83.1, 51.4));
        // Only populate ~55% of cells so bubbles gather organically in natural patches
        if (h3 > 0.58) continue;
        vec2 center = n + vec2(0.2 + 0.6 * h1, 0.2 + 0.6 * h2);
        center += vec2(sin(t * 1.6 + h1 * 6.28), cos(t * 1.4 + h2 * 6.28)) * 0.08;
        float dist = length(f - center);
        // Hollow tiny glossy bubble ring + soft foam cluster + animated popping micro-ripple!
        float life = fract(t * (0.35 + h2 * 0.35) + h1);
        float popFade = smoothstep(0.0, 0.18, life) * smoothstep(1.0, 0.65, life);
        float rad = mix(0.06, 0.16 + h1 * 0.08, life);
        float ring = smoothstep(0.045, 0.008, abs(dist - rad)) * popFade;
        float tinyCore = smoothstep(0.055, 0.015, dist) * (1.0 - smoothstep(0.35, 0.75, life)) * 0.85;
        acc = max(acc, max(ring, tinyCore));
      }
    }
    return acc;
  }

  void main() {
    float t = uTime * uFlowSpeed;
    vec2 xz = vWorldPos.xz;
    vec2 flow = uFlowDir * (t * 4.8);
    vec2 pA = xz - flow;
    vec2 pB = xz - flow * 0.58;

    // Organic scalloped shoreline lap: perturbs waterline edge with flowing wave noise so ZERO straight ruler edges exist!
    float shoreNoise = fbm2(xz * 0.22 + vec2(t * 0.22, -t * 0.18));
    float lapWave = sin(t * 2.1 + dot(xz, vec2(0.28, 0.22)) + shoreNoise * 3.5) * 0.032;
    float edgePerturb = (shoreNoise - 0.5) * 0.16 + lapWave;
    float effDepth = vDepth + edgePerturb * (1.0 - smoothstep(0.0, 0.9, max(0.0, vDepth)));

    if (effDepth < -0.04) discard;

    // Crisp 5-wave analytic surface normals + lively shallow-ford riffles so water over the road never looks flat/still!
    float dRaw = max(0.0, effDepth);
    float shallowRiffleZone = smoothstep(0.01, 0.06, dRaw) * smoothstep(0.85, 0.22, dRaw);
    float a1 = dot(pA, vec2(0.38, 0.26)) + t * 2.1;
    float a2 = dot(pA, vec2(-0.29, 0.48)) + t * 1.7;
    float a3 = dot(pB, vec2(0.72, -0.54)) - t * 2.7;
    float a4 = dot(pB, vec2(-0.84, -0.60)) + t * 3.2;
    float a5 = dot(pA, vec2(1.28, 0.88)) - t * 3.9;
    float a6 = dot(pA, vec2(2.15, -1.65)) - t * 5.2;
    float a7 = dot(pB, vec2(-1.95, 2.35)) + t * 4.6;
    float riffleBoost = 1.0 + shallowRiffleZone * 0.95;

    // Subtle real-time GPU water disturbance: soft organic ripples & light bow shimmer around karts in the river
    float kartWakeFoam = 0.0;
    float kartRippleDx = 0.0;
    float kartRippleDz = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 kp = uKarts[i];
      if (kp.w > 0.05) {
        vec2 dv = xz - kp.xy;
        float dist = length(dv);
        if (dist < 6.2) {
          float env = (1.0 - smoothstep(0.9, 6.2, dist)) * kp.w * (0.28 + 0.72 * kp.z);
          float phase = dist * 3.8 - uTime * (9.0 + kp.z * 6.5);
          float ring = sin(phase) * 0.5 + 0.5;
          vec2 dir = dv / max(dist, 0.05);
          float waveSlope = cos(phase) * env * 0.26;
          kartRippleDx += dir.x * waveSlope;
          kartRippleDz += dir.y * waveSlope;
          // Crisp bow-wave foam right around tires + gentle shimmer ripple (natural, no solid white ring!)
          float bow = smoothstep(2.2, 0.75, dist) * kp.w * (0.28 + 0.52 * kp.z);
          float rippleCrest = smoothstep(0.74, 0.97, ring) * env * 0.22;
          kartWakeFoam = max(kartWakeFoam, clamp(bow * 0.34 + rippleCrest, 0.0, 0.40));
        }
      }
    }

    float dx = (cos(a1) * 0.11 - cos(a2) * 0.09 + cos(a3) * 0.075 - cos(a4) * 0.055 + cos(a5) * 0.045) * riffleBoost
             + (cos(a6) * 0.052 - cos(a7) * 0.046) * shallowRiffleZone + kartRippleDx;
    float dz = (cos(a1) * 0.08 + cos(a2) * 0.12 - cos(a3) * 0.065 - cos(a4) * 0.050 + cos(a5) * 0.038) * riffleBoost
             + (cos(a6) * 0.044 + cos(a7) * 0.054) * shallowRiffleZone + kartRippleDz;
    vec3 N = normalize(vec3(-dx, 1.0, -dz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // Viewed from BELOW inside the sunken underwater tunnel: render luminous backlit sunlit Snell's-window water underside!
    if (!gl_FrontFacing) {
      vec3 Nb = -N;
      float ndv = max(dot(Nb, V), 0.0);
      float snell = smoothstep(0.18, 0.85, ndv);
      float rip = clamp(0.5 + (dx + dz) * 1.45, 0.0, 1.0);
      float causticSky = pow(clamp(rip * 0.65 + fbm2(pA * 0.25 + vec2(t * 0.25, -t * 0.2)) * 0.45, 0.0, 1.0), 2.2);
      vec3 underDeep = vec3(0.32, 0.64, 0.72);
      vec3 underBright = vec3(0.74, 0.93, 0.95);
      vec3 sunGlow = vec3(0.95, 0.99, 1.0);
      vec3 uCol = mix(underDeep, underBright, clamp(snell * 0.75 + rip * 0.25, 0.0, 1.0));
      uCol = mix(uCol, sunGlow, clamp(causticSky * snell * 0.72, 0.0, 0.80));
      gl_FragColor = vec4(uCol, 0.78);
      return;
    }

    // CRYSTAL-CLEAR LIGHT NATURAL RIVER 3-STOP DEPTH GRADATION (bening, segar & warna lebih muda!)
    float d = max(0.0, effDepth);
    float tMid = smoothstep(0.12, 1.85, d);
    float tDeep = smoothstep(1.65, 4.40, d);
    vec3 waterCol = mix(uShallowColor, uMidColor, tMid);
    waterCol = mix(waterCol, uDeepColor, tDeep);

    // Subtle sunlit clarity lift inside shallow & mid ripples
    float sss = clamp(vWaveElev * 2.0 + 0.32, 0.0, 1.0) * (1.0 - tDeep * 0.55);
    waterCol += vec3(0.05, 0.10, 0.10) * sss;

    // Gentle sunlit Fresnel sky sheen (kept bright & light so grazing angles stay clear, not dark blue!)
    float ndotv = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - ndotv, 3.8);
    vec3 col = mix(waterCol, uSkyColor, clamp(fresnel * 0.30, 0.0, 0.34));

    // Bright daylight diffuse + crisp sunlit water sparkles
    float diff = max(dot(N, L), 0.0);
    col *= (0.92 + 0.16 * diff);
    vec3 H = normalize(L + V);
    float specBroad = pow(max(dot(N, H), 0.0), 42.0) * 0.28;
    float specSharp = pow(max(dot(N, H), 0.0), 210.0) * 2.25;
    col += vec3(0.99, 1.0, 1.0) * (specBroad + specSharp) * uSunGlint;

    // Delicate lacy white shoreline rim + subtle live kart wake!
    float shoreBand = (1.0 - smoothstep(0.0, 0.14, d)) * smoothstep(-0.02, 0.03, effDepth);
    float fn = fbm2(pA * 0.52 + vec2(0.0, t * 0.35));
    float shoreLace = smoothstep(0.46, 0.80, shoreBand * 0.92 + (fn - 0.44) * 0.55) * shoreBand;

    vec2 flowUv = vec2(dot(pA, uFlowDir) * 0.18, dot(pA, vec2(-uFlowDir.y, uFlowDir.x)) * 0.62);
    float rapidN = fbm2(flowUv + vec2(0.0, t * 0.32));
    float rapidHighlight = smoothstep(0.74, 0.94, rapidN) * 0.18 * smoothstep(0.20, 0.9, d);

    // Lively drifting bubbles, popping micro-ripples & delicate lacy stream foam right over the shallow cobblestone road!
    float bub1 = shallowBubbleField(pA * 0.62 + vec2(0.0, t * 0.25), t);
    float bub2 = shallowBubbleField(pB * 1.18 + vec2(t * 0.18, -t * 0.22), t * 1.25);
    float streamMask = smoothstep(0.36, 0.72, fbm2(flowUv * 1.35 + vec2(0.0, t * 0.22)));
    float lacyRiffle = smoothstep(0.62, 0.86, fbm2(pA * 0.88 + vec2(t * 0.35, -t * 0.28))) * streamMask * 0.32;
    float shallowBubbles = clamp((bub1 * 0.58 + bub2 * 0.44) * (0.55 + 0.45 * streamMask) + lacyRiffle, 0.0, 0.82) * shallowRiffleZone;

    float totalFoam = clamp((shoreLace * 0.56 + rapidHighlight) * uFoamAmt + shallowBubbles * 0.76 + kartWakeFoam, 0.0, 0.90);
    col = mix(col, vec3(0.97, 0.995, 1.0), totalFoam);

    // Extra-clear glass-like river transparency gradient (lively bubbles & foam gently lift readability over cobblestones!)
    float feather = smoothstep(-0.03, 0.07, effDepth);
    float shallowClear = mix(uBaseOpacity, 0.42, tMid);
    float depthAlpha = mix(shallowClear, 0.68, tDeep);
    float finalAlpha = clamp((depthAlpha + fresnel * 0.14 + totalFoam * 0.38) * feather, 0.0, 0.84);
    gl_FragColor = vec4(col, finalAlpha);
  }
`;

// =========================================================================
// 2. SHIMMERING UNDERWATER CAUSTICS SHADER (for Shallow Ford wet roadbed & Aqua Tunnel!)
// =========================================================================
const CAUSTICS_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
  }
`;

const CAUSTICS_FRAG = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;

  float causticLayer(vec2 p, float t) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float md = 1.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 n = vec2(float(x), float(y));
        vec2 h = fract(sin(vec2(dot(i + n, vec2(127.1, 311.7)), dot(i + n, vec2(269.5, 183.3)))) * 43758.5453);
        vec2 pt = n + 0.5 + 0.42 * sin(t + 6.2831 * h) - f;
        md = min(md, dot(pt, pt));
      }
    }
    return pow(clamp(md, 0.0, 1.0), 1.65);
  }

  void main() {
    vec2 p = vWorldPos.xz * 0.24;
    float c1 = causticLayer(p + vec2(uTime * 0.28, -uTime * 0.18), uTime * 1.45);
    float c2 = causticLayer(p * 1.38 + vec2(-uTime * 0.22, uTime * 0.31), uTime * 1.2);
    float web = clamp((c1 + c2) * 0.95, 0.0, 1.0);
    float edgeFade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
    float alpha = web * uIntensity * edgeFade;
    gl_FragColor = vec4(uColor * (0.7 + 0.6 * web), alpha);
  }
`;

// =========================================================================
// 3. TURBULENT SEMI-REALISTIC WATERFALL & CHURNING PLUNGE POOL SHADERS
// =========================================================================
const WATERFALL_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATERFALL_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  uniform float uTime;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm3(vec2 p) {
    float v = noise(p) * 0.55;
    v += noise(p * 2.08 + vec2(4.1, 1.9)) * 0.30;
    v += noise(p * 4.21 + vec2(1.3, 7.2)) * 0.15;
    return v;
  }

  void main() {
    // Organic accelerating downward falling water sheets & fine spray breakups (zero candy stripes!)
    float fall1 = vUv.y * 3.8 + uTime * 2.55;
    float fall2 = vUv.y * 7.6 + uTime * 4.35;
    float warp = (noise(vec2(vUv.x * 5.0, vUv.y * 2.2 + uTime * 0.9)) - 0.5) * 0.45;
    float n1 = fbm3(vec2(vUv.x * 8.5 + warp, fall1));
    float n2 = fbm3(vec2(vUv.x * 18.0 - warp * 1.4, fall2));

    // Break into frothy mist droplets near the plunge base & rushing whitewater crest at top
    float topCrest = smoothstep(0.84, 1.0, vUv.y);
    float botPlunge = smoothstep(0.32, 0.0, vUv.y);
    float streak = smoothstep(0.36, 0.78, n1 * 0.58 + n2 * 0.42);
    float fineSpray = smoothstep(0.54, 0.86, n2);

    vec3 deepAqua = vec3(0.50, 0.76, 0.80);
    vec3 brightCyan = vec3(0.78, 0.92, 0.94);
    vec3 whiteFoam = vec3(0.97, 0.99, 1.00);

    vec3 col = mix(deepAqua, brightCyan, clamp(n1 * 1.15, 0.0, 1.0));
    float foamMask = clamp(streak * 0.58 + fineSpray * 0.45 + topCrest * 0.65 + botPlunge * 0.82, 0.0, 1.0);
    col = mix(col, whiteFoam, foamMask);

    // Feathered irregular side contour so waterfall looks organic, not a rigid rectangle!
    float edgeNoise = (n1 - 0.5) * 0.14;
    float sideFade = smoothstep(0.02, 0.18, vUv.x + edgeNoise) * smoothstep(0.98, 0.82, vUv.x - edgeNoise);
    float topFade = smoothstep(1.0, 0.94, vUv.y);
    float alpha = clamp((0.52 + foamMask * 0.44) * sideFade * topFade, 0.0, 0.95);
    gl_FragColor = vec4(col, alpha);
  }
`;

const PLUNGE_POOL_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float ang = atan(p.y, p.x);
    float n = noise(vec2(ang * 3.2, r * 6.0 - uTime * 2.8)) * 0.65 +
              noise(vec2(p.x * 7.0 + uTime * 0.8, p.y * 7.0 - uTime * 0.8)) * 0.35;
    float rings = sin(r * 18.0 - uTime * 5.2 + n * 4.5) * 0.5 + 0.5;
    float core = smoothstep(0.55, 0.0, r);
    float outer = (1.0 - smoothstep(0.35, 0.98, r)) * smoothstep(0.32, 0.82, rings * 0.6 + n * 0.65);
    float foam = clamp(core * 0.88 + outer * 0.78, 0.0, 1.0);
    vec3 col = mix(vec3(0.42, 0.88, 1.0), vec3(0.98, 1.0, 1.0), clamp(core + foam * 0.55, 0.0, 1.0));
    gl_FragColor = vec4(col, foam * (1.0 - smoothstep(0.72, 1.0, r)) * 0.88);
  }
`;

// =========================================================================
// 4. UNDERWATER AQUA GLASS TUNNEL & SNELL'S-WINDOW OVERHEAD WATER SHADERS
// =========================================================================
const AQUA_GLASS_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const AQUA_GLASS_FRAG = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec2 vUv;
  uniform float uTime;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    // Double-sided Fresnel sheen for thick curved aquarium glass
    float ndotv = abs(dot(N, V));
    float fresnel = pow(1.0 - ndotv, 2.4);

    // Animated caustic water light ribbons refracting across the curved glass panels!
    float t = uTime;
    float c1 = noise(vec2(vUv.x * 2.6 + t * 0.45, vUv.y * 2.2 - t * 0.35));
    float c2 = noise(vec2(vUv.x * 5.2 - t * 0.55, vUv.y * 4.4 + t * 0.40));
    float caustic = pow(clamp(c1 * 0.55 + c2 * 0.45, 0.0, 1.0), 2.4);

    // Subtle architectural glass panel seam lines along the skylight arch
    float panelEdge = smoothstep(0.95, 0.995, abs(sin(vUv.y * 3.14159 * 2.0))) * 0.14;

    vec3 glassTint = vec3(0.66, 0.87, 0.89);
    vec3 highlight = vec3(0.92, 0.98, 0.99);
    vec3 col = mix(glassTint, highlight, clamp(fresnel * 0.55 + caustic * 0.48 + panelEdge, 0.0, 1.0));
    float alpha = clamp(0.11 + fresnel * 0.22 + caustic * 0.14 + panelEdge, 0.0, 0.42);
    gl_FragColor = vec4(col, alpha);
  }
`;

const UNDER_SURFACE_FRAG = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  uniform float uTime;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float t = uTime * 1.1;
    // Sparkling Snell's window sunlight rippling on the water surface viewed from BELOW!
    float r1 = sin(dot(p, vec2(0.28, 0.22)) + t * 2.2);
    float r2 = cos(dot(p, vec2(-0.24, 0.36)) - t * 1.8);
    float r3 = sin(dot(p, vec2(0.55, -0.44)) + t * 2.9);
    float n = noise(p * 0.16 + vec2(t * 0.35, -t * 0.28));
    float rip = clamp((r1 * 0.4 + r2 * 0.35 + r3 * 0.25) * 0.5 + 0.5, 0.0, 1.0);
    float sunWindow = pow(clamp(rip * 0.62 + n * 0.52, 0.0, 1.0), 3.0);

    vec3 deepSea = vec3(0.03, 0.30, 0.68);
    vec3 brightAqua = vec3(0.18, 0.72, 0.98);
    vec3 sunSparkle = vec3(0.88, 0.98, 1.0);
    vec3 col = mix(deepSea, brightAqua, clamp(rip * 0.72 + n * 0.3, 0.0, 1.0));
    col = mix(col, sunSparkle, clamp(sunWindow * 0.78, 0.0, 1.0));
    gl_FragColor = vec4(col, 0.76);
  }
`;

function makeSpanStripGeo(
  track: TrackSplineData,
  iStart: number,
  iEnd: number,
  halfW: number,
  yOff: number,
  uvRepeatAlong = 0.42,
  swapUV = false
): THREE.BufferGeometry {
  const N = track.N;
  const count = iEnd - iStart;
  const verts: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  for (let s = 0; s <= count; s++) {
    const k = (iStart + s) % N;
    const p = track.pts[k];
    const n = track.normals[k];
    verts.push(
      p.x + n.x * halfW, p.y + yOff, p.z + n.z * halfW,
      p.x - n.x * halfW, p.y + yOff, p.z - n.z * halfW
    );
    if (swapUV) uvs.push(0, s * uvRepeatAlong, 2.0, s * uvRepeatAlong);
    else uvs.push(s * uvRepeatAlong, 0, s * uvRepeatAlong, 1);
    if (s < count) {
      const a = s * 2, b = s * 2 + 1, c = (s + 1) * 2, d = (s + 1) * 2 + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Extrudes a cross-section profile [(latOffset, yOffset), ...] along spline [iStart..iEnd]
function makeExtrudedProfileGeo(
  track: TrackSplineData,
  iStart: number,
  iEnd: number,
  profile: [number, number][],
  opts?: {
    uvScaleAlong?: number;
    noiseAmp?: number;
    colorFn?: (uAlong: number, uProf: number, yLocal: number) => [number, number, number];
    yFn?: (k: number, p: THREE.Vector3, lat: number, yOff: number) => number;
    depthFn?: (wx: number, wy: number, wz: number, lat: number, p: THREE.Vector3) => number;
  }
): THREE.BufferGeometry {
  const N = track.N;
  const count = iEnd - iStart;
  const P = profile.length;
  const verts: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const depths: number[] = [];
  const idx: number[] = [];
  const uvScale = opts?.uvScaleAlong ?? 0.32;
  const noiseAmp = opts?.noiseAmp ?? 0;

  for (let s = 0; s <= count; s++) {
    const k = (iStart + s) % N;
    const p = track.pts[k];
    const n = track.normals[k];
    const uAlong = s / Math.max(1, count);
    for (let j = 0; j < P; j++) {
      const uProf = j / Math.max(1, P - 1);
      let [lat, yOff] = profile[j];
      if (noiseAmp > 0 && j > 0 && j < P - 1) {
        const disp =
          Math.sin(s * 0.72 + j * 1.45) * 0.55 +
          Math.cos(s * 1.58 - j * 2.1) * 0.45;
        lat += Math.sign(lat || 1) * disp * noiseAmp * 0.65;
        yOff += disp * noiseAmp;
      }
      const wx = p.x + n.x * lat;
      const wz = p.z + n.z * lat;
      const vy = opts?.yFn ? opts.yFn(k, p, lat, yOff) : p.y + yOff;
      verts.push(wx, vy, wz);
      uvs.push(uProf, s * uvScale);
      if (opts?.colorFn) {
        const c = opts.colorFn(uAlong, uProf, yOff);
        cols.push(c[0], c[1], c[2]);
      }
      if (opts?.depthFn) {
        depths.push(opts.depthFn(wx, vy, wz, lat, p));
      }
    }
    if (s < count) {
      for (let j = 0; j < P - 1; j++) {
        const a = s * P + j;
        const b = s * P + j + 1;
        const c = (s + 1) * P + j;
        const d = (s + 1) * P + j + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  if (cols.length) g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  if (depths.length) g.setAttribute("aDepth", new THREE.Float32BufferAttribute(depths, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeTubeAlongPoints(points: THREE.Vector3[], radius: number, radialSegs = 6): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.5);
  return new THREE.TubeGeometry(curve, Math.max(12, points.length * 2), radius, radialSegs, false);
}

function createRiverWaterMaterial(
  ctx: SetPieceBuildContext,
  runtime: SetPieceRuntime,
  opts: {
    waveAmp: number;
    deepHex: number;
    midHex: number;
    shallowHex: number;
    flowDir: [number, number];
    flowSpeed: number;
    baseOpacity: number;
    sunGlint: number;
    foamAmt: number;
  }
): THREE.ShaderMaterial {
  const def = ctx.track.def;
  const uniforms = {
    uTime: { value: 0 },
    uWaveAmp: { value: opts.waveAmp },
    uDeepColor: { value: new THREE.Color(opts.deepHex) },
    uMidColor: { value: new THREE.Color(opts.midHex) },
    uShallowColor: { value: new THREE.Color(opts.shallowHex) },
    uSkyColor: { value: new THREE.Color(def.skyHorizon).lerp(new THREE.Color(0xf0fafc), 0.55) },
    uSunDir: { value: new THREE.Vector3(def.sunDir[0], def.sunDir[1], def.sunDir[2]).normalize() },
    uFlowDir: { value: new THREE.Vector2(opts.flowDir[0], opts.flowDir[1]).normalize() },
    uFlowSpeed: { value: opts.flowSpeed },
    uBaseOpacity: { value: opts.baseOpacity },
    uSunGlint: { value: opts.sunGlint },
    uFoamAmt: { value: opts.foamAmt },
    uKarts: {
      value: [
        new THREE.Vector4(0, 0, 0, 0),
        new THREE.Vector4(0, 0, 0, 0),
        new THREE.Vector4(0, 0, 0, 0),
        new THREE.Vector4(0, 0, 0, 0),
      ],
    },
  };
  runtime.shaderUniforms.push(uniforms);
  runtime.waterKartUniforms.push(uniforms);
  return ctx.trackMat(new THREE.ShaderMaterial({
    vertexShader: RIVER_WATER_VERT,
    fragmentShader: RIVER_WATER_FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
}

function buildSuspensionBridge(ctx: SetPieceBuildContext, span: TrackSpanRange, _runtime: SetPieceRuntime) {
  const { root, track, assets, trackGeo, trackMat, enhancePropPBR } = ctx;
  const HALF = track.half;
  const N = track.N;
  const plankPack = assets.pbr.get("planks");
  const rockPack = assets.pbr.get("rock");

  // 1. Transverse-Plank Wooden Bridge Deck
  const deckMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xc99664,
    map: plankPack?.color || null,
    normalMap: plankPack?.normal || null,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: plankPack?.roughness || null,
    roughness: 0.84,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  }));
  const deckGeo = trackGeo(makeSpanStripGeo(track, span.iStart, span.iEnd, HALF + 0.55, 0.055, 0.72, true));
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.name = "SuspensionBridgeDeck";
  deckMesh.receiveShadow = true;
  root.add(deckMesh);

  // 2. Heavy Underside Timber Box Girder
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x5c381c,
    map: plankPack?.color || null,
    normalMap: plankPack?.normal || null,
    roughness: 0.88,
    side: THREE.DoubleSide,
  }));
  const girderProfile: [number, number][] = [
    [HALF + 0.7, 0.05],
    [HALF + 0.7, -1.35],
    [-(HALF + 0.7), -1.35],
    [-(HALF + 0.7), 0.05],
  ];
  const girderMesh = new THREE.Mesh(
    trackGeo(makeExtrudedProfileGeo(track, span.iStart, span.iEnd, girderProfile, { uvScaleAlong: 0.35 })),
    darkWoodMat
  );
  girderMesh.castShadow = true;
  girderMesh.receiveShadow = true;
  root.add(girderMesh);

  // 3. Sturdy Left & Right Timber Guardrails + Vertical Baluster Posts
  const railMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x85532b,
    map: plankPack?.color || null,
    normalMap: plankPack?.normal || null,
    roughness: 0.85,
  }));
  const postGeo = trackGeo(new THREE.BoxGeometry(0.28, 1.55, 0.28));
  for (const side of [-1, 1]) {
    const lat = side * (HALF + 0.42);
    for (const ry of [0.68, 1.28]) {
      const pts: THREE.Vector3[] = [];
      for (let i = span.iStart; i <= span.iEnd; i++) {
        const p = track.pts[i % N];
        const n = track.normals[i % N];
        pts.push(new THREE.Vector3(p.x + n.x * lat, p.y + ry, p.z + n.z * lat));
      }
      const rail = new THREE.Mesh(trackGeo(makeTubeAlongPoints(pts, 0.14, 6)), railMat);
      rail.castShadow = true;
      root.add(rail);
    }
    for (let i = span.iStart; i <= span.iEnd; i += 2) {
      const p = track.pts[i % N];
      const n = track.normals[i % N];
      const tg = track.tangents[i % N];
      const post = new THREE.Mesh(postGeo, darkWoodMat);
      post.position.set(p.x + n.x * lat, p.y + 0.70, p.z + n.z * lat);
      post.rotation.y = Math.atan2(tg.x, tg.z);
      post.castShadow = true;
      root.add(post);
    }
  }

  // 4. Twin Blender Suspension Bridge Portal Towers (`prop_bridge_tower.glb`!)
  const iTowerA = Math.min(span.iEnd - 4, span.iStart + 4);
  const iTowerB = Math.max(span.iStart + 4, span.iEnd - 4);
  for (const it of [iTowerA, iTowerB]) {
    const tower = assets.cloneModel("prop_bridge_tower");
    if (!tower) continue;
    enhancePropPBR(tower);
    const p = track.pts[it % N];
    const tg = track.tangents[it % N];
    tower.position.set(p.x, p.y, p.z);
    tower.rotation.y = Math.atan2(tg.x, tg.z);
    root.add(tower);
  }

  // 5. Graceful Catenary Steel Suspension Cables + Vertical Hanger Rods
  const cableMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.82, roughness: 0.28 }));
  const rodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.78, roughness: 0.34 }));
  const cableLat = HALF + 1.18;
  for (const side of [-1, 1]) {
    const spanPts: THREE.Vector3[] = [];
    const spanLen = Math.max(1, iTowerB - iTowerA);
    for (let i = iTowerA; i <= iTowerB; i++) {
      const u = (i - iTowerA) / spanLen;
      const p = track.pts[i % N];
      const n = track.normals[i % N];
      const sag = 15.5 - Math.sin(u * Math.PI) * 12.6;
      const pt = new THREE.Vector3(p.x + n.x * side * cableLat, p.y + sag, p.z + n.z * side * cableLat);
      spanPts.push(pt);
      if ((i - iTowerA) % 2 === 0 && i > iTowerA && i < iTowerB) {
        const h = Math.max(0.8, sag - 0.6);
        const rod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, h, 5)), rodMat);
        rod.position.set(pt.x, p.y + 0.6 + h * 0.5, pt.z);
        root.add(rod);
      }
    }
    root.add(new THREE.Mesh(trackGeo(makeTubeAlongPoints(spanPts, 0.17, 6)), cableMat));

    for (const [a, b, startHigh] of [[span.iStart - 2, iTowerA, false], [iTowerB, span.iEnd + 2, true]] as [number, number, boolean][]) {
      const backPts: THREE.Vector3[] = [];
      const steps = Math.max(2, b - a);
      for (let i = a; i <= b; i++) {
        const u = (i - a) / steps;
        const p = track.pts[((i % N) + N) % N];
        const n = track.normals[((i % N) + N) % N];
        const h = startHigh ? 15.5 * (1 - u) + 1.4 * u : 1.4 * (1 - u) + 15.5 * u;
        backPts.push(new THREE.Vector3(p.x + n.x * side * cableLat, p.y + h, p.z + n.z * side * cableLat));
      }
      root.add(new THREE.Mesh(trackGeo(makeTubeAlongPoints(backPts, 0.15, 6)), cableMat));
    }
  }

  // 6. Intermediate Stone Gorge Piers plunging into the river below
  const pierMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x7c7468,
    map: rockPack?.color || null,
    normalMap: rockPack?.normal || null,
    roughness: 0.90,
  }));
  const pierGeo = trackGeo(new THREE.BoxGeometry(2.8, 16.0, 3.2));
  for (const frac of [0.35, 0.65]) {
    const ip = Math.floor(span.iStart + (span.iEnd - span.iStart) * frac);
    const p = track.pts[ip % N];
    const n = track.normals[ip % N];
    const tg = track.tangents[ip % N];
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(pierGeo, pierMat);
      pier.position.set(p.x + n.x * side * (HALF - 1.2), p.y - 9.1, p.z + n.z * side * (HALF - 1.2));
      pier.rotation.y = Math.atan2(tg.x, tg.z);
      pier.castShadow = true;
      root.add(pier);
    }
  }
}

function buildStoneViaductBridge(ctx: SetPieceBuildContext, span: TrackSpanRange, _runtime: SetPieceRuntime) {
  const { root, track, assets, trackGeo, trackMat, lanterns } = ctx;
  const HALF = track.half;
  const N = track.N;
  const rockPack = assets.pbr.get("rock");

  const stoneMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x9b8e7b,
    map: rockPack?.color || null,
    normalMap: rockPack?.normal || null,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: rockPack?.roughness || null,
    roughness: 0.88,
    side: THREE.DoubleSide,
  }));
  const trimStoneMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xc2b59f,
    map: rockPack?.color || null,
    normalMap: rockPack?.normal || null,
    roughness: 0.82,
  }));
  const lanternGlowMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xffa824,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  }));

  const viaductProfile: [number, number][] = [
    [HALF + 0.15, 0.04],
    [HALF + 0.15, 1.15],
    [HALF + 1.05, 1.15],
    [HALF + 1.05, -2.0],
    [-(HALF + 1.05), -2.0],
    [-(HALF + 1.05), 1.15],
    [-(HALF + 0.15), 1.15],
    [-(HALF + 0.15), 0.04],
  ];
  const body = new THREE.Mesh(
    trackGeo(makeExtrudedProfileGeo(track, span.iStart, span.iEnd, viaductProfile, { uvScaleAlong: 0.35 })),
    stoneMat
  );
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  const pierGeo = trackGeo(new THREE.BoxGeometry(HALF * 2 + 2.6, 20.0, 3.6));
  const pillarGeo = trackGeo(new THREE.BoxGeometry(1.15, 2.2, 1.15));
  const lampGeo = trackGeo(new THREE.SphereGeometry(0.42, 10, 8));
  const capGeo = trackGeo(new THREE.ConeGeometry(0.68, 0.48, 6));
  for (let i = span.iStart + 3; i <= span.iEnd - 2; i += 6) {
    const p = track.pts[i % N];
    const n = track.normals[i % N];
    const tg = track.tangents[i % N];
    const heading = Math.atan2(tg.x, tg.z);

    const pier = new THREE.Mesh(pierGeo, stoneMat);
    pier.position.set(p.x, p.y - 11.8, p.z);
    pier.rotation.y = heading;
    pier.castShadow = true;
    root.add(pier);

    for (const side of [-1, 1]) {
      const lx = p.x + n.x * side * (HALF + 0.62);
      const lz = p.z + n.z * side * (HALF + 0.62);
      const pil = new THREE.Mesh(pillarGeo, trimStoneMat);
      pil.position.set(lx, p.y + 1.15, lz);
      pil.rotation.y = heading;
      root.add(pil);

      const lamp = new THREE.Mesh(lampGeo, lanternGlowMat);
      lamp.position.set(lx, p.y + 2.55, lz);
      root.add(lamp);
      lanterns.push(lamp);

      const cap = new THREE.Mesh(capGeo, stoneMat);
      cap.position.set(lx, p.y + 3.05, lz);
      root.add(cap);
    }
  }
}

function buildCavernTunnel(ctx: SetPieceBuildContext, span: TrackSpanRange, _runtime: SetPieceRuntime) {
  const { root, track, assets, trackGeo, trackMat, enhancePropPBR, lanterns } = ctx;
  const HALF = track.half;
  const N = track.N;
  const rockPack = assets.pbr.get("rock");
  const plankPack = assets.pbr.get("planks");

  const RX = HALF + 1.25;
  const RY = 11.2;
  const ARC = 14;
  const innerProfile: [number, number][] = [];
  for (let j = 0; j <= ARC; j++) {
    const ang = (j / ARC) * Math.PI;
    innerProfile.push([Math.cos(ang) * RX, Math.sin(ang) * RY - 0.5]);
  }
  const cWall = new THREE.Color(0x4b3f36);
  const cCrown = new THREE.Color(0x2d2622);
  const cWarm = new THREE.Color(0x6e533c);
  const tmpC = new THREE.Color();
  const cavernGeo = trackGeo(makeExtrudedProfileGeo(track, span.iStart, span.iEnd, innerProfile, {
    uvScaleAlong: 0.36,
    noiseAmp: 0.42,
    colorFn: (_uA, uP) => {
      const crown = Math.sin(uP * Math.PI);
      tmpC.copy(cWall).lerp(cCrown, crown * 0.72).lerp(cWarm, (1 - crown) * 0.35);
      return [tmpC.r, tmpC.g, tmpC.b];
    },
  }));
  const cavernMat = trackMat(new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: rockPack?.normal || null,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: rockPack?.roughness || null,
    roughness: 0.92,
    side: THREE.DoubleSide,
  }));
  const cavernMesh = new THREE.Mesh(cavernGeo, cavernMat);
  cavernMesh.name = "RockCavernTunnel";
  cavernMesh.receiveShadow = true;
  root.add(cavernMesh);

  const outerProfile: [number, number][] = [
    [HALF + 28, -14.0],
    [HALF + 22, 4.0],
    [HALF + 14, 14.5],
    [HALF + 5, 22.0],
    [0, 26.5],
    [-(HALF + 5), 22.0],
    [-(HALF + 14), 14.5],
    [-(HALF + 22), 4.0],
    [-(HALF + 28), -14.0],
  ];
  const mCliff = new THREE.Color(0x9e6340);
  const mBand = new THREE.Color(0xc48a5b);
  const mMoss = new THREE.Color(0x3f6e34);
  const mtnGeo = trackGeo(makeExtrudedProfileGeo(track, span.iStart + 1, span.iEnd - 1, outerProfile, {
    uvScaleAlong: 0.22,
    noiseAmp: 1.55,
    colorFn: (uA, uP, yL) => {
      const top = Math.sin(uP * Math.PI);
      const band = Math.sin(uA * 18.0 + yL * 0.45) * 0.5 + 0.5;
      tmpC.copy(mCliff).lerp(mBand, band * 0.65);
      if (top > 0.72) tmpC.lerp(mMoss, (top - 0.72) / 0.28 * 0.82);
      return [tmpC.r, tmpC.g, tmpC.b];
    },
  }));
  const mtnMat = trackMat(new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: rockPack?.normal || null,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.92,
    side: THREE.DoubleSide,
  }));
  const mtnMesh = new THREE.Mesh(mtnGeo, mtnMat);
  mtnMesh.name = "TunnelMountainCap";
  root.add(mtnMesh);

  const ribMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x4f3019,
    map: plankPack?.color || null,
    normalMap: plankPack?.normal || null,
    roughness: 0.88,
  }));
  const lampMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xff9f22,
    emissiveIntensity: 3.0,
    roughness: 0.18,
  }));
  const chevronMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  }));
  const lampGeo = trackGeo(new THREE.SphereGeometry(0.48, 10, 8));
  const chevGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.55, 2.2));

  for (let i = span.iStart + 4; i <= span.iEnd - 4; i += 6) {
    const p = track.pts[i % N];
    const n = track.normals[i % N];
    const tg = track.tangents[i % N];
    const ribPts: THREE.Vector3[] = [];
    for (let j = 0; j <= 12; j++) {
      const ang = (j / 12) * Math.PI;
      const lat = Math.cos(ang) * (RX - 0.35);
      const y = Math.sin(ang) * (RY - 0.35);
      ribPts.push(new THREE.Vector3(p.x + n.x * lat, p.y + y, p.z + n.z * lat));
    }
    root.add(new THREE.Mesh(trackGeo(makeTubeAlongPoints(ribPts, 0.38, 6)), ribMat));

    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(p.x + n.x * side * (RX - 1.3), p.y + 4.8, p.z + n.z * side * (RX - 1.3));
      root.add(lamp);
      lanterns.push(lamp);

      const strip = new THREE.Mesh(chevGeo, chevronMat);
      strip.position.set(p.x + n.x * side * (HALF + 0.35), p.y + 1.15, p.z + n.z * side * (HALF + 0.35));
      strip.rotation.y = Math.atan2(tg.x, tg.z);
      root.add(strip);
    }
  }

  for (const [ip, flip] of [[span.iStart, 0], [span.iEnd, Math.PI]] as [number, number][]) {
    const portal = assets.cloneModel("prop_tunnel_portal");
    if (!portal) continue;
    enhancePropPBR(portal);
    const p = track.pts[ip % N];
    const tg = track.tangents[ip % N];
    portal.position.set(p.x, p.y, p.z);
    portal.rotation.y = Math.atan2(tg.x, tg.z) + flip;
    root.add(portal);
  }
}

function buildUnderwaterTunnel(ctx: SetPieceBuildContext, span: TrackSpanRange, runtime: SetPieceRuntime) {
  const { root, track, assets, trackGeo, trackMat, enhancePropPBR } = ctx;
  const HALF = track.half;
  const N = track.N;
  const waterY = span.waterY ?? 0.74;
  const rockPack = assets.pbr.get("rock");

  // True sunken underwater highway tunnel: road descends into the riverbank portal,
  // runs ~10-11m deep beneath the REAL unified flowing river, then climbs back out the far shore!
  const RX = HALF + 1.25;
  const RY = 8.4;

  // Find exact submerged middle span where the tunnel arch crown passes cleanly BELOW the river surface!
  let subStart = span.iStart + 8;
  let subEnd = span.iEnd - 8;
  for (let i = span.iStart; i <= span.iEnd; i++) {
    if (track.pts[i % N].y + RY < waterY - 0.35) {
      subStart = i;
      break;
    }
  }
  for (let i = span.iEnd; i >= span.iStart; i--) {
    if (track.pts[i % N].y + RY < waterY - 0.35) {
      subEnd = i;
      break;
    }
  }
  subStart = Math.max(span.iStart + 3, Math.min(subStart, span.iEnd - 6));
  subEnd = Math.min(span.iEnd - 3, Math.max(subEnd, subStart + 4));

  const concreteWallMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x5c6970,
    map: rockPack?.color || null,
    normalMap: rockPack?.normal || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.78,
    metalness: 0.08,
    side: THREE.DoubleSide,
  }));
  const concreteDarkMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x3b4850,
    normalMap: rockPack?.normal || null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.82,
    metalness: 0.14,
    side: THREE.DoubleSide,
  }));
  const steelRibMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x2c3a44,
    metalness: 0.72,
    roughness: 0.36,
  }));
  const warmLampMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xfff5db,
    emissive: 0xffe4a8,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  }));
  const guideStripMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xcffafe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  }));

  // 1. Solid Concrete/Slate Tunnel Vault on the Descending Entry & Ascending Exit Riverbank Sections
  //    (underground through the riverbank earth before passing under the open river!)
  const ARC = 16;
  const fullArchProfile: [number, number][] = [];
  for (let j = 0; j <= ARC; j++) {
    const ang = (j / ARC) * Math.PI;
    fullArchProfile.push([Math.cos(ang) * RX, Math.sin(ang) * RY - 0.3]);
  }
  for (const [a, b] of [[span.iStart, subStart], [subEnd, span.iEnd]] as [number, number][]) {
    const barrel = new THREE.Mesh(
      trackGeo(makeExtrudedProfileGeo(track, a, b, fullArchProfile, { uvScaleAlong: 0.34 })),
      concreteDarkMat
    );
    barrel.name = "UnderwaterTunnelBankBarrel";
    barrel.receiveShadow = true;
    root.add(barrel);
  }

  // 2. Submerged Middle Section (`subStart .. subEnd`): Heavy Waterproof Concrete Lower Walls + Clear Reinforced Skylight Arch!
  //    Lower concrete walls on left & right (0..38 deg and 142..180 deg)
  const lowerRight: [number, number][] = [];
  const lowerLeft: [number, number][] = [];
  for (let j = 0; j <= 5; j++) {
    const angR = (j / 5) * (Math.PI * 0.22);
    lowerRight.push([Math.cos(angR) * RX, Math.sin(angR) * RY - 0.3]);
    const angL = Math.PI * 0.78 + (j / 5) * (Math.PI * 0.22);
    lowerLeft.push([Math.cos(angL) * RX, Math.sin(angL) * RY - 0.3]);
  }
  root.add(new THREE.Mesh(
    trackGeo(makeExtrudedProfileGeo(track, subStart, subEnd, lowerRight, { uvScaleAlong: 0.34 })),
    concreteDarkMat
  ));
  root.add(new THREE.Mesh(
    trackGeo(makeExtrudedProfileGeo(track, subStart, subEnd, lowerLeft, { uvScaleAlong: 0.34 })),
    concreteDarkMat
  ));

  // Clear reinforced arched skylight ceiling (38..142 deg) looking straight UP into the REAL flowing river overhead!
  const skyProfile: [number, number][] = [];
  for (let j = 0; j <= 10; j++) {
    const ang = Math.PI * 0.22 + (j / 10) * (Math.PI * 0.56);
    skyProfile.push([Math.cos(ang) * RX, Math.sin(ang) * RY - 0.3]);
  }
  const glassUniforms = { uTime: { value: 0 } };
  runtime.shaderUniforms.push(glassUniforms);
  const glassMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: AQUA_GLASS_VERT,
    fragmentShader: AQUA_GLASS_FRAG,
    uniforms: glassUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const skylight = new THREE.Mesh(
    trackGeo(makeExtrudedProfileGeo(track, subStart, subEnd, skyProfile, { uvScaleAlong: 0.28 })),
    glassMat
  );
  skylight.name = "UnderwaterTunnelSkylight";
  skylight.renderOrder = 6;
  root.add(skylight);
  runtime.dynamicRoots.push(skylight);

  // 3. Raised Concrete Safety Sidewalk Curbs along the entire tunnel interior + subtle floor sunlight caustics under the river
  for (const side of [-1, 1]) {
    const curbProfile: [number, number][] = [
      [side * (HALF + 0.05), -0.25],
      [side * (HALF + 0.05), 0.75],
      [side * (HALF + 1.25), 0.85],
      [side * (HALF + 1.25), -0.25],
    ];
    root.add(new THREE.Mesh(
      trackGeo(makeExtrudedProfileGeo(track, span.iStart, span.iEnd, curbProfile, { uvScaleAlong: 0.35 })),
      concreteWallMat
    ));
  }

  const floorCausticUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(0x9be7ed) },
    uIntensity: { value: 0.16 },
  };
  runtime.shaderUniforms.push(floorCausticUniforms);
  const floorCausticMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: CAUSTICS_VERT,
    fragmentShader: CAUSTICS_FRAG,
    uniforms: floorCausticUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  }));
  const floorCaustic = new THREE.Mesh(
    trackGeo(makeSpanStripGeo(track, subStart + 1, subEnd - 1, HALF - 0.5, 0.055, 0.25)),
    floorCausticMat
  );
  root.add(floorCaustic);
  runtime.dynamicRoots.push(floorCaustic);

  // 4. Heavy Structural Steel Arch Ribs, Shoulder Beams & Warm-White Roadway Tunnel Lights
  const lampGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.18, 2.4));
  for (let i = span.iStart + 2; i <= span.iEnd - 2; i += 3) {
    const p = track.pts[i % N];
    const n = track.normals[i % N];
    const tg = track.tangents[i % N];
    const ribPts: THREE.Vector3[] = [];
    for (let j = 0; j <= 14; j++) {
      const ang = (j / 14) * Math.PI;
      ribPts.push(new THREE.Vector3(
        p.x + n.x * Math.cos(ang) * (RX - 0.08),
        p.y + Math.sin(ang) * (RY - 0.08) - 0.3,
        p.z + n.z * Math.cos(ang) * (RX - 0.08)
      ));
    }
    root.add(new THREE.Mesh(trackGeo(makeTubeAlongPoints(ribPts, 0.26, 6)), steelRibMat));

    if (i % 6 === 0) {
      const yaw = Math.atan2(tg.x, tg.z);
      for (const side of [-1, 1]) {
        const lamp = new THREE.Mesh(lampGeo, warmLampMat);
        lamp.position.set(
          p.x + n.x * side * (RX * 0.72),
          p.y + RY * 0.66,
          p.z + n.z * side * (RX * 0.72)
        );
        lamp.rotation.y = yaw;
        root.add(lamp);
      }
    }
  }
  // Longitudinal steel shoulder beams & slim curb guide light strips
  for (const side of [-1, 1]) {
    const beamPts: THREE.Vector3[] = [];
    const guidePts: THREE.Vector3[] = [];
    for (let i = span.iStart; i <= span.iEnd; i++) {
      const p = track.pts[i % N];
      const n = track.normals[i % N];
      const shAng = side > 0 ? Math.PI * 0.22 : Math.PI * 0.78;
      beamPts.push(new THREE.Vector3(
        p.x + n.x * Math.cos(shAng) * RX,
        p.y + Math.sin(shAng) * RY - 0.3,
        p.z + n.z * Math.cos(shAng) * RX
      ));
      guidePts.push(new THREE.Vector3(
        p.x + n.x * side * (HALF + 0.16),
        p.y + 0.84,
        p.z + n.z * side * (HALF + 0.16)
      ));
    }
    root.add(new THREE.Mesh(trackGeo(makeTubeAlongPoints(beamPts, 0.24, 6)), steelRibMat));
    root.add(new THREE.Mesh(trackGeo(makeTubeAlongPoints(guidePts, 0.09, 5)), guideStripMat));
  }
  const crownPts: THREE.Vector3[] = [];
  for (let i = span.iStart; i <= span.iEnd; i++) {
    const p = track.pts[i % N];
    crownPts.push(new THREE.Vector3(p.x, p.y + RY - 0.18, p.z));
  }
  root.add(new THREE.Mesh(trackGeo(makeTubeAlongPoints(crownPts, 0.28, 6)), steelRibMat));

  // 5. Natural Sandstone & Grassy Riverbank Bluffs Covering ONLY the Entry & Exit Bank Barrels
  //    (So the tunnel visibly burrows INTO natural shore cliffs and passes cleanly beneath the open river bay!)
  const bankHillMat = trackMat(new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: rockPack?.normal || null,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.91,
    side: THREE.DoubleSide,
  }));
  const cSand = new THREE.Color(0xd9c9a3);
  const cCliff = new THREE.Color(0xbd7a4e);
  const cMoss = new THREE.Color(0x4a7d3d);
  const tcHill = new THREE.Color();
  const hillProfile: [number, number][] = [
    [HALF + 20, -6.5],
    [HALF + 14, 3.0],
    [HALF + 7, 9.2],
    [0, 10.6],
    [-(HALF + 7), 9.2],
    [-(HALF + 14), 3.0],
    [-(HALF + 20), -6.5],
  ];
  for (const [a, b] of [[span.iStart + 1, subStart], [subEnd, span.iEnd - 1]] as [number, number][]) {
    const hill = new THREE.Mesh(
      trackGeo(makeExtrudedProfileGeo(track, a, b, hillProfile, {
        uvScaleAlong: 0.22,
        noiseAmp: 0.9,
        colorFn: (_uA, uP, yL) => {
          const crown = Math.sin(uP * Math.PI);
          if (yL < waterY + 0.6) tcHill.copy(cSand);
          else tcHill.copy(cCliff).lerp(cMoss, Math.max(0, (crown - 0.45) / 0.55) * 0.82);
          return [tcHill.r, tcHill.g, tcHill.b];
        },
      })),
      bankHillMat
    );
    hill.name = "UnderwaterTunnelRiverbankBluff";
    root.add(hill);
  }

  // 6. Open-Air Descending & Ascending Highway Approach Cut Retaining Walls!
  //    Visually frames the road dipping DOWN into the underwater tunnel and climbing OUT!
  const approachRanges: [number, number, boolean][] = [
    [span.iStart - 8, span.iStart, true],   // descending into entry portal
    [span.iEnd, span.iEnd + 7, false],      // ascending out of exit portal
  ];
  for (const [a, b, isEntry] of approachRanges) {
    for (const side of [-1, 1]) {
      const verts: number[] = [];
      const uvs: number[] = [];
      const idxArr: number[] = [];
      const steps = b - a;
      const P = 4;
      for (let s = 0; s <= steps; s++) {
        const u = s / Math.max(1, steps);
        const wallH = isEntry ? (0.8 + u * 4.4) : (5.2 - u * 4.4);
        const k = ((a + s) % N + N) % N;
        const p = track.pts[k];
        const n = track.normals[k];
        const prof: [number, number][] = [
          [side * (HALF + 0.15), -0.4],
          [side * (HALF + 0.25), wallH],
          [side * (HALF + 1.85), wallH + 0.15],
          [side * (HALF + 3.20), -1.2],
        ];
        for (let j = 0; j < P; j++) {
          verts.push(p.x + n.x * prof[j][0], p.y + prof[j][1], p.z + n.z * prof[j][0]);
          uvs.push(s * 0.35, j / (P - 1));
        }
        if (s < steps) {
          for (let j = 0; j < P - 1; j++) {
            const v0 = s * P + j;
            const v1 = s * P + j + 1;
            const v2 = (s + 1) * P + j;
            const v3 = (s + 1) * P + j + 1;
            if (side > 0) idxArr.push(v0, v1, v2, v1, v3, v2);
            else idxArr.push(v0, v2, v1, v1, v2, v3);
          }
        }
      }
      const g = trackGeo(new THREE.BufferGeometry());
      g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idxArr);
      g.computeVertexNormals();
      const wall = new THREE.Mesh(g, concreteWallMat);
      wall.receiveShadow = true;
      root.add(wall);
    }
  }

  // 7. Clean Concrete/Steel Underwater Tunnel Portals at Entry & Exit (recessed naturally into riverbank!)
  for (const [ip, flip] of [[span.iStart, 0], [span.iEnd, Math.PI]] as [number, number][]) {
    const portal = assets.cloneModel("prop_aqua_portal");
    if (!portal) continue;
    enhancePropPBR(portal);
    const p = track.pts[ip % N];
    const tg = track.tangents[ip % N];
    portal.position.set(p.x, p.y - 0.15, p.z);
    portal.rotation.y = Math.atan2(tg.x, tg.z) + flip;
    portal.scale.set(1.02, 0.86, 1.0);
    root.add(portal);
  }
}

function makeRiverbedCobbleTexture(baseImg?: HTMLImageElement): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d")!;

  // Clean sunlit warm golden-tan river sand & natural submerged pebbles so crystal-clear blue water shines brightly over them!
  if (baseImg && baseImg.width > 0) {
    g.drawImage(baseImg, 0, 0, 512, 512);
    g.fillStyle = "rgba(155, 138, 102, 0.46)";
    g.fillRect(0, 0, 512, 512);
  } else {
    g.fillStyle = "#b59f76";
    g.fillRect(0, 0, 512, 512);
  }

  let s = 918273;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const tones = ["#b8a684", "#968a73", "#c9b692", "#7d796c", "#d6c5a3", "#8b8372"];
  for (let i = 0; i < 400; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rx = 5 + rand() * 14;
    const ry = 4 + rand() * 11;
    const rot = rand() * Math.PI;
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        if (x + ox < -24 || x + ox > 536 || y + oy < -24 || y + oy > 536) continue;
        g.save();
        g.translate(x + ox, y + oy);
        g.rotate(rot);
        g.fillStyle = "rgba(42, 48, 52, 0.28)";
        g.beginPath();
        g.ellipse(1.5, 2, rx * 1.04, ry * 1.04, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = tones[Math.floor(rand() * tones.length)];
        g.beginPath();
        g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "rgba(230, 245, 255, 0.18)";
        g.beginPath();
        g.ellipse(-rx * 0.25, -ry * 0.25, rx * 0.45, ry * 0.36, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeFeatheredAlphaMap(edgeU = 0.16, edgeV = 0.15): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  const img = g.createImageData(256, 256);
  const d = img.data;
  const smooth = (t: number) => {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
  };
  for (let y = 0; y < 256; y++) {
    const v = y / 255;
    const fv = smooth(v / edgeV) * smooth((1 - v) / edgeV);
    for (let x = 0; x < 256; x++) {
      const u = x / 255;
      const fu = smooth(u / edgeU) * smooth((1 - u) / edgeU);
      const val = Math.round(fu * fv * 255);
      const i = (y * 256 + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = val;
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function buildShallowWaterCrossing(ctx: SetPieceBuildContext, span: TrackSpanRange, runtime: SetPieceRuntime) {
  const { root, track, assets, rng, trackGeo, trackMat, trackTex } = ctx;
  const HALF = track.half;
  const N = track.N;
  const waterY = span.waterY ?? 0.74;

  // 1. Seamless Natural Riverbed Cobblestone & Sunlit River-Sand Overlay extending smoothly UP entry/exit ramps!
  const iCobStart = Math.max(0, span.iStart - 6);
  const iCobEnd = Math.min(N - 1, span.iEnd + 6);
  const cobCount = iCobEnd - iCobStart;
  const cobHalfW = HALF + 14.5;
  const cobVerts: number[] = [];
  const cobUvs: number[] = [];
  const cobUvs2: number[] = [];
  const cobIdx: number[] = [];
  const C_SEGS = 10;
  for (let s = 0; s <= cobCount; s++) {
    const k = (iCobStart + s) % N;
    const p = track.pts[k];
    const n = track.normals[k];
    const vNorm = s / Math.max(1, cobCount);
    for (let j = 0; j <= C_SEGS; j++) {
      const uNorm = j / C_SEGS;
      const lat = cobHalfW * (1 - 2 * uNorm);
      const wx = p.x + n.x * lat;
      const wz = p.z + n.z * lat;
      const out = Math.max(0, (Math.abs(lat) - (HALF - 0.5)) / 14.5);
      const gY = track.groundHeightAt(wx, wz);
      const vy = p.y * (1 - out) + gY * out + 0.038;
      cobVerts.push(wx, vy, wz);
      cobUvs.push(uNorm, vNorm);
      cobUvs2.push(uNorm * 5.0, s * 0.45);
    }
    if (s < cobCount) {
      for (let j = 0; j < C_SEGS; j++) {
        const a = s * (C_SEGS + 1) + j;
        const b = a + 1;
        const c = a + (C_SEGS + 1);
        const d = c + 1;
        cobIdx.push(a, c, b, b, c, d);
      }
    }
  }
  const cobGeo = trackGeo(new THREE.BufferGeometry());
  cobGeo.setAttribute("position", new THREE.Float32BufferAttribute(cobVerts, 3));
  // Channel 0 (uv): tiled riverbed cobbles & normal map; Channel 1 (uv1): [0..1] feathered shoreline/ramp alphaMap!
  cobGeo.setAttribute("uv", new THREE.Float32BufferAttribute(cobUvs2, 2));
  cobGeo.setAttribute("uv1", new THREE.Float32BufferAttribute(cobUvs, 2));
  cobGeo.setIndex(cobIdx);
  cobGeo.computeVertexNormals();

  const groundPack = assets.pbr.get("ground");
  const rockPack = assets.pbr.get("rock");
  const cobTex = trackTex(makeRiverbedCobbleTexture(groundPack?.color?.image as HTMLImageElement | undefined));
  const cobAlpha = trackTex(makeFeatheredAlphaMap(0.18, 0.18));
  cobAlpha.channel = 1;
  const cobMat = trackMat(new THREE.MeshStandardMaterial({
    map: cobTex,
    alphaMap: cobAlpha,
    normalMap: rockPack?.normal || groundPack?.normal || null,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.22,
    metalness: 0.08,
    transparent: true,
    depthWrite: false, // NEVER fight or erase the unified water plane drawn at renderOrder 10!
    polygonOffset: true,
    polygonOffsetFactor: -1,
  }));
  const cobMesh = new THREE.Mesh(cobGeo, cobMat);
  cobMesh.name = "RiverbedCobbleFord";
  cobMesh.renderOrder = 1;
  cobMesh.receiveShadow = true;
  root.add(cobMesh);
  runtime.dynamicRoots.push(cobMesh);

  // 1B. Wet Glistening Tire-Splashed Asphalt Aprons before entry & after exit of the water crossing!
  const wetApronAlpha = trackTex(makeFeatheredAlphaMap(0.08, 0.38));
  const wetApronMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x162228,
    alphaMap: wetApronAlpha,
    roughness: 0.10,
    metalness: 0.18,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  }));
  for (const [aS, aE] of [
    [Math.max(0, span.iStart - 8), Math.max(0, span.iStart - 1)],
    [Math.min(N - 1, span.iEnd + 1), Math.min(N - 1, span.iEnd + 8)],
  ] as [number, number][]) {
    if (aE <= aS) continue;
    const ag = trackGeo(makeExtrudedProfileGeo(track, aS, aE, [[HALF - 0.2, 0.042], [-(HALF - 0.2), 0.042]], {
      uvScaleAlong: 1 / Math.max(1, aE - aS),
    }));
    const am = new THREE.Mesh(ag, wetApronMat);
    am.renderOrder = 1;
    root.add(am);
    runtime.dynamicRoots.push(am);
  }

  // 2. Dancing Sunlit Sky-Blue Caustics projected onto the river stones beneath the crystal-clear blue river!
  const causticUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(0x9ee8ff) },
    uIntensity: { value: 0.42 },
  };
  runtime.shaderUniforms.push(causticUniforms);
  const causticMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: CAUSTICS_VERT,
    fragmentShader: CAUSTICS_FRAG,
    uniforms: causticUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  }));
  const causticMesh = new THREE.Mesh(
    trackGeo(makeSpanStripGeo(track, span.iStart + 1, span.iEnd - 1, HALF + 6.0, 0.056, 0.30)),
    causticMat
  );
  causticMesh.renderOrder = 2;
  root.add(causticMesh);
  runtime.dynamicRoots.push(causticMesh);

  // 2B. Lively Drifting & Popping Surface Bubbles across the Shallow Cobblestone Road Ford!
  //     Makes it immediately unmistakable that clear flowing mountain water is rushing right across the road!
  {
    const BUB_COUNT = 340;
    const bPos = new Float32Array(BUB_COUNT * 3);
    const bMeta = new Float32Array(BUB_COUNT * 3); // (phase, speed, baseSize)
    for (let i = 0; i < BUB_COUNT; i++) {
      const fi = span.iStart + 1 + rng() * Math.max(1, span.iEnd - span.iStart - 2);
      const k = Math.floor(fi) % N;
      const kNext = (k + 1) % N;
      const frac = fi - Math.floor(fi);
      const p0 = track.pts[k], p1 = track.pts[kNext];
      const n0 = track.normals[k], n1 = track.normals[kNext];
      const px = p0.x + (p1.x - p0.x) * frac;
      const pz = p0.z + (p1.z - p0.z) * frac;
      const nx = n0.x + (n1.x - n0.x) * frac;
      const nz = n0.z + (n1.z - n0.z) * frac;
      const lat = (rng() * 2 - 1) * (HALF + 4.5);
      bPos[i * 3] = px + nx * lat;
      bPos[i * 3 + 1] = waterY + 0.045;
      bPos[i * 3 + 2] = pz + nz * lat;
      bMeta[i * 3] = rng();                     // phase
      bMeta[i * 3 + 1] = 0.28 + rng() * 0.34;   // cycle speed
      bMeta[i * 3 + 2] = 0.24 + rng() * 0.38;   // world bubble size
    }
    const bGeo = trackGeo(new THREE.BufferGeometry());
    bGeo.setAttribute("position", new THREE.BufferAttribute(bPos, 3));
    bGeo.setAttribute("aMeta", new THREE.BufferAttribute(bMeta, 3));

    const bUniforms = {
      uTime: { value: 0 },
      uFlowDir: { value: new THREE.Vector2(-0.72, -0.69).normalize() },
    };
    runtime.shaderUniforms.push(bUniforms);

    const bMat = trackMat(new THREE.ShaderMaterial({
      uniforms: bUniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aMeta;
        uniform float uTime;
        uniform vec2 uFlowDir;
        varying float vLife;
        varying float vSeed;
        void main() {
          float life = fract(uTime * aMeta.y + aMeta.x);
          vLife = life;
          vSeed = aMeta.x;
          vec3 p = position;
          // Drift gently downstream across the cobblestone road + tiny wave bob
          float drift = (life - 0.5) * 4.4;
          p.x += uFlowDir.x * drift + sin(uTime * 2.2 + aMeta.x * 18.0) * 0.14;
          p.z += uFlowDir.y * drift + cos(uTime * 1.9 + aMeta.x * 13.0) * 0.14;
          p.y += sin(uTime * 3.4 + p.x * 0.25 + p.z * 0.25) * 0.018;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float grow = mix(0.55, 1.35, life);
          float sz = aMeta.z * grow * (320.0 / max(1.0, -mv.z));
          gl_PointSize = clamp(sz, 2.0, 22.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vLife;
        varying float vSeed;
        void main() {
          vec2 uv = gl_PointCoord * 2.0 - 1.0;
          float r = length(uv);
          if (r > 1.0) discard;
          // Glossy hollow water bubble: clear middle, crisp bright rim, tiny specular glint dot, popping softly at end!
          float fade = smoothstep(0.0, 0.18, vLife) * smoothstep(1.0, 0.68, vLife);
          float ring = smoothstep(0.98, 0.72, r) * smoothstep(0.36, 0.68, r);
          float glint = smoothstep(0.28, 0.04, length(uv - vec2(-0.28, -0.30)));
          float softFill = smoothstep(0.75, 0.0, r) * 0.16;
          vec3 col = mix(vec3(0.84, 0.96, 0.98), vec3(1.0, 1.0, 1.0), clamp(ring * 0.75 + glint, 0.0, 1.0));
          float alpha = clamp((ring * 0.62 + glint * 0.72 + softFill) * fade, 0.0, 0.78);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    }));
    const surfaceBubbles = new THREE.Points(bGeo, bMat);
    surfaceBubbles.name = "ShallowFordSurfaceBubbles";
    surfaceBubbles.renderOrder = 11;
    root.add(surfaceBubbles);
    runtime.dynamicRoots.push(surfaceBubbles);
  }

  // 3. Natural CTR River Crossing Cues: Wooden River Guide Pilings, Flat Stepping Stones, Mossy River Boulders & Reeds!
  const plankPack = assets.pbr.get("planks");
  const postMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x6b4728,
    map: plankPack?.color || null,
    normalMap: plankPack?.normal || null,
    roughness: 0.86,
  }));
  const bandMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.45 }));
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.30, 2.8, 7));
  const bandGeo = trackGeo(new THREE.CylinderGeometry(0.27, 0.27, 0.32, 7));
  const stoneMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x7c786e,
    map: rockPack?.color || null,
    normalMap: rockPack?.normal || null,
    roughness: 0.35,
  }));
  const stepGeo = trackGeo(new THREE.CylinderGeometry(1.45, 1.65, 0.14, 9));
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(1.2, 1));
  const reedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.72, side: THREE.DoubleSide }));
  const reedGeo = trackGeo(new THREE.PlaneGeometry(0.32, 2.2, 1, 5));
  const rPosAttr = reedGeo.attributes.position;
  for (let vi = 0; vi < rPosAttr.count; vi++) {
    const vy = rPosAttr.getY(vi);
    const u = (vy + 1.1) / 2.2; // 0 base .. 1 pointed tip
    rPosAttr.setX(vi, rPosAttr.getX(vi) * (1 - u * 0.88) + u * u * 0.28);
    rPosAttr.setZ(vi, Math.sin(u * 2.2) * 0.14);
  }
  reedGeo.computeVertexNormals();

  for (let i = span.iStart + 2; i <= span.iEnd - 2; i += 3) {
    const p = track.pts[i % N];
    const n = track.normals[i % N];
    // Subtle flat wet center flagstones guiding the racing line naturally through the river
    if (i % 6 === 0) {
      const st = new THREE.Mesh(stepGeo, stoneMat);
      st.position.set(p.x + (rng() - 0.5) * 1.4, p.y + 0.01, p.z + (rng() - 0.5) * 1.4);
      st.scale.set(1.15, 1, 0.85);
      st.rotation.y = rng() * Math.PI;
      root.add(st);
    }
    for (const side of [-1, 1]) {
      // Rustic wooden guide piling marking the safe river ford corridor
      const px = p.x + n.x * side * (HALF + 1.05);
      const pz = p.z + n.z * side * (HALF + 1.05);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, p.y + 0.95, pz);
      post.castShadow = true;
      root.add(post);
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.set(px, p.y + 1.85, pz);
      root.add(band);

      // Smooth mossy river rocks & reeds along outer shallows
      if (rng() < 0.72) {
        const latR = side * (HALF + 3.4 + rng() * 9.5);
        const rx = p.x + n.x * latR;
        const rz = p.z + n.z * latR;
        const rScale = 0.75 + rng() * 1.15;
        const rk = new THREE.Mesh(boulderGeo, stoneMat);
        rk.position.set(rx, waterY - 0.15, rz);
        rk.scale.set(rScale * 1.3, rScale * 0.52, rScale * 1.1);
        rk.rotation.y = rng() * Math.PI * 2;
        root.add(rk);

        for (let b = 0; b < 3; b++) {
          const rd = new THREE.Mesh(reedGeo, reedMat);
          rd.position.set(rx + (rng() - 0.5) * 1.3, waterY + 0.65, rz + (rng() - 0.5) * 1.3);
          rd.rotation.y = b * 1.1 + rng() * 0.4;
          rd.rotation.z = (rng() - 0.5) * 0.18;
          root.add(rd);
        }
      }
    }
  }
  // Note: the actual liquid water surface over this crossing is rendered seamlessly by the SINGLE Unified Canyon River Plane below!
}

function addWaterfall(
  ctx: SetPieceBuildContext,
  runtime: SetPieceRuntime,
  x: number,
  z: number,
  baseY: number,
  height: number,
  width: number,
  rotY: number
) {
  const { root, trackGeo, trackMat } = ctx;
  const wfUniforms = { uTime: { value: 0 } };
  runtime.shaderUniforms.push(wfUniforms);
  const wfMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: WATERFALL_VERT,
    fragmentShader: WATERFALL_FRAG,
    uniforms: wfUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));

  // Naturally curving plunging waterfall sheet with organic top lip & billowing lower cascade
  const geo = trackGeo(new THREE.PlaneGeometry(width, height, 14, 18));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const u = (vy + height * 0.5) / height; // 0 bottom .. 1 top
    const arch = Math.cos((vx / (width * 0.5)) * 1.1) * 1.1;
    pos.setZ(i, Math.pow(1 - u, 1.55) * 4.4 + arch);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, wfMat);
  mesh.position.set(x, baseY + height * 0.5, z);
  mesh.rotation.y = rotY;
  mesh.renderOrder = 11;
  root.add(mesh);
  runtime.dynamicRoots.push(mesh);

  // Animated churning turbulent whitewater plunge pool
  const poolUniforms = { uTime: { value: 0 } };
  runtime.shaderUniforms.push(poolUniforms);
  const poolMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: WATERFALL_VERT,
    fragmentShader: PLUNGE_POOL_FRAG,
    uniforms: poolUniforms,
    transparent: true,
    depthWrite: false,
  }));
  const pool = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(width * 2.1, width * 2.1)), poolMat);
  pool.rotation.x = -Math.PI / 2;
  const splashX = x + Math.sin(rotY) * 4.4;
  const splashZ = z + Math.cos(rotY) * 4.4;
  pool.position.set(splashX, baseY + 0.12, splashZ);
  pool.renderOrder = 11;
  root.add(pool);
  runtime.dynamicRoots.push(pool);

  // Soft billowing rising waterfall mist puffs around the splash basin!
  const mistCanvas = document.createElement("canvas");
  mistCanvas.width = 64;
  mistCanvas.height = 64;
  const mctx = mistCanvas.getContext("2d")!;
  const mg = mctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  mg.addColorStop(0, "rgba(240,252,255,0.48)");
  mg.addColorStop(0.55, "rgba(220,248,255,0.22)");
  mg.addColorStop(1, "rgba(220,248,255,0)");
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 64, 64);
  const mistTex = ctx.trackTex(new THREE.CanvasTexture(mistCanvas));
  const mistMat = trackMat(new THREE.SpriteMaterial({
    map: mistTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  }));
  for (let k = 0; k < 5; k++) {
    const sp = new THREE.Sprite(mistMat);
    const spread = (k - 2) * (width * 0.26);
    const perpX = Math.cos(rotY) * spread;
    const perpZ = -Math.sin(rotY) * spread;
    const sc = width * (0.58 + (k % 2) * 0.24);
    sp.scale.set(sc, sc * 0.75, 1);
    const by = baseY + 1.8 + (k % 3) * 1.1;
    sp.position.set(splashX + perpX, by, splashZ + perpZ);
    sp.renderOrder = 12;
    root.add(sp);
    runtime.dynamicRoots.push(sp);
    runtime.mistSprites.push({ obj: sp, baseY: by, phase: k * 1.35 + x * 0.1 });
  }
}

export function buildCanyonSetPiecesAndScenery(ctx: SetPieceBuildContext): SetPieceRuntime {
  const runtime: SetPieceRuntime = {
    dynamicRoots: [],
    waterWheels: [],
    shaderUniforms: [],
    waterKartUniforms: [],
    bubbleClouds: [],
    mistSprites: [],
  };
  const { root, track, assets, rng, trackGeo, trackMat, enhancePropPBR } = ctx;
  const HALF = track.half;
  const N = track.N;

  // 1. Build all configured Bridges
  for (const span of track.bridgeSpans) {
    if (span.style === "suspension") buildSuspensionBridge(ctx, span, runtime);
    else buildStoneViaductBridge(ctx, span, runtime);
  }

  // 2. Build all configured Tunnels
  for (const span of track.tunnelSpans) {
    if (span.style === "aqua") buildUnderwaterTunnel(ctx, span, runtime);
    else buildCavernTunnel(ctx, span, runtime);
  }

  // 3. Build all configured Shallow Water Crossings
  for (const span of track.waterSpans) {
    buildShallowWaterCrossing(ctx, span, runtime);
  }

  // 4. Ngarai Tirta ONE SINGLE UNIFIED CONTINUOUS CANYON RIVER PLANE + Waterfalls, Watermill, Trees & Mesas!
  if (track.def.id === "ngarai") {
    // ONE single seamless valley-wide CLEAR LIGHT RIVER water surface!
    // Crystal-clear & lighter palette: glass-clear pale shallows -> light fresh aqua-sage mid -> soft light river teal!
    const waterY = track.waterSpans[0]?.waterY ?? 0.74;
    const unifiedWaterMat = createRiverWaterMaterial(ctx, runtime, {
      waveAmp: 0.038,
      deepHex: 0x5aa3b0,
      midHex: 0x94d2d6,
      shallowHex: 0xdaf2f2,
      flowDir: [-0.72, -0.69],
      flowSpeed: 1.38,
      baseOpacity: 0.18,
      sunGlint: 1.65,
      foamAmt: 0.78,
    });

    const W_SIZE = 860;
    const W_SEGS = 112;
    const uGeo = trackGeo(new THREE.PlaneGeometry(W_SIZE, W_SIZE, W_SEGS, W_SEGS));
    uGeo.rotateX(-Math.PI / 2);
    const uPos = uGeo.attributes.position;
    const uDepths = new Float32Array(uPos.count);
    for (let i = 0; i < uPos.count; i++) {
      const wx = uPos.getX(i);
      const wz = uPos.getZ(i);
      const [td, roadY, bestIdx] = track.trackDistIdxY(wx, wz);
      const tSpan = track.inTunnel(bestIdx);
      const isUnderwaterSubmerged = !!(tSpan && tSpan.style === "aqua" && roadY + 8.4 < waterY - 0.35);
      const isDryTunnelBank = !!(tSpan && tSpan.style === "aqua" && !isUnderwaterSubmerged);
      let bedY: number;
      if (isDryTunnelBank && td <= HALF + 8.5) {
        // Keep river cleanly OUTSIDE the dry riverbank tunnel portals & descending/ascending approach cuts!
        bedY = waterY + 2.0;
      } else if (isUnderwaterSubmerged && td <= HALF + 2.5) {
        // River flows seamlessly RIGHT OVER the submerged underwater tunnel roof!
        bedY = Math.min(waterY - 1.5, roadY + 8.4);
      } else if (td <= HALF + 1.0 && roadY <= waterY + 0.35) {
        bedY = roadY;
      } else {
        bedY = track.groundHeightAt(wx, wz);
      }
      const rad = Math.hypot(wx, wz);
      const outerFade = Math.max(0, Math.min(1, (W_SIZE * 0.48 - rad) / 48));
      uDepths[i] = Math.min(waterY - bedY, outerFade * 5.0 - 0.4);
    }
    uGeo.setAttribute("aDepth", new THREE.BufferAttribute(uDepths, 1));

    const unifiedRiver = new THREE.Mesh(uGeo, unifiedWaterMat);
    unifiedRiver.name = "UnifiedCanyonRiver";
    unifiedRiver.position.set(0, waterY, 0);
    unifiedRiver.renderOrder = 10;
    root.add(unifiedRiver);
    runtime.dynamicRoots.push(unifiedRiver);

    // 3 Dramatic Animated Cascading Waterfalls pouring out of mossy sandstone canyon cliffs!
    const rockPackWf = assets.pbr.get("rock");
    const wfCliffMat = trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: rockPackWf?.normal || null,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.90,
    }));
    const wfRed = new THREE.Color(0xa65e3b);
    const wfOch = new THREE.Color(0xc98b58);
    const wfTop = new THREE.Color(0x467339);
    const wfTmp = new THREE.Color();

    const wfSpots: [number, number, number, number, number, number][] = [
      [0.61, 1, HALF + 24, 0.78, 22, 14],
      [0.15, -1, HALF + 38, 0.76, 28, 16],
      [0.92, -1, HALF + 34, 0.76, 26, 15],
    ];
    for (const [tPos, side, dist, baseY, h, w] of wfSpots) {
      const idx = Math.floor(tPos * N) % N;
      const p = track.pts[idx];
      const n = track.normals[idx];
      const wx = p.x + n.x * side * dist;
      const wz = p.z + n.z * side * dist;
      const faceTrack = Math.atan2(p.x - wx, p.z - wz);

      const cliffRad = w * 0.95;
      const cg = trackGeo(new THREE.CylinderGeometry(cliffRad * 0.72, cliffRad, h + 4, 14, 5));
      const cpos = cg.attributes.position;
      const ccols: number[] = [];
      for (let i = 0; i < cpos.count; i++) {
        const vx = cpos.getX(i), vy = cpos.getY(i), vz = cpos.getZ(i);
        const u = (vy + (h + 4) * 0.5) / (h + 4);
        const ang = Math.atan2(vz, vx);
        const jag = 1 + Math.sin(ang * 4 + tPos * 12) * 0.12 + Math.sin(u * 14) * 0.05;
        cpos.setX(i, vx * jag);
        cpos.setZ(i, vz * jag);
        if (u > 0.90) wfTmp.copy(wfTop);
        else wfTmp.copy(wfRed).lerp(wfOch, 0.5 + 0.5 * Math.sin(u * 18));
        ccols.push(wfTmp.r, wfTmp.g, wfTmp.b);
      }
      cg.setAttribute("color", new THREE.Float32BufferAttribute(ccols, 3));
      cg.computeVertexNormals();
      const cliff = new THREE.Mesh(cg, wfCliffMat);
      cliff.position.set(
        wx - Math.sin(faceTrack) * (cliffRad * 0.82),
        baseY + (h + 4) * 0.5 - 1.5,
        wz - Math.cos(faceTrack) * (cliffRad * 0.82)
      );
      root.add(cliff);

      // Natural sandstone-matched river boulders ONLY at the base splash pool (no dark floating rocks on top lip!)
      const rockMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xb27952,
        map: rockPackWf?.color || null,
        normalMap: rockPackWf?.normal || null,
        roughness: 0.90,
      }));
      const flankGeo = trackGeo(new THREE.DodecahedronGeometry(3.0, 1));
      for (const fSide of [-1, 1]) {
        const perpX = Math.cos(faceTrack) * fSide * (w * 0.54);
        const perpZ = -Math.sin(faceTrack) * fSide * (w * 0.54);
        const botRk = new THREE.Mesh(flankGeo, rockMat);
        botRk.position.set(wx + perpX + Math.sin(faceTrack) * 3.0, baseY + 0.75, wz + perpZ + Math.cos(faceTrack) * 3.0);
        botRk.scale.set(1.35, 0.72, 1.15);
        root.add(botRk);
      }

      addWaterfall(ctx, runtime, wx + Math.sin(faceTrack) * 1.2, wz + Math.cos(faceTrack) * 1.2, baseY, h, w, faceTrack);
    }

    // Blender Scenic Riverside Wooden Watermill (`prop_waterwheel_mill.glb`!)
    const millIdx = Math.floor(0.635 * N) % N;
    const mp = track.pts[millIdx];
    const mn = track.normals[millIdx];
    const mx = mp.x - mn.x * (HALF + 16);
    const mz = mp.z - mn.z * (HALF + 16);
    const mill = assets.cloneModel("prop_waterwheel_mill");
    if (mill) {
      enhancePropPBR(mill);
      mill.traverse((o) => {
        if (o.name.startsWith("WaterWheelSpin")) {
          runtime.waterWheels.push(o);
          runtime.dynamicRoots.push(o);
        }
      });
      mill.position.set(mx, 0.35, mz);
      mill.rotation.y = Math.atan2(mp.x - mx, mp.z - mz) - Math.PI * 0.5;
      mill.scale.setScalar(1.35);
      root.add(mill);
    }

    // Lush Tropical Palms & Broadleaf Canyon Trees framing banks & cliffs
    const barkPack = assets.pbr.get("bark");
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.82, 10.5, 8));
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x5c4028,
      map: barkPack?.color || null,
      normalMap: barkPack?.normal || null,
      roughness: 0.92,
    }));
    const canopyGeo = trackGeo(new THREE.IcosahedronGeometry(3.8, 1));
    const canopyMat1 = trackMat(new THREE.MeshStandardMaterial({ color: 0x267035, roughness: 0.78 }));
    const canopyMat2 = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b8e3e, roughness: 0.74 }));

    const placed: [number, number][] = [];
    let guard = 0;
    while (placed.length < 62 && guard++ < 1100) {
      const ti = Math.floor(rng() * N);
      if (track.inBridge(ti) || track.inTunnel(ti)) continue;
      const side = rng() < 0.5 ? -1 : 1;
      const dist = HALF + 10 + rng() * 68;
      const x = track.pts[ti].x + track.normals[ti].x * side * dist + (rng() - 0.5) * 14;
      const z = track.pts[ti].z + track.normals[ti].z * side * dist + (rng() - 0.5) * 14;
      if (track.trackDistY(x, z)[0] < HALF + 9.0) continue;
      if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 12.5)) continue;
      const gy = track.groundHeightAt(x, z);
      if (gy < 1.35) continue;

      if (rng() < 0.45) {
        const palm = assets.cloneModel("prop_palm_tree");
        if (palm) {
          enhancePropPBR(palm);
          palm.position.set(x, gy - 0.25, z);
          palm.scale.setScalar(0.95 + rng() * 0.52);
          palm.rotation.y = rng() * Math.PI * 2;
          root.add(palm);
          placed.push([x, z]);
        }
      } else {
        const tree = new THREE.Group();
        const sc = 0.95 + rng() * 0.75;
        tree.position.set(x, gy - 0.3, z);
        tree.scale.setScalar(sc);
        tree.rotation.y = rng() * Math.PI * 2;
        const tr = new THREE.Mesh(trunkGeo, trunkMat);
        tr.position.y = 5.2;
        tree.add(tr);
        for (const [cx, cy, cz, cr, cm] of [
          [0, 10.6, 0, 1.15, canopyMat1],
          [-2.1, 9.4, 1.2, 0.82, canopyMat2],
          [2.2, 9.2, -1.1, 0.84, canopyMat2],
        ] as [number, number, number, number, THREE.Material][]) {
          const lf = new THREE.Mesh(canopyGeo, cm);
          lf.position.set(cx, cy, cz);
          lf.scale.set(cr * 1.22, cr * 0.72, cr * 1.12);
          tree.add(lf);
        }
        root.add(tree);
        placed.push([x, z]);
      }
    }

    // Grand Stratified Canyon Mesa Pillars & Distant Horizon Cliffs
    const rockPack = assets.pbr.get("rock");
    const mesaMat = trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: rockPack?.normal || null,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.92,
    }));
    const cRed = new THREE.Color(0xa65e3b);
    const cOchre = new THREE.Color(0xc98b58);
    const cTop = new THREE.Color(0x467339);
    const tc = new THREE.Color();
    for (const [mxPos, mzPos, rad, mh, sd] of [
      [420, -290, 95, 108, 1.1], [460, 180, 110, 122, 2.3], [160, 440, 105, 114, 3.5],
      [-260, 420, 115, 128, 4.7], [-460, 140, 100, 118, 5.9], [-440, -250, 110, 124, 7.1],
      [-80, -450, 98, 110, 8.3], [240, -440, 102, 116, 9.4],
    ]) {
      const mg = trackGeo(new THREE.CylinderGeometry(rad * 0.62, rad, mh, 18, 6));
      const pos = mg.attributes.position;
      const mc: number[] = [];
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const u = (vy + mh * 0.5) / mh;
        const ang = Math.atan2(vz, vx);
        const strata = Math.sin(u * 18.0 + sd) * 0.06 + Math.sin(ang * 4 + sd) * 0.14 + Math.cos(ang * 7 - sd) * 0.08;
        const flare = 1 + strata;
        pos.setX(i, vx * flare);
        pos.setZ(i, vz * flare);
        if (u > 0.92) tc.copy(cTop);
        else tc.copy(cRed).lerp(cOchre, 0.5 + 0.5 * Math.sin(u * 22.0 + sd));
        mc.push(tc.r, tc.g, tc.b);
      }
      mg.setAttribute("color", new THREE.Float32BufferAttribute(mc, 3));
      mg.computeVertexNormals();
      const m = new THREE.Mesh(mg, mesaMat);
      m.position.set(mxPos, mh * 0.42 - 4, mzPos);
      root.add(m);
    }
  }

  return runtime;
}
