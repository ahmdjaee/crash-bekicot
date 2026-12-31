// Custom Arcade Kart Physics & Rig Animator for Crash Bekicot (Rogue Engine, -Z forward convention)
import * as THREE from "three";
import { CharacterDef, CharacterStat, combineKartStats, getVehicleById, ItemType, PhysicsTuning, VehicleDef } from "./BekicotConfig";
import { LaunchZone, TrackSplineData } from "./TrackSpline";

export interface KartInput {
  steer: number; // -1 (left) .. +1 (right)
  gas: boolean;
  brake: boolean;
  drift: boolean;
  throttle?: number; // optional analog 0..1 (defaults to gas ? 1 : 0)
  brakeAmt?: number; // optional analog 0..1 (defaults to brake ? 1 : 0)
  analogSteer?: boolean; // snappier steering filter when using analog thumbstick
}

export interface KartRigRefs {
  root: THREE.Object3D;
  bodyPivot: THREE.Object3D | null;
  driverGroup: THREE.Object3D | null;
  driverBaseY: number;
  torsoPivot: THREE.Object3D | null;
  shellPivot: THREE.Object3D | null;
  steerWheelSpin: THREE.Object3D | null;
  headRig: THREE.Object3D | null;
  eyeStalkL: THREE.Object3D | null;
  eyeStalkR: THREE.Object3D | null;
  eyeballL: THREE.Object3D | null;
  eyeballR: THREE.Object3D | null;
  scarfTail: THREE.Object3D | null;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  flames: THREE.Mesh[];
  flameUniforms: {
    uTime: { value: number };
    uColor: { value: THREE.Color };
    uIntensity: { value: number };
    uLength: { value: number };
  }[];
  shieldDome: THREE.Mesh | null;
  shieldUniforms: {
    uTime: { value: number };
    uOpacity: { value: number };
    uPulse: { value: number };
  } | null;
  turboPods: THREE.Group[];
  shockArcs: THREE.Group | null;
  blobShadow: THREE.Mesh | null;
  waterSplash: {
    group: THREE.Group;
    uniforms: {
      uTime: { value: number };
      uIntensity: { value: number };
      uSpeed: { value: number };
      uDrift: { value: number };
    };
    intensity: number;
  } | null;
}

export interface KartPhysicsCallbacks {
  onBoost?: (kart: KartState, source: "drift" | "pad" | "trick" | "jump" | "start" | "item", tier?: number) => void;
  onChargeTier?: (kart: KartState, tier: number) => void;
  onJump?: (kart: KartState) => void;
  onAirTrick?: (kart: KartState) => void;
  onWallHit?: (kart: KartState, impactSpeed: number, hard?: boolean, nx?: number, nz?: number) => void;
  onKartBump?: (a: KartState, b: KartState, impact: number, midX: number, midY: number, midZ: number, bash?: boolean) => void;
  onDust?: (x: number, y: number, z: number, color: number, vx: number, vz: number) => void;
  onTireSmoke?: (x: number, y: number, z: number, color: number, vx: number, vz: number, intensity?: number) => void;
  onExhaustSmoke?: (x: number, y: number, z: number, vx: number, vz: number, dark?: boolean) => void;
  onSpark?: (x: number, y: number, z: number, color: number, vx?: number, vy?: number, vz?: number) => void;
  onSkidPoint?: (kartId: string, side: 0 | 1 | 2 | 3, x: number, y: number, z: number, colorHex: number, alpha: number, width: number) => void;
  onSkidBreak?: (kartId: string) => void;
  onLand?: (kart: KartState, impactVy: number) => void;
  onLandingRing?: (x: number, y: number, z: number, color: number) => void;
  onWaterSplash?: (kart: KartState, x: number, y: number, z: number) => void;
  onWaterSpray?: (x: number, y: number, z: number, vx: number, vy: number, vz: number, intensity: number) => void;
  onWaterWake?: (x: number, y: number, z: number, heading: number, intensity?: number) => void;
  onSaltSpark?: (x: number, y: number, z: number) => void;
  onLapComplete?: (kart: KartState, newLap: number) => void;
}

export interface KartState {
  id: string;
  name: string;
  isPlayer: boolean;
  char: CharacterDef;
  vehicle: VehicleDef;
  combinedStat: CharacterStat;
  mass: number;
  scale: number;
  rig: KartRigRefs;

  // Spatial & motion (-Z local forward: fwd = (-sin heading, 0, -cos heading))
  pos: THREE.Vector3;
  heading: number;
  speed: number;
  lateral: number;
  lastIdx: number;
  prevIdx: number;

  // Vertical / Ramp / Air Trick
  gy: number;
  worldY: number;
  airY: number;
  vy: number;
  airTime: number;
  grounded: boolean;
  slope: number;
  launchCd: number;
  lzIn: LaunchZone | null;
  airTricked: boolean;
  trickSpin: number;

  // Drift & Boost
  drifting: boolean;
  driftDir: number;
  driftLockedDir: boolean;
  lastSteerDir: number;
  driftOffset: number;
  driftYaw: number;
  charge: number;
  chargeLv: number;
  hopT: number;
  prevDriftInp: boolean;
  boostTime: number;
  boostPower: number;
  padCd: number;

  // Status & Items
  spinTime: number;
  spinDur: number;
  spinDir: number;
  spinKind: "oil" | "heavy" | "flood";
  spinVisualYaw: number;
  shieldTime: number;
  shockTime: number;
  sporeTime: number;
  hazardCd: number;
  item: ItemType | null;
  itemCharges: number;
  roulette: number;
  missileWarn: number;
  wrongWay: boolean;
  wrongWayTimer: number;
  onIce: boolean;
  inWater: boolean;
  inTunnel: boolean;
  onBridge: boolean;

  // Collision / Suspension / Visual animation
  hitWall: number;
  wallSndT: number;
  bumpCd: number;
  bumpSnd: number;
  bumpVx: number;
  bumpVz: number;
  suspY: number;
  suspV: number;
  roll: number;
  rollV: number;
  pitchV: number;
  lean: number;
  landSquash: number;
  steerS: number;
  wheelSpin: number;
  skidT: number;
  sqX: number;
  sqY: number;
  sqZ: number;
  blinkT: number;
  blinkOpenT: number;
  emoteKind: "none" | "select" | "cheer" | "taunt" | "hurt" | "trick";
  emoteTimer: number;
  emoteDur: number;

  // Expressive spring-driven character physics state (torso G-force, head inertia, floppy eyestalks!)
  prevSpeed: number;
  torsoPitch: number;
  torsoPitchV: number;
  torsoRoll: number;
  torsoRollV: number;
  torsoYaw: number;
  stalkPitch: number;
  stalkPitchV: number;
  stalkRoll: number;
  stalkRollV: number;
  shellBounce: number;
  shellBounceV: number;

  // Race progress
  lap: number;
  halfPassed: boolean;
  progress: number;
  rank: number;
  lapStartTime: number;
  bestLap: number | null;
  finishTime: number | null;

  // AI fields
  seed: number;
  aiLane: number;
  laneLap: number;
  laneVar: number;
  startDelay: number;
  aiTop: number | null;
  aiBoostMul: number;
  aiDriftCd: number;
  aiItemT: number;
  errCd: number;
  errT: number;
}

const TIRE_WATER_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uSpeed;
  uniform float uDrift;
  attribute float aSide;
  varying vec2 vUv;
  varying float vSide;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  void main() {
    vUv = uv;
    vSide = aSide;
    vec3 p = position;

    // Smooth dynamic liquid arc growth with speed & drift, plus organic fluttering ripple along outer crest
    float u = uv.y;
    float lift = 0.55 + 0.58 * uIntensity;
    p.y *= lift;
    p.x += aSide * u * (0.28 * uIntensity + uDrift * aSide * 0.25);
    p.z += u * (0.45 * uIntensity);

    // Subtle multi-wave fluid flutter so the water sheet feels alive & liquid, never rigid
    float flt1 = sin(u * 10.0 - uTime * (14.0 + uSpeed * 8.0) + uv.x * 5.0 + aSide * 2.1);
    float flt2 = cos(u * 17.0 - uTime * (19.0 + uSpeed * 10.0) - uv.x * 7.0);
    float env = u * u * 0.11 * uIntensity;
    p.x += aSide * flt1 * env;
    p.y += flt2 * env * 0.85;

    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const TIRE_WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uSpeed;
  varying vec2 vUv;
  varying float vSide;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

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
  float fbm(vec2 p) {
    float v = noise(p) * 0.52;
    v += noise(p * 2.15 + vec2(4.2, 1.7)) * 0.30;
    v += noise(p * 4.45 + vec2(1.9, 6.8)) * 0.18;
    return v;
  }

  void main() {
    float u = vUv.y; // 0 = tire waterline root, 1 = dissolving crest/tail
    float v = vUv.x; // 0..1 across curved sheet width
    float scroll = uTime * (3.8 + uSpeed * 3.2);

    // Organic flowing liquid sheet + turbulent foamy breakup along the parabolic splash arc
    vec2 flowUv = vec2(v * 3.4 + vSide * 1.7, u * 2.6 - scroll);
    float warp = (noise(vec2(v * 4.5, u * 3.2 - scroll * 0.72)) - 0.5) * 0.55;
    float nSheet = fbm(flowUv + vec2(warp, 0.0));
    float nFine = fbm(vec2(v * 9.5 - warp * 1.3, u * 7.2 - scroll * 1.45));

    // Smooth parabolic envelope: solid liquid base near tire -> ragged lacy breakup into fine droplets at edges & tail!
    float edgeV = smoothstep(0.0, 0.24, v) * smoothstep(1.0, 0.76, v);
    float rootFade = smoothstep(0.0, 0.11, u);
    float tailFade = smoothstep(1.0, 0.32, u);

    // Threshold rises along u so the sheet organically tears into frothy lacy spray & tiny liquid droplets!
    float breakup = mix(0.24, 0.66, smoothstep(0.18, 0.96, u));
    float liquidMask = smoothstep(breakup - 0.18, breakup + 0.18, nSheet * 0.62 + nFine * 0.48) * edgeV * rootFade;
    // Fine sparkling micro-spray flecks detaching near the upper/outer crest
    float microDroplets = smoothstep(0.68, 0.86, nFine) * smoothstep(0.25, 0.85, u) * smoothstep(1.0, 0.72, u) * edgeV * 0.85;

    float bodyAlpha = clamp(liquidMask * (0.45 + 0.55 * tailFade) + microDroplets, 0.0, 1.0);
    if (bodyAlpha * uIntensity < 0.02) discard;

    // Color gradation: clear sunlit river-aqua liquid core -> bright airy white water foam on crests & spray edges!
    vec3 clearAqua = vec3(0.56, 0.82, 0.86);
    vec3 mistAqua = vec3(0.84, 0.95, 0.97);
    vec3 foamWhite = vec3(0.98, 1.0, 1.0);

    vec3 V = normalize(cameraPosition - vWorldPos);
    float rim = pow(1.0 - abs(dot(normalize(vNormal), V)), 1.8);
    float foamAmt = clamp(smoothstep(0.42, 0.82, nFine + u * 0.36) + rim * 0.35, 0.0, 1.0);
    vec3 col = mix(clearAqua, mistAqua, smoothstep(0.08, 0.65, u));
    col = mix(col, foamWhite, foamAmt * 0.88);

    float finalAlpha = clamp(bodyAlpha * (0.58 + foamAmt * 0.28) * uIntensity, 0.0, 0.84);
    gl_FragColor = vec4(col, finalAlpha);
  }
`;

function buildTireSplashSheetGeo(): THREE.BufferGeometry {
  // Builds 4 sculpted 3D curved parabolic liquid water-curtains (2 full rear rooster-tail fans + 2 low front bow-waves)
  // merged into ONE single ultra-fast draw call attached to each kart!
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const sides: number[] = [];
  const indices: number[] = [];

  const addParabolicFan = (
    side: number,
    ox: number, oy: number, oz: number,
    outDist: number, backDist: number, peakH: number, endH: number,
    wStart: number, wEnd: number, cupDepth: number,
    tiltX: number, uSegs: number, vSegs: number
  ) => {
    const baseVert = positions.length / 3;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      // Smooth parabolic liquid trajectory arching outward, backward, and up then gently dropping
      const cx = ox + side * outDist * Math.pow(u, 0.86);
      const cz = oz + backDist * u;
      const arcY = 4.0 * u * (1.0 - u) * peakH + u * endH;
      const cy = oy + arcY;
      const halfW = (wStart + (wEnd - wStart) * Math.pow(u, 0.78)) * 0.5;

      for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        const vn = v * 2 - 1; // -1 .. +1 across width
        // Sculpted curved liquid bowl cross-section (not a flat card!)
        const cup = (1.0 - vn * vn) * cupDepth * (0.35 + 0.65 * u);
        // Fan ribbon angled so it has rich 3D volume from both rear chase view AND side view!
        const lx = cx + side * (vn * halfW * tiltX + cup * 0.65);
        const ly = cy + vn * halfW * (1.0 - Math.abs(tiltX) * 0.45) + cup * 0.55;
        const lz = cz - vn * halfW * 0.42;

        positions.push(lx, ly, lz);
        normals.push(side * 0.55, 0.72, 0.42);
        uvs.push(v, u);
        sides.push(side);
      }
    }
    const stride = vSegs + 1;
    for (let iu = 0; iu < uSegs; iu++) {
      for (let iv = 0; iv < vSegs; iv++) {
        const a = baseVert + iu * stride + iv;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  };

  for (const side of [-1, 1]) {
    // 1. Primary rear-tire curving outer splash curtain (cleanly seated behind outer tire tread!)
    addParabolicFan(side, side * 1.06, 0.09, 1.15, 1.24, 2.15, 0.62, 0.10, 0.30, 1.18, 0.24, 0.68, 12, 6);
    // 2. Secondary inner crossing rear-tire rooster-tail crest (gives full 3D liquid volume from dead-behind view!)
    addParabolicFan(side, side * 1.05, 0.10, 1.22, 0.78, 2.40, 0.72, 0.14, 0.26, 1.04, 0.20, 0.26, 12, 6);
    // 3. Low front-tire bow-wave spray curl parting water to the sides!
    addParabolicFan(side, side * 0.96, 0.08, -0.92, 0.86, 1.32, 0.32, 0.04, 0.24, 0.78, 0.16, 0.78, 9, 5);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("aSide", new THREE.Float32BufferAttribute(sides, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

let _sharedTireSplashGeo: THREE.BufferGeometry | null = null;
let _sharedAfterburnerGeo: THREE.BufferGeometry | null = null;

// Semi-realistic animated Jet-Afterburner Exhaust Flame Shader (Mach shock-diamonds, white-hot core, Fresnel soft edges!)
const EXHAUST_FLAME_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uLength;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    float t = uv.y; // 0 = anchored flush inside exhaust nozzle (z=-0.45), 1 = soft flickering jet tip
    vec3 p = position;

    // Stretch strictly rearward from the fixed exhaust mouth anchor (z = -0.45) so root NEVER detaches!
    float baseZ = -0.45;
    float dz = (p.z - baseZ) * uLength;
    p.z = baseZ + dz;

    // High-speed turbulent radial jet flutter growing toward the flame tip
    float wob1 = sin(t * 14.0 - uTime * 46.0 + uv.x * 6.2831);
    float wob2 = cos(t * 23.0 - uTime * 62.0 - uv.x * 12.566);
    float radScale = 1.0 + (wob1 * 0.12 + wob2 * 0.07) * t * uIntensity;
    p.x *= radScale;
    p.y *= radScale;
    p.x += sin(t * 8.0 - uTime * 34.0) * 0.025 * t * t;
    p.y += cos(t * 9.0 - uTime * 38.0) * 0.025 * t * t;

    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const EXHAUST_FLAME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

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
    float t = vUv.y; // 0 = nozzle mouth, 1 = tip
    vec3 V = normalize(cameraPosition - vWorldPos);
    // Soft Fresnel core falloff eliminates hard polygonal cone silhouettes!
    float ndv = abs(dot(normalize(vNormal), V));
    float softEdge = pow(ndv, 1.25);

    // High-speed streaming turbulent plasma + Mach shock diamonds
    float n1 = vnoise(vec2(vUv.x * 6.0, t * 4.5 - uTime * 22.0));
    float n2 = vnoise(vec2(vUv.x * 11.0 + 3.1, t * 9.5 - uTime * 34.0));
    float turb = n1 * 0.62 + n2 * 0.38;
    float shockDiamond = pow(max(0.0, sin(t * 18.0 - uTime * 28.0)), 4.0) * (1.0 - t) * 0.42;

    float rootFade = smoothstep(0.0, 0.07, t);
    float tipBreakup = smoothstep(1.0, 0.28 + turb * 0.38, t);
    float alpha = softEdge * rootFade * tipBreakup * (0.68 + turb * 0.36) * uIntensity;
    if (alpha < 0.015) discard;

    // Blinding white-hot nozzle core -> vivid tier-colored jet plasma -> translucent flickering tip
    float coreHot = smoothstep(0.55, 0.02, t) * pow(ndv, 0.7) + shockDiamond;
    vec3 whiteCore = vec3(1.0, 0.98, 0.94);
    vec3 outerJet = mix(uColor * 0.72, uColor * 1.25, turb);
    vec3 col = mix(outerJet, whiteCore, clamp(coreHot * 0.92, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
  }
`;

function buildAfterburnerPlumeGeo(): THREE.BufferGeometry {
  // Smooth 16x10 open tapered paraboloid jet plume matching GLB ExhaustFlame anchor (-0.45 .. +0.52)
  const radSegs = 16;
  const lenSegs = 10;
  const z0 = -0.45;
  const zLen = 0.98;
  const maxR = 0.132;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let il = 0; il <= lenSegs; il++) {
    const t = il / lenSegs;
    const z = z0 + t * zLen;
    // Bulges gently right past exhaust nozzle then tapers organically into a sharp jet plume
    const bulge = Math.sin(Math.min(1, t * 3.8) * Math.PI * 0.5);
    const taper = Math.pow(Math.max(0.001, 1.0 - t), 0.78);
    const r = maxR * (0.76 + 0.32 * bulge) * taper;

    for (let ir = 0; ir <= radSegs; ir++) {
      const u = ir / radSegs;
      const ang = u * Math.PI * 2;
      positions.push(Math.cos(ang) * r, Math.sin(ang) * r, z);
      uvs.push(u, t);
    }
  }
  const stride = radSegs + 1;
  for (let il = 0; il < lenSegs; il++) {
    for (let ir = 0; ir < radSegs; ir++) {
      const a = il * stride + ir;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const SHIELD_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SHIELD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPulse;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  // Crisp procedural hex-lattice energy field pattern
  float hexGrid(vec2 p) {
    p *= 4.8;
    vec2 r = vec2(1.0, 1.7320508);
    vec2 h = r * 0.5;
    vec2 a = mod(p, r) - h;
    vec2 b = mod(p - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
    return smoothstep(0.41, 0.49, d);
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(normalize(vNormal), V)), 2.35);

    // Spherical UV projection for flowing hexagonal plasma grid
    vec3 n = normalize(vLocalPos);
    vec2 suv = vec2(atan(n.z, n.x) * 1.4, asin(clamp(n.y, -1.0, 1.0)) * 2.1);
    float hex = hexGrid(suv + vec2(uTime * 0.35, -uTime * 0.22));
    float scan = pow(max(0.0, sin(vLocalPos.y * 5.2 - uTime * 5.4)), 6.0);

    vec3 deepCyan = vec3(0.04, 0.65, 0.96);
    vec3 hotAqua = vec3(0.58, 0.96, 1.0);
    vec3 col = mix(deepCyan, hotAqua, clamp(fresnel * 0.85 + hex * 0.45 + scan * 0.4, 0.0, 1.0));

    float energy = fresnel * 0.92 + hex * (0.14 + fresnel * 0.55) + scan * 0.26;
    float alpha = clamp(energy * uOpacity * (0.85 + 0.15 * uPulse), 0.0, 0.92);
    if (alpha < 0.015) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

let _sharedShieldGeo: THREE.SphereGeometry | null = null;
let _sharedPodBodyGeo: THREE.CylinderGeometry | null = null;
let _sharedPodCapGeo: THREE.SphereGeometry | null = null;
let _sharedPodMat: THREE.MeshStandardMaterial | null = null;
let _sharedPodGlowMat: THREE.MeshBasicMaterial | null = null;

function createTurboCanisterMesh(): THREE.Group {
  if (!_sharedPodBodyGeo) _sharedPodBodyGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.52, 12);
  if (!_sharedPodCapGeo) _sharedPodCapGeo = new THREE.SphereGeometry(0.14, 10, 8);
  if (!_sharedPodMat) {
    _sharedPodMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.26,
      metalness: 0.72,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.35,
    });
  }
  if (!_sharedPodGlowMat) {
    _sharedPodGlowMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(_sharedPodBodyGeo, _sharedPodMat);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const capF = new THREE.Mesh(_sharedPodCapGeo, _sharedPodMat);
  capF.position.z = -0.26;
  g.add(capF);
  const glowR = new THREE.Mesh(_sharedPodCapGeo, _sharedPodGlowMat);
  glowR.scale.set(0.85, 0.85, 1.5);
  glowR.position.z = 0.30;
  g.add(glowR);
  return g;
}

function createShockArcGroup(): THREE.Group {
  const g = new THREE.Group();
  g.name = "ShockArcs";
  const mat = new THREE.LineBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
  });
  for (let b = 0; b < 3; b++) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 5) * Math.PI * 1.4 + b * 2.1;
      pts.push(new THREE.Vector3(Math.cos(a) * 1.35, 0.5 + (i % 2) * 0.55, Math.sin(a) * 1.35));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    g.add(new THREE.Line(geo, mat));
  }
  g.visible = false;
  return g;
}

export function bindKartRig(root: THREE.Object3D): KartRigRefs {
  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const flames: THREE.Mesh[] = [];
  const flameUniforms: {
    uTime: { value: number };
    uColor: { value: THREE.Color };
    uIntensity: { value: number };
    uLength: { value: number };
  }[] = [];
  let shieldDome: THREE.Mesh | null = null;
  let blobShadow: THREE.Mesh | null = null;

  if (!_sharedAfterburnerGeo) _sharedAfterburnerGeo = buildAfterburnerPlumeGeo();

  root.traverse((child) => {
    if (child.name.startsWith("Wheel")) wheels.push(child);
    if (child.name === "SteerFL" || child.name === "SteerFR") frontSteerPivots.push(child);
    if (child.name.startsWith("ExhaustFlame") && child instanceof THREE.Mesh) {
      const u = {
        uTime: { value: Math.random() * 10 },
        uColor: { value: new THREE.Color(0x38bdf8) },
        uIntensity: { value: 0 },
        uLength: { value: 1 },
      };
      child.geometry = _sharedAfterburnerGeo!;
      child.material = new THREE.ShaderMaterial({
        vertexShader: EXHAUST_FLAME_VERT,
        fragmentShader: EXHAUST_FLAME_FRAG,
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      child.renderOrder = 14;
      child.castShadow = false;
      child.visible = false;
      flames.push(child);
      flameUniforms.push(u);
    }
    if (child.name === "ShieldDome" && child instanceof THREE.Mesh) {
      shieldDome = child;
      child.visible = false;
    }
    if (child.name === "BlobShadow" && child instanceof THREE.Mesh) {
      blobShadow = child;
    }
  });

  // Semi-realistic Fresnel Hex-Plasma Forcefield Shield Dome (clear interior + glowing cyan lattice rim!)
  const shieldUniforms = {
    uTime: { value: Math.random() * 10 },
    uOpacity: { value: 0 },
    uPulse: { value: 1 },
  };
  const shieldShaderMat = new THREE.ShaderMaterial({
    vertexShader: SHIELD_VERT,
    fragmentShader: SHIELD_FRAG,
    uniforms: shieldUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  if (shieldDome) {
    (shieldDome as THREE.Mesh).material = shieldShaderMat;
    (shieldDome as THREE.Mesh).renderOrder = 13;
  } else {
    if (!_sharedShieldGeo) _sharedShieldGeo = new THREE.SphereGeometry(2.18, 24, 18);
    shieldDome = new THREE.Mesh(_sharedShieldGeo, shieldShaderMat);
    shieldDome.name = "ShieldDome";
    shieldDome.position.set(0, 1.15, 0);
    shieldDome.renderOrder = 13;
    shieldDome.visible = false;
    root.add(shieldDome);
  }

  // 3 orbiting N2O Turbo canisters shown when holding Boost x3!
  const turboPods: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const pod = createTurboCanisterMesh();
    pod.visible = false;
    root.add(pod);
    turboPods.push(pod);
  }

  // Crackling electric arcs when struck by Badai Petir!
  const shockArcs = createShockArcGroup();
  root.add(shockArcs);

  // Attached 3D curved liquid tire water-splash curtains (continuous volumetric shader sheets — zero round balls or rigid spikes!)
  if (!_sharedTireSplashGeo) _sharedTireSplashGeo = buildTireSplashSheetGeo();
  const splashUniforms = {
    uTime: { value: Math.random() * 10 },
    uIntensity: { value: 0 },
    uSpeed: { value: 0 },
    uDrift: { value: 0 },
  };
  const splashMat = new THREE.ShaderMaterial({
    vertexShader: TIRE_WATER_VERT,
    fragmentShader: TIRE_WATER_FRAG,
    uniforms: splashUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const splashGroup = new THREE.Group();
  splashGroup.name = "KartWaterSplashRig";
  const splashMesh = new THREE.Mesh(_sharedTireSplashGeo, splashMat);
  splashMesh.renderOrder = 12;
  splashMesh.frustumCulled = false;
  splashGroup.add(splashMesh);
  splashGroup.visible = false;
  root.add(splashGroup);

  const driverGroup = root.getObjectByName("BekicotDriver") ?? null;
  const eyeStalkL = root.getObjectByName("EyeStalkL") ?? null;
  const eyeStalkR = root.getObjectByName("EyeStalkR") ?? null;
  const findEyeball = (stalk: THREE.Object3D | null): THREE.Object3D | null => {
    if (!stalk) return null;
    let found: THREE.Object3D | null = null;
    stalk.traverse((o) => {
      if (!found && o.name.startsWith("BekicotEyeball")) found = o;
    });
    return found;
  };
  return {
    root,
    bodyPivot: root.getObjectByName("KartBodyPivot") ?? null,
    driverGroup,
    driverBaseY: driverGroup ? driverGroup.position.y : 0.50,
    torsoPivot: root.getObjectByName("BekicotTorsoPivot") ?? null,
    shellPivot: root.getObjectByName("BekicotShellPivot") ?? null,
    steerWheelSpin: root.getObjectByName("SteerWheelSpin") ?? null,
    headRig: root.getObjectByName("SnailHeadRig") ?? null,
    eyeStalkL,
    eyeStalkR,
    eyeballL: findEyeball(eyeStalkL),
    eyeballR: findEyeball(eyeStalkR),
    scarfTail: (() => {
      const s = root.getObjectByName("ScarfTail");
      return s && !(s instanceof THREE.Mesh) ? s : null;
    })(),
    wheels,
    frontSteerPivots,
    flames,
    flameUniforms,
    shieldDome,
    shieldUniforms,
    turboPods,
    shockArcs,
    blobShadow,
    waterSplash: { group: splashGroup, uniforms: splashUniforms, intensity: 0 },
  };
}

export function createKartState(
  id: string,
  isPlayer: boolean,
  char: CharacterDef,
  root: THREE.Object3D,
  vehicle?: VehicleDef
): KartState {
  const veh = vehicle || getVehicleById(char.defaultVehicleId);
  const combo = combineKartStats(char, veh);
  const rig = bindKartRig(root);
  return {
    id,
    name: char.name,
    isPlayer,
    char,
    vehicle: veh,
    combinedStat: combo.stat,
    mass: combo.mass,
    scale: combo.scale,
    rig,
    pos: new THREE.Vector3(),
    heading: 0,
    speed: 0,
    lateral: 0,
    lastIdx: 0,
    prevIdx: 0,
    gy: 0,
    worldY: 0,
    airY: 0,
    vy: 0,
    airTime: 0,
    grounded: true,
    slope: 0,
    launchCd: 0,
    lzIn: null,
    airTricked: false,
    trickSpin: 0,
    drifting: false,
    driftDir: 0,
    driftLockedDir: false,
    lastSteerDir: 1,
    driftOffset: 0,
    driftYaw: 0,
    charge: 0,
    chargeLv: 0,
    hopT: 0,
    prevDriftInp: false,
    boostTime: 0,
    boostPower: 0,
    padCd: 0,
    spinTime: 0,
    spinDur: 0.85,
    spinDir: 1,
    spinKind: "oil",
    spinVisualYaw: 0,
    shieldTime: 0,
    shockTime: 0,
    sporeTime: 0,
    hazardCd: 0,
    item: null,
    itemCharges: 0,
    roulette: 0,
    missileWarn: 0,
    wrongWay: false,
    wrongWayTimer: 0,
    onIce: false,
    inWater: false,
    inTunnel: false,
    onBridge: false,
    hitWall: 0,
    wallSndT: 0,
    bumpCd: 0,
    bumpSnd: 0,
    bumpVx: 0,
    bumpVz: 0,
    suspY: 0,
    suspV: 0,
    roll: 0,
    rollV: 0,
    pitchV: 0,
    lean: 0,
    landSquash: 0,
    steerS: 0,
    wheelSpin: 0,
    skidT: 0,
    sqX: 1,
    sqY: 1,
    sqZ: 1,
    blinkT: 2.0 + Math.random() * 2.5,
    blinkOpenT: 0,
    emoteKind: "none",
    emoteTimer: 0,
    emoteDur: 1,
    prevSpeed: 0,
    torsoPitch: 0,
    torsoPitchV: 0,
    torsoRoll: 0,
    torsoRollV: 0,
    torsoYaw: 0,
    stalkPitch: 0,
    stalkPitchV: 0,
    stalkRoll: 0,
    stalkRollV: 0,
    shellBounce: 0,
    shellBounceV: 0,
    lap: 1,
    halfPassed: false,
    progress: 0,
    rank: 1,
    lapStartTime: 0,
    bestLap: null,
    finishTime: null,
    seed: Math.random(),
    aiLane: 0,
    laneLap: -1,
    laneVar: 0,
    startDelay: 0,
    aiTop: null,
    aiBoostMul: 0.45,
    aiDriftCd: 0,
    aiItemT: 1.0,
    errCd: 0,
    errT: 0,
  };
}

export function kartHitbox(k: KartState): { hw: number; hl: number; R: number } {
  const s = k.scale || 1;
  return { hw: 1.15 * s, hl: 1.75 * s, R: 1.38 * s };
}

export function kartBoxDist(k: KartState, x: number, z: number): { d: number; nx: number; nz: number } {
  const h = kartHitbox(k);
  const fx = -Math.sin(k.heading);
  const fz = -Math.cos(k.heading);
  const rx = Math.cos(k.heading);
  const rz = -Math.sin(k.heading);
  const dx = x - k.pos.x;
  const dz = z - k.pos.z;
  const lx = dx * rx + dz * rz;
  const lz = dx * fx + dz * fz;
  const cx = Math.max(-h.hw, Math.min(h.hw, lx));
  const cz = Math.max(-h.hl, Math.min(h.hl, lz));
  let ex = lx - cx;
  let ez = lz - cz;
  let d = Math.hypot(ex, ez);
  if (d < 1e-6) {
    const ox = h.hw - Math.abs(lx);
    const oz = h.hl - Math.abs(lz);
    if (ox < oz) {
      ex = Math.sign(lx) || 1;
      ez = 0;
      d = -ox;
    } else {
      ex = 0;
      ez = Math.sign(lz) || 1;
      d = -oz;
    }
  } else {
    ex /= d;
    ez /= d;
  }
  return { d, nx: ex * rx + ez * fx, nz: ex * rz + ez * fz };
}

export function kartTouch(k: KartState, x: number, z: number, r: number): boolean {
  return kartBoxDist(k, x, z).d < r;
}

export function triggerKartEmote(
  k: KartState,
  kind: "select" | "cheer" | "taunt" | "hurt" | "trick",
  duration = 1.05
) {
  k.emoteKind = kind;
  k.emoteTimer = duration;
  k.emoteDur = Math.max(0.15, duration);
}

function updateCharacterEyes(
  k: KartState,
  dt: number,
  excited: boolean,
  shocked: boolean,
  sad: boolean
) {
  const rig = k.rig;
  if (!rig.eyeballL && !rig.eyeballR) return;
  const style = k.char.personality.animStyle;

  k.blinkT -= dt;
  if (k.blinkOpenT > 0) {
    k.blinkOpenT = Math.max(0, k.blinkOpenT - dt);
  } else if (k.blinkT <= 0) {
    k.blinkOpenT = style === "astro" ? 0.14 : style === "shinobi" ? 0.09 : 0.11;
    // Character-specific natural blink cadence
    if (style === "shinobi") k.blinkT = 4.2 + Math.random() * 2.6;
    else if (style === "astro") k.blinkT = 1.7 + Math.random() * 1.6;
    else if (style === "pirate") k.blinkT = 2.8 + Math.random() * 2.2;
    else k.blinkT = 2.2 + Math.random() * 2.0;
  }

  let sx = 1.0;
  let sy = 1.0;
  let sz = 1.0;

  if (shocked) {
    // Wide-eyed Pixar shock pop!
    sx = 1.16;
    sy = 1.20;
    sz = 1.14;
  } else if (sad) {
    // Droopy sad defeat eyes
    sx = 1.04;
    sy = 0.72;
    sz = 1.0;
  } else if (excited) {
    sx = style === "astro" ? 1.12 : 1.06;
    sy = style === "astro" ? 1.14 : 1.07;
    sz = 1.06;
  }

  if (k.blinkOpenT > 0 && !shocked) {
    const bp = Math.sin((k.blinkOpenT / (style === "astro" ? 0.14 : 0.11)) * Math.PI);
    sy *= Math.max(0.14, 1.0 - bp * 0.86);
    sx *= 1.0 + bp * 0.08;
  }

  // Kapten Karang wears an eyepatch over Left eye -> animate only uncovered Right eye!
  if (rig.eyeballL && style !== "pirate") rig.eyeballL.scale.set(sx, sy, sz);
  if (rig.eyeballR) rig.eyeballR.scale.set(sx, sy, sz);
}

export function placeKartOnGrid(k: KartState, track: TrackSplineData, slotIndex: number) {
  const s = track.slot(slotIndex);
  k.pos.copy(s.pos);
  k.heading = s.heading;
  k.gy = s.pos.y;
  k.worldY = s.pos.y;
  k.airY = 0;
  k.vy = 0;
  k.airTime = 0;
  k.grounded = true;
  k.slope = 0;
  k.launchCd = 0;
  k.lzIn = null;
  k.airTricked = false;
  k.trickSpin = 0;
  k.drifting = false;
  k.driftDir = 0;
  k.driftLockedDir = false;
  k.driftOffset = 0;
  k.driftYaw = 0;
  k.charge = 0;
  k.chargeLv = 0;
  k.hopT = 0;
  k.prevDriftInp = false;
  k.boostTime = 0;
  k.boostPower = 0;
  k.padCd = 0;
  k.spinTime = 0;
  k.spinDur = 0.85;
  k.spinDir = 1;
  k.spinKind = "oil";
  k.spinVisualYaw = 0;
  k.shieldTime = 0;
  k.shockTime = 0;
  k.sporeTime = 0;
  k.hazardCd = 0;
  k.item = null;
  k.itemCharges = 0;
  k.roulette = 0;
  k.missileWarn = 0;
  k.wrongWay = false;
  k.wrongWayTimer = 0;
  k.onIce = false;
  k.inWater = false;
  k.inTunnel = false;
  k.onBridge = false;
  k.hitWall = 0;
  k.wallSndT = 0;
  k.bumpCd = 0;
  k.bumpVx = 0;
  k.bumpVz = 0;
  k.suspY = 0;
  k.suspV = 0;
  k.roll = 0;
  k.rollV = 0;
  k.pitchV = 0;
  k.lean = 0;
  k.landSquash = 0;
  k.steerS = 0;
  k.prevSpeed = 0;
  k.torsoPitch = 0;
  k.torsoPitchV = 0;
  k.torsoRoll = 0;
  k.torsoRollV = 0;
  k.torsoYaw = 0;
  k.stalkPitch = 0;
  k.stalkPitchV = 0;
  k.stalkRoll = 0;
  k.stalkRollV = 0;
  k.shellBounce = 0;
  k.shellBounceV = 0;
  k.speed = 0;
  k.lateral = 0;
  k.lastIdx = s.idx;
  k.prevIdx = s.idx;
  k.lap = 1;
  k.halfPassed = false;
  k.progress = -(track.N - s.idx);
  k.lapStartTime = 0;
  k.bestLap = null;
  k.finishTime = null;
  k.aiTop = null;
  k.aiDriftCd = 0;
  k.aiItemT = 0.85 + k.seed * 0.7;
  k.errCd = 0;
  k.errT = 0;
  k.sqX = 1;
  k.sqY = 1;
  k.sqZ = 1;

  k.rig.root.rotation.order = "YXZ";
  k.rig.root.position.copy(k.pos);
  k.rig.root.rotation.set(0, k.heading, 0);
  k.rig.root.scale.setScalar(k.scale);
  if (k.rig.shieldDome) {
    k.rig.shieldDome.visible = false;
  }
  if (k.rig.shieldUniforms) {
    k.rig.shieldUniforms.uOpacity.value = 0;
  }
  for (const pod of k.rig.turboPods) pod.visible = false;
  if (k.rig.shockArcs) k.rig.shockArcs.visible = false;
  if (k.rig.waterSplash) {
    k.rig.waterSplash.intensity = 0;
    k.rig.waterSplash.uniforms.uIntensity.value = 0;
    k.rig.waterSplash.group.visible = false;
  }
  for (const f of k.rig.flames) f.visible = false;
}

export function getChargeLevel(charge: number, tuning: PhysicsTuning): number {
  if (charge >= tuning.chargeT3) return 3;
  if (charge >= tuning.chargeT2) return 2;
  if (charge >= tuning.chargeT1) return 1;
  return 0;
}

export function stepKartPhysics(
  k: KartState,
  track: TrackSplineData,
  rawInput: KartInput,
  tuning: PhysicsTuning,
  dt: number,
  raceTime: number,
  cb?: KartPhysicsCallbacks
) {
  if (k.finishTime !== null) {
    k.speed = Math.max(0, k.speed - 20 * dt);
  }

  const spinning = k.spinTime > 0;
  if (spinning) {
    k.spinTime = Math.max(0, k.spinTime - dt);
    k.drifting = false;
    k.charge = 0;
    k.chargeLv = 0;
  }

  if (k.hitWall > 0) k.hitWall = Math.max(0, k.hitWall - dt);
  if (k.wallSndT > 0) k.wallSndT = Math.max(0, k.wallSndT - dt);
  if (k.launchCd > 0) k.launchCd = Math.max(0, k.launchCd - dt);
  if (k.padCd > 0) k.padCd = Math.max(0, k.padCd - dt);
  if (k.shieldTime > 0) k.shieldTime = Math.max(0, k.shieldTime - dt);
  if (k.shockTime > 0) k.shockTime = Math.max(0, k.shockTime - dt);
  if (k.sporeTime > 0) k.sporeTime = Math.max(0, k.sporeTime - dt);
  if (k.hazardCd > 0) k.hazardCd = Math.max(0, k.hazardCd - dt);

  // Boost state
  const boosting = k.boostTime > 0;
  if (boosting) k.boostTime = Math.max(0, k.boostTime - dt);

  const stat = k.combinedStat;
  const baseTop = k.aiTop !== null ? k.aiTop : tuning.topSpeed * stat.topMul;
  const waterMul = k.inWater && !boosting ? 0.93 : 1.0;
  const shockMul = k.shockTime > 0 ? 0.72 : 1.0;
  const sporeMul = k.sporeTime > 0 ? 0.80 : 1.0;
  const topSpeed = baseTop * waterMul * shockMul * sporeMul + (boosting ? k.boostPower * (k.aiTop !== null ? k.aiBoostMul : 1) : 0);
  const accel = tuning.accel * stat.accelMul * (k.shockTime > 0 ? 0.78 : 1.0) + (boosting ? 18 : 0);

  // Throttle & Brake (supports both digital keys and analog gamepad triggers!)
  const brakeAmt =
    rawInput.brakeAmt !== undefined ? Math.max(0, Math.min(1, rawInput.brakeAmt)) : rawInput.brake ? 1 : 0;
  const throttle =
    rawInput.throttle !== undefined ? Math.max(0, Math.min(1, rawInput.throttle)) : rawInput.gas ? 1 : 0;

  if (!spinning && k.finishTime === null) {
    if (brakeAmt > 0.05) {
      const bPow = 0.35 + 0.65 * brakeAmt;
      if (k.speed > 1) k.speed -= tuning.brake * bPow * dt;
      else k.speed = Math.max(-9 * bPow, k.speed - 18 * bPow * dt);
    } else if (throttle > 0.05) {
      const effTop = boosting ? topSpeed : topSpeed * (0.35 + 0.65 * throttle);
      const effAccel = accel * (0.35 + 0.65 * throttle);
      if (k.speed < 0) k.speed += effAccel * 2.5 * dt;
      else if (k.speed < effTop) {
        const r = k.speed / Math.max(effTop, 1);
        k.speed = Math.min(effTop, k.speed + effAccel * (1 - 0.6 * r * r) * dt);
      } else if (!boosting) {
        k.speed += (effTop - k.speed) * Math.min(1, 1.4 * dt);
      }
    } else {
      k.speed -= k.speed * 0.7 * dt;
      if (Math.abs(k.speed) < 0.3) k.speed = 0;
    }
  } else if (spinning) {
    k.speed += (5 - k.speed) * 2 * dt;
  }

  k.speed = Math.min(k.speed, topSpeed + 8);
  if (k.speed > topSpeed) k.speed += (topSpeed - k.speed) * 0.8 * dt;

  // Drift & Hop edge
  const hopEdge = rawInput.drift && !k.prevDriftInp;
  k.prevDriftInp = !!rawInput.drift;

  if (Math.abs(rawInput.steer) > 0.12) k.lastSteerDir = Math.sign(rawInput.steer);
  const wantDrift = !spinning && k.finishTime === null && rawInput.drift && k.speed > tuning.driftMinSpeed;
  if (wantDrift && !k.drifting) {
    k.drifting = true;
    k.driftLockedDir = Math.abs(rawInput.steer) > 0.12;
    k.driftDir = k.driftLockedDir ? Math.sign(rawInput.steer) : k.lastSteerDir || 1;
    k.charge = 0;
    k.chargeLv = 0;
    k.hopT = 0.24;
  }
  if (k.drifting && !k.driftLockedDir && Math.abs(rawInput.steer) > 0.12) {
    k.driftDir = Math.sign(rawInput.steer);
    k.driftLockedDir = true;
  }
  if (k.drifting && (!rawInput.drift || k.speed < tuning.driftMinSpeed * 0.6 || spinning)) {
    const lv = getChargeLevel(k.charge, tuning);
    if (lv > 0 && !spinning) {
      const tiers = [0, tuning.boostT1, tuning.boostT2, tuning.boostT3];
      k.boostTime = Math.max(k.boostTime, tiers[lv]);
      k.boostPower = tuning.boostPower + (lv === 3 ? 5 : 0);
      cb?.onBoost?.(k, "drift", lv);
    }
    k.drifting = false;
    k.charge = 0;
    k.chargeLv = 0;
  }
  if (k.drifting) {
    const counter = Math.sign(rawInput.steer) !== k.driftDir && Math.abs(rawInput.steer) > 0.1;
    // Slippery ice doubles drift charge speed (classic Crash Bekicot Puncak Salju mechanic!)
    k.charge += dt * (counter ? 1.5 : 0.95) * stat.chargeMul * (k.onIce ? 2.0 : 1.0);
    const lv = getChargeLevel(k.charge, tuning);
    if (lv > k.chargeLv) {
      k.chargeLv = lv;
      cb?.onChargeTier?.(k, lv);
    }
  }

  // Smooth player steering ramp (snappier tracking for analog thumbsticks, smooth ramp for digital keyboard/D-Pad)
  let steer = rawInput.steer;
  if (k.isPlayer) {
    const rate = rawInput.analogSteer
      ? 24
      : steer === 0 || Math.sign(steer) !== Math.sign(k.steerS)
      ? 16
      : 10;
    k.steerS += (steer - k.steerS) * Math.min(1, rate * dt);
    if (Math.abs(k.steerS) < 0.01 && steer === 0) k.steerS = 0;
    steer = k.steerS;
  }

  // Turning (steer+ = right -> heading decreases; slippery ice widens slides)
  // Realistic skid/spinout: k.heading NEVER whips wildly at 9 rad/s (keeps camera anti-dizzy & kart pointing down track!)
  const spdF = Math.min(1, Math.abs(k.speed) / 14);
  let turnRate = tuning.turn * stat.turnMul * spdF * (1 - Math.min(0.35, (Math.abs(k.speed) / Math.max(topSpeed, 1)) * 0.35));
  if (k.onIce) turnRate *= 1.24;
  if (k.speed < 0) turnRate *= -1;
  if (k.drifting) turnRate *= tuning.driftTurnMul;
  const steerMul = !spinning ? 1.0 : k.spinKind === "oil" ? 0.28 : 0.14;
  const deltaH = -steer * turnRate * steerMul * dt;
  k.heading += deltaH;

  // Realistic visual fishtail / damped spin yaw (decoupled from travel heading so recovery is crisp & natural!)
  if (spinning) {
    const dur = Math.max(0.15, k.spinDur);
    const p = Math.max(0, Math.min(1, 1 - k.spinTime / dur));
    if (k.spinKind === "oil") {
      // Realistic rear-end hydroplane fishtail oversteer (±62 deg whip -> counter-whip -> smooth grip recovery!)
      const env = Math.pow(1 - p, 0.85);
      k.spinVisualYaw = Math.sin(p * Math.PI * 2.5) * env * 1.08 * k.spinDir;
    } else if (k.spinKind === "flood") {
      // Engine stall shudder without spinning
      k.spinVisualYaw = Math.sin(p * Math.PI * 8) * (1 - p) * 0.08;
    } else {
      // Missile / Shield Bash: 1 clean eased 360-degree spin returning smoothly to 0° straight ahead!
      const eased = 1 - Math.pow(1 - p, 2.2);
      k.spinVisualYaw = eased * Math.PI * 2 * k.spinDir;
    }
  } else {
    k.spinVisualYaw *= Math.max(0, 1 - 14 * dt);
    if (Math.abs(k.spinVisualYaw) < 0.005) k.spinVisualYaw = 0;
  }

  // Drift lateral slip inertia
  if (k.drifting && !spinning) {
    k.driftOffset -= deltaH * 0.65;
    if (k.hopT > 0 && Math.abs(steer) > 0.12) k.driftOffset += k.driftDir * 0.85 * dt;
  }
  const targetOffset = k.drifting ? steer * 0.42 : 0;
  let grip = k.drifting ? tuning.gripDrift : tuning.grip;
  if (k.onIce) grip = Math.min(grip, 2.2);
  k.driftOffset += (targetOffset - k.driftOffset) * Math.min(1, grip * dt);
  k.driftOffset = Math.max(-0.55, Math.min(0.55, k.driftOffset));

  // Forward motion (-Z local forward) + elastic bump impulse
  const moveDir = k.heading + k.driftOffset;
  const mvx = -Math.sin(moveDir);
  const mvz = -Math.cos(moveDir);
  k.pos.x += (mvx * k.speed + k.bumpVx) * dt;
  k.pos.z += (mvz * k.speed + k.bumpVz) * dt;
  const bumpDecay = Math.max(0, 1 - 8.8 * dt);
  k.bumpVx *= bumpDecay;
  k.bumpVz *= bumpDecay;
  if (Math.abs(k.bumpVx) < 0.04) k.bumpVx = 0;
  if (Math.abs(k.bumpVz) < 0.04) k.bumpVz = 0;

  // Track spatial query & wall boundaries
  const q = track.nearest(k.pos.x, k.pos.z, k.lastIdx);
  k.lastIdx = q.idx;
  k.lateral = q.lateral;

  const hb = kartHitbox(k);
  const tg0 = track.tangents[q.idx];
  const fwdX = -Math.sin(k.heading);
  const fwdZ = -Math.cos(k.heading);
  const cosA = Math.abs(fwdX * tg0.x + fwdZ * tg0.z);
  const lim = track.half + 0.2 - Math.max(1.0, hb.hw * cosA + hb.hl * Math.sqrt(Math.max(0, 1 - cosA * cosA)));
  if (Math.abs(q.lateral) > lim) {
    const n = track.normals[q.idx];
    const side = Math.sign(q.lateral);
    k.pos.x -= n.x * (Math.abs(q.lateral) - lim) * side;
    k.pos.z -= n.z * (Math.abs(q.lateral) - lim) * side;

    const bDot = (k.bumpVx * n.x + k.bumpVz * n.z) * side;
    if (bDot > 0) {
      k.bumpVx -= n.x * side * bDot * 1.45;
      k.bumpVz -= n.z * side * bDot * 1.45;
    }

    // Classic arcade wall collision: glancing scrape (sparks + smooth slide) vs hard bonk (elastic bounce + hop + recoil)!
    const intoWallSpeed = Math.max(0, (mvx * n.x + mvz * n.z) * side * k.speed);
    const totalSpd = Math.abs(k.speed);
    const isHardBonk = intoWallSpeed > 9.5 || (cosA < 0.72 && totalSpd > 14);

    if (totalSpd > 6 && k.hitWall <= 0) {
      k.hitWall = isHardBonk ? 0.36 : 0.24;
      const bounce = isHardBonk
        ? Math.min(13.5, Math.max(5.5, intoWallSpeed * 0.72 + 3.2))
        : Math.min(5.2, Math.max(2.2, intoWallSpeed * 0.4));
      k.bumpVx -= n.x * side * bounce;
      k.bumpVz -= n.z * side * bounce;

      if (isHardBonk) {
        // Hard bonk: snappy recoil hop, chassis squash, cancels active drift charge (classic risk-reward)
        k.speed *= 1 - 0.32 * stat.wallMul;
        if (k.grounded && k.speed > 7) {
          k.grounded = false;
          k.worldY = k.gy + 0.06;
          k.vy = Math.min(4.6, 2.1 + intoWallSpeed * 0.11);
        }
        k.suspV -= 4.2;
        k.landSquash = Math.min(0.24, 0.12 + intoWallSpeed * 0.008);
        k.rollV += side * 3.8;
        k.drifting = false;
        k.charge = 0;
        k.chargeLv = 0;
        k.boostTime = Math.min(k.boostTime, 0.14);
      } else {
        // Glancing wall scrape: keeps forward flow with light scrub + sparks!
        k.speed *= 1 - 0.14 * stat.wallMul;
        k.suspV -= 1.6;
        k.rollV += side * 1.9;
      }
      cb?.onWallHit?.(k, isHardBonk ? Math.max(totalSpd, intoWallSpeed * 1.4) : totalSpd * 0.55, isHardBonk, -n.x * side, -n.z * side);
    } else {
      k.speed *= 1 - Math.min(0.45, 1.35 * dt) * stat.wallMul;
      if (totalSpd > 10 && Math.random() < 0.4) {
        cb?.onSpark?.(k.pos.x + n.x * side * 0.9, k.worldY + 0.35, k.pos.z + n.z * side * 0.9, 0xffb703);
      }
    }
    // Deflect nose smoothly back along the track tangent (+side = right wall -> turn left)
    k.heading += side * (isHardBonk ? 2.4 : 1.55) * dt * Math.sign(k.speed || 1);
  }

  // Wrong-way detection
  const facingTrack = fwdX * tg0.x + fwdZ * tg0.z;
  if (k.speed > 5 && facingTrack < -0.35 && k.finishTime === null) {
    k.wrongWayTimer += dt;
    if (k.wrongWayTimer > 0.65) k.wrongWay = true;
  } else {
    k.wrongWayTimer = 0;
    k.wrongWay = false;
  }

  // Smooth Catmull-Rom elevation & ski-jump ramp takeoff
  const sg = track.sampleTrackGround(k.pos.x, k.pos.z, q.idx);
  k.gy = sg.gy;
  k.slope = sg.slope;

  if (k.grounded) {
    // Natural uphill drag / downhill push
    k.speed -= k.slope * 26 * dt;

    let lzIn: LaunchZone | null = null;
    for (const z of track.launchZones) {
      let delta = q.idx - z.idx;
      if (delta > track.N / 2) delta -= track.N;
      if (delta < -track.N / 2) delta += track.N;
      if (delta >= 0 && delta <= 2) {
        lzIn = z;
        break;
      }
    }
    if (lzIn && k.lzIn !== lzIn && k.speed > lzIn.minSpeed && k.launchCd <= 0 && !spinning) {
      const speedFactor = Math.max(0, (k.speed - 12) / tuning.topSpeed);
      const vLaunch = speedFactor * lzIn.height * 3.45;
      if (vLaunch > 2.4) {
        k.grounded = false;
        k.worldY = k.gy + 0.08;
        k.vy = Math.min(10.8, vLaunch);
        k.airTime = 0;
        k.launchCd = 0.75;
        k.airTricked = false;
        cb?.onJump?.(k);
      }
    }
    k.lzIn = lzIn;
  }

  // Boost pads, Slippery Ice Zones, Shallow Water Crossings, Bridges & Tunnels
  k.onIce = false;
  if (k.grounded && track.iceZones.length > 0) {
    for (const iz of track.iceZones) {
      if (track.zoneHit(iz, k.pos.x, k.pos.z, 1.0)) {
        k.onIce = true;
        break;
      }
    }
  }
  const prevInWater = k.inWater;
  const wSpan = track.inWater(q.idx);
  k.inWater = k.grounded && !!wSpan && k.gy <= (wSpan.waterY ?? 0.78) + 0.14;
  k.inTunnel = !!track.inTunnel(q.idx);
  k.onBridge = !!track.inBridge(q.idx);
  if (k.inWater && !prevInWater && Math.abs(k.speed) > 9) {
    cb?.onWaterSplash?.(k, k.pos.x, k.gy + 0.35, k.pos.z);
  }
  if (k.padCd <= 0 && k.airY < 2.2) {
    for (const pad of track.pads) {
      if (track.zoneHit(pad, k.pos.x, k.pos.z, 1.1)) {
        k.boostTime = Math.max(k.boostTime, 0.9);
        k.boostPower = Math.max(k.boostPower, 14);
        k.padCd = 1.0;
        cb?.onBoost?.(k, "pad");
        break;
      }
    }
  }

  // Prop circle colliders
  for (const c of track.colliders) {
    const cdx = k.pos.x - c.x;
    const cdz = k.pos.z - c.z;
    if (cdx * cdx + cdz * cdz > (c.r + 6) * (c.r + 6)) continue;
    const bd = kartBoxDist(k, c.x, c.z);
    if (bd.d < c.r) {
      const push = c.r - bd.d;
      k.pos.x -= bd.nx * push;
      k.pos.z -= bd.nz * push;
      if (Math.abs(k.speed) > 6 && k.hitWall <= 0) {
        k.hitWall = 0.3;
        k.speed *= 0.85;
        k.suspV -= 2.2;
        cb?.onWallHit?.(k, Math.abs(k.speed));
      }
    }
  }

  // Parabolic vertical airborne physics & Mid-Air Trick!
  if (!k.grounded) {
    k.airTime += dt;
    if (hopEdge && !k.airTricked && k.airY > 0.45 && !spinning && k.finishTime === null) {
      k.airTricked = true;
      k.vy = Math.min(9.5, Math.max(k.vy + 2.2, 4.2));
      k.trickSpin = Math.PI * 2;
      cb?.onAirTrick?.(k);
    }
    if (k.trickSpin > 0) {
      k.trickSpin = Math.max(0, k.trickSpin - Math.PI * 2 * 2.4 * dt);
    }

    k.worldY += k.vy * dt;
    const grav = Math.abs(k.vy) < 2.8 ? 22.0 : k.vy > 0 ? 26.0 : 31.0;
    k.vy -= grav * dt;
    k.airY = k.worldY - k.gy;

    if (k.airY > 0.7 && Math.abs(k.speed) > 16 && Math.random() < 0.22) {
      cb?.onSpark?.(
        k.pos.x - fwdX * 1.3,
        k.worldY + 0.25,
        k.pos.z - fwdZ * 1.3,
        k.airTricked ? 0xffd23f : 0x88eeff
      );
    }

    if (k.worldY <= k.gy && k.vy <= 0) {
      const impactVy = -k.vy;
      const totalAir = k.airTime;
      const didTrick = k.airTricked;
      k.worldY = k.gy;
      k.airY = 0;
      k.vy = 0;
      k.airTime = 0;
      k.grounded = true;
      k.airTricked = false;
      k.trickSpin = 0;
      k.suspV -= Math.min(6.5, impactVy * 0.46);
      k.landSquash = Math.min(0.26, impactVy * 0.022);

      if (Math.abs(k.speed) > 6 && tuning.smoke > 0) {
        for (let s = 0; s < 4; s++) {
          cb?.onDust?.(k.pos.x, k.gy + 0.12, k.pos.z, track.def.dustColor, -fwdX * k.speed * 0.2, -fwdZ * k.speed * 0.2);
        }
      }
      if (impactVy > 4.2) cb?.onLand?.(k, impactVy);

      if ((totalAir >= 0.42 || didTrick) && !spinning && k.finishTime === null) {
        const bigAir = totalAir >= 0.65 || didTrick;
        const jbTime = Math.min(1.4, (didTrick ? 0.85 : 0.5) + Math.max(0, totalAir - 0.4) * 1.1);
        const jbPow = didTrick ? 16 : bigAir ? 14 : 11;
        if (jbTime > k.boostTime) {
          k.boostTime = jbTime;
          k.boostPower = Math.max(k.boostPower, jbPow);
        }
        cb?.onLandingRing?.(k.pos.x, k.gy + 0.08, k.pos.z, didTrick ? 0xffd23f : 0x33ddff);
        cb?.onBoost?.(k, didTrick ? "trick" : "jump", bigAir ? 2 : 1);
      }
    }
  } else {
    k.worldY = k.gy;
    k.airY = 0;
    k.vy = 0;
    k.trickSpin = 0;
  }

  // Hop arc & suspension oscillator
  const wasHop = k.hopT > 0;
  if (k.hopT > 0) k.hopT = Math.max(0, k.hopT - dt);
  if (wasHop && k.hopT <= 0 && Math.abs(k.speed) > 6 && tuning.smoke > 0) {
    for (let s = 0; s < 3; s++) {
      cb?.onDust?.(k.pos.x, k.gy + 0.1, k.pos.z, track.def.dustColor, -fwdX * k.speed * 0.2, -fwdZ * k.speed * 0.2);
    }
  }
  const hopArc = k.hopT > 0 ? Math.sin(((0.24 - k.hopT) / 0.24) * Math.PI) * 0.72 : 0;
  const hopY = k.airY + hopArc;

  k.suspV += (-k.suspY * 150 - k.suspV * 14) * dt;
  k.suspY = Math.max(-0.24, Math.min(0.24, k.suspY + k.suspV * dt));
  if (k.landSquash > 0) k.landSquash = Math.max(0, k.landSquash - 1.6 * dt);

  k.rollV += (-k.roll * 135 - k.rollV * 11) * dt;
  k.roll = Math.max(-0.34, Math.min(0.34, k.roll + k.rollV * dt));

  // Progress & lap tracking
  const prev = k.prevIdx;
  k.prevIdx = q.idx;
  const crossed = prev > track.N * 0.8 && q.idx < track.N * 0.2;
  const crossedBack = prev < track.N * 0.2 && q.idx > track.N * 0.8;
  if (crossed && k.halfPassed && k.finishTime === null) {
    const lapDur = raceTime - k.lapStartTime;
    if (lapDur > 4 && (k.bestLap === null || lapDur < k.bestLap)) {
      k.bestLap = lapDur;
    }
    k.lapStartTime = raceTime;
    k.lap++;
    k.halfPassed = false;
    cb?.onLapComplete?.(k, k.lap);
  }
  if (crossedBack) k.halfPassed = false;
  if (q.idx > track.N * 0.35 && q.idx < track.N * 0.65) k.halfPassed = true;
  k.progress = (k.lap - 1) * track.N + q.idx;
  if (k.lap === 1 && !k.halfPassed && q.idx > track.N * 0.5) {
    k.progress = q.idx - track.N;
  }

  // Sync visual 3D rig
  syncKartVisuals(k, track, steer, rawInput.gas, rawInput.brake, boosting, spinning, hopArc, hopY, moveDir, tuning, dt, raceTime, cb);
}

function syncKartVisuals(
  k: KartState,
  track: TrackSplineData,
  steer: number,
  gas: boolean,
  brake: boolean,
  boosting: boolean,
  spinning: boolean,
  hopArc: number,
  hopY: number,
  moveDir: number,
  tuning: PhysicsTuning,
  dt: number,
  raceTime: number,
  cb?: KartPhysicsCallbacks
) {
  const rig = k.rig;
  const root = rig.root;
  root.rotation.order = "YXZ";
  root.position.set(k.pos.x, k.worldY + hopArc + k.suspY * 0.55, k.pos.z);

  // Visual drift slip angle + realistic decoupled fishtail/spin yaw
  const targetYaw = k.drifting ? -(k.driftDir * 0.28 + steer * 0.18) : 0;
  const yawRate = k.drifting ? (k.hopT > 0 ? 14.0 : 7.5) : 9.5;
  k.driftYaw += (targetYaw - k.driftYaw) * Math.min(1, yawRate * dt);
  const bodyHeading = k.heading + k.driftYaw + k.spinVisualYaw;
  root.rotation.y = bodyHeading + k.trickSpin;

  // Body roll into turns + collision spring roll
  const spdLean = Math.min(1, Math.abs(k.speed) / 22);
  const leanWant = -steer * spdLean * (k.drifting ? 0.10 : 0.065) * (k.grounded ? 1 : 0.4);
  k.lean += (leanWant - k.lean) * Math.min(1, 10 * dt);
  root.rotation.z = k.lean + k.roll * 0.55;

  // Surface / flight pitch (+X rotation tilts -Z nose UP!)
  let targetPitch: number;
  if (k.grounded) {
    const accelPitch = boosting ? 0.055 : Math.min(0.03, k.speed * 0.0009);
    targetPitch = Math.max(-0.36, Math.min(0.36, Math.atan(k.slope) * 1.1)) + accelPitch;
    k.pitchV += (targetPitch - k.pitchV) * Math.min(1, 12 * dt);
  } else {
    const flightAngle = Math.atan2(k.vy, Math.max(15, Math.abs(k.speed))) * 1.12;
    targetPitch = Math.max(-0.35, Math.min(0.42, flightAngle));
    k.pitchV += (targetPitch - k.pitchV) * Math.min(1, 8.5 * dt);
  }
  root.rotation.x = k.pitchV;

  // Subtle road vibration on chassis
  const spdNorm = Math.min(1.4, Math.abs(k.speed) / Math.max(tuning.topSpeed, 1));
  if (rig.bodyPivot) {
    rig.bodyPivot.position.y = k.grounded ? Math.sin(raceTime * 28 + k.seed * 6) * 0.01 * spdNorm : 0;
  }

  // Wheels & counter-steering
  k.wheelSpin -= k.speed * dt * 2.35;
  for (const w of rig.wheels) w.rotation.x = k.wheelSpin;
  const fSteer = k.drifting ? -steer * 0.30 - k.driftYaw * 0.55 : -steer * 0.44;
  const clampedSteer = Math.max(-0.58, Math.min(0.58, fSteer));
  for (const pv of rig.frontSteerPivots) pv.rotation.y = clampedSteer;

  // Semi-realistic Animated Jet-Afterburner Exhaust Flames (white-hot core + Mach shock diamonds!)
  const flameActive = boosting || (k.drifting && k.chargeLv > 0);
  const flameColor =
    k.chargeLv === 3 ? 0xc084fc : k.chargeLv === 2 ? 0xff922b : k.chargeLv === 1 ? 0x38bdf8 : k.vehicle.flameHex;
  for (let i = 0; i < rig.flames.length; i++) {
    const flame = rig.flames[i];
    const fu = rig.flameUniforms[i];
    flame.visible = flameActive;
    if (flameActive && fu) {
      fu.uTime.value = raceTime + i * 1.37;
      fu.uColor.value.setHex(flameColor);
      fu.uIntensity.value = boosting ? 1.0 : (0.68 + 0.14 * k.chargeLv);
      fu.uLength.value = (boosting ? 1.44 : 0.90 + 0.18 * k.chargeLv) + Math.sin(raceTime * 46 + i * 2.1) * 0.14;
      flame.scale.setScalar(1);
    }
  }

  // Semi-realistic Fresnel Hex-Plasma Shield Energy Dome
  if (rig.shieldDome && rig.shieldUniforms) {
    const wantOp =
      k.shieldTime > 0
        ? k.shieldTime < 1.6
          ? 0.42 + Math.abs(Math.sin(raceTime * 15)) * 0.46
          : 0.88
        : 0;
    rig.shieldUniforms.uOpacity.value += (wantOp - rig.shieldUniforms.uOpacity.value) * Math.min(1, 11 * dt);
    rig.shieldUniforms.uTime.value += dt;
    rig.shieldUniforms.uPulse.value = 0.5 + 0.5 * Math.sin(raceTime * 6.5);
    rig.shieldDome.visible = rig.shieldUniforms.uOpacity.value > 0.025;
    if (rig.shieldDome.visible) {
      rig.shieldDome.rotation.y += dt * 1.4;
      const sc = 1.0 + Math.sin(raceTime * 5.2) * 0.022;
      rig.shieldDome.scale.setScalar(sc);
    }
  }

  // Orbiting N2O Nitrous Canisters when carrying Turbo x3!
  const showPods = k.item === "boost3" && k.itemCharges > 0;
  for (let i = 0; i < rig.turboPods.length; i++) {
    const pod = rig.turboPods[i];
    const active = showPods && i < k.itemCharges;
    pod.visible = active;
    if (active) {
      const count = Math.max(1, k.itemCharges);
      const ang = raceTime * 3.1 + (i / count) * Math.PI * 2;
      pod.position.set(Math.sin(ang) * 1.48, 0.96 + Math.sin(raceTime * 4.5 + i * 2) * 0.10, 0.35 + Math.cos(ang) * 1.48);
      pod.rotation.set(0.15, ang + Math.PI * 0.5, 0);
    }
  }

  // Crackling electric arcs when shocked by Badai Petir!
  if (rig.shockArcs) {
    rig.shockArcs.visible = k.shockTime > 0;
    if (k.shockTime > 0) {
      rig.shockArcs.rotation.y = raceTime * 16.0;
      rig.shockArcs.rotation.x = Math.sin(raceTime * 27.0) * 0.28;
      rig.shockArcs.scale.setScalar(0.95 + Math.sin(raceTime * 38.0) * 0.14);
      if (Math.random() < 0.45) {
        cb?.onSaltSpark?.(k.pos.x, k.worldY + 0.3, k.pos.z);
      }
    }
  }

  // Living, expressive CTR-style character physics (each of the 4 characters has distinct posture,
  // boost attitude, air-trick flair, hurt reaction, victory/defeat podium dance & natural Pixar eye blinks!)
  const accelGs = Math.max(-45, Math.min(45, (k.speed - k.prevSpeed) / Math.max(dt, 0.008)));
  k.prevSpeed = k.speed;

  if (k.emoteTimer > 0) {
    k.emoteTimer = Math.max(0, k.emoteTimer - dt);
    if (k.emoteTimer <= 0) k.emoteKind = "none";
  }
  const emoteP = k.emoteTimer > 0 ? 1 - k.emoteTimer / Math.max(0.15, k.emoteDur) : 0;
  const emoteEnv = k.emoteTimer > 0 ? Math.sin(emoteP * Math.PI) : 0;

  const style = k.char.personality.animStyle;
  const finished = k.finishTime !== null;
  const isWinner = finished && k.rank === 1;
  const isLoser = finished && k.rank > 1;

  // Steering wheel spins cleanly around its tilted column axis matching steering / drift counter-steer!
  if (rig.steerWheelSpin) {
    const swTarget = k.drifting ? -steer * 0.62 - k.driftDir * 0.28 : -steer * 0.78;
    rig.steerWheelSpin.rotation.z += (swTarget - rig.steerWheelSpin.rotation.z) * Math.min(1, 14 * dt);
  }

  // Personality-driven upper-body torso lean, posture & CTR podium choreography!
  const turnIntensity = k.drifting ? k.driftDir * 0.58 + steer * 0.52 : steer * 0.78;
  const speedScale = 0.40 + Math.min(1, spdNorm) * 0.60;

  // Base character driving posture & boost attitude
  const basePitch =
    style === "shinobi" ? -0.14 :
    style === "pirate" ? 0.05 :
    style === "astro" ? -0.04 :
    -0.05;
  const boostPitch =
    style === "pirate" ? 0.30 :     // Kapten Karang leans BACK laughing triumphantly!
    style === "shinobi" ? -0.18 :   // Kiko drops into razor-flat aerodynamic ninja crouch!
    style === "astro" ? 0.16 + Math.sin(raceTime * 16) * 0.06 :
    0.20;

  // Roll INTO turns (steer+ = right -> negative Z leans +Y upper body right!)
  let wantTorsoRoll = -turnIntensity * (style === "shinobi" ? 0.44 : style === "pirate" ? 0.30 : 0.38) * speedScale + k.roll * 0.45;
  if (spinning && k.spinKind === "oil") {
    wantTorsoRoll += Math.sin(raceTime * 18) * 0.28;
  }

  let wantTorsoPitch =
    basePitch +
    (boosting ? boostPitch : 0) +
    Math.max(-0.14, Math.min(0.16, accelGs * 0.006)) -
    (brake && k.speed > 5 ? 0.16 : 0) -
    (k.hitWall > 0.08 ? 0.26 : 0) +
    (!k.grounded ? Math.max(-0.18, Math.min(0.18, -k.vy * 0.015)) : 0);
  if (k.landSquash > 0.04) wantTorsoPitch -= k.landSquash * 0.65;

  let wantTorsoYaw = -turnIntensity * (style === "shinobi" ? 0.28 : 0.22) * speedScale;

  // Active in-race emote overlays (cheer / taunt / trick / hurt)
  if (k.emoteTimer > 0 && !finished) {
    if (k.emoteKind === "cheer" || k.emoteKind === "taunt") {
      if (style === "pirate") {
        // Hearty captain laugh tilt-back + shaking chest!
        wantTorsoPitch += 0.22 * emoteEnv + Math.sin(raceTime * 22) * 0.05 * emoteEnv;
        wantTorsoRoll += Math.sin(raceTime * 10) * 0.16 * emoteEnv;
      } else if (style === "shinobi") {
        // Cool disciplined slight nod-tuck
        wantTorsoPitch -= 0.14 * emoteEnv;
        wantTorsoYaw += 0.18 * emoteEnv;
      } else if (style === "astro") {
        // Bouncy excited star groove!
        wantTorsoRoll += Math.sin(raceTime * 18) * 0.22 * emoteEnv;
        wantTorsoPitch += Math.cos(raceTime * 14) * 0.08 * emoteEnv;
      } else {
        // Turbo energetic pump!
        wantTorsoRoll += Math.sin(raceTime * 14) * 0.18 * emoteEnv;
        wantTorsoPitch += 0.10 * emoteEnv;
      }
    } else if (k.emoteKind === "trick") {
      wantTorsoRoll += Math.sin(emoteP * Math.PI * 2) * (style === "astro" ? 0.28 : 0.18);
      wantTorsoPitch += (style === "pirate" ? 0.26 : -0.14) * emoteEnv;
    } else if (k.emoteKind === "hurt") {
      wantTorsoRoll += Math.sin(raceTime * 24) * 0.22 * emoteEnv;
      wantTorsoPitch -= 0.18 * emoteEnv;
    }
  }

  // Unique CTR-style Podium Victory & Defeat Animations!
  let podiumBounceY = 0;
  let podiumHeadYaw = 0;
  let podiumHeadPitch = 0;
  let podiumHeadRoll = 0;
  if (isWinner) {
    if (style === "pro") {
      // Turbo: rapid joyful victory hops & rhythmic fist-pump lean!
      podiumBounceY = Math.abs(Math.sin(raceTime * 8.4)) * 0.11;
      wantTorsoRoll = Math.sin(raceTime * 8.4) * 0.22;
      wantTorsoPitch = 0.08 + Math.sin(raceTime * 16.8) * 0.06;
      podiumHeadYaw = Math.sin(raceTime * 4.2) * 0.25;
      podiumHeadPitch = 0.10;
    } else if (style === "pirate") {
      // Kapten Karang: booming hearty pirate belly-laugh + proud side-to-side swagger!
      const laugh = Math.sin(raceTime * 15) * 0.07;
      podiumBounceY = Math.abs(Math.sin(raceTime * 5.2)) * 0.07;
      wantTorsoPitch = 0.24 + laugh;
      wantTorsoRoll = Math.sin(raceTime * 3.4) * 0.24;
      wantTorsoYaw = Math.sin(raceTime * 2.6) * 0.18;
      podiumHeadPitch = 0.22 + laugh * 1.4;
      podiumHeadRoll = Math.sin(raceTime * 3.4) * 0.16;
    } else if (style === "shinobi") {
      // Kiko: calm respectful shinobi bow -> cool dramatic sideways look!
      const bowCycle = Math.max(0, Math.sin(raceTime * 1.65));
      const bow = bowCycle * bowCycle;
      wantTorsoPitch = -0.34 * bow;
      wantTorsoYaw = (1 - bow) * 0.22 * Math.sin(raceTime * 1.1);
      wantTorsoRoll = 0;
      podiumHeadPitch = -0.22 * bow;
      podiumHeadYaw = (1 - bow) * 0.34 * Math.sin(raceTime * 1.1);
    } else {
      // Luna: super bouncy zero-G star dance!
      podiumBounceY = Math.abs(Math.sin(raceTime * 9.8)) * 0.14;
      wantTorsoRoll = Math.sin(raceTime * 6.5) * 0.26;
      wantTorsoYaw = Math.sin(raceTime * 4.9) * 0.24;
      wantTorsoPitch = Math.cos(raceTime * 9.8) * 0.09;
      podiumHeadRoll = -Math.sin(raceTime * 6.5) * 0.24;
      podiumHeadYaw = Math.sin(raceTime * 4.9) * 0.32;
    }
  } else if (isLoser) {
    if (style === "pirate") {
      // Grumpy furious pirate head-shake & huff!
      wantTorsoPitch = -0.14 + Math.sin(raceTime * 9) * 0.03;
      podiumHeadYaw = Math.sin(raceTime * 11) * 0.34;
      podiumHeadPitch = -0.16;
    } else if (style === "shinobi") {
      // Stoic solemn meditative lowered head
      wantTorsoPitch = -0.18;
      podiumHeadPitch = -0.28;
    } else if (style === "astro") {
      // Cute sad swaying slump
      wantTorsoPitch = -0.14;
      wantTorsoRoll = Math.sin(raceTime * 2.2) * 0.12;
      podiumHeadPitch = -0.22;
      podiumHeadRoll = Math.sin(raceTime * 2.2) * 0.18;
    } else {
      // Turbo impatient annoyed sigh & head shake
      wantTorsoPitch = -0.12;
      podiumHeadYaw = Math.sin(raceTime * 6.5) * 0.24;
      podiumHeadPitch = -0.14;
    }
  }

  // Character-tuned 2nd-order damped spring physics (heavy pirate vs crisp shinobi vs bouncy astro!)
  const tStiff = style === "shinobi" ? 96 : style === "pirate" ? 52 : style === "astro" ? 78 : 68;
  const tDamp = style === "shinobi" ? 13.0 : style === "pirate" ? 8.2 : style === "astro" ? 7.0 : 9.5;
  k.torsoRollV += ((wantTorsoRoll - k.torsoRoll) * tStiff - k.torsoRollV * tDamp) * dt;
  k.torsoRoll = Math.max(-0.56, Math.min(0.56, k.torsoRoll + k.torsoRollV * dt));

  k.torsoPitchV += ((wantTorsoPitch - k.torsoPitch) * tStiff - k.torsoPitchV * tDamp) * dt;
  k.torsoPitch = Math.max(-0.46, Math.min(0.44, k.torsoPitch + k.torsoPitchV * dt));

  k.torsoYaw += (wantTorsoYaw - k.torsoYaw) * Math.min(1, 10 * dt);

  if (rig.torsoPivot) {
    rig.torsoPivot.rotation.order = "YXZ";
    rig.torsoPivot.rotation.z = k.torsoRoll;
    rig.torsoPivot.rotation.x = k.torsoPitch;
    rig.torsoPivot.rotation.y = k.torsoYaw;
  }

  // Breathing + landing bounce + victory hop / emote hop on whole driver base
  if (rig.driverGroup) {
    const breathSpd = style === "astro" ? 4.2 : style === "pirate" ? 2.2 : style === "shinobi" ? 1.9 : 2.8;
    const breath = Math.sin(raceTime * breathSpd + k.seed * 5) * (style === "pirate" ? 0.022 : 0.016);
    const emoteHop = !finished && (k.emoteKind === "cheer" || k.emoteKind === "trick")
      ? Math.abs(Math.sin(emoteP * Math.PI * (style === "astro" ? 3 : 2))) * (style === "astro" ? 0.08 : 0.045) * emoteEnv
      : 0;
    const bounceY = Math.max(-0.07, Math.min(0.08, k.suspY * 0.22 - k.landSquash * 0.14)) + podiumBounceY + emoteHop;
    rig.driverGroup.position.y = rig.driverBaseY + bounceY;
    rig.driverGroup.scale.set(1 + breath, 1 - breath * 0.6, 1 + breath);
  }

  // Coiled shell inertial weight bounce & counter-tilt (visible right in front of the chase camera!)
  const wantShellBounce = -k.suspY * 0.42 + k.landSquash * 0.55 + (boosting ? 0.10 : 0) + (isWinner ? podiumBounceY * 1.1 : 0);
  k.shellBounceV += ((wantShellBounce - k.shellBounce) * 85 - k.shellBounceV * 9.0) * dt;
  k.shellBounce = Math.max(-0.22, Math.min(0.24, k.shellBounce + k.shellBounceV * dt));
  if (rig.shellPivot) {
    rig.shellPivot.rotation.x = k.shellBounce + k.torsoPitch * 0.35;
    rig.shellPivot.rotation.z = k.torsoRoll * 0.45;
  }

  // Expressive Head Rig: looks actively INTO corners & drift apex, shakes on hurt, plays podium expressions!
  if (rig.headRig) {
    rig.headRig.rotation.order = "YXZ";
    const idleGlance = spdNorm < 0.08 && !finished ? Math.sin(raceTime * 1.15 + k.seed * 11) * 0.22 : 0;
    const hurtShake = (k.emoteKind === "hurt" && k.emoteTimer > 0) ? Math.sin(raceTime * 22) * 0.30 * emoteEnv : 0;
    const astroGroove = style === "astro" && !finished ? Math.sin(raceTime * 7.2 + k.seed * 4) * 0.09 : 0;
    const headYawTarget = finished
      ? podiumHeadYaw
      : -turnIntensity * (style === "shinobi" ? 0.52 : 0.46) * speedScale + idleGlance + hurtShake;
    const headPitchTarget = finished
      ? podiumHeadPitch
      : (style === "pirate" ? 0.07 : 0) +
        (boosting ? (style === "pirate" ? 0.22 : 0.12) : 0) +
        (!k.grounded && k.airTricked ? 0.24 : 0) -
        (k.hitWall > 0.08 ? 0.20 : 0) +
        Math.sin(raceTime * 3.4 + k.seed * 4) * 0.025 +
        k.suspY * 0.28;
    const headRollTarget = finished
      ? podiumHeadRoll
      : -turnIntensity * 0.20 * speedScale + astroGroove + (spinning ? Math.sin(raceTime * 22) * 0.18 : 0);

    const hTrack = style === "shinobi" ? 15 : 10;
    rig.headRig.rotation.y += (headYawTarget - rig.headRig.rotation.y) * Math.min(1, hTrack * dt);
    rig.headRig.rotation.x += (headPitchTarget - rig.headRig.rotation.x) * Math.min(1, (hTrack - 1) * dt);
    rig.headRig.rotation.z += (headRollTarget - rig.headRig.rotation.z) * Math.min(1, hTrack * dt);
  }

  // 2nd-Order Spring-Damper Floppy Eye Stalks tailored to each character's personality!
  let wantStalkPitch =
    spdNorm * 0.24 +
    (boosting ? 0.28 : 0) +
    Math.max(-0.18, Math.min(0.24, accelGs * 0.012)) +
    (!k.grounded ? Math.max(-0.28, Math.min(0.28, k.vy * 0.028)) : 0) -
    (k.hitWall > 0.08 ? 0.38 : 0) -
    k.landSquash * 0.85;
  let wantStalkRoll =
    turnIntensity * 0.34 * speedScale -
    k.roll * 0.55 +
    (spinning ? Math.sin(raceTime * 24) * 0.46 : 0);

  if (isLoser && style === "astro") {
    // Super cute sad droopy eyestalks on defeat!
    wantStalkPitch = -0.36;
    wantStalkRoll = Math.sin(raceTime * 2.4) * 0.14;
  } else if (isWinner && style === "astro") {
    wantStalkRoll = Math.sin(raceTime * 11) * 0.28;
  } else if (k.emoteKind === "hurt" && k.emoteTimer > 0 && style === "astro") {
    wantStalkRoll += Math.sin(raceTime * 26) * 0.42 * emoteEnv;
  }

  const sStiff = style === "shinobi" ? 115 : style === "astro" ? 56 : style === "pirate" ? 64 : 74;
  const sDamp = style === "shinobi" ? 10.5 : style === "astro" ? 4.4 : 6.2;
  k.stalkPitchV += ((wantStalkPitch - k.stalkPitch) * sStiff - k.stalkPitchV * sDamp) * dt;
  k.stalkPitch = Math.max(-0.58, Math.min(0.62, k.stalkPitch + k.stalkPitchV * dt));
  k.stalkRollV += ((wantStalkRoll - k.stalkRoll) * sStiff - k.stalkRollV * sDamp) * dt;
  k.stalkRoll = Math.max(-0.62, Math.min(0.62, k.stalkRoll + k.stalkRollV * dt));

  const flutterAmt = (style === "shinobi" ? 0.015 : style === "astro" ? 0.05 : 0.03) + spdNorm * 0.07 + (boosting ? 0.07 : 0);
  if (rig.eyeStalkL) {
    rig.eyeStalkL.rotation.x = k.stalkPitch + Math.sin(raceTime * (6.5 + spdNorm * 14) + k.seed * 7) * flutterAmt;
    rig.eyeStalkL.rotation.z = k.stalkRoll + (isLoser && style === "astro" ? 0.22 : 0) + Math.cos(raceTime * (5.2 + spdNorm * 10) + k.seed * 3) * (flutterAmt * 0.7);
  }
  if (rig.eyeStalkR) {
    rig.eyeStalkR.rotation.x = k.stalkPitch * 0.94 + Math.cos(raceTime * (6.9 + spdNorm * 14) + k.seed * 7) * flutterAmt;
    rig.eyeStalkR.rotation.z = k.stalkRoll * 0.94 - (isLoser && style === "astro" ? 0.22 : 0) - Math.sin(raceTime * (5.6 + spdNorm * 10) + k.seed * 3) * (flutterAmt * 0.7);
  }

  // Live Pixar Eye Blinks & Expressive Emotion Scaling!
  updateCharacterEyes(
    k,
    dt,
    boosting || isWinner || k.emoteKind === "cheer" || k.emoteKind === "trick",
    spinning || k.hitWall > 0.1 || k.shockTime > 0 || k.emoteKind === "hurt",
    isLoser
  );

  if (rig.scarfTail) {
    const whipMul = style === "shinobi" ? 1.45 : style === "pirate" ? 1.15 : 1.0;
    const flutter = Math.sin(raceTime * (10 + spdNorm * 18)) * (0.08 + spdNorm * 0.22) * whipMul;
    rig.scarfTail.rotation.x = -0.15 + spdNorm * 0.28 + flutter * 0.5;
    rig.scarfTail.rotation.y = (style === "shinobi" ? 0.0 : 0.18) + steer * 0.38 * whipMul + flutter;
  }

  // Squash & stretch
  const bs = k.scale;
  let sx = 1, sy = 1, sz = 1;
  if (boosting) { sx = 0.96; sy = 0.95; sz = 1.09; }
  if (k.hitWall > 0.15) { sx = 1.11; sy = 0.80; sz = 0.91; }
  else if (k.landSquash > 0.02) {
    sx = 1 + k.landSquash * 0.55;
    sy = 1 - k.landSquash * 0.72;
    sz = 1 + k.landSquash * 0.35;
  } else if (!k.grounded) {
    const stretch = Math.min(0.13, Math.abs(k.vy) * 0.014);
    sx = 1 - stretch * 0.35;
    sy = 1 + stretch;
    sz = 1 - stretch * 0.3;
  } else if (k.hopT > 0) {
    sy = 1.07;
  }
  const kk = Math.min(1, 12 * dt);
  k.sqX += (sx - k.sqX) * kk;
  k.sqY += (sy - k.sqY) * kk;
  k.sqZ += (sz - k.sqZ) * kk;
  root.scale.set(bs * k.sqX, bs * k.sqY, bs * k.sqZ);

  // Grounded shadow follows terrain beneath jumping kart
  if (rig.blobShadow) {
    rig.blobShadow.position.set(0, (k.gy - root.position.y) + 0.06, 0);
    const hs = 1 + Math.max(0, hopY) * 0.14;
    rig.blobShadow.scale.set(hs, hs, 1);
    const bm = rig.blobShadow.material as THREE.MeshBasicMaterial;
    bm.opacity = Math.max(0.08, 0.38 / (1 + Math.max(0, hopY) * 0.55));
  }

  // Tire sparks, dust, and skid marks
  const fx = -Math.sin(bodyHeading);
  const fz = -Math.cos(bodyHeading);
  const rx = Math.cos(bodyHeading);
  const rz = -Math.sin(bodyHeading);
  const mvx = -Math.sin(moveDir);
  const mvz = -Math.cos(moveDir);
  const yTire = k.worldY + 0.06;
  const rlx = k.pos.x - fx * 1.12 * bs - rx * 1.02 * bs;
  const rlz = k.pos.z - fz * 1.12 * bs - rz * 1.02 * bs;
  const rrx = k.pos.x - fx * 1.12 * bs + rx * 1.02 * bs;
  const rrz = k.pos.z - fz * 1.12 * bs + rz * 1.02 * bs;
  const bvx = -mvx * k.speed * 0.25;
  const bvz = -mvz * k.speed * 0.25;

  const tirePlanted = k.grounded && k.hopT <= 0 && !k.inWater && Math.abs(k.worldY - k.gy) < 0.28;
  const hardBrakeSkid = brake && !spinning && Math.abs(k.speed) > 16;
  const isSkidding = tirePlanted && (
    (k.drifting && Math.abs(k.speed) > 7.5) ||
    (spinning && k.spinKind === "oil" && Math.abs(k.speed) > 5.0) ||
    hardBrakeSkid
  );

  const offRoadNow = Math.abs(k.lateral) > track.half * 0.88;
  const surfNow = track.def.surfaceType;
  const emitTireSmoke = (sx: number, sy: number, sz: number, col: number, svx: number, svz: number, inten = 1.0) => {
    if (cb?.onTireSmoke) cb.onTireSmoke(sx, sy, sz, col, svx, svz, inten);
    else cb?.onDust?.(sx, sy, sz, col, svx, svz);
  };
  const tireSmokeColor = () => {
    if (spinning) return 0x4b5563;
    if (k.onIce) return 0xebf6ff;
    if (surfNow === "snow") return 0xf2f7fc;
    if (surfNow === "dirt" || offRoadNow) return track.def.dustColor;
    if (surfNow === "volcanic") return 0x9ca3af;
    // Authentic white-silver burning rubber tire smoke on asphalt / bridges / tunnels!
    return 0xe6ebf0;
  };

  if (k.grounded && ((k.drifting && k.hopT <= 0) || (spinning && k.spinKind === "oil")) && Math.abs(k.speed) > 8) {
    // Pure layered semi-realistic billowing tire smoke plume behind both sliding rear tires (zero drift sparks!)
    if (!k.inWater && tuning.smoke > 0) {
      const smokeCol = tireSmokeColor();
      const outerRight = k.drifting ? k.driftDir > 0 : Math.random() < 0.5;
      const slideStr = Math.min(1.30, 0.84 + Math.abs(k.speed) / 46);
      if (Math.random() < 0.64 * tuning.smoke) {
        const outSign = outerRight ? 1 : -1;
        emitTireSmoke(
          outerRight ? rrx : rlx,
          yTire + 0.08,
          outerRight ? rrz : rlz,
          smokeCol,
          bvx * 0.48 + rx * outSign * 1.1,
          bvz * 0.48 + rz * outSign * 1.1,
          slideStr
        );
      }
      if (Math.random() < 0.38 * tuning.smoke) {
        const inSign = outerRight ? -1 : 1;
        emitTireSmoke(
          outerRight ? rlx : rrx,
          yTire + 0.08,
          outerRight ? rlz : rrz,
          smokeCol,
          bvx * 0.42 + rx * inSign * 0.8,
          bvz * 0.42 + rz * inSign * 0.8,
          slideStr * 0.88
        );
      }
    }
  }

  // Continuous surface-conforming dual tire skidmark ribbons (samples exact surface height under each rear tire
  // and adapts color/width to asphalt, dirt, snow, ice, bridge, or off-road shoulder; breaks cleanly on jump/water!)
  if (isSkidding && cb?.onSkidPoint) {
    const offRoad = Math.abs(k.lateral) > track.half * 0.88;
    const surf = track.def.surfaceType;
    let skidCol = 0x13171e;
    let skidAlpha = hardBrakeSkid && !k.drifting ? 0.40 : (0.50 + Math.min(0.14, k.chargeLv * 0.04));
    let skidW = 0.36 * bs;

    if (k.onIce) {
      skidCol = 0xdcf4ff; // crisp frosted scratch groove on ice
      skidAlpha = 0.60;
      skidW = 0.26 * bs;
    } else if (surf === "snow") {
      skidCol = offRoad ? 0x8aa3bc : 0x7692ae; // compacted snow tire rut
      skidAlpha = 0.48;
      skidW = 0.38 * bs;
    } else if (surf === "dirt" || offRoad) {
      skidCol = track.def.id === "pantai" && offRoad ? 0x9b8259 : surf === "volcanic" ? 0x1c171b : 0x3b2718;
      skidAlpha = 0.52;
      skidW = 0.40 * bs;
    } else if (k.onBridge) {
      skidCol = 0x1f1a16;
      skidAlpha = 0.42;
      skidW = 0.34 * bs;
    }

    const sampleTireY = (tx: number, tz: number) => {
      const roadY = track.sampleTrackGround(tx, tz, k.lastIdx).gy;
      if (!offRoad || k.onBridge || k.inTunnel) return roadY;
      const gY = track.groundHeightAt(tx, tz);
      const tOut = Math.max(0, Math.min(1, (Math.abs(k.lateral) - track.half * 0.88) / 2.2));
      return roadY * (1 - tOut) + gY * tOut;
    };

    const flx = k.pos.x + fx * 1.04 * bs - rx * 0.94 * bs;
    const flz = k.pos.z + fz * 1.04 * bs - rz * 0.94 * bs;
    const frx = k.pos.x + fx * 1.04 * bs + rx * 0.94 * bs;
    const frz = k.pos.z + fz * 1.04 * bs + rz * 0.94 * bs;

    const yRL = sampleTireY(rlx, rlz) + 0.036;
    const yRR = sampleTireY(rrx, rrz) + 0.036;
    const yFL = sampleTireY(flx, flz) + 0.036;
    const yFR = sampleTireY(frx, frz) + 0.036;

    const frontAlpha = skidAlpha * (hardBrakeSkid || spinning ? 0.92 : 0.76);
    const frontW = skidW * 0.78;
    cb.onSkidPoint(k.id, 0, rlx, yRL, rlz, skidCol, skidAlpha, skidW);
    cb.onSkidPoint(k.id, 1, rrx, yRR, rrz, skidCol, skidAlpha, skidW);
    cb.onSkidPoint(k.id, 2, flx, yFL, flz, skidCol, frontAlpha, frontW);
    cb.onSkidPoint(k.id, 3, frx, yFR, frz, skidCol, frontAlpha, frontW);
  } else {
    cb?.onSkidBreak?.(k.id);
  }
  // Smoothly animate attached 3D curved liquid water-curtain sheets on tires when driving through shallow river
  if (rig.waterSplash) {
    const ws = rig.waterSplash;
    const wantSplash = k.inWater && k.grounded && Math.abs(k.speed) > 3.5
      ? Math.min(1.0, (Math.abs(k.speed) - 3.0) / 22.0) * (k.drifting ? 1.15 : 1.0)
      : 0;
    ws.intensity += (Math.min(1.15, wantSplash) - ws.intensity) * Math.min(1, dt * (wantSplash > ws.intensity ? 12.0 : 8.5));
    ws.group.visible = ws.intensity > 0.025;
    if (ws.group.visible) {
      ws.uniforms.uTime.value += dt;
      ws.uniforms.uIntensity.value = ws.intensity;
      ws.uniforms.uSpeed.value = Math.min(1.3, Math.abs(k.speed) / 28);
      ws.uniforms.uDrift.value = k.drifting ? k.driftDir * 0.85 : 0;
      ws.group.position.set(0, (k.gy - root.position.y) + 0.02, 0);
    }
  }

  if (k.inWater && k.grounded && Math.abs(k.speed) > 5.0) {
    const spdF = Math.min(1.2, Math.abs(k.speed) / 26);
    const driftBoost = k.drifting ? 1.2 : 1.0;

    // Soft airy drifting water-mist clouds & fine spray detaching behind the curling 3D liquid sheets!
    const mistProb = Math.min(0.62, 0.28 + spdF * 0.34);
    if (Math.random() < mistProb) {
      const outV = (2.1 + spdF * 1.5) * driftBoost;
      const upV = (1.6 + spdF * 1.3) * driftBoost;
      const inten = (0.78 + spdF * 0.25) * driftBoost;
      if (Math.random() < 0.72) {
        cb?.onWaterSpray?.(rlx - fx * 0.55 - rx * 0.38, yTire + 0.32, rlz - fz * 0.55 - rz * 0.38, bvx * 0.45 - rx * outV, upV, bvz * 0.45 - rz * outV, inten);
      }
      if (Math.random() < 0.72) {
        cb?.onWaterSpray?.(rrx - fx * 0.55 + rx * 0.38, yTire + 0.32, rrz - fz * 0.55 + rz * 0.38, bvx * 0.45 + rx * outV, upV, bvz * 0.45 + rz * outV, inten);
      }
    }

    // Smooth overlapping organic frothy liquid wake trails right behind both rear tires on the water surface
    k.skidT += dt;
    if (k.skidT > (k.drifting ? 0.06 : 0.075)) {
      k.skidT = 0;
      const wSurfY = k.gy + 0.165;
      cb?.onWaterWake?.(rlx - fx * 0.9, wSurfY, rlz - fz * 0.9, moveDir, 0.85 + spdF * 0.25);
      cb?.onWaterWake?.(rrx - fx * 0.9, wSurfY, rrz - fz * 0.9, moveDir, 0.85 + spdF * 0.25);
    }
  }
  // High-speed road dust wake (subtle on asphalt, richer off-road/dirt/snow)
  if (k.grounded && tuning.smoke > 0 && !k.drifting && !k.inWater && Math.abs(k.speed) > 22 && Math.random() < (offRoadNow || surfNow === "dirt" || surfNow === "snow" ? 0.24 : 0.08) * tuning.smoke) {
    const useL = Math.random() < 0.5;
    emitTireSmoke(useL ? rlx : rrx, yTire + 0.08, useL ? rlz : rrz, offRoadNow || surfNow === "dirt" || surfNow === "snow" ? track.def.dustColor : 0xdce2e8, bvx * 0.5, bvz * 0.5, 0.78);
  }
  // Launch acceleration tire smoke / dust from twin rear tires
  if (k.grounded && tuning.smoke > 0 && !spinning && k.finishTime === null && gas && k.speed >= 0 && k.speed < 9 && Math.random() < 0.36 * tuning.smoke) {
    const useL = Math.random() < 0.5;
    emitTireSmoke(useL ? rlx : rrx, yTire + 0.08, useL ? rlz : rrz, tireSmokeColor(), bvx * 0.6 - fx * 1.4, bvz * 0.6 - fz * 1.4, 0.85);
  }
  // Hard braking: realistic white-gray locked-tire smoke (instead of cartoon sparks!)
  if (k.grounded && tuning.smoke > 0 && !spinning && !k.inWater && brake && k.speed > 17 && Math.random() < 0.42 * tuning.smoke) {
    const useL = Math.random() < 0.5;
    emitTireSmoke(useL ? rlx : rrx, yTire + 0.08, useL ? rlz : rrz, tireSmokeColor(), bvx * 0.4, bvz * 0.4, 0.92);
  }
  // Boost afterburner: realistic wispy hot exhaust smoke trailing cleanly behind twin jet flames (zero stray sparks!)
  if (boosting && tuning.smoke > 0 && Math.random() < 0.36 * tuning.smoke) {
    const exSide = Math.random() < 0.5 ? -0.46 : 0.46;
    const exX = k.pos.x - fx * 1.48 * bs + rx * exSide * bs;
    const exZ = k.pos.z - fz * 1.48 * bs + rz * exSide * bs;
    cb?.onExhaustSmoke?.(
      exX, yTire + 0.40, exZ,
      -fx * 2.8 + bvx * 0.35,
      -fz * 2.8 + bvz * 0.35,
      false
    );
  }
}

export function animateIdleDriver(k: KartState, elapsed: number, revving = 0, dt = 0.016) {
  const rig = k.rig;
  const s = k.seed * 7;
  const style = k.char.personality.animStyle;

  if (k.emoteTimer > 0) {
    k.emoteTimer = Math.max(0, k.emoteTimer - dt);
    if (k.emoteTimer <= 0) k.emoteKind = "none";
  }
  const selActive = k.emoteKind === "select" && k.emoteTimer > 0;
  const selP = selActive ? 1 - k.emoteTimer / Math.max(0.15, k.emoteDur) : 0;
  const selEnv = selActive ? Math.sin(selP * Math.PI) : 0;

  const vibe = revving > 0 ? Math.sin(elapsed * 42 + s) * 0.015 : 0;
  let breath = Math.sin(elapsed * 2.8 + s) * 0.018;
  let hopY = 0;
  let torsoX = revving * 0.14;
  let torsoY = 0;
  let torsoZ = 0;
  let headX = revving * 0.08;
  let headY = 0;
  let headZ = 0;
  let stalkX = revving * 0.16;
  let stalkZ = 0;
  let scarfAmp = 1.0;

  if (style === "pro") {
    // Turbo: Energetic sporty racer — active track-checking glances, upbeat bounce & confident nods!
    breath = Math.sin(elapsed * 3.4 + s) * 0.020;
    const nod = Math.pow(Math.max(0, Math.sin(elapsed * 1.9 + s)), 6) * 0.14;
    torsoX += -0.05 + Math.sin(elapsed * 3.2 + s) * 0.035;
    torsoZ = Math.sin(elapsed * 2.1 + s) * 0.075;
    torsoY = Math.sin(elapsed * 1.5 + s) * 0.08;
    headY = Math.sin(elapsed * 1.85 + s) * 0.30;
    headX += nod + Math.sin(elapsed * 3.6 + s) * 0.04;
    headZ = Math.cos(elapsed * 2.1 + s) * 0.09;
    stalkX += Math.sin(elapsed * 4.4 + s) * 0.09;
    stalkZ = Math.cos(elapsed * 3.4 + s) * 0.11;
    if (selActive) {
      hopY = Math.abs(Math.sin(selP * Math.PI * 2)) * 0.12;
      torsoX += -0.10 * selEnv;
      torsoZ += Math.sin(selP * Math.PI * 4) * 0.16;
      headX += 0.16 * selEnv;
      stalkX += 0.22 * selEnv;
    }
  } else if (style === "pirate") {
    // Kapten Karang: Proud swaggering pirate captain with periodic hearty belly-laugh bursts!
    breath = Math.sin(elapsed * 2.1 + s) * 0.025;
    const laughCycle = (elapsed * 0.24 + k.seed) % 1.0;
    const laughBurst = laughCycle < 0.26 ? Math.sin((laughCycle / 0.26) * Math.PI) : 0;
    const chuckle = laughBurst * Math.sin(elapsed * 19.0) * 0.075;
    torsoX += 0.07 + laughBurst * 0.18 + chuckle;
    torsoZ = Math.sin(elapsed * 1.2 + s) * 0.09;
    torsoY = Math.sin(elapsed * 0.9 + s) * 0.10;
    headX += 0.11 + laughBurst * 0.20 + chuckle * 1.4; // Chin-up proud captain + laugh tilt-back!
    headY = Math.sin(elapsed * 0.95 + s) * 0.34;
    headZ = Math.sin(elapsed * 1.2 + s) * 0.08;
    stalkX += laughBurst * 0.20 + Math.sin(elapsed * 3.0 + s) * 0.06;
    stalkZ = Math.cos(elapsed * 2.0 + s) * 0.08;
    scarfAmp = 1.15 + laughBurst * 1.4;
    if (selActive) {
      const ch = Math.sin(selP * Math.PI * 6) * 0.08 * selEnv;
      hopY = Math.abs(Math.sin(selP * Math.PI * 2)) * 0.08;
      torsoX += 0.26 * selEnv + ch;
      headX += 0.28 * selEnv + ch * 1.4;
      torsoZ += Math.sin(selP * Math.PI * 2) * 0.18;
      scarfAmp = 2.4;
    }
  } else if (style === "shinobi") {
    // Kiko: Calm centered shinobi focus + lightning-sharp stepped glances + whipping twin ribbons!
    breath = Math.sin(elapsed * 1.8 + s) * 0.011;
    const stepPhase = (elapsed * 0.55 + k.seed * 3) % 4.0;
    const snapLook = (val: number) => Math.tanh(Math.sin(val * Math.PI * 0.5) * 4.5);
    torsoX += -0.12 + Math.sin(elapsed * 1.8 + s) * 0.015; // Taut focused ninja crouch
    torsoZ = Math.sin(elapsed * 1.0 + s) * 0.025;
    torsoY = snapLook(stepPhase) * 0.08;
    headY = snapLook(stepPhase) * 0.38; // Crisp snapped shinobi gaze!
    headX += -0.05 + Math.sin(elapsed * 1.8 + s) * 0.018;
    headZ = -snapLook(stepPhase) * 0.05;
    stalkX += -0.04 + Math.sin(elapsed * 3.0 + s) * 0.03;
    stalkZ = -snapLook(stepPhase) * 0.07;
    scarfAmp = 1.65;
    if (selActive) {
      // Crisp respectful shinobi bow -> razor-fast snap upright!
      const bow = selP < 0.55 ? Math.sin((selP / 0.55) * Math.PI) : 0;
      torsoX += -0.34 * bow;
      headX += -0.24 * bow;
      headY = selP >= 0.55 ? (1 - (selP - 0.55) / 0.45) * 0.28 : 0;
      scarfAmp = 2.6;
    }
  } else {
    // Luna: Super bouncy bubbly zero-G astro groove with curious head-tilts & joyful wiggles!
    breath = Math.sin(elapsed * 4.4 + s) * 0.022;
    hopY = Math.abs(Math.sin(elapsed * 4.0 + s)) * 0.038;
    torsoX += -0.02 + Math.sin(elapsed * 4.0 + s) * 0.05;
    torsoZ = Math.sin(elapsed * 2.8 + s) * 0.11;
    torsoY = Math.cos(elapsed * 2.2 + s) * 0.10;
    headY = Math.sin(elapsed * 2.4 + s) * 0.32;
    headX += Math.sin(elapsed * 4.8 + s) * 0.08;
    headZ = Math.sin(elapsed * 2.8 + s) * 0.18; // Cute playful curious head tilts!
    stalkX += Math.sin(elapsed * 5.6 + s) * 0.14;
    stalkZ = Math.cos(elapsed * 4.6 + s) * 0.18;
    scarfAmp = 1.35;
    if (selActive) {
      // Joyful zero-G triple star-hop & excited head wiggle!
      hopY = Math.abs(Math.sin(selP * Math.PI * 3)) * 0.16;
      torsoZ += Math.sin(selP * Math.PI * 6) * 0.22 * selEnv;
      headZ += -Math.sin(selP * Math.PI * 6) * 0.26 * selEnv;
      stalkZ += Math.sin(selP * Math.PI * 8) * 0.32 * selEnv;
      scarfAmp = 2.2;
    }
  }

  if (rig.driverGroup) {
    rig.driverGroup.position.y = rig.driverBaseY + vibe * 0.6 + hopY;
    rig.driverGroup.scale.set(1 + breath, 1 - breath * 0.6, 1 + breath);
  }
  if (rig.torsoPivot) {
    rig.torsoPivot.rotation.order = "YXZ";
    rig.torsoPivot.rotation.x = torsoX;
    rig.torsoPivot.rotation.z = torsoZ;
    rig.torsoPivot.rotation.y = torsoY;
  }
  if (rig.headRig) {
    rig.headRig.rotation.order = "YXZ";
    rig.headRig.rotation.y = headY;
    rig.headRig.rotation.x = headX;
    rig.headRig.rotation.z = headZ;
  }
  if (rig.eyeStalkL) {
    rig.eyeStalkL.rotation.x = stalkX;
    rig.eyeStalkL.rotation.z = stalkZ;
  }
  if (rig.eyeStalkR) {
    rig.eyeStalkR.rotation.x = stalkX * 0.94;
    rig.eyeStalkR.rotation.z = -stalkZ * 0.94;
  }
  if (rig.shellPivot) {
    rig.shellPivot.rotation.x = vibe * 2.2 + hopY * 0.9 + Math.sin(elapsed * 2.8 + s) * 0.025;
  }
  if (rig.scarfTail) {
    const breeze = Math.sin(elapsed * (4.8 * scarfAmp) + s) * (0.09 * scarfAmp) + revving * Math.sin(elapsed * 24 + s) * 0.08;
    rig.scarfTail.rotation.x = -0.06 + breeze * 0.45;
    rig.scarfTail.rotation.y = (style === "shinobi" ? 0.0 : 0.08) + breeze;
  }
  if (rig.bodyPivot) {
    rig.bodyPivot.position.y = vibe;
  }
  if (rig.steerWheelSpin && selActive && style === "pro") {
    rig.steerWheelSpin.rotation.z = Math.sin(selP * Math.PI * 4) * 0.35;
  }

  updateCharacterEyes(k, dt, selActive || revving > 0, false, false);
}

interface ObbContact {
  nx: number;
  nz: number;
  pen: number;
  midX: number;
  midZ: number;
}

// Exact 2D Oriented Bounding Box (SAT) kart-to-kart contact test:
// Matches real tire-to-tire width & bumper-to-bumper length (no invisible side forcefield & no bumper clipping!)
function testKartObb(a: KartState, b: KartState): ObbContact | null {
  const sA = a.scale || 1;
  const sB = b.scale || 1;
  const dx = b.pos.x - a.pos.x;
  const dz = b.pos.z - a.pos.z;
  const maxR = 2.02 * (sA + sB);
  const d2 = dx * dx + dz * dz;
  if (d2 >= maxR * maxR || d2 < 1e-6) return null;

  const hA = a.heading + a.driftYaw * 0.45;
  const hB = b.heading + b.driftYaw * 0.45;
  const fAx = -Math.sin(hA), fAz = -Math.cos(hA);
  const rAx = Math.cos(hA), rAz = -Math.sin(hA);
  const fBx = -Math.sin(hB), fBz = -Math.cos(hB);
  const rBx = Math.cos(hB), rBz = -Math.sin(hB);

  const hwA = 1.08 * sA, hlA = 1.62 * sA;
  const hwB = 1.08 * sB, hlB = 1.62 * sB;

  let minPen = 1e9;
  let bestNx = 0;
  let bestNz = 0;
  let bestEA = 0;

  const axes: [number, number][] = [
    [rAx, rAz],
    [fAx, fAz],
    [rBx, rBz],
    [fBx, fBz],
  ];

  for (let i = 0; i < 4; i++) {
    let ax = axes[i][0];
    let az = axes[i][1];
    const centerProj = dx * ax + dz * az;
    const dist = Math.abs(centerProj);
    const eA = hwA * Math.abs(rAx * ax + rAz * az) + hlA * Math.abs(fAx * ax + fAz * az);
    const eB = hwB * Math.abs(rBx * ax + rBz * az) + hlB * Math.abs(fBx * ax + fBz * az);
    const pen = eA + eB - dist;
    if (pen <= 0) return null;
    if (pen < minPen) {
      minPen = pen;
      if (centerProj < 0) {
        ax = -ax;
        az = -az;
      }
      bestNx = ax;
      bestNz = az;
      bestEA = eA;
    }
  }

  const contactDist = Math.max(0.2, bestEA - minPen * 0.5);
  return {
    nx: bestNx,
    nz: bestNz,
    pen: minPen,
    midX: a.pos.x + bestNx * contactDist,
    midZ: a.pos.z + bestNz * contactDist,
  };
}

export function resolveKartCollisions(
  racers: KartState[],
  dt: number,
  raceTime: number,
  cb?: KartPhysicsCallbacks,
  track?: TrackSplineData
) {
  if (racers.length < 2) return;

  // Decrement per-kart bump cooldown ONCE per physics step (not once per pair!)
  for (let i = 0; i < racers.length; i++) {
    if (racers[i].bumpCd > 0) racers[i].bumpCd = Math.max(0, racers[i].bumpCd - dt);
  }

  // 2-pass iterative OBB solver cleanly resolves multi-kart squeezes & side-by-side contact without jitter
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        if (a.finishTime !== null || b.finishTime !== null) continue;
        if (Math.abs(a.worldY - b.worldY) > 1.85) continue;

        const contact = testKartObb(a, b);
        if (!contact) continue;

        const { nx, nz, pen, midX, midZ } = contact;

        // Effective mass: heavy characters & vehicles (Kapten Karang / Tank Besi), boosting & shielded karts hold their line better!
        let mA = (a.mass || 1) / Math.max(0.65, a.combinedStat.wallMul);
        let mB = (b.mass || 1) / Math.max(0.65, b.combinedStat.wallMul);
        if (a.boostTime > 0 && b.boostTime <= 0) mA *= 1.55;
        else if (b.boostTime > 0 && a.boostTime <= 0) mB *= 1.55;
        if (a.shieldTime > 0 && b.shieldTime <= 0) mA *= 2.0;
        else if (b.shieldTime > 0 && a.shieldTime <= 0) mB *= 2.0;
        const shareA = mB / (mA + mB);
        const shareB = mA / (mA + mB);

        // Smooth positional separation with tiny 0.02m slop (prevents overlap without snappy teleporting!)
        const corr = Math.max(0, pen - 0.02) * (iter === 0 ? 0.65 : 0.45);
        if (corr > 0) {
          a.pos.x -= nx * corr * shareA;
          a.pos.z -= nz * corr * shareA;
          b.pos.x += nx * corr * shareB;
          b.pos.z += nz * corr * shareB;

          // Keep pushed karts cleanly inside road borders so a rival never shoves you through walls/railings
          if (track) {
            for (const k of [a, b]) {
              const q = track.nearest(k.pos.x, k.pos.z, k.lastIdx);
              k.lastIdx = q.idx;
              k.lateral = q.lateral;
              const lim = track.half - 1.05 * (k.scale || 1);
              if (Math.abs(q.lateral) > lim) {
                const tn = track.normals[q.idx];
                const sgn = Math.sign(q.lateral);
                const over = Math.abs(q.lateral) - lim;
                k.pos.x -= tn.x * over * sgn;
                k.pos.z -= tn.z * over * sgn;
                k.lateral = lim * sgn;
              }
            }
          }

          // Immediately sync visual meshes on the same frame so bumpers/wheels never visually clip!
          a.rig.root.position.x = a.pos.x;
          a.rig.root.position.z = a.pos.z;
          b.rig.root.position.x = b.pos.x;
          b.rig.root.position.z = b.pos.z;
        }

        // Only apply impulse & effects on pass 0
        if (iter > 0) continue;

        const dirA = a.heading + a.driftOffset;
        const dirB = b.heading + b.driftOffset;
        const avx = -Math.sin(dirA) * a.speed + a.bumpVx;
        const avz = -Math.cos(dirA) * a.speed + a.bumpVz;
        const bvx = -Math.sin(dirB) * b.speed + b.bumpVx;
        const bvz = -Math.cos(dirB) * b.speed + b.bumpVz;
        const relN = (bvx - avx) * nx + (bvz - avz) * nz;

        if (relN >= 0.45) continue;

        const vClose = Math.max(0, -relN);
        const fxA = -Math.sin(a.heading), fzA = -Math.cos(a.heading);
        const rxA = Math.cos(a.heading), rzA = -Math.sin(a.heading);
        const fxB = -Math.sin(b.heading), fzB = -Math.cos(b.heading);
        const rxB = Math.cos(b.heading), rzB = -Math.sin(b.heading);
        const fwdDot = nx * fxA + nz * fzA;
        const sideA = nx * rxA + nz * rzA;
        const sideB = nx * rxB + nz * rzB;
        const isRearEnd = Math.abs(fwdDot) > 0.62;

        // Cancel existing inward bump velocity along contact normal
        const inA = a.bumpVx * nx + a.bumpVz * nz;
        if (inA > 0) {
          a.bumpVx -= nx * inA;
          a.bumpVz -= nz * inA;
        }
        const inB = b.bumpVx * nx + b.bumpVz * nz;
        if (inB < 0) {
          b.bumpVx -= nx * inB;
          b.bumpVz -= nz * inB;
        }

        // Natural proportional impulse: gentle side rub stays smooth & weighty, hard slam feels punchy!
        const hasShieldBash =
          (a.shieldTime > 0 && b.shieldTime <= 0 && b.spinTime <= 0) ||
          (b.shieldTime > 0 && a.shieldTime <= 0 && a.spinTime <= 0);
        const hasBoostRam =
          (a.boostTime > 0 && b.boostTime <= 0 && vClose > 4.0) ||
          (b.boostTime > 0 && a.boostTime <= 0 && vClose > 4.0);

        let imp: number;
        if (isRearEnd && !hasShieldBash) {
          // Rear-ending: transfer forward momentum smoothly ("bump-draft") instead of reverse pinball bounce!
          const rear = fwdDot > 0 ? a : b;
          const front = fwdDot > 0 ? b : a;
          const shareFront = fwdDot > 0 ? shareB : shareA;
          const shareRear = fwdDot > 0 ? shareA : shareB;
          const speedDiff = Math.max(0, rear.speed - front.speed);
          const dv = Math.min(6.2, speedDiff * 0.62 + 0.55);
          front.speed += dv * shareFront * 0.85;
          rear.speed = Math.max(front.speed * 0.90, rear.speed - dv * shareRear * 0.78);

          // Gentle lateral glance off the bumper if off-center so rear kart naturally slides past instead of sticking!
          const rearSide = fwdDot > 0 ? sideA : -sideB;
          const glance = (Math.abs(rearSide) > 0.08 ? Math.sign(rearSide) : (rear.lateral >= 0 ? -1 : 1)) * Math.min(3.8, 0.8 + speedDiff * 0.28);
          const rRx = fwdDot > 0 ? rxA : rxB;
          const rRz = fwdDot > 0 ? rzA : rzB;
          rear.bumpVx = Math.max(-12, Math.min(12, rear.bumpVx - rRx * glance * shareRear));
          rear.bumpVz = Math.max(-12, Math.min(12, rear.bumpVz - rRz * glance * shareRear));
          front.bumpVx = Math.max(-12, Math.min(12, front.bumpVx + rRx * glance * 0.45 * shareFront));
          front.bumpVz = Math.max(-12, Math.min(12, front.bumpVz + rRz * glance * 0.45 * shareFront));

          imp = Math.min(11.0, speedDiff * 0.85 + pen * 3.2);
          // Natural longitudinal G-force jolt on drivers & suspension
          rear.torsoPitchV -= Math.min(2.8, 0.7 + imp * 0.20);
          front.torsoPitchV += Math.min(2.8, 0.7 + imp * 0.20);
        } else {
          // Side-by-side fender rubbing or angled slam: smooth proportional separation!
          const restit = hasShieldBash ? 1.45 : hasBoostRam ? 1.28 : 1.05;
          imp = Math.min(14.0, (vClose * 1.15 + Math.max(0, pen - 0.03) * 3.8 + (vClose > 1.2 ? 1.2 : 0.5)) * restit);
          const pushScale = hasShieldBash ? 1.25 : 0.92;
          a.bumpVx = Math.max(-14, Math.min(14, a.bumpVx - nx * imp * pushScale * shareA));
          a.bumpVz = Math.max(-14, Math.min(14, a.bumpVz - nz * imp * pushScale * shareA));
          b.bumpVx = Math.max(-14, Math.min(14, b.bumpVx + nx * imp * pushScale * shareB));
          b.bumpVz = Math.max(-14, Math.min(14, b.bumpVz + nz * imp * pushScale * shareB));

          // Minimal natural tire-rub scrub (keeps race flow smooth instead of stalling!)
          const scrub = Math.min(0.06, 0.012 + vClose * 0.0045);
          a.speed *= 1 - scrub * shareA;
          b.speed *= 1 - scrub * shareB;

          // Smooth lateral slip nudge instead of jerky instant heading teleport!
          a.driftOffset = Math.max(-0.55, Math.min(0.55, a.driftOffset - sideA * Math.min(0.11, imp * 0.011) * shareA));
          b.driftOffset = Math.max(-0.55, Math.min(0.55, b.driftOffset + sideB * Math.min(0.11, imp * 0.011) * shareB));
        }

        // Shield Bash & Hard Boost Ram reactions (gentle side brushes NEVER launch karts into the air!)
        let bash = false;
        if (a.shieldTime > 0 && b.shieldTime <= 0 && b.spinTime <= 0) {
          a.shieldTime = 0;
          b.spinTime = 0.74 * b.combinedStat.spinMul;
          b.spinDur = b.spinTime;
          b.spinKind = "heavy";
          b.spinDir = sideB >= 0 ? 1 : -1;
          b.boostTime = 0;
          b.drifting = false;
          b.grounded = false;
          b.worldY = b.gy + 0.08;
          b.vy = 3.8;
          b.landSquash = 0.20;
          bash = true;
        } else if (b.shieldTime > 0 && a.shieldTime <= 0 && a.spinTime <= 0) {
          b.shieldTime = 0;
          a.spinTime = 0.74 * a.combinedStat.spinMul;
          a.spinDur = a.spinTime;
          a.spinKind = "heavy";
          a.spinDir = sideA >= 0 ? -1 : 1;
          a.boostTime = 0;
          a.drifting = false;
          a.grounded = false;
          a.worldY = a.gy + 0.08;
          a.vy = 3.8;
          a.landSquash = 0.20;
          bash = true;
        } else if (imp > 9.2 && (vClose > 6.5 || hasBoostRam)) {
          // Only truly heavy rams cause a crisp low suspension hop (max 2.3m/s — planted & tactile!)
          if (a.grounded && shareA > 0.48) {
            a.grounded = false;
            a.worldY = a.gy + 0.04;
            a.vy = Math.min(2.3, (1.2 + (imp - 9.2) * 0.22) * shareA);
          }
          if (b.grounded && shareB > 0.48) {
            b.grounded = false;
            b.worldY = b.gy + 0.04;
            b.vy = Math.min(2.3, (1.2 + (imp - 9.2) * 0.22) * shareB);
          }
          a.landSquash = Math.max(a.landSquash, Math.min(0.14, imp * 0.012) * shareA);
          b.landSquash = Math.max(b.landSquash, Math.min(0.14, imp * 0.012) * shareB);
          if (hasBoostRam && a.boostTime > 0 && b.boostTime <= 0 && shareB > 0.54) {
            b.drifting = false;
            b.charge = 0;
            bash = true;
          } else if (hasBoostRam && b.boostTime > 0 && a.boostTime <= 0 && shareA > 0.54) {
            a.drifting = false;
            a.charge = 0;
            bash = true;
          }
        }

        // Expressive, proportional physical reaction on chassis roll, suspension & driver torso/eyestalks!
        const rollKick = Math.min(4.2, imp * 0.34);
        const sDirA = Math.abs(sideA) > 0.12 ? Math.sign(sideA) : 0;
        const sDirB = Math.abs(sideB) > 0.12 ? Math.sign(sideB) : 0;
        a.rollV -= sDirA * rollKick * shareA;
        b.rollV += sDirB * rollKick * shareB;
        a.torsoRollV -= sDirA * rollKick * 0.65 * shareA;
        b.torsoRollV += sDirB * rollKick * 0.65 * shareB;
        a.stalkRollV -= sDirA * rollKick * 0.95 * shareA;
        b.stalkRollV += sDirB * rollKick * 0.95 * shareB;
        const suspKick = Math.min(2.6, 0.5 + imp * 0.18);
        a.suspV -= suspKick * shareA;
        b.suspV -= suspKick * shareB;

        // Fire SFX/sparks callback whenever karts make contact & cooldown ready (eliminates jitter spam!)
        if ((imp > 0.9 || bash) && (a.bumpCd <= 0 || b.bumpCd <= 0 || bash)) {
          a.bumpCd = bash ? 0.28 : 0.18;
          b.bumpCd = bash ? 0.28 : 0.18;
          const midY = (a.worldY + b.worldY) * 0.5 + 0.52;
          cb?.onKartBump?.(a, b, imp, midX, midY, midZ, bash);
        }
      }
    }
  }
}
