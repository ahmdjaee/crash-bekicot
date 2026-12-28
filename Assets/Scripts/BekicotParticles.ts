// GPU-Instanced Zero-Alloc Semi-Realistic Particle, Volumetric Smoke, Spark, Shockwave & Skidmark Pool
// Procedural domain-warped fBm volumetric smoke (zero round balls!), velocity-aligned tapered spark filaments,
// soft atmospheric pressure-wave rings, turbulent fireballs, and continuous surface-conforming tire skidmarks!
import * as THREE from "three";

interface SkidSegSlot {
  life: number;
  maxLife: number;
  aStart: number;
  aEnd: number;
  active: boolean;
}

interface SkidAnchor {
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  halfW: number;
  vCoord: number;
  alpha: number;
  r: number;
  g: number;
  b: number;
  segCount: number;
}

interface RingSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
  endScale: number;
  maxOpacity: number;
  active: boolean;
}

interface PlankSlot {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rx: number; ry: number; rz: number;
  ax: number; ay: number; az: number;
  sx: number; sy: number; sz: number;
  groundY: number;
  life: number; maxLife: number;
  active: boolean;
}

interface WaterSpraySlot {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number;
  sizeStart: number; sizeEnd: number;
  maxAlpha: number;
  rot: number;
  rotSpd: number;
  active: boolean;
}

interface WaterWakeSlot {
  x: number; y: number; z: number;
  heading: number;
  life: number; maxLife: number;
  baseW: number; baseL: number;
  maxAlpha: number;
  active: boolean;
}

interface CloudSlot {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  drag: number;
  buoyancy: number;
  life: number; maxLife: number;
  sizeStart: number; sizeEnd: number;
  maxAlpha: number;
  rot: number; rotSpd: number;
  seed: number;
  heat: number;
  r0: number; g0: number; b0: number;
  r1: number; g1: number; b1: number;
  active: boolean;
}

interface FireballSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number; maxLife: number;
  baseScale: number; endScale: number;
  active: boolean;
}

interface ImpactFlashSlot {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  maxLife: number;
  sizeStart: number;
  sizeEnd: number;
  rotSpd: number;
  active: boolean;
}

interface SparkStreakSlot {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number;
  width: number;
  len: number;
  gravity: number;
  drag: number;
  r: number; g: number; b: number;
  active: boolean;
}

const SKID_SEG_COUNT = 320;
const PLANK_COUNT = 56;
const RING_COUNT = 18;
const WATER_SPRAY_COUNT = 84;
const WATER_WAKE_COUNT = 44;
const CLOUD_COUNT = 260;
const FIREBALL_COUNT = 8;
const IMPACT_FLASH_COUNT = 8;
const SPARK_STREAK_COUNT = 144;

function hexToSrgb(hex: number): [number, number, number] {
  return [
    ((hex >> 16) & 255) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255,
  ];
}

function makeWaterSprayTexture(): THREE.Texture {
  if (typeof document === "undefined") {
    const data = new Uint8Array([255, 255, 255, 255]);
    const t = new THREE.DataTexture(data, 1, 1);
    t.needsUpdate = true;
    return t;
  }
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 128);

  let seed = 48271;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 14; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = rand() * 24;
    const cx = 64 + Math.cos(ang) * dist;
    const cy = 64 + Math.sin(ang) * dist;
    const r = 18 + rand() * 24;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    const cool = i % 3 === 0;
    g.addColorStop(0.0, cool ? "rgba(218, 245, 250, 0.34)" : "rgba(252, 255, 255, 0.38)");
    g.addColorStop(0.5, cool ? "rgba(182, 228, 238, 0.16)" : "rgba(232, 248, 252, 0.18)");
    g.addColorStop(1.0, "rgba(210, 240, 248, 0.0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 34; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.72) * 46;
    const px = 64 + Math.cos(ang) * dist;
    const py = 64 + Math.sin(ang) * dist;
    const rx = 1.0 + rand() * 2.1;
    const ry = rx * (0.75 + rand() * 0.75);
    const a = (0.35 + rand() * 0.55) * (1.0 - dist / 58);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rand() * Math.PI);
    ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.globalCompositeOperation = "destination-in";
  const mask = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  mask.addColorStop(0.0, "rgba(255,255,255,1)");
  mask.addColorStop(0.68, "rgba(255,255,255,0.78)");
  mask.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 128, 128);
  ctx.globalCompositeOperation = "source-over";

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeWaterWakeTexture(): THREE.Texture {
  if (typeof document === "undefined") {
    const data = new Uint8Array([255, 255, 255, 255]);
    const t = new THREE.DataTexture(data, 1, 1);
    t.needsUpdate = true;
    return t;
  }
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 128);

  let seed = 91823;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const base = ctx.createRadialGradient(64, 66, 6, 64, 66, 52);
  base.addColorStop(0.0, "rgba(110, 178, 192, 0.34)");
  base.addColorStop(0.55, "rgba(130, 194, 206, 0.18)");
  base.addColorStop(1.0, "rgba(130, 194, 206, 0.0)");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 24; i++) {
    const t = rand();
    const side = i % 2 === 0 ? -1 : 1;
    const spread = 8 + t * 24 + (rand() - 0.5) * 10;
    const cx = 64 + side * spread * (0.45 + rand() * 0.55);
    const cy = 18 + t * 92;
    const r = 8 + rand() * 14;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    g.addColorStop(0.0, "rgba(255, 255, 255, 0.42)");
    g.addColorStop(0.55, "rgba(232, 248, 252, 0.18)");
    g.addColorStop(1.0, "rgba(220, 244, 250, 0.0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalCompositeOperation = "destination-in";
  const mask = ctx.createRadialGradient(64, 64, 14, 64, 64, 60);
  mask.addColorStop(0.0, "rgba(255,255,255,1)");
  mask.addColorStop(0.65, "rgba(255,255,255,0.75)");
  mask.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 128, 128);
  ctx.globalCompositeOperation = "source-over";

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Procedural Domain-Warped 4-Octave Volumetric Billowing Smoke Shader
// Features: irregular non-circular curling silhouettes, unique per-puff seeds,
// live age-driven turbulent curl & wispy filament erosion, 3D sun-lit self-shadowing,
// thin-edge silver-lining scattering, and optional internal ember heat glow!
const VOLUMETRIC_SMOKE_VERT = /* glsl */ `
  attribute float aAlpha;
  attribute float aRot;
  attribute float aAge;
  attribute float aSeed;
  attribute float aHeat;
  attribute vec3 aColor;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vRot;
  varying float vAge;
  varying float vSeed;
  varying float vHeat;
  varying vec3 vColor;

  void main() {
    vUv = uv;
    vAlpha = aAlpha;
    vRot = aRot;
    vAge = aAge;
    vSeed = aSeed;
    vHeat = aHeat;
    vColor = aColor;

    float sc = length(instanceMatrix[0].xyz);
    if (aAlpha <= 0.002 || sc <= 0.002) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float c = cos(aRot);
    float s = sin(aRot);
    vec2 rp = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
    vec3 worldPos = center + (camRight * rp.x + camUp * rp.y) * sc;
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const VOLUMETRIC_SMOKE_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying float vAlpha;
  varying float vRot;
  varying float vAge;
  varying float vSeed;
  varying float vHeat;
  varying vec3 vColor;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // 4-octave billowing fBm with octave rotation (eliminates grid-aligned artifacts!)
  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * vnoise(p);
      p = rot * p * 2.07 + vec2(3.7, 1.9);
      amp *= 0.50;
    }
    return v;
  }

  float smokeField(vec2 p, vec2 seedOff, vec2 drift, vec2 q) {
    vec2 wp = p * 2.1 + seedOff + (q - 0.5) * 1.85 + drift;
    float base = fbm(wp);
    float wisps = fbm(p * 4.5 + seedOff * 1.37 - (q - 0.5) * 1.35 + drift * 1.75);
    // Pronounced non-circular ragged billowing smoke tendrils & cauliflower folds!
    float lobe = (q.x - 0.5) * 0.52 + (base - 0.5) * 0.44;
    float r = length(p) + lobe;
    float env = (1.0 - smoothstep(0.10, 0.98, r)) * (1.0 - smoothstep(0.74, 0.99, length(p)));
    return (base * 0.58 + wisps * 0.42) * env;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float rRaw = length(p);
    if (rRaw > 0.995) discard;

    vec2 seedOff = vec2(fract(vSeed * 0.137) * 43.0, fract(vSeed * 0.293) * 47.0);
    // Continuous turbulent swirl & upward thermal curl across lifetime
    vec2 drift = vec2(sin(vSeed * 1.7) * 0.32 * vAge, -0.62 * vAge);
    vec2 q = vec2(
      fbm(p * 1.35 + seedOff + drift * 0.65),
      fbm(p * 1.35 + seedOff + vec2(5.2, 1.3) - drift * 0.55)
    );

    float rawD = smokeField(p, seedOff, drift, q);

    // Organic age-driven erosion: smoke breaks apart into thin curling wisps instead of fading like a circle!
    float erode = mix(0.11, 0.44, pow(vAge, 0.88));
    float density = smoothstep(erode, erode + 0.27, rawD);
    if (density * vAlpha < 0.012) discard;

    // 3D Directional Sun-Lit Volumetric Shading (un-rotated so sun ALWAYS illuminates upper folds!)
    float cr = cos(-vRot);
    float sr = sin(-vRot);
    vec2 sunScr = vec2(-0.30, 0.95);
    vec2 sunLocal = vec2(sunScr.x * cr - sunScr.y * sr, sunScr.x * sr + sunScr.y * cr) * 0.14;
    float rawSun = smokeField(p + sunLocal, seedOff, drift, q);

    float topBias = (p.y * cr + p.x * sr) * 0.16;
    float selfLit = clamp(0.54 + (rawD - rawSun) * 4.2 + topBias, 0.0, 1.0);

    // Soft silver-lining sunlight forward-scattering along wispy outer tendrils
    float rim = smoothstep(0.05, 0.36, density) * (1.0 - smoothstep(0.36, 0.82, density));

    vec3 shadowCol = vColor * vec3(0.58, 0.62, 0.68);
    vec3 litCol = mix(vColor * 1.06, vec3(0.99, 0.98, 0.96), 0.30);
    vec3 col = mix(shadowCol, litCol, selfLit) + vec3(0.12, 0.13, 0.14) * rim;

    // Optional incandescent ember/fire glow folded inside dense inner smoke (explosions / ignition!)
    if (vHeat > 0.01) {
      float coreHeat = smoothstep(0.24, 0.72, rawD) * vHeat * (1.0 - vAge * 0.72);
      vec3 ember = mix(vec3(1.0, 0.34, 0.04), vec3(1.0, 0.90, 0.62), smoothstep(0.30, 0.88, coreHeat));
      col = mix(col, ember, clamp(coreHeat * 1.35, 0.0, 1.0));
    }

    float finalAlpha = clamp(density * vAlpha, 0.0, 0.90);
    gl_FragColor = vec4(col, finalAlpha);
  }
`;

// Velocity-Aligned Tapered Incandescent Spark Filaments (ZERO boxy rectangles!)
const SPARK_STREAK_VERT = /* glsl */ `
  attribute vec3 aVel;
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute vec2 aSize;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vUv = uv;
    vColor = aColor;
    vAlpha = aAlpha;

    if (aAlpha <= 0.005) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float spd = length(aVel);
    vec3 dir = spd > 0.05 ? aVel / spd : vec3(0.0, 1.0, 0.0);
    vec3 toCam = normalize(cameraPosition - center);
    vec3 side = cross(dir, toCam);
    float sl = length(side);
    side = sl > 0.001 ? side / sl : vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);

    float width = aSize.x;
    float len = aSize.y * (0.24 + min(1.55, spd * 0.082));
    vec3 worldPos = center + side * (position.x * width) + dir * (position.y * len);
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const SPARK_STREAK_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float dx = abs(vUv.x - 0.5) * 2.0; // 0 at center filament, 1 at quad edge
    float t = vUv.y;                   // 0 = fading tail, 1 = leading white-hot spark head

    // Smooth teardrop taper: razor-thin trailing tail -> crisp hot tip
    float along = smoothstep(0.0, 0.78, t) * smoothstep(1.0, 0.86, t);
    float coreHalfW = mix(0.18, 0.52, pow(t, 0.75));
    float core = exp(-pow(dx / max(0.06, coreHalfW), 2.1) * 4.5);
    float halo = exp(-dx * dx * 5.2) * 0.38;
    float intensity = (core + halo) * along;
    if (intensity * vAlpha < 0.015) discard;

    float whiteHot = smoothstep(0.45, 0.95, t) * exp(-dx * dx * 12.0);
    vec3 col = mix(vColor, vec3(1.0, 0.98, 0.92), clamp(whiteHot * 0.95 + core * 0.35, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(intensity * vAlpha, 0.0, 1.0));
  }
`;

// Soft Atmospheric Pressure-Wave / Ground-Gust Shockwave Shader (replaces solid cartoon donut rings!)
const SHOCKWAVE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAG = /* glsl */ `
  uniform float uProgress;
  uniform float uOpacity;
  uniform float uSeed;
  uniform vec3 uColor;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float ang = atan(p.y, p.x);
    float n1 = vnoise(vec2(cos(ang) * 2.6 + uSeed, sin(ang) * 2.6 - uProgress * 2.4));
    float n2 = vnoise(vec2(p * 4.5 + vec2(uSeed, -uProgress * 3.0)));
    float turb = (n1 * 0.65 + n2 * 0.35);

    // Soft feathered wave front expanding outward with organic turbulent air-gust breakup
    float waveR = 0.22 + uProgress * 0.66 + (turb - 0.5) * 0.10;
    float thickness = mix(0.11, 0.19, uProgress);
    float band = exp(-pow((r - waveR) / thickness, 2.0));
    float breakup = smoothstep(0.22, 0.78, turb + (1.0 - uProgress) * 0.28);
    float edgeFade = 1.0 - smoothstep(0.74, 0.99, r);
    float alpha = band * breakup * edgeFade * uOpacity;
    if (alpha < 0.01) discard;

    vec3 col = mix(uColor, vec3(0.98, 0.97, 0.95), 0.38 * band);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.55));
  }
`;

// Turbulent fBm Incandescent Explosion Fireball (breaks up outer silhouette organically!)
const FIREBALL_VERT = /* glsl */ `
  uniform float uProgress;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    float turb = sin(position.x * 6.5 + uProgress * 11.0) * cos(position.y * 5.8 - uProgress * 8.5) * sin(position.z * 6.2 + uProgress * 7.5);
    float turb2 = cos(position.x * 13.0 - uProgress * 14.0) * sin(position.z * 11.5 + uProgress * 12.0) * 0.45;
    vec3 p = position * (1.0 + (turb + turb2) * (0.16 + uProgress * 0.18));
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FIREBALL_FRAG = /* glsl */ `
  uniform float uProgress;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  float hash31(vec3 p) {
    p = fract(p * vec3(127.1, 311.7, 74.7));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }
  float n3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float a = mix(mix(hash31(i), hash31(i + vec3(1,0,0)), u.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), u.x), u.y);
    float b = mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), u.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), u.x), u.y);
    return mix(a, b, u.z);
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vNormal), V));
    vec3 q = vLocalPos * 2.6 + vec3(0.0, -uProgress * 2.8, 0.0);
    float turb = n3(q) * 0.62 + n3(q * 2.3 + 4.1) * 0.38;

    // Erode raggedly along silhouette + soft ground-bottom fade so fireball NEVER clips sharply into asphalt!
    float bottomFade = smoothstep(-0.55, 0.22, vLocalPos.y);
    float mask = smoothstep(0.22 + uProgress * 0.42, 0.74 + uProgress * 0.18, ndv * 0.70 + turb * 0.52) * bottomFade;
    float alpha = mask * (1.0 - uProgress * uProgress) * 0.86;
    if (alpha < 0.02) discard;

    float heat = clamp(ndv * 0.72 + turb * 0.55 - uProgress * 0.72, 0.0, 1.0);
    vec3 whiteHot = vec3(1.0, 0.97, 0.84);
    vec3 brightOrange = vec3(1.0, 0.46, 0.06);
    vec3 sootEmber = vec3(0.18, 0.06, 0.03);
    vec3 col = mix(sootEmber, brightOrange, smoothstep(0.12, 0.52, heat));
    col = mix(col, whiteHot, smoothstep(0.58, 0.95, heat));
    gl_FragColor = vec4(col, alpha);
  }
`;

const BILLBOARD_MIST_VERT = /* glsl */ `
  attribute float aAlpha;
  attribute float aRot;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    vUv = uv;
    vAlpha = aAlpha;
    vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float sc = length(instanceMatrix[0].xyz);
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float c = cos(aRot);
    float s = sin(aRot);
    vec2 rp = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
    vec3 worldPos = center + (camRight * rp.x + camUp * rp.y) * sc;
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const INSTANCED_ALPHA_VERT = /* glsl */ `
  attribute float aAlpha;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    vUv = uv;
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const INSTANCED_ALPHA_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float a = tex.a * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor * tex.rgb, a);
  }
`;

function makeImpactStarTexture(): THREE.Texture {
  if (typeof document === "undefined") {
    const data = new Uint8Array([255, 255, 255, 255]);
    const t = new THREE.DataTexture(data, 1, 1);
    t.needsUpdate = true;
    return t;
  }
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 128);

  const core = ctx.createRadialGradient(64, 64, 2, 64, 64, 48);
  core.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  core.addColorStop(0.22, "rgba(255, 246, 200, 0.90)");
  core.addColorStop(0.50, "rgba(255, 195, 70, 0.40)");
  core.addColorStop(1.0, "rgba(255, 140, 20, 0.0)");
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 128, 128);

  ctx.save();
  ctx.translate(64, 64);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? 56 : 40;
    const w = i % 2 === 0 ? 5.5 : 3.6;
    const rg = ctx.createLinearGradient(0, 0, len, 0);
    rg.addColorStop(0.0, "rgba(255, 255, 255, 0.96)");
    rg.addColorStop(0.45, "rgba(255, 232, 130, 0.58)");
    rg.addColorStop(1.0, "rgba(255, 180, 40, 0.0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, -w);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, w);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeTireTrackTexture(): THREE.Texture {
  if (typeof document === "undefined") {
    const data = new Uint8Array([255, 255, 255, 255]);
    const t = new THREE.DataTexture(data, 1, 1);
    t.needsUpdate = true;
    return t;
  }
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 64, 64);

  const baseGrad = ctx.createLinearGradient(0, 0, 64, 0);
  baseGrad.addColorStop(0.0, "rgba(255,255,255,0.0)");
  baseGrad.addColorStop(0.14, "rgba(255,255,255,0.88)");
  baseGrad.addColorStop(0.32, "rgba(255,255,255,0.96)");
  baseGrad.addColorStop(0.38, "rgba(255,255,255,0.42)");
  baseGrad.addColorStop(0.45, "rgba(255,255,255,0.95)");
  baseGrad.addColorStop(0.55, "rgba(255,255,255,0.95)");
  baseGrad.addColorStop(0.62, "rgba(255,255,255,0.42)");
  baseGrad.addColorStop(0.68, "rgba(255,255,255,0.96)");
  baseGrad.addColorStop(0.86, "rgba(255,255,255,0.88)");
  baseGrad.addColorStop(1.0, "rgba(255,255,255,0.0)");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 64, 64);

  ctx.fillStyle = "rgba(220,220,220,0.22)";
  for (let y = 0; y < 64; y += 8) {
    ctx.fillRect(8, y, 16, 2);
    ctx.fillRect(40, (y + 4) % 64, 16, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

const SKID_RIBBON_VERT = /* glsl */ `
  attribute float aAlpha;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vUv = uv;
    vColor = color;
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKID_RIBBON_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float a = tex.a * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * tex.rgb, a);
  }
`;

export class BekicotParticlePool {
  private group: THREE.Group;
  private skidGeo: THREE.BufferGeometry;
  private ringGeo: THREE.PlaneGeometry;
  private plankGeo: THREE.BoxGeometry;
  private sprayGeo: THREE.BufferGeometry;
  private wakeGeo: THREE.PlaneGeometry;
  private cloudGeo: THREE.PlaneGeometry;
  private fireballGeo: THREE.SphereGeometry;
  private sparkStreakGeo: THREE.PlaneGeometry;
  private skidTex: THREE.Texture;
  private sprayTex: THREE.Texture;
  private wakeTex: THREE.Texture;
  private impactStarTex: THREE.Texture;

  private skidMesh: THREE.Mesh;
  private skidPosAttr: THREE.BufferAttribute;
  private skidUvAttr: THREE.BufferAttribute;
  private skidColAttr: THREE.BufferAttribute;
  private skidAlphaAttr: THREE.BufferAttribute;
  private skidAnchors = new Map<string, SkidAnchor>();
  private plankMesh: THREE.InstancedMesh;
  private sprayMesh: THREE.InstancedMesh;
  private wakeMesh: THREE.InstancedMesh;
  private cloudMesh: THREE.InstancedMesh;
  private sparkStreakMesh: THREE.InstancedMesh;

  private sprayAlphaAttr: THREE.InstancedBufferAttribute;
  private sprayRotAttr: THREE.InstancedBufferAttribute;
  private wakeAlphaAttr: THREE.InstancedBufferAttribute;

  private cloudAlphaAttr: THREE.InstancedBufferAttribute;
  private cloudRotAttr: THREE.InstancedBufferAttribute;
  private cloudAgeAttr: THREE.InstancedBufferAttribute;
  private cloudSeedAttr: THREE.InstancedBufferAttribute;
  private cloudHeatAttr: THREE.InstancedBufferAttribute;
  private cloudColorAttr: THREE.InstancedBufferAttribute;

  private sparkVelAttr: THREE.InstancedBufferAttribute;
  private sparkColAttr: THREE.InstancedBufferAttribute;
  private sparkAlphaAttr: THREE.InstancedBufferAttribute;
  private sparkSizeAttr: THREE.InstancedBufferAttribute;

  private skids: SkidSegSlot[] = [];
  private rings: RingSlot[] = [];
  private planks: PlankSlot[] = [];
  private sprays: WaterSpraySlot[] = [];
  private wakes: WaterWakeSlot[] = [];
  private clouds: CloudSlot[] = [];
  private fireballs: FireballSlot[] = [];
  private impactFlashes: ImpactFlashSlot[] = [];
  private sparkStreaks: SparkStreakSlot[] = [];

  private skidCursor = 0;
  private ringCursor = 0;
  private plankCursor = 0;
  private sprayCursor = 0;
  private wakeCursor = 0;
  private cloudCursor = 0;
  private fireballCursor = 0;
  private impactFlashCursor = 0;
  private sparkStreakCursor = 0;

  // Reusable scratch objects (0 GC per frame!)
  private dummyObj = new THREE.Object3D();
  private zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  private tmpCol = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.name = "BekicotParticlePool";
    scene.add(this.group);

    this.ringGeo = new THREE.PlaneGeometry(3.2, 3.2);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.plankGeo = new THREE.BoxGeometry(0.46, 0.08, 0.15);

    // 1. Continuous Surface-Conforming Tire Skidmark Ribbon Ring Buffer (1 draw call!)
    this.skidGeo = new THREE.BufferGeometry();
    const skidVerts = SKID_SEG_COUNT * 4;
    const skidPos = new Float32Array(skidVerts * 3);
    const skidUvs = new Float32Array(skidVerts * 2);
    const skidCols = new Float32Array(skidVerts * 3);
    const skidAlphas = new Float32Array(skidVerts);
    const skidIndices = new Uint16Array(SKID_SEG_COUNT * 6);
    for (let i = 0; i < SKID_SEG_COUNT; i++) {
      const v0 = i * 4;
      const o = i * 6;
      skidIndices[o] = v0;
      skidIndices[o + 1] = v0 + 2;
      skidIndices[o + 2] = v0 + 1;
      skidIndices[o + 3] = v0 + 1;
      skidIndices[o + 4] = v0 + 2;
      skidIndices[o + 5] = v0 + 3;
      this.skids.push({ life: 0, maxLife: 5.5, aStart: 0, aEnd: 0, active: false });
    }
    this.skidPosAttr = new THREE.BufferAttribute(skidPos, 3);
    this.skidPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.skidUvAttr = new THREE.BufferAttribute(skidUvs, 2);
    this.skidUvAttr.setUsage(THREE.DynamicDrawUsage);
    this.skidColAttr = new THREE.BufferAttribute(skidCols, 3);
    this.skidColAttr.setUsage(THREE.DynamicDrawUsage);
    this.skidAlphaAttr = new THREE.BufferAttribute(skidAlphas, 1);
    this.skidAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.skidGeo.setAttribute("position", this.skidPosAttr);
    this.skidGeo.setAttribute("uv", this.skidUvAttr);
    this.skidGeo.setAttribute("color", this.skidColAttr);
    this.skidGeo.setAttribute("aAlpha", this.skidAlphaAttr);
    this.skidGeo.setIndex(new THREE.BufferAttribute(skidIndices, 1));

    this.skidTex = makeTireTrackTexture();
    const skidMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this.skidTex } },
      vertexShader: SKID_RIBBON_VERT,
      fragmentShader: SKID_RIBBON_FRAG,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.skidMesh = new THREE.Mesh(this.skidGeo, skidMat);
    this.skidMesh.name = "ContinuousSkidRibbons";
    this.skidMesh.renderOrder = 3;
    this.skidMesh.frustumCulled = false;
    this.group.add(this.skidMesh);

    // 2. Single GPU-InstancedMesh for flying wooden crate & shrapnel planks (1 draw call!)
    const plankMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.08 });
    this.plankMesh = new THREE.InstancedMesh(this.plankGeo, plankMat, PLANK_COUNT);
    this.plankMesh.name = "InstancedPlanks";
    this.plankMesh.frustumCulled = false;
    this.plankMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const plankColors = [0xc98a44, 0x9c6228, 0xe8b954, 0x7a481c, 0x38bdf8];
    for (let i = 0; i < PLANK_COUNT; i++) {
      this.plankMesh.setMatrixAt(i, this.zeroMat);
      this.plankMesh.setColorAt(i, this.tmpCol.setHex(plankColors[i % plankColors.length]));
      this.planks.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0,
        ax: 0, ay: 0, az: 0, sx: 1, sy: 1, sz: 1, groundY: 0, life: 0, maxLife: 0.65, active: false,
      });
    }
    this.plankMesh.instanceMatrix.needsUpdate = true;
    if (this.plankMesh.instanceColor) this.plankMesh.instanceColor.needsUpdate = true;
    this.group.add(this.plankMesh);

    // 3. Soft Atmospheric Pressure-Wave Shockwave Rings (feathered turbulent gust shader!)
    for (let i = 0; i < RING_COUNT; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uProgress: { value: 0 },
          uOpacity: { value: 0 },
          uSeed: { value: Math.random() * 50 },
          uColor: { value: new THREE.Color(0xe6ecf2) },
        },
        vertexShader: SHOCKWAVE_VERT,
        fragmentShader: SHOCKWAVE_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.renderOrder = 11;
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({
        mesh, mat, life: 0, maxLife: 0.36, baseScale: 0.55, endScale: 2.2, maxOpacity: 0.42, active: false,
      });
    }

    // 4. GPU-Instanced camera-billboarded soft water-mist & fine-spray clouds
    this.sprayGeo = new THREE.PlaneGeometry(1, 1);
    this.sprayTex = makeWaterSprayTexture();
    const sprayAlphas = new Float32Array(WATER_SPRAY_COUNT);
    const sprayRots = new Float32Array(WATER_SPRAY_COUNT);
    this.sprayAlphaAttr = new THREE.InstancedBufferAttribute(sprayAlphas, 1);
    this.sprayAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.sprayRotAttr = new THREE.InstancedBufferAttribute(sprayRots, 1);
    this.sprayRotAttr.setUsage(THREE.DynamicDrawUsage);
    this.sprayGeo.setAttribute("aAlpha", this.sprayAlphaAttr);
    this.sprayGeo.setAttribute("aRot", this.sprayRotAttr);

    const sprayMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.sprayTex },
        uColor: { value: new THREE.Color(0xf4fbfd) },
      },
      vertexShader: BILLBOARD_MIST_VERT,
      fragmentShader: INSTANCED_ALPHA_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.sprayMesh = new THREE.InstancedMesh(this.sprayGeo, sprayMat, WATER_SPRAY_COUNT);
    this.sprayMesh.name = "InstancedWaterMist";
    this.sprayMesh.renderOrder = 13;
    this.sprayMesh.frustumCulled = false;
    this.sprayMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < WATER_SPRAY_COUNT; i++) {
      this.sprayMesh.setMatrixAt(i, this.zeroMat);
      this.sprays.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 0.35, sizeStart: 0.5, sizeEnd: 1.3, maxAlpha: 0.48, rot: 0, rotSpd: 0, active: false,
      });
    }
    this.sprayMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.sprayMesh);

    // 5. GPU-Instanced soft directional V-feather tire wakes on the water surface
    this.wakeGeo = new THREE.PlaneGeometry(1, 1);
    this.wakeGeo.rotateX(-Math.PI / 2);
    this.wakeTex = makeWaterWakeTexture();
    const wakeAlphas = new Float32Array(WATER_WAKE_COUNT);
    this.wakeAlphaAttr = new THREE.InstancedBufferAttribute(wakeAlphas, 1);
    this.wakeAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.wakeGeo.setAttribute("aAlpha", this.wakeAlphaAttr);

    const wakeMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.wakeTex },
        uColor: { value: new THREE.Color(0xe2f1f5) },
      },
      vertexShader: INSTANCED_ALPHA_VERT,
      fragmentShader: INSTANCED_ALPHA_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.wakeMesh = new THREE.InstancedMesh(this.wakeGeo, wakeMat, WATER_WAKE_COUNT);
    this.wakeMesh.name = "InstancedWaterWakes";
    this.wakeMesh.renderOrder = 11;
    this.wakeMesh.frustumCulled = false;
    this.wakeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < WATER_WAKE_COUNT; i++) {
      this.wakeMesh.setMatrixAt(i, this.zeroMat);
      this.wakes.push({
        x: 0, y: 0, z: 0, heading: 0, life: 0, maxLife: 0.52, baseW: 0.65, baseL: 1.65, maxAlpha: 0.24, active: false,
      });
    }
    this.wakeMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.wakeMesh);

    // 6. GPU-Instanced Procedural Domain-Warped Volumetric Billowing Smoke (1 draw call, ZERO round dots!)
    this.cloudGeo = new THREE.PlaneGeometry(1, 1);
    const cloudAlphas = new Float32Array(CLOUD_COUNT);
    const cloudRots = new Float32Array(CLOUD_COUNT);
    const cloudAges = new Float32Array(CLOUD_COUNT);
    const cloudSeeds = new Float32Array(CLOUD_COUNT);
    const cloudHeats = new Float32Array(CLOUD_COUNT);
    const cloudColors = new Float32Array(CLOUD_COUNT * 3);
    this.cloudAlphaAttr = new THREE.InstancedBufferAttribute(cloudAlphas, 1);
    this.cloudAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.cloudRotAttr = new THREE.InstancedBufferAttribute(cloudRots, 1);
    this.cloudRotAttr.setUsage(THREE.DynamicDrawUsage);
    this.cloudAgeAttr = new THREE.InstancedBufferAttribute(cloudAges, 1);
    this.cloudAgeAttr.setUsage(THREE.DynamicDrawUsage);
    this.cloudSeedAttr = new THREE.InstancedBufferAttribute(cloudSeeds, 1);
    this.cloudSeedAttr.setUsage(THREE.DynamicDrawUsage);
    this.cloudHeatAttr = new THREE.InstancedBufferAttribute(cloudHeats, 1);
    this.cloudHeatAttr.setUsage(THREE.DynamicDrawUsage);
    this.cloudColorAttr = new THREE.InstancedBufferAttribute(cloudColors, 3);
    this.cloudColorAttr.setUsage(THREE.DynamicDrawUsage);
    this.cloudGeo.setAttribute("aAlpha", this.cloudAlphaAttr);
    this.cloudGeo.setAttribute("aRot", this.cloudRotAttr);
    this.cloudGeo.setAttribute("aAge", this.cloudAgeAttr);
    this.cloudGeo.setAttribute("aSeed", this.cloudSeedAttr);
    this.cloudGeo.setAttribute("aHeat", this.cloudHeatAttr);
    this.cloudGeo.setAttribute("aColor", this.cloudColorAttr);

    const cloudMat = new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_SMOKE_VERT,
      fragmentShader: VOLUMETRIC_SMOKE_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cloudMesh = new THREE.InstancedMesh(this.cloudGeo, cloudMat, CLOUD_COUNT);
    this.cloudMesh.name = "InstancedVolumetricClouds";
    this.cloudMesh.renderOrder = 14;
    this.cloudMesh.frustumCulled = false;
    this.cloudMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < CLOUD_COUNT; i++) {
      this.cloudMesh.setMatrixAt(i, this.zeroMat);
      this.clouds.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, drag: 2.2, buoyancy: 1.5,
        life: 0, maxLife: 0.6, sizeStart: 0.6, sizeEnd: 2.0, maxAlpha: 0.55,
        rot: 0, rotSpd: 0, seed: 0, heat: 0, r0: 0.9, g0: 0.9, b0: 0.9, r1: 0.75, g1: 0.77, b1: 0.80, active: false,
      });
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.cloudMesh);

    // 7. Expanding Turbulent Incandescent Explosion Fireball Cores (pool of 8)
    this.fireballGeo = new THREE.SphereGeometry(1.0, 18, 14);
    for (let i = 0; i < FIREBALL_COUNT; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uProgress: { value: 0 } },
        vertexShader: FIREBALL_VERT,
        fragmentShader: FIREBALL_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.fireballGeo, mat);
      mesh.renderOrder = 15;
      mesh.visible = false;
      this.group.add(mesh);
      this.fireballs.push({ mesh, mat, life: 0, maxLife: 0.42, baseScale: 0.45, endScale: 2.6, active: false });
    }

    // 8. Additive Impact Starburst Flashes for kart-to-kart collisions
    this.impactStarTex = makeImpactStarTexture();
    for (let i = 0; i < IMPACT_FLASH_COUNT; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.impactStarTex,
        color: 0xffd86b,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 16;
      sprite.visible = false;
      this.group.add(sprite);
      this.impactFlashes.push({
        sprite, mat, life: 0, maxLife: 0.22, sizeStart: 0.8, sizeEnd: 2.0, rotSpd: 0, active: false,
      });
    }

    // 9. GPU-Instanced Velocity-Aligned Tapered Incandescent Spark Filaments (1 draw call!)
    this.sparkStreakGeo = new THREE.PlaneGeometry(1, 1);
    const sparkVels = new Float32Array(SPARK_STREAK_COUNT * 3);
    const sparkCols = new Float32Array(SPARK_STREAK_COUNT * 3);
    const sparkAlphas = new Float32Array(SPARK_STREAK_COUNT);
    const sparkSizes = new Float32Array(SPARK_STREAK_COUNT * 2);
    this.sparkVelAttr = new THREE.InstancedBufferAttribute(sparkVels, 3);
    this.sparkVelAttr.setUsage(THREE.DynamicDrawUsage);
    this.sparkColAttr = new THREE.InstancedBufferAttribute(sparkCols, 3);
    this.sparkColAttr.setUsage(THREE.DynamicDrawUsage);
    this.sparkAlphaAttr = new THREE.InstancedBufferAttribute(sparkAlphas, 1);
    this.sparkAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.sparkSizeAttr = new THREE.InstancedBufferAttribute(sparkSizes, 2);
    this.sparkSizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.sparkStreakGeo.setAttribute("aVel", this.sparkVelAttr);
    this.sparkStreakGeo.setAttribute("aColor", this.sparkColAttr);
    this.sparkStreakGeo.setAttribute("aAlpha", this.sparkAlphaAttr);
    this.sparkStreakGeo.setAttribute("aSize", this.sparkSizeAttr);

    const sparkStreakMat = new THREE.ShaderMaterial({
      vertexShader: SPARK_STREAK_VERT,
      fragmentShader: SPARK_STREAK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.sparkStreakMesh = new THREE.InstancedMesh(this.sparkStreakGeo, sparkStreakMat, SPARK_STREAK_COUNT);
    this.sparkStreakMesh.name = "InstancedSparkStreaks";
    this.sparkStreakMesh.renderOrder = 15;
    this.sparkStreakMesh.frustumCulled = false;
    this.sparkStreakMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < SPARK_STREAK_COUNT; i++) {
      this.sparkStreakMesh.setMatrixAt(i, this.zeroMat);
      this.sparkStreaks.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 0.25, width: 0.08, len: 0.75, gravity: 15.5, drag: 1.5,
        r: 1, g: 0.85, b: 0.4, active: false,
      });
    }
    this.sparkStreakMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.sparkStreakMesh);
  }

  public spawnTireSmoke(x: number, y: number, z: number, color: number, vx = 0, vz = 0, intensity = 1.0) {
    // Authentic billowing layered semi-realistic tire rubber smoke / road dust!
    const k = Math.max(0.55, Math.min(1.45, intensity));
    const [r0, g0, b0] = hexToSrgb(color);
    // Gently desaturate & brighten aging smoke toward sunlit atmospheric haze
    const endR = Math.min(1, r0 * 0.72 + 0.26);
    const endG = Math.min(1, g0 * 0.72 + 0.27);
    const endB = Math.min(1, b0 * 0.72 + 0.29);
    const cEnd = ((Math.round(endR * 255) & 255) << 16) | ((Math.round(endG * 255) & 255) << 8) | (Math.round(endB * 255) & 255);

    this.spawnCloud(
      x + (Math.random() - 0.5) * 0.24,
      y + 0.14 + Math.random() * 0.10,
      z + (Math.random() - 0.5) * 0.24,
      vx * 0.55 + (Math.random() - 0.5) * 1.35,
      (0.75 + Math.random() * 0.85) * k,
      vz * 0.55 + (Math.random() - 0.5) * 1.35,
      color,
      cEnd,
      (0.56 + Math.random() * 0.22) * k,
      (1.85 + Math.random() * 0.72) * k,
      0.58 + Math.random() * 0.34,
      Math.min(0.60, (0.36 + Math.random() * 0.12) * k),
      2.2,
      0.95,
      0.0
    );
  }

  public spawnExhaustSmoke(x: number, y: number, z: number, vx = 0, vz = 0, dark = false) {
    // Wispy semi-realistic exhaust smoke curling out of twin tailpipes (overlapping organic smoke ribbon!)
    this.spawnCloud(
      x + (Math.random() - 0.5) * 0.18,
      y + 0.05 + Math.random() * 0.08,
      z + (Math.random() - 0.5) * 0.18,
      vx * 0.72 + (Math.random() - 0.5) * 1.15,
      0.72 + Math.random() * 0.65,
      vz * 0.72 + (Math.random() - 0.5) * 1.15,
      dark ? 0x3b424c : 0xe6ecf2,
      dark ? 0x6b7685 : 0xbac6d4,
      dark ? 0.56 : 0.54,
      dark ? 2.10 : 1.92,
      dark ? (0.76 + Math.random() * 0.30) : (0.50 + Math.random() * 0.22),
      dark ? 0.62 : 0.27,
      2.6,
      1.25,
      dark ? 0.0 : 0.10
    );
  }

  public spawnDust(x: number, y: number, z: number, color: number, vx = 0, vz = 0) {
    this.spawnTireSmoke(x, y, z, color, vx, vz, 0.95);
  }

  public spawnSpark(x: number, y: number, z: number, color: number, vx?: number, vy?: number, vz?: number) {
    // Crisp razor-thin velocity-aligned incandescent spark filament (ZERO colored round smoke dots!)
    let svx: number, svy: number, svz: number;
    if (vx !== undefined && vy !== undefined && vz !== undefined) {
      svx = vx + (Math.random() - 0.5) * 2.2;
      svy = vy + (Math.random() - 0.3) * 1.6;
      svz = vz + (Math.random() - 0.5) * 2.2;
    } else {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.8 + Math.random() * 4.4;
      svx = Math.cos(ang) * spd;
      svy = 1.9 + Math.random() * 2.6;
      svz = Math.sin(ang) * spd;
    }
    this.allocSparkStreak(
      x + (Math.random() - 0.5) * 0.14,
      y + 0.05,
      z + (Math.random() - 0.5) * 0.14,
      svx, svy, svz,
      Math.random() < 0.25 ? 0xfff8dc : color,
      0.16 + Math.random() * 0.12,
      0.48 + Math.random() * 0.42,
      0.068 + Math.random() * 0.024
    );
  }

  public spawnBurst(x: number, y: number, z: number, color: number, count = 8, spread = 5.5) {
    // Semi-realistic kinetic spark shower + real pale-gray/off-white curling air-smoke (ZERO blue/yellow round smoke balls!)
    const n = Math.min(16, count);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const spd = spread * (0.50 + Math.random() * 0.65);
      this.allocSparkStreak(
        x + (Math.random() - 0.5) * 0.22,
        y + 0.08,
        z + (Math.random() - 0.5) * 0.22,
        Math.cos(ang) * spd,
        2.4 + Math.random() * 3.4,
        Math.sin(ang) * spd,
        i % 4 === 0 ? 0xfffbeb : color,
        0.22 + Math.random() * 0.14,
        0.58 + Math.random() * 0.46,
        0.075
      );
    }
    const isDark = color === 0x475569 || color === 0x334155;
    const puffs = Math.min(5, Math.max(2, Math.round(n / 3)));
    for (let i = 0; i < puffs; i++) {
      const ang = (i / puffs) * Math.PI * 2 + Math.random() * 0.6;
      const spd = 1.4 + Math.random() * 1.4;
      this.spawnCloud(
        x + Math.cos(ang) * 0.28,
        y + 0.16,
        z + Math.sin(ang) * 0.28,
        Math.cos(ang) * spd,
        0.95 + Math.random() * 0.85,
        Math.sin(ang) * spd,
        isDark ? 0x3c4450 : 0xe8edf2,
        isDark ? 0x6b7685 : 0xc0cbd6,
        isDark ? 0.58 : 0.48,
        isDark ? 2.05 : 1.65,
        isDark ? (0.68 + Math.random() * 0.28) : (0.46 + Math.random() * 0.20),
        isDark ? 0.60 : 0.34,
        2.6,
        1.25,
        0.0
      );
    }
  }

  public addSkidPoint(
    kartId: string,
    side: 0 | 1 | 2 | 3,
    x: number,
    y: number,
    z: number,
    colorHex: number,
    alpha = 0.52,
    width = 0.36
  ) {
    const key = `${kartId}_${side}`;
    const halfW = width * 0.5;
    this.tmpCol.setHex(colorHex);
    const cr = this.tmpCol.r;
    const cg = this.tmpCol.g;
    const cb = this.tmpCol.b;

    const prev = this.skidAnchors.get(key);
    if (!prev) {
      this.skidAnchors.set(key, {
        x, y, z, rx: 1, rz: 0, halfW, vCoord: 0, alpha, r: cr, g: cg, b: cb, segCount: 0,
      });
      return;
    }

    const dx = x - prev.x;
    const dy = y - prev.y;
    const dz = z - prev.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.42) return;
    if (dist > 4.5 || Math.abs(dy) > 1.35) {
      prev.x = x; prev.y = y; prev.z = z;
      prev.halfW = halfW; prev.alpha = alpha;
      prev.r = cr; prev.g = cg; prev.b = cb;
      prev.segCount = 0;
      return;
    }

    const nx = -dz / dist;
    const nz = dx / dist;
    const pRx = prev.segCount === 0 ? nx : prev.rx;
    const pRz = prev.segCount === 0 ? nz : prev.rz;
    const nextV = prev.vCoord + dist * 0.9;

    const slotIdx = this.skidCursor;
    this.skidCursor = (this.skidCursor + 1) % SKID_SEG_COUNT;
    const seg = this.skids[slotIdx];
    const aStart = prev.segCount === 0 ? 0.0 : prev.alpha;
    const aEnd = alpha;
    seg.active = true;
    seg.maxLife = 5.6;
    seg.life = seg.maxLife;
    seg.aStart = aStart;
    seg.aEnd = aEnd;

    const v0 = slotIdx * 4;
    this.skidPosAttr.setXYZ(v0,     prev.x - pRx * prev.halfW, prev.y, prev.z - pRz * prev.halfW);
    this.skidPosAttr.setXYZ(v0 + 1, prev.x + pRx * prev.halfW, prev.y, prev.z + pRz * prev.halfW);
    this.skidPosAttr.setXYZ(v0 + 2, x - nx * halfW, y, z - nz * halfW);
    this.skidPosAttr.setXYZ(v0 + 3, x + nx * halfW, y, z + nz * halfW);

    this.skidUvAttr.setXY(v0,     0, prev.vCoord);
    this.skidUvAttr.setXY(v0 + 1, 1, prev.vCoord);
    this.skidUvAttr.setXY(v0 + 2, 0, nextV);
    this.skidUvAttr.setXY(v0 + 3, 1, nextV);

    this.skidColAttr.setXYZ(v0,     prev.r, prev.g, prev.b);
    this.skidColAttr.setXYZ(v0 + 1, prev.r, prev.g, prev.b);
    this.skidColAttr.setXYZ(v0 + 2, cr, cg, cb);
    this.skidColAttr.setXYZ(v0 + 3, cr, cg, cb);

    this.skidAlphaAttr.setX(v0,     aStart);
    this.skidAlphaAttr.setX(v0 + 1, aStart);
    this.skidAlphaAttr.setX(v0 + 2, aEnd);
    this.skidAlphaAttr.setX(v0 + 3, aEnd);

    this.skidPosAttr.needsUpdate = true;
    this.skidUvAttr.needsUpdate = true;
    this.skidColAttr.needsUpdate = true;
    this.skidAlphaAttr.needsUpdate = true;

    prev.x = x; prev.y = y; prev.z = z;
    prev.rx = nx; prev.rz = nz;
    prev.halfW = halfW;
    prev.vCoord = nextV;
    prev.alpha = alpha;
    prev.r = cr; prev.g = cg; prev.b = cb;
    prev.segCount++;
  }

  public breakSkidTrail(kartId: string) {
    this.skidAnchors.delete(`${kartId}_0`);
    this.skidAnchors.delete(`${kartId}_1`);
    this.skidAnchors.delete(`${kartId}_2`);
    this.skidAnchors.delete(`${kartId}_3`);
  }

  public spawnLandingRing(x: number, y: number, z: number, color: number) {
    // Soft feathered atmospheric air-gust / pressure wave (NO hard cartoon donut!)
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.rings.length;
    r.active = true;
    r.life = 0;
    r.maxLife = 0.34;
    r.baseScale = 0.55;
    r.endScale = 2.05;
    r.maxOpacity = 0.38;
    const [cr, cg, cb] = hexToSrgb(color);
    // Soften vivid arcade colors toward natural atmospheric dust/mist tint
    r.mat.uniforms.uColor.value.setRGB(cr * 0.45 + 0.52, cg * 0.45 + 0.52, cb * 0.45 + 0.52);
    r.mat.uniforms.uProgress.value = 0;
    r.mat.uniforms.uOpacity.value = r.maxOpacity;
    r.mat.uniforms.uSeed.value = Math.random() * 60;
    r.mesh.position.set(x, y + 0.04, z);
    r.mesh.scale.setScalar(r.baseScale);
    r.mesh.visible = true;
  }

  public spawnWaterWake(x: number, y: number, z: number, heading: number, intensity = 1.0) {
    const idx = this.wakeCursor;
    this.wakeCursor = (this.wakeCursor + 1) % WATER_WAKE_COUNT;
    const w = this.wakes[idx];
    const k = Math.min(1.25, Math.max(0.6, intensity));
    w.active = true;
    w.life = 0;
    w.maxLife = 0.68 + Math.random() * 0.16;
    w.x = x + (Math.random() - 0.5) * 0.12;
    w.y = y;
    w.z = z + (Math.random() - 0.5) * 0.12;
    w.heading = heading + (Math.random() - 0.5) * 0.12;
    w.baseW = (0.95 + Math.random() * 0.22) * k;
    w.baseL = (2.15 + Math.random() * 0.45) * k;
    w.maxAlpha = Math.min(0.65, 0.45 + 0.18 * k);
  }

  public spawnWaterSpray(x: number, y: number, z: number, vx: number, vy: number, vz: number, intensity = 1.0) {
    const idx = this.sprayCursor;
    this.sprayCursor = (this.sprayCursor + 1) % WATER_SPRAY_COUNT;
    const s = this.sprays[idx];
    const k = Math.min(1.25, Math.max(0.55, intensity));
    s.active = true;
    s.life = 0;
    s.maxLife = 0.34 + Math.random() * 0.18;
    s.x = x + (Math.random() - 0.5) * 0.22;
    s.y = y;
    s.z = z + (Math.random() - 0.5) * 0.22;
    s.vx = vx + (Math.random() - 0.5) * 1.4;
    s.vy = vy + Math.random() * 0.65;
    s.vz = vz + (Math.random() - 0.5) * 1.4;
    s.sizeStart = (0.48 + Math.random() * 0.22) * k;
    s.sizeEnd = (1.35 + Math.random() * 0.55) * k;
    s.maxAlpha = Math.min(0.68, (0.46 + Math.random() * 0.18) * k);
    s.rot = Math.random() * Math.PI * 2;
    s.rotSpd = (Math.random() - 0.5) * 2.8;
  }

  public spawnWaterEntrySplash(x: number, y: number, z: number, fwdX: number, fwdZ: number, speed: number) {
    const rx = -fwdZ;
    const rz = fwdX;
    const spdF = Math.min(1.25, Math.max(0.6, speed / 26));
    const heading = Math.atan2(-fwdX, -fwdZ);
    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const outSpd = (2.6 + Math.random() * 2.2) * spdF;
      const backSpd = (0.6 + Math.random() * 1.6) * spdF;
      this.spawnWaterSpray(
        x + rx * side * (0.85 + Math.random() * 0.35),
        y + 0.30,
        z + rz * side * (0.85 + Math.random() * 0.35),
        rx * side * outSpd - fwdX * backSpd,
        (2.4 + Math.random() * 1.6) * spdF,
        rz * side * outSpd - fwdZ * backSpd,
        1.15 * spdF
      );
    }
    this.spawnWaterWake(x - rx * 0.8, y + 0.04, z - rz * 0.8, heading, 1.1 * spdF);
    this.spawnWaterWake(x + rx * 0.8, y + 0.04, z + rz * 0.8, heading, 1.1 * spdF);
  }

  public spawnCrateSmash(x: number, y: number, z: number, groundY: number) {
    const count = 14;
    for (let i = 0; i < count; i++) {
      const idx = this.plankCursor;
      this.plankCursor = (this.plankCursor + 1) % PLANK_COUNT;
      const p = this.planks[idx];
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = 4.5 + Math.random() * 6.5;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.58 + Math.random() * 0.24;
      p.groundY = groundY + 0.08;
      p.x = x + (Math.random() - 0.5) * 0.5;
      p.y = y + (Math.random() - 0.5) * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.5;
      p.vx = Math.cos(ang) * spd;
      p.vy = 4.2 + Math.random() * 5.0;
      p.vz = Math.sin(ang) * spd;
      p.ax = Math.random() * 6;
      p.ay = Math.random() * 6;
      p.az = Math.random() * 6;
      p.rx = (Math.random() - 0.5) * 18;
      p.ry = (Math.random() - 0.5) * 18;
      p.rz = (Math.random() - 0.5) * 18;
      p.sx = 0.75 + Math.random() * 0.65;
      p.sy = 0.8 + Math.random() * 0.5;
      p.sz = 0.75 + Math.random() * 0.65;
    }
    this.spawnBurst(x, y + 0.2, z, 0xffd23f, 8, 6.2);
    this.spawnBurst(x, y + 0.1, z, 0x38bdf8, 5, 4.8);
  }

  private allocSparkStreak(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    colorHex: number,
    maxLife: number,
    len = 0.72,
    width = 0.075,
    gravity = 16.5,
    drag = 1.4
  ) {
    const idx = this.sparkStreakCursor;
    this.sparkStreakCursor = (this.sparkStreakCursor + 1) % SPARK_STREAK_COUNT;
    const s = this.sparkStreaks[idx];
    s.active = true;
    s.life = 0;
    s.maxLife = maxLife;
    s.x = x; s.y = y; s.z = z;
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.len = len;
    s.width = width;
    s.gravity = gravity;
    s.drag = drag;
    const [r, g, b] = hexToSrgb(colorHex);
    s.r = r; s.g = g; s.b = b;
  }

  public spawnKartCollisionFX(x: number, y: number, z: number, intensity: number, bash = false) {
    const str = Math.max(0.35, Math.min(1.45, intensity / 9.0 + (bash ? 0.45 : 0)));

    // 1. Crisp additive starburst impact flash right at bumper/fender contact height
    const fl = this.impactFlashes[this.impactFlashCursor];
    this.impactFlashCursor = (this.impactFlashCursor + 1) % IMPACT_FLASH_COUNT;
    fl.active = true;
    fl.life = 0;
    fl.maxLife = bash ? 0.26 : 0.17 + str * 0.07;
    fl.sizeStart = (0.72 + str * 0.42) * (bash ? 1.22 : 1.0);
    fl.sizeEnd = (1.55 + str * 1.05) * (bash ? 1.32 : 1.0);
    fl.rotSpd = (Math.random() < 0.5 ? -1 : 1) * (2.5 + Math.random() * 2.5);
    fl.mat.color.setHex(bash ? 0x7dd3fc : 0xffdf7a);
    fl.mat.rotation = Math.random() * Math.PI;
    fl.mat.opacity = 0.92;
    fl.sprite.position.set(x, y + 0.36, z);
    fl.sprite.scale.setScalar(fl.sizeStart);
    fl.sprite.visible = true;

    // 2. Shower of razor-thin hot metallic spark filaments arcing cleanly UP & OUT over fenders
    const streakCount = Math.min(20, Math.round((bash ? 16 : 8) + str * 7));
    for (let i = 0; i < streakCount; i++) {
      const ang = (i / streakCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = (4.2 + Math.random() * 6.0) * (0.75 + str * 0.45);
      const col = bash
        ? (i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0x67e8f9 : 0x38bdf8)
        : (i % 3 === 0 ? 0xfff8dc : i % 3 === 1 ? 0xffd166 : 0xff7b1c);
      this.allocSparkStreak(
        x + (Math.random() - 0.5) * 0.28,
        y + 0.26 + Math.random() * 0.24,
        z + (Math.random() - 0.5) * 0.28,
        Math.cos(ang) * spd,
        (3.8 + Math.random() * 4.6) * (0.8 + str * 0.35),
        Math.sin(ang) * spd,
        col,
        0.24 + Math.random() * 0.18,
        0.72 + Math.random() * 0.62,
        0.078
      );
    }

    // 3. Realistic billowing tire-scuff / friction smoke curling from contact point
    const cloudCount = bash ? 5 : intensity >= 5.0 ? 4 : 2;
    for (let i = 0; i < cloudCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * 2.0;
      this.spawnCloud(
        x + Math.cos(ang) * 0.24,
        y + 0.20,
        z + Math.sin(ang) * 0.24,
        Math.cos(ang) * spd,
        1.1 + Math.random() * 1.1,
        Math.sin(ang) * spd,
        bash ? 0xdbf4ff : 0xebeff4,
        bash ? 0xa5d8f3 : 0xa3b1c0,
        0.52 + str * 0.22,
        1.65 + str * 0.65,
        0.48 + Math.random() * 0.22,
        bash ? 0.50 : 0.42,
        2.6,
        1.35,
        0.0
      );
    }

    // 4. Soft atmospheric shockwave ring on medium/hard slams & Shield Bash
    if (bash || intensity >= 4.2) {
      this.spawnLandingRing(x, y - 0.28, z, bash ? 0x7dd3fc : 0xf2e4cc);
    }
  }

  public spawnWallSparks(x: number, y: number, z: number, nx: number, nz: number, count = 6) {
    for (let i = 0; i < count; i++) {
      const vx = nx * (3.8 + Math.random() * 5.2) + (Math.random() - 0.5) * 4.2;
      const vy = 2.4 + Math.random() * 3.8;
      const vz = nz * (3.8 + Math.random() * 5.2) + (Math.random() - 0.5) * 4.2;
      this.allocSparkStreak(x, y, z, vx, vy, vz, i % 2 === 0 ? 0xffdf7a : 0xff7b1c, 0.22 + Math.random() * 0.14, 0.72, 0.072);
    }
    this.spawnCloud(
      x, y + 0.1, z,
      nx * 1.8, 1.0, nz * 1.8,
      0xd8dee6, 0x9aa6b5,
      0.48, 1.45, 0.48, 0.36, 2.8, 1.1, 0.0
    );
  }

  public spawnCloud(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    colorStartHex: number, colorEndHex: number,
    sizeStart: number, sizeEnd: number,
    maxLife: number, maxAlpha = 0.55, drag = 2.4, buoyancy = 1.6,
    heat = 0.0
  ) {
    const idx = this.cloudCursor;
    this.cloudCursor = (this.cloudCursor + 1) % CLOUD_COUNT;
    const c = this.clouds[idx];
    c.active = true;
    c.life = 0;
    c.maxLife = maxLife;
    c.x = x; c.y = y; c.z = z;
    c.vx = vx; c.vy = vy; c.vz = vz;
    c.drag = drag;
    c.buoyancy = buoyancy;
    c.sizeStart = sizeStart;
    c.sizeEnd = sizeEnd;
    c.maxAlpha = maxAlpha;
    c.rot = Math.random() * Math.PI * 2;
    c.rotSpd = (Math.random() - 0.5) * 1.65;
    c.seed = Math.random() * 100.0;
    c.heat = heat;
    const [r0, g0, b0] = hexToSrgb(colorStartHex);
    const [r1, g1, b1] = hexToSrgb(colorEndHex);
    c.r0 = r0; c.g0 = g0; c.b0 = b0;
    c.r1 = r1; c.g1 = g1; c.b1 = b1;
  }

  public spawnRocketTrail(x: number, y: number, z: number, vx = 0, vz = 0) {
    // Dense billowing semi-realistic rocket contrail smoke with hot nozzle core cooling to silvery smoke
    this.spawnCloud(
      x + (Math.random() - 0.5) * 0.14,
      y + (Math.random() - 0.5) * 0.14,
      z + (Math.random() - 0.5) * 0.14,
      vx + (Math.random() - 0.5) * 1.1,
      0.55 + Math.random() * 0.6,
      vz + (Math.random() - 0.5) * 1.1,
      0xe5eaef, 0xb8c2ce,
      0.52, 1.85,
      0.58 + Math.random() * 0.22, 0.56, 2.8, 1.35, 0.52
    );
    if (Math.random() < 0.55) {
      this.allocSparkStreak(
        x, y, z,
        vx * 0.6 + (Math.random() - 0.5) * 2.6,
        0.9 + Math.random() * 1.3,
        vz * 0.6 + (Math.random() - 0.5) * 2.6,
        Math.random() < 0.5 ? 0xffd166 : 0xff6b24,
        0.16, 0.58, 0.066
      );
    }
  }

  public spawnFuseSparks(x: number, y: number, z: number) {
    this.allocSparkStreak(
      x, y, z,
      (Math.random() - 0.5) * 3.6,
      2.2 + Math.random() * 2.8,
      (Math.random() - 0.5) * 3.6,
      Math.random() < 0.5 ? 0xfff0a0 : 0xff7b1c,
      0.16 + Math.random() * 0.08,
      0.48, 0.062
    );
    if (Math.random() < 0.42) {
      this.spawnCloud(x, y + 0.05, z, (Math.random() - 0.5) * 0.6, 1.3, (Math.random() - 0.5) * 0.6, 0xd1d8e0, 0x7c8796, 0.26, 0.92, 0.50, 0.42, 2.2, 1.9, 0.0);
    }
  }

  public spawnExplosion(x: number, y: number, z: number, groundY: number, scale = 1.0) {
    // 1. Expanding turbulent incandescent fireball core (lifted cleanly above asphalt with soft bottom fade!)
    const fb = this.fireballs[this.fireballCursor];
    this.fireballCursor = (this.fireballCursor + 1) % this.fireballs.length;
    fb.active = true;
    fb.life = 0;
    fb.maxLife = 0.34 * Math.max(0.85, scale);
    fb.baseScale = 0.42 * scale;
    fb.endScale = 1.65 * scale;
    fb.mesh.position.set(x, y + 0.85 * scale, z);
    fb.mesh.scale.setScalar(fb.baseScale);
    fb.mat.uniforms.uProgress.value = 0;
    fb.mesh.visible = true;

    // 2. Soft ground blast pressure-wave
    this.spawnLandingRing(x, groundY + 0.08, z, 0xff9238);

    // 3. Billowing dark charcoal soot clouds with glowing fiery-orange cores!
    const smokeCount = Math.round(14 * Math.min(1.4, scale));
    for (let i = 0; i < smokeCount; i++) {
      const ang = (i / smokeCount) * Math.PI * 2 + Math.random() * 0.45;
      const spd = (2.0 + Math.random() * 4.2) * scale;
      const isHot = i % 2 === 0;
      this.spawnCloud(
        x + Math.cos(ang) * 0.35 * scale,
        y + 0.22 + Math.random() * 0.45,
        z + Math.sin(ang) * 0.35 * scale,
        Math.cos(ang) * spd,
        (2.4 + Math.random() * 3.4) * scale,
        Math.sin(ang) * spd,
        isHot ? 0x525a66 : 0x383f4a,
        isHot ? 0x262b33 : 0x1e242c,
        0.95 * scale,
        (3.1 + Math.random() * 1.3) * scale,
        0.85 + Math.random() * 0.55,
        isHot ? 0.78 : 0.68,
        2.3,
        2.5,
        isHot ? 0.95 : 0.22
      );
    }

    // 4. High-velocity incandescent molten ember streaks
    for (let i = 0; i < 18; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (5.5 + Math.random() * 8.5) * scale;
      this.allocSparkStreak(
        x, y + 0.35, z,
        Math.cos(ang) * spd,
        4.4 + Math.random() * 6.0,
        Math.sin(ang) * spd,
        i % 3 === 0 ? 0xfff5c0 : i % 3 === 1 ? 0xff7b1c : 0xe63946,
        0.34 + Math.random() * 0.24,
        0.95, 0.088
      );
    }

    // 5. Flying debris planks for physical weight
    const debrisCount = Math.min(8, Math.round(6 * scale));
    for (let i = 0; i < debrisCount; i++) {
      const idx = this.plankCursor;
      this.plankCursor = (this.plankCursor + 1) % PLANK_COUNT;
      const p = this.planks[idx];
      const ang = Math.random() * Math.PI * 2;
      const spd = (5.0 + Math.random() * 7.5) * scale;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.62 + Math.random() * 0.28;
      p.groundY = groundY + 0.08;
      p.x = x; p.y = y + 0.4; p.z = z;
      p.vx = Math.cos(ang) * spd;
      p.vy = 5.5 + Math.random() * 6.5;
      p.vz = Math.sin(ang) * spd;
      p.ax = Math.random() * 6; p.ay = Math.random() * 6; p.az = Math.random() * 6;
      p.rx = (Math.random() - 0.5) * 22; p.ry = (Math.random() - 0.5) * 22; p.rz = (Math.random() - 0.5) * 22;
      p.sx = 0.65 + Math.random() * 0.45; p.sy = 0.65; p.sz = 0.65 + Math.random() * 0.45;
    }
  }

  public spawnOilSplash(x: number, y: number, z: number, count = 8) {
    const puffs = Math.min(8, count);
    for (let i = 0; i < puffs; i++) {
      const ang = (i / puffs) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 2.0 + Math.random() * 2.8;
      this.spawnCloud(
        x + Math.cos(ang) * 0.25,
        y + 0.16,
        z + Math.sin(ang) * 0.25,
        Math.cos(ang) * spd,
        1.3 + Math.random() * 1.4,
        Math.sin(ang) * spd,
        i % 3 === 0 ? 0x3b354c : 0x252d3a,
        0x151b24,
        0.52, 1.65,
        0.54 + Math.random() * 0.18,
        0.58,
        2.6, 0.75, 0.0
      );
    }
  }

  public spawnElectricBurst(x: number, y: number, z: number, count = 14) {
    this.spawnLandingRing(x, y + 0.08, z, 0x93c5fd);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 4.2 + Math.random() * 6.5;
      this.allocSparkStreak(
        x + (Math.random() - 0.5) * 0.7,
        y + 0.35 + Math.random() * 1.1,
        z + (Math.random() - 0.5) * 0.7,
        Math.cos(ang) * spd,
        2.6 + Math.random() * 4.4,
        Math.sin(ang) * spd,
        i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0x7dd3fc : 0xfef08a,
        0.22 + Math.random() * 0.16,
        0.92, 0.082
      );
    }
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      this.spawnCloud(
        x + Math.cos(ang) * 0.4,
        y + 0.45,
        z + Math.sin(ang) * 0.4,
        Math.cos(ang) * 2.2,
        1.9 + Math.random() * 1.5,
        Math.sin(ang) * 2.2,
        0xe4eff8, 0x94a3b8,
        0.75, 2.3,
        0.68, 0.54, 2.3, 2.1, 0.0
      );
    }
  }

  public spawnSaltSpark(x: number, y: number, z: number) {
    this.allocSparkStreak(
      x + (Math.random() - 0.5) * 1.4,
      y + 0.4 + Math.random() * 0.9,
      z + (Math.random() - 0.5) * 1.4,
      (Math.random() - 0.5) * 3.2,
      1.6 + Math.random() * 2.0,
      (Math.random() - 0.5) * 3.2,
      Math.random() < 0.45 ? 0xfef08a : 0xbae6fd,
      0.16 + Math.random() * 0.1,
      0.55, 0.068
    );
  }

  public spawnShieldShatter(x: number, y: number, z: number) {
    this.spawnLandingRing(x, y + 0.2, z, 0x67e8f9);
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const spd = 5.0 + Math.random() * 4.5;
      this.allocSparkStreak(
        x + Math.cos(ang) * 0.8,
        y + 0.5 + Math.random() * 0.8,
        z + Math.sin(ang) * 0.8,
        Math.cos(ang) * spd,
        2.8 + Math.random() * 3.6,
        Math.sin(ang) * spd,
        i % 2 === 0 ? 0x67e8f9 : 0xe0f2fe,
        0.28 + Math.random() * 0.18,
        0.95, 0.082
      );
    }
    this.spawnCloud(x, y + 0.6, z, 0, 1.4, 0, 0xdbf4ff, 0x93c5fd, 1.3, 3.0, 0.44, 0.42, 2.8, 1.2, 0.0);
  }

  public spawnBoostIgnition(x: number, y: number, z: number, colorHex = 0x38bdf8, fx = 0, fz = 0) {
    // Semi-realistic nitro/turbo ignition: soft air-pressure gust + REAL billowing hot exhaust smoke (zero sparks!)
    this.spawnLandingRing(x, y + 0.08, z, colorHex);
    const hasDir = Math.hypot(fx, fz) > 0.1;
    for (let i = 0; i < 7; i++) {
      const spreadX = (Math.random() - 0.5) * 2.2 - (hasDir ? fx * (2.6 + Math.random() * 2.6) : 0);
      const spreadZ = (Math.random() - 0.5) * 2.2 - (hasDir ? fz * (2.6 + Math.random() * 2.6) : 0);
      this.spawnCloud(
        x + (Math.random() - 0.5) * 0.65,
        y + 0.22 + Math.random() * 0.20,
        z + (Math.random() - 0.5) * 0.65,
        spreadX,
        0.85 + Math.random() * 0.85,
        spreadZ,
        0xeaf0f5, 0xb6c2cf,
        0.54, 1.95,
        0.52 + Math.random() * 0.20,
        0.38,
        2.8,
        1.40,
        i < 2 ? 0.24 : 0.0
      );
    }
  }

  public spawnSporePuff(x: number, y: number, z: number, count = 4) {
    for (let i = 0; i < count; i++) {
      this.spawnCloud(
        x + (Math.random() - 0.5) * 1.4,
        y + 0.35 + Math.random() * 0.6,
        z + (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.8,
        0.6 + Math.random() * 0.9,
        (Math.random() - 0.5) * 1.8,
        0x84cc16, 0xa3e635,
        0.85, 2.45,
        0.85 + Math.random() * 0.4, 0.46, 1.8, 1.0, 0.0
      );
    }
  }

  public spawnSnowBurst(x: number, y: number, z: number, count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 3.0 + Math.random() * 4.5;
      this.spawnCloud(
        x, y + 0.35, z,
        Math.cos(ang) * spd,
        2.2 + Math.random() * 2.6,
        Math.sin(ang) * spd,
        0xf8fcff, 0xd2e9ff,
        0.72, 2.35,
        0.66 + Math.random() * 0.25, 0.65, 2.6, -1.4, 0.0
      );
    }
  }

  public update(dt: number) {
    let skidAlphaDirty = false;
    for (let i = 0; i < SKID_SEG_COUNT; i++) {
      const s = this.skids[i];
      if (!s.active) continue;
      s.life -= dt;
      const v0 = i * 4;
      if (s.life <= 0) {
        s.active = false;
        this.skidAlphaAttr.setX(v0, 0);
        this.skidAlphaAttr.setX(v0 + 1, 0);
        this.skidAlphaAttr.setX(v0 + 2, 0);
        this.skidAlphaAttr.setX(v0 + 3, 0);
        skidAlphaDirty = true;
      } else if (s.life < 2.0) {
        const fade = Math.max(0, s.life / 2.0);
        const a0 = s.aStart * fade;
        const a1 = s.aEnd * fade;
        this.skidAlphaAttr.setX(v0, a0);
        this.skidAlphaAttr.setX(v0 + 1, a0);
        this.skidAlphaAttr.setX(v0 + 2, a1);
        this.skidAlphaAttr.setX(v0 + 3, a1);
        skidAlphaDirty = true;
      }
    }
    if (skidAlphaDirty) this.skidAlphaAttr.needsUpdate = true;

    // Update soft atmospheric pressure-wave rings
    for (const r of this.rings) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const u = r.life / r.maxLife;
      const easeOut = 1 - Math.pow(1 - u, 1.8);
      r.mesh.scale.setScalar(r.baseScale + (r.endScale - r.baseScale) * easeOut);
      r.mat.uniforms.uProgress.value = u;
      r.mat.uniforms.uOpacity.value = r.maxOpacity * Math.pow(1 - u, 1.85);
    }

    // Update billowing camera-billboarded soft water-mist & fine-spray clouds
    let sprayDirty = false;
    for (let i = 0; i < WATER_SPRAY_COUNT; i++) {
      const s = this.sprays[i];
      if (!s.active) continue;
      sprayDirty = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.sprayMesh.setMatrixAt(i, this.zeroMat);
        this.sprayAlphaAttr.setX(i, 0);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy -= 7.2 * dt;
      s.vx *= Math.max(0, 1 - 2.6 * dt);
      s.vz *= Math.max(0, 1 - 2.6 * dt);
      s.rot += s.rotSpd * dt;
      const u = s.life / s.maxLife;
      const fadeIn = Math.min(1, u / 0.16);
      const fadeOut = 1 - u * u;
      const alpha = s.maxAlpha * fadeIn * fadeOut;

      const sc = s.sizeStart + (s.sizeEnd - s.sizeStart) * Math.pow(u, 0.72);
      this.dummyObj.position.set(s.x, s.y, s.z);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.setScalar(sc);
      this.dummyObj.updateMatrix();
      this.sprayMesh.setMatrixAt(i, this.dummyObj.matrix);
      this.sprayAlphaAttr.setX(i, alpha);
      this.sprayRotAttr.setX(i, s.rot);
    }
    if (sprayDirty) {
      this.sprayMesh.instanceMatrix.needsUpdate = true;
      this.sprayAlphaAttr.needsUpdate = true;
      this.sprayRotAttr.needsUpdate = true;
    }

    // Update soft directional V-feather tire wakes on water surface
    let wakeDirty = false;
    for (let i = 0; i < WATER_WAKE_COUNT; i++) {
      const w = this.wakes[i];
      if (!w.active) continue;
      wakeDirty = true;
      w.life += dt;
      if (w.life >= w.maxLife) {
        w.active = false;
        this.wakeMesh.setMatrixAt(i, this.zeroMat);
        this.wakeAlphaAttr.setX(i, 0);
        continue;
      }
      const u = w.life / w.maxLife;
      const fadeIn = Math.min(1, u / 0.12);
      const fadeOut = 1 - u * u;
      const alpha = w.maxAlpha * fadeIn * fadeOut;
      this.dummyObj.position.set(w.x, w.y, w.z);
      this.dummyObj.rotation.set(0, w.heading, 0);
      this.dummyObj.scale.set(w.baseW * (0.85 + u * 0.80), 1, w.baseL * (0.88 + u * 0.45));
      this.dummyObj.updateMatrix();
      this.wakeMesh.setMatrixAt(i, this.dummyObj.matrix);
      this.wakeAlphaAttr.setX(i, alpha);
    }
    if (wakeDirty) {
      this.wakeMesh.instanceMatrix.needsUpdate = true;
      this.wakeAlphaAttr.needsUpdate = true;
    }

    // Update tumbling crate & explosion debris planks
    let plankDirty = false;
    for (let i = 0; i < PLANK_COUNT; i++) {
      const p = this.planks[i];
      if (!p.active) continue;
      plankDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.plankMesh.setMatrixAt(i, this.zeroMat);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 22.0 * dt;
      if (p.y < p.groundY && p.vy < 0) {
        p.y = p.groundY;
        p.vy = -p.vy * 0.42;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
      p.ax += p.rx * dt;
      p.ay += p.ry * dt;
      p.az += p.rz * dt;
      const u = p.life / p.maxLife;
      const fade = u > 0.65 ? Math.max(0.01, (1 - u) / 0.35) : 1.0;
      this.dummyObj.position.set(p.x, p.y, p.z);
      this.dummyObj.rotation.set(p.ax, p.ay, p.az);
      this.dummyObj.scale.set(p.sx * fade, p.sy * fade, p.sz * fade);
      this.dummyObj.updateMatrix();
      this.plankMesh.setMatrixAt(i, this.dummyObj.matrix);
    }
    if (plankDirty) this.plankMesh.instanceMatrix.needsUpdate = true;

    // Update procedural domain-warped volumetric billowing smoke clouds
    let cloudDirty = false;
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const c = this.clouds[i];
      if (!c.active) continue;
      cloudDirty = true;
      c.life += dt;
      if (c.life >= c.maxLife) {
        c.active = false;
        this.cloudMesh.setMatrixAt(i, this.zeroMat);
        this.cloudAlphaAttr.setX(i, 0);
        continue;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      const damp = Math.max(0, 1 - c.drag * dt);
      c.vx *= damp;
      c.vz *= damp;
      c.vy += (c.buoyancy - c.vy * c.drag * 0.45) * dt;
      c.rot += c.rotSpd * dt;

      const u = c.life / c.maxLife;
      const fadeIn = Math.min(1, u / 0.14);
      const fadeOut = (1 - u) * (1 - u * 0.35);
      const alpha = c.maxAlpha * fadeIn * fadeOut;
      const sc = c.sizeStart + (c.sizeEnd - c.sizeStart) * Math.pow(u, 0.68);
      const cr = c.r0 + (c.r1 - c.r0) * u;
      const cg = c.g0 + (c.g1 - c.g0) * u;
      const cb = c.b0 + (c.b1 - c.b0) * u;

      this.dummyObj.position.set(c.x, c.y, c.z);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.setScalar(sc);
      this.dummyObj.updateMatrix();
      this.cloudMesh.setMatrixAt(i, this.dummyObj.matrix);
      this.cloudAlphaAttr.setX(i, alpha);
      this.cloudRotAttr.setX(i, c.rot);
      this.cloudAgeAttr.setX(i, u);
      this.cloudSeedAttr.setX(i, c.seed);
      this.cloudHeatAttr.setX(i, c.heat);
      this.cloudColorAttr.setXYZ(i, cr, cg, cb);
    }
    if (cloudDirty) {
      this.cloudMesh.instanceMatrix.needsUpdate = true;
      this.cloudAlphaAttr.needsUpdate = true;
      this.cloudRotAttr.needsUpdate = true;
      this.cloudAgeAttr.needsUpdate = true;
      this.cloudSeedAttr.needsUpdate = true;
      this.cloudHeatAttr.needsUpdate = true;
      this.cloudColorAttr.needsUpdate = true;
    }

    // Update expanding turbulent blast fireballs
    for (const fb of this.fireballs) {
      if (!fb.active) continue;
      fb.life += dt;
      if (fb.life >= fb.maxLife) {
        fb.active = false;
        fb.mesh.visible = false;
        continue;
      }
      const u = fb.life / fb.maxLife;
      fb.mat.uniforms.uProgress.value = u;
      const sc = fb.baseScale + (fb.endScale - fb.baseScale) * Math.pow(u, 0.55);
      fb.mesh.scale.setScalar(sc);
    }

    // Update additive impact starburst flashes
    for (const fl of this.impactFlashes) {
      if (!fl.active) continue;
      fl.life += dt;
      if (fl.life >= fl.maxLife) {
        fl.active = false;
        fl.sprite.visible = false;
        continue;
      }
      const u = fl.life / fl.maxLife;
      const easeOut = 1 - Math.pow(1 - u, 2.4);
      const sc = fl.sizeStart + (fl.sizeEnd - fl.sizeStart) * easeOut;
      fl.sprite.scale.setScalar(sc);
      fl.mat.rotation += fl.rotSpd * dt;
      fl.mat.opacity = Math.max(0, (1 - u * u) * 0.92);
    }

    // Update velocity-aligned tapered incandescent spark filaments
    let streakDirty = false;
    for (let i = 0; i < SPARK_STREAK_COUNT; i++) {
      const s = this.sparkStreaks[i];
      if (!s.active) continue;
      streakDirty = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.sparkStreakMesh.setMatrixAt(i, this.zeroMat);
        this.sparkAlphaAttr.setX(i, 0);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy -= s.gravity * dt;
      const damp = Math.max(0, 1 - s.drag * dt);
      s.vx *= damp;
      s.vz *= damp;

      const u = s.life / s.maxLife;
      const alpha = Math.pow(Math.max(0, 1 - u), 1.25);

      this.dummyObj.position.set(s.x, s.y, s.z);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.setScalar(1);
      this.dummyObj.updateMatrix();
      this.sparkStreakMesh.setMatrixAt(i, this.dummyObj.matrix);
      this.sparkVelAttr.setXYZ(i, s.vx, s.vy, s.vz);
      this.sparkColAttr.setXYZ(i, s.r, s.g, s.b);
      this.sparkAlphaAttr.setX(i, alpha);
      this.sparkSizeAttr.setXY(i, s.width * (0.55 + 0.45 * alpha), s.len);
    }
    if (streakDirty) {
      this.sparkStreakMesh.instanceMatrix.needsUpdate = true;
      this.sparkVelAttr.needsUpdate = true;
      this.sparkColAttr.needsUpdate = true;
      this.sparkAlphaAttr.needsUpdate = true;
      this.sparkSizeAttr.needsUpdate = true;
    }
  }

  public clear() {
    this.skidAnchors.clear();
    for (let i = 0; i < SKID_SEG_COUNT; i++) {
      this.skids[i].active = false;
      const v0 = i * 4;
      this.skidAlphaAttr.setX(v0, 0);
      this.skidAlphaAttr.setX(v0 + 1, 0);
      this.skidAlphaAttr.setX(v0 + 2, 0);
      this.skidAlphaAttr.setX(v0 + 3, 0);
    }
    this.skidAlphaAttr.needsUpdate = true;
    for (let i = 0; i < PLANK_COUNT; i++) {
      this.planks[i].active = false;
      this.plankMesh.setMatrixAt(i, this.zeroMat);
    }
    this.plankMesh.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (let i = 0; i < WATER_SPRAY_COUNT; i++) {
      this.sprays[i].active = false;
      this.sprayMesh.setMatrixAt(i, this.zeroMat);
      this.sprayAlphaAttr.setX(i, 0);
    }
    this.sprayMesh.instanceMatrix.needsUpdate = true;
    this.sprayAlphaAttr.needsUpdate = true;
    for (let i = 0; i < WATER_WAKE_COUNT; i++) {
      this.wakes[i].active = false;
      this.wakeMesh.setMatrixAt(i, this.zeroMat);
      this.wakeAlphaAttr.setX(i, 0);
    }
    this.wakeMesh.instanceMatrix.needsUpdate = true;
    this.wakeAlphaAttr.needsUpdate = true;
    for (let i = 0; i < CLOUD_COUNT; i++) {
      this.clouds[i].active = false;
      this.cloudMesh.setMatrixAt(i, this.zeroMat);
      this.cloudAlphaAttr.setX(i, 0);
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
    this.cloudAlphaAttr.needsUpdate = true;
    for (const fb of this.fireballs) {
      fb.active = false;
      fb.mesh.visible = false;
    }
    for (const fl of this.impactFlashes) {
      fl.active = false;
      fl.sprite.visible = false;
    }
    for (let i = 0; i < SPARK_STREAK_COUNT; i++) {
      this.sparkStreaks[i].active = false;
      this.sparkStreakMesh.setMatrixAt(i, this.zeroMat);
      this.sparkAlphaAttr.setX(i, 0);
    }
    this.sparkStreakMesh.instanceMatrix.needsUpdate = true;
    this.sparkAlphaAttr.needsUpdate = true;
  }

  public dispose() {
    if (this.group.parent) this.group.parent.remove(this.group);
    this.skidGeo.dispose();
    this.ringGeo.dispose();
    this.plankGeo.dispose();
    this.sprayGeo.dispose();
    this.wakeGeo.dispose();
    this.cloudGeo.dispose();
    this.fireballGeo.dispose();
    this.sparkStreakGeo.dispose();
    this.skidTex.dispose();
    this.sprayTex.dispose();
    this.wakeTex.dispose();
    this.impactStarTex.dispose();
    (this.skidMesh.material as THREE.Material).dispose();
    (this.plankMesh.material as THREE.Material).dispose();
    (this.sprayMesh.material as THREE.Material).dispose();
    (this.wakeMesh.material as THREE.Material).dispose();
    (this.cloudMesh.material as THREE.Material).dispose();
    (this.sparkStreakMesh.material as THREE.Material).dispose();
    for (const r of this.rings) r.mat.dispose();
    for (const fb of this.fireballs) fb.mat.dispose();
    for (const fl of this.impactFlashes) fl.mat.dispose();
  }
}
