// Complete Semi-Realistic Crash Bekicot Item & Dynamic Biome Track Hazard System
// 7 Items: Boost, Turbo x3, Homing Missile (with contrail & target-lock), Dual-Mode Bom TNT (throw/drop),
// Iridescent Motor-Oil Slick, Fresnel Hex-Plasma Shield, and Badai Petir / Hujan Garam!
// Plus 5 Biome Dynamic Track Hazards: Reef Crabs (Pantai), Toxic Spore Vents (Hutan),
// Erupting Magma Boulders (Kawah), Rolling Snowballs (Salju), and Canyon Boulders (Ngarai)!

import * as RE from "rogue-engine";
import * as THREE from "three";
import { SharedAssets } from "../Scripts/BekicotAssetLoader";
import { AI_PROFILES, ItemType, PhysicsTuning } from "../Scripts/BekicotConfig";
import { KartState, kartTouch } from "../Scripts/BekicotKartPhysics";
import { TrackSplineData } from "../Scripts/TrackSpline";

export interface CrateEntry {
  obj: THREE.Object3D;
  idx: number;
  active: boolean;
  timer: number;
  popT: number;
}

export interface OilEntry {
  mesh: THREE.Mesh;
  life: number;
}

export interface MissileEntry {
  mesh: THREE.Group;
  lockRing: THREE.Mesh | null;
  owner: KartState;
  target: KartState | null;
  heading: number;
  speed: number;
  life: number;
  lastIdx: number;
  warned: boolean;
  trailAcc: number;
}

export interface TntEntry {
  mesh: THREE.Group;
  owner: KartState;
  vx: number;
  vy: number;
  vz: number;
  armed: boolean;
  fuse: number;
  life: number;
  lastIdx: number;
  tickAcc: number;
  sparkAcc: number;
  graceT: number; // brief owner immunity right after throw/drop
  spinX: number;
  spinZ: number;
  baseEmissive: THREE.MeshStandardMaterial | null;
}

export interface StormStrikeEntry {
  owner: KartState;
  target: KartState;
  cloud: THREE.Group;
  bolt: THREE.Group | null;
  phase: "telegraph" | "flash";
  timer: number;
  struck: boolean;
}

export interface ScorchMarkEntry {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export type TrackHazardKind = "crab" | "spore" | "magma" | "snowball" | "boulder";

export interface TrackHazardEntry {
  kind: TrackHazardKind;
  mesh: THREE.Group;
  auxMesh?: THREE.Group; // e.g. lava rock projectile or spore mist zone
  idx: number;
  phase: number;
  speed: number;
  lat: number;
  latMin: number;
  latMax: number;
  radius: number;
  active: boolean; // whether hazard zone currently deals hit
  hitX: number;
  hitY: number;
  hitZ: number;
  fxAcc: number;
  cycleT: number;
  projY?: number;
  projVy?: number;
  projLat?: number;
  projLatV?: number;
}

export interface HazardAvoidPoint {
  x: number;
  z: number;
  r: number;
}

export interface ItemCallbacks {
  onCratePickup?: (kart: KartState, pos: THREE.Vector3, groundY: number) => void;
  onRouletteTick?: (kart: KartState, progress: number) => void;
  onItemReady?: (kart: KartState, item: ItemType) => void;
  onItemUse?: (kart: KartState, item: ItemType, dropBehind?: boolean) => void;
  onMissileWarning?: (target: KartState) => void;
  onShieldBreak?: (kart: KartState) => void;
  onKartHit?: (kart: KartState, source: "missile" | "oil" | "tnt" | "storm", attacker?: KartState) => void;
  onHazardHit?: (kart: KartState, kind: TrackHazardKind) => void;
  onExplosion?: (x: number, y: number, z: number, groundY: number, scale?: number) => void;
  onRocketTrail?: (x: number, y: number, z: number, vx: number, vz: number) => void;
  onFuseSparks?: (x: number, y: number, z: number) => void;
  onTntTick?: (x: number, y: number, z: number, urgent: boolean) => void;
  onOilSplash?: (x: number, y: number, z: number, count?: number) => void;
  onBoostIgnition?: (kart: KartState, colorHex: number) => void;
  onStormCast?: (caster: KartState) => void;
  onLightningStrike?: (target: KartState, blocked: boolean, caster: KartState) => void;
  onSporePuff?: (x: number, y: number, z: number, count?: number) => void;
  onSnowBurst?: (x: number, y: number, z: number, count?: number) => void;
  onDust?: (x: number, y: number, z: number, color: number, vx?: number, vz?: number) => void;
  onBurst?: (x: number, y: number, z: number, color: number, count?: number) => void;
}

// Semi-realistic thin-film iridescent motor-oil puddle GLSL shader
const OIL_SLICK_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OIL_SLICK_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float ang = atan(p.y, p.x);
    float blobR = 0.78 + 0.14 * sin(ang * 3.0 + 0.7) + 0.08 * cos(ang * 5.0 - 1.2);
    float d = length(p) / blobR;
    if (d > 1.0) discard;

    float edge = smoothstep(1.0, 0.78, d);
    float n1 = noise(p * 3.8 + vec2(uTime * 0.18, -uTime * 0.12));
    float n2 = noise(p * 7.5 - vec2(uTime * 0.14, uTime * 0.20));

    // View-dependent petrol thin-film rainbow interference
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormal), V)), 1.65);
    float phase = (n1 * 2.2 + n2 * 0.9 + fresnel * 2.6 + d * 1.4) * 3.14159;
    vec3 irid = 0.5 + 0.5 * cos(phase + vec3(0.0, 2.094, 4.188));

    // Wet glossy specular sheen from high overhead sun
    vec3 L = normalize(vec3(0.55, 0.85, 0.35));
    vec3 H = normalize(L + V);
    float spec = pow(max(0.0, dot(normalize(vNormal + vec3((n2 - 0.5) * 0.16, 0.0, (n1 - 0.5) * 0.16)), H)), 42.0);

    vec3 darkOil = vec3(0.035, 0.04, 0.055);
    vec3 col = mix(darkOil, irid * 0.58 + vec3(0.06, 0.05, 0.10), (0.26 + 0.52 * fresnel) * smoothstep(0.95, 0.25, d));
    col += vec3(0.85, 0.92, 1.0) * spec * 0.72;
    gl_FragColor = vec4(col, edge * 0.94);
  }
`;

function makeTntCrateTexture(): THREE.Texture {
  if (typeof document === "undefined") {
    const t = new THREE.DataTexture(new Uint8Array([185, 36, 28, 255]), 1, 1);
    t.needsUpdate = true;
    return t;
  }
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  // Weathered crimson painted wooden slats
  g.fillStyle = "#991b1b";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 === 0 ? "#b91c1c" : "#881313";
    g.fillRect(0, i * 43, 256, 40);
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.fillRect(0, i * 43 + 40, 256, 3);
  }
  // Dark steel corner frame & hazard tape
  g.strokeStyle = "#1f2937";
  g.lineWidth = 22;
  g.strokeRect(11, 11, 234, 234);
  // Yellow stencil band
  g.fillStyle = "#facc15";
  g.fillRect(22, 82, 212, 92);
  g.fillStyle = "#111827";
  g.fillRect(22, 82, 212, 8);
  g.fillRect(22, 166, 212, 8);
  // Crisp industrial TNT stencil
  g.fillStyle = "#111827";
  g.font = "900 66px system-ui, Impact, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("TNT", 128, 130);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeScorchTexture(): THREE.Texture {
  if (typeof document === "undefined") {
    const t = new THREE.DataTexture(new Uint8Array([18, 16, 16, 220]), 1, 1);
    t.needsUpdate = true;
    return t;
  }
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 58);
  gr.addColorStop(0.0, "rgba(12, 10, 10, 0.88)");
  gr.addColorStop(0.45, "rgba(28, 22, 20, 0.62)");
  gr.addColorStop(0.78, "rgba(45, 32, 24, 0.22)");
  gr.addColorStop(1.0, "rgba(0, 0, 0, 0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  // Radial soot streaks
  g.strokeStyle = "rgba(15, 12, 12, 0.35)";
  g.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.14;
    g.beginPath();
    g.moveTo(64 + Math.cos(a) * 14, 64 + Math.sin(a) * 14);
    g.lineTo(64 + Math.cos(a) * (42 + (i % 4) * 5), 64 + Math.sin(a) * (42 + (i % 4) * 5));
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

@RE.registerComponent
export default class BekicotItemSystem extends RE.Component {
  @RE.props.group("Konfigurasi Item")
  @RE.props.num(2, 12, 0.5) boxRespawnTime = 5.0;
  @RE.props.num(25, 70, 1) missileSpeed = 48;
  @RE.props.num(0.5, 2.5, 0.05) spinDuration = 1.25;
  @RE.props.num(3, 14, 0.5) shieldDuration = 8.0;
  @RE.props.checkbox() enableBiomeHazards = false;

  public crates: CrateEntry[] = [];
  public oils: OilEntry[] = [];
  public missiles: MissileEntry[] = [];
  public tnts: TntEntry[] = [];
  public storms: StormStrikeEntry[] = [];
  public scorches: ScorchMarkEntry[] = [];
  public hazards: TrackHazardEntry[] = [];

  private fxGroup: THREE.Group | null = null;
  private hazardGroup: THREE.Group | null = null;
  private oilGeo: THREE.PlaneGeometry | null = null;
  private oilMat: THREE.ShaderMaterial | null = null;
  private scorchGeo: THREE.PlaneGeometry | null = null;
  private scorchTex: THREE.Texture | null = null;
  private lockRingGeo: THREE.RingGeometry | null = null;
  private lockRingMat: THREE.MeshBasicMaterial | null = null;
  private tntGeo: THREE.BoxGeometry | null = null;
  private tntTex: THREE.Texture | null = null;
  private tntFuseGeo: THREE.CylinderGeometry | null = null;
  private tntFuseMat: THREE.MeshStandardMaterial | null = null;
  private tntSparkGeo: THREE.SphereGeometry | null = null;
  private tntSparkMat: THREE.MeshBasicMaterial | null = null;
  private stormCloudTex: THREE.Texture | null = null;
  private stormCloudMat: THREE.SpriteMaterial | null = null;
  private stormGlowMat: THREE.SpriteMaterial | null = null;
  private elapsed = 0;

  private missileParts: {
    bodyGeo: THREE.BufferGeometry;
    noseGeo: THREE.BufferGeometry;
    bellGeo: THREE.BufferGeometry;
    flameGeo: THREE.BufferGeometry;
    finGeos: THREE.BufferGeometry[];
    bandAGeo: THREE.BufferGeometry;
    bandBGeo: THREE.BufferGeometry;
    bodyMat: THREE.MeshStandardMaterial;
    noseMat: THREE.MeshStandardMaterial;
    finMat: THREE.MeshStandardMaterial;
    bellMat: THREE.MeshStandardMaterial;
    flameMat: THREE.MeshBasicMaterial;
  } | null = null;

  start() {
    this.initSceneContainers();
  }

  public initSceneContainers() {
    const scene = RE.Runtime.scene;
    if (!scene) return;
    if (!this.fxGroup) {
      this.fxGroup = new THREE.Group();
      this.fxGroup.name = "BekicotItemsDynamic";
      scene.add(this.fxGroup);
    }
    if (!this.hazardGroup) {
      this.hazardGroup = new THREE.Group();
      this.hazardGroup.name = "BekicotBiomeHazards";
      scene.add(this.hazardGroup);
    }
    this.collectCrates();
  }

  public collectCrates(rootObj?: THREE.Object3D, track?: TrackSplineData) {
    this.crates = [];
    const target = rootObj || this.object3d;
    target.traverse((obj) => {
      if (obj.userData?.kind === "itemCrate") {
        this.crates.push({
          obj,
          idx: typeof obj.userData.trackIdx === "number" ? obj.userData.trackIdx : 0,
          active: true,
          timer: 0,
          popT: 0,
        });
      }
    });
    if (track) {
      this.buildBiomeHazards(track);
    }
  }

  public clearHazards() {
    if (this.hazardGroup) {
      while (this.hazardGroup.children.length > 0) {
        this.hazardGroup.remove(this.hazardGroup.children[0]);
      }
    }
    this.hazards = [];
  }

  public buildBiomeHazards(track: TrackSplineData) {
    this.clearHazards();
    if (!this.enableBiomeHazards) return;
    if (!this.hazardGroup) this.initSceneContainers();
    if (!this.hazardGroup) return;

    const tid = track.def.id;
    const N = track.N;
    const half = track.half;

    const makeIdx = (t: number) => (((Math.floor(t * N) % N) + N) % N);

    if (tid === "pantai") {
      // 2 Semi-Realistic Giant Reef Crabs scuttling back & forth across sunny beach bends!
      for (const [t, phase] of [[0.28, 0.0], [0.76, 2.2]] as [number, number][]) {
        const idx = makeIdx(t);
        const crab = this.buildCrabMesh();
        this.hazardGroup.add(crab);
        const p = track.pts[idx];
        this.hazards.push({
          kind: "crab",
          mesh: crab,
          idx,
          phase,
          speed: 1.05,
          lat: 0,
          latMin: -(half - 3.0),
          latMax: half - 3.0,
          radius: 1.55,
          active: true,
          hitX: p.x,
          hitY: p.y,
          hitZ: p.z,
          fxAcc: 0,
          cycleT: phase,
        });
      }
    } else if (tid === "hutan") {
      // 2 Bioluminescent Toxic Mushroom Spore Vents periodically puffing spore clouds onto the trail!
      for (const [t, side, phase] of [[0.24, 1, 0.0], [0.64, -1, 2.6]] as [number, number, number][]) {
        const idx = makeIdx(t);
        const { vent, mist } = this.buildSporeVentMesh();
        this.hazardGroup.add(vent);
        this.hazardGroup.add(mist);
        const p = track.pts[idx];
        const n = track.normals[idx];
        const vx = p.x + n.x * side * (half - 1.1);
        const vz = p.z + n.z * side * (half - 1.1);
        const vy = track.sampleTrackGround(vx, vz, idx).gy;
        vent.position.set(vx, vy, vz);
        vent.rotation.y = Math.atan2(-n.x * side, -n.z * side);

        const mx = p.x + n.x * side * (half * 0.42);
        const mz = p.z + n.z * side * (half * 0.42);
        const my = track.sampleTrackGround(mx, mz, idx).gy;
        mist.position.set(mx, my + 0.12, mz);

        this.hazards.push({
          kind: "spore",
          mesh: vent,
          auxMesh: mist,
          idx,
          phase,
          speed: 1.0,
          lat: side * half * 0.42,
          latMin: -half,
          latMax: half,
          radius: 2.85,
          active: false,
          hitX: mx,
          hitY: my,
          hitZ: mz,
          fxAcc: 0,
          cycleT: phase,
        });
      }
    } else if (tid === "kawah") {
      // 2 Volcanic Lava Fissure Vents erupting incandescent magma boulders onto the volcanic road!
      for (const [t, side, phase] of [[0.34, -1, 0.0], [0.72, 1, 2.4]] as [number, number, number][]) {
        const idx = makeIdx(t);
        const { vent, rock } = this.buildMagmaHazardMesh();
        this.hazardGroup.add(vent);
        this.hazardGroup.add(rock);
        const p = track.pts[idx];
        const n = track.normals[idx];
        const vx = p.x + n.x * side * (half + 1.4);
        const vz = p.z + n.z * side * (half + 1.4);
        const vy = track.sampleTrackGround(vx, vz, idx).gy;
        vent.position.set(vx, vy - 0.1, vz);
        rock.visible = false;

        this.hazards.push({
          kind: "magma",
          mesh: vent,
          auxMesh: rock,
          idx,
          phase,
          speed: side,
          lat: side * (half + 1.4),
          latMin: -half + 2.0,
          latMax: half - 2.0,
          radius: 1.85,
          active: false,
          hitX: p.x,
          hitY: p.y,
          hitZ: p.z,
          fxAcc: 0,
          cycleT: phase,
          projY: vy,
          projVy: 0,
          projLat: side * (half + 1.4),
          projLatV: 0,
        });
      }
    } else if (tid === "salju") {
      // 2 Rolling Giant Alpine Snowballs tumbling across snowy hairpins!
      for (const [t, phase] of [[0.26, 0.0], [0.78, 1.9]] as [number, number][]) {
        const idx = makeIdx(t);
        const ball = this.buildSnowballMesh();
        this.hazardGroup.add(ball);
        const p = track.pts[idx];
        this.hazards.push({
          kind: "snowball",
          mesh: ball,
          idx,
          phase,
          speed: 1.15,
          lat: 0,
          latMin: -(half - 2.4),
          latMax: half - 2.4,
          radius: 1.72,
          active: true,
          hitX: p.x,
          hitY: p.y,
          hitZ: p.z,
          fxAcc: 0,
          cycleT: phase,
        });
      }
    } else if (tid === "ngarai") {
      // 2 Rolling Canyon Granite Boulders crossing open cliff stretches (safely outside bridges & tunnels!)
      for (const [t, phase] of [[0.27, 0.0], [0.54, 2.1]] as [number, number][]) {
        const idx = makeIdx(t);
        const boulder = this.buildBoulderMesh();
        this.hazardGroup.add(boulder);
        const p = track.pts[idx];
        this.hazards.push({
          kind: "boulder",
          mesh: boulder,
          idx,
          phase,
          speed: 0.98,
          lat: 0,
          latMin: -(half - 2.5),
          latMax: half - 2.5,
          radius: 1.65,
          active: true,
          hitX: p.x,
          hitY: p.y,
          hitZ: p.z,
          fxAcc: 0,
          cycleT: phase,
        });
      }
    }
  }

  private buildCrabMesh(): THREE.Group {
    const g = new THREE.Group();
    const shellMat = new THREE.MeshStandardMaterial({ color: 0xc23121, roughness: 0.36, metalness: 0.14 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xf4b082, roughness: 0.55, metalness: 0.05 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.15, metalness: 0.3 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), shellMat);
    body.scale.set(1.38, 0.58, 1.05);
    body.position.y = 0.62;
    body.castShadow = true;
    g.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.86, 12, 8), bellyMat);
    belly.scale.set(1.25, 0.36, 0.95);
    belly.position.y = 0.44;
    g.add(belly);

    // Snapping pincers
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.name = s < 0 ? "ClawL" : "ClawR";
      arm.position.set(s * 0.92, 0.65, -0.78);
      const claw = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), shellMat);
      claw.scale.set(0.85, 0.65, 1.35);
      arm.add(claw);
      g.add(arm);

      // Eyestalks
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 8), shellMat);
      stalk.position.set(s * 0.38, 1.04, -0.58);
      g.add(stalk);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
      eye.position.set(s * 0.38, 1.26, -0.60);
      g.add(eye);

      // Articulated legs (3 per side)
      for (let l = 0; l < 3; l++) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.95, 6), shellMat);
        leg.position.set(s * (1.12 + l * 0.06), 0.38, -0.25 + l * 0.38);
        leg.rotation.z = s * -0.78;
        g.add(leg);
      }
    }
    return g;
  }

  private buildSporeVentMesh(): { vent: THREE.Group; mist: THREE.Group } {
    const vent = new THREE.Group();
    const stemMat = new THREE.MeshStandardMaterial({ color: 0xd9c5a0, roughness: 0.78 });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x3f6212,
      roughness: 0.48,
      emissive: 0x65a30d,
      emissiveIntensity: 0.45,
    });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.64, 1.35, 10), stemMat);
    stem.position.y = 0.68;
    vent.add(stem);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1.12, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), capMat);
    cap.position.y = 1.28;
    cap.name = "SporeCap";
    vent.add(cap);

    // Translucent ground spore mist ring
    const mist = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xa3e635,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.CircleGeometry(2.65, 22), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.name = "SporeDisc";
    mist.add(ring);
    mist.visible = false;
    return { vent, mist };
  }

  private buildMagmaHazardMesh(): { vent: THREE.Group; rock: THREE.Group } {
    const vent = new THREE.Group();
    const rockPack = SharedAssets.pbr.get("basalt") || SharedAssets.pbr.get("rock");
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0x2b2429,
      roughness: 0.85,
      metalness: 0.12,
      map: rockPack?.color || null,
      normalMap: rockPack?.normal || null,
    });
    const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.85, 1.25, 10), coneMat);
    cone.position.y = 0.62;
    vent.add(cone);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.86, 12), lavaMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 1.26;
    vent.add(pool);

    const rock = new THREE.Group();
    const magmaRockMat = new THREE.MeshStandardMaterial({
      color: 0x3b1a14,
      emissive: 0xff5a12,
      emissiveIntensity: 1.35,
      roughness: 0.55,
    });
    const sphere = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), magmaRockMat);
    sphere.castShadow = true;
    rock.add(sphere);
    return { vent, rock };
  }

  private buildSnowballMesh(): THREE.Group {
    const g = new THREE.Group();
    const snowPack = SharedAssets.pbr.get("snow");
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      roughness: 0.78,
      metalness: 0.02,
      map: snowPack?.color || null,
      normalMap: snowPack?.normal || null,
    });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.42, 2), mat);
    mesh.position.y = 1.35;
    mesh.castShadow = true;
    mesh.name = "RollBody";
    g.add(mesh);
    return g;
  }

  private buildBoulderMesh(): THREE.Group {
    const g = new THREE.Group();
    const rockPack = SharedAssets.pbr.get("rock");
    const mat = new THREE.MeshStandardMaterial({
      color: 0x9c7b5c,
      roughness: 0.88,
      metalness: 0.06,
      map: rockPack?.color || null,
      normalMap: rockPack?.normal || null,
    });
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1.36, 1), mat);
    mesh.position.y = 1.26;
    mesh.castShadow = true;
    mesh.name = "RollBody";
    g.add(mesh);
    return g;
  }

  public getActiveHazards(): HazardAvoidPoint[] {
    const out: HazardAvoidPoint[] = [];
    for (const o of this.oils) {
      out.push({ x: o.mesh.position.x, z: o.mesh.position.z, r: 2.2 });
    }
    for (const t of this.tnts) {
      if (t.armed) out.push({ x: t.mesh.position.x, z: t.mesh.position.z, r: 3.6 });
    }
    for (const h of this.hazards) {
      if (h.active) out.push({ x: h.hitX, z: h.hitZ, r: h.radius + 1.2 });
    }
    return out;
  }

  public resetAll() {
    if (this.fxGroup) {
      for (const o of this.oils) this.fxGroup.remove(o.mesh);
      for (const m of this.missiles) {
        this.fxGroup.remove(m.mesh);
        if (m.lockRing) this.fxGroup.remove(m.lockRing);
      }
      for (const t of this.tnts) this.fxGroup.remove(t.mesh);
      for (const st of this.storms) {
        this.fxGroup.remove(st.cloud);
        if (st.bolt) this.fxGroup.remove(st.bolt);
      }
      for (const sc of this.scorches) this.fxGroup.remove(sc.mesh);
    }
    this.oils = [];
    this.missiles = [];
    this.tnts = [];
    this.storms = [];
    this.scorches = [];
    for (const c of this.crates) {
      c.active = true;
      c.timer = 0;
      c.popT = 0;
      c.obj.visible = true;
      c.obj.scale.setScalar(1);
    }
    for (const h of this.hazards) {
      h.cycleT = h.phase;
    }
  }

  private ensureMissileAssets() {
    if (this.missileParts) return this.missileParts;
    const prof = [
      [0.27, -0.30], [0.27, 0.18], [0.235, 0.30], [0.235, 0.66],
      [0.285, 0.72], [0.285, 0.78], [0.235, 0.84], [0.19, 0.98], [0.17, 1.02],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const bodyGeo = new THREE.LatheGeometry(prof, 20);
    bodyGeo.rotateX(-Math.PI / 2);

    const nprof = [
      [0.17, 0], [0.13, 0.16], [0.09, 0.34], [0.05, 0.46], [0.005, 0.53],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const noseGeo = new THREE.LatheGeometry(nprof, 18);
    noseGeo.rotateX(-Math.PI / 2);
    noseGeo.translate(0, 0, -1.02);

    const bellGeo = new THREE.CylinderGeometry(0.20, 0.25, 0.14, 14);
    bellGeo.rotateX(-Math.PI / 2);
    bellGeo.translate(0, 0, 0.37);

    const flameGeo = new THREE.ConeGeometry(0.18, 0.85, 10, 1, true);
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.85);

    const fs = new THREE.Shape();
    fs.moveTo(0, 0.20);
    fs.lineTo(0.42, 0.20);
    fs.lineTo(0.30, 0.48);
    fs.lineTo(0.10, 0.48);
    fs.closePath();
    const finBase = new THREE.ExtrudeGeometry(fs, { depth: 0.025, bevelEnabled: false });
    finBase.rotateY(Math.PI / 2);
    finBase.translate(0, 0, 0.28);
    const finGeos = [0, 1, 2, 3].map((k) => finBase.clone().rotateZ((k * Math.PI) / 2));
    finBase.dispose();

    const bandAGeo = new THREE.TorusGeometry(0.252, 0.016, 6, 20);
    bandAGeo.translate(0, 0, -0.30);
    const bandBGeo = new THREE.TorusGeometry(0.212, 0.014, 6, 20);
    bandBGeo.translate(0, 0, -0.90);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xbac4ce, roughness: 0.28, metalness: 0.72 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.24, metalness: 0.25 });
    const finMat = new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.5, metalness: 0.6 });
    const bellMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.55, metalness: 0.65 });
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xffa22e,
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.missileParts = {
      bodyGeo, noseGeo, bellGeo, flameGeo, finGeos, bandAGeo, bandBGeo,
      bodyMat, noseMat, finMat, bellMat, flameMat,
    };
    return this.missileParts;
  }

  private buildMissileMesh(): THREE.Group {
    const glb = SharedAssets.cloneModel("prop_missile");
    if (glb) {
      glb.scale.setScalar(1.25);
      // Add live flickering rocket thruster plume cone to GLB missile!
      const A = this.ensureMissileAssets();
      const plume = new THREE.Mesh(A.flameGeo, A.flameMat);
      plume.name = "MissilePlume";
      plume.position.z = 0.22;
      glb.add(plume);
      return glb;
    }
    const A = this.ensureMissileAssets();
    const g = new THREE.Group();
    g.add(new THREE.Mesh(A.bodyGeo, A.bodyMat));
    g.add(new THREE.Mesh(A.noseGeo, A.noseMat));
    g.add(new THREE.Mesh(A.bellGeo, A.bellMat));
    const plume = new THREE.Mesh(A.flameGeo, A.flameMat);
    plume.name = "MissilePlume";
    g.add(plume);
    for (const fg of A.finGeos) g.add(new THREE.Mesh(fg, A.finMat));
    g.add(new THREE.Mesh(A.bandAGeo, A.noseMat));
    g.add(new THREE.Mesh(A.bandBGeo, A.noseMat));
    g.scale.setScalar(1.2);
    return g;
  }

  private buildTntMesh(): { group: THREE.Group; boxMat: THREE.MeshStandardMaterial } {
    if (!this.tntGeo) this.tntGeo = new THREE.BoxGeometry(1.18, 1.18, 1.18);
    if (!this.tntTex) this.tntTex = makeTntCrateTexture();
    if (!this.tntFuseGeo) this.tntFuseGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.45, 8);
    if (!this.tntFuseMat) this.tntFuseMat = new THREE.MeshStandardMaterial({ color: 0xd6b484, roughness: 0.9 });
    if (!this.tntSparkGeo) this.tntSparkGeo = new THREE.SphereGeometry(0.13, 8, 8);
    if (!this.tntSparkMat) {
      this.tntSparkMat = new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      });
    }
    const boxMat = new THREE.MeshStandardMaterial({
      map: this.tntTex,
      roughness: 0.62,
      metalness: 0.14,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    const g = new THREE.Group();
    const box = new THREE.Mesh(this.tntGeo, boxMat);
    box.castShadow = true;
    g.add(box);

    const fuse = new THREE.Mesh(this.tntFuseGeo, this.tntFuseMat);
    fuse.position.set(0, 0.78, 0);
    fuse.rotation.z = 0.22;
    g.add(fuse);

    const spark = new THREE.Mesh(this.tntSparkGeo, this.tntSparkMat);
    spark.name = "FuseTip";
    spark.position.set(-0.07, 1.0, 0);
    g.add(spark);

    return { group: g, boxMat };
  }

  private ensureStormCloudAssets() {
    if (!this.stormCloudTex) {
      if (typeof document === "undefined") {
        const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
        t.needsUpdate = true;
        this.stormCloudTex = t;
      } else {
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext("2d")!;
        ctx.clearRect(0, 0, 128, 128);
        let s = 92717;
        const rr = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
        for (let i = 0; i < 20; i++) {
          const ang = rr() * Math.PI * 2;
          const dist = Math.pow(rr(), 0.7) * 28;
          const cx = 64 + Math.cos(ang) * dist;
          const cy = 64 + Math.sin(ang) * dist * 0.78;
          const r = 18 + rr() * 22;
          const topL = Math.round(165 + (1 - cy / 128) * 75);
          const g = ctx.createRadialGradient(cx, cy - r * 0.1, 2, cx, cy, r);
          g.addColorStop(0.0, `rgba(${topL}, ${topL + 8}, ${Math.min(255, topL + 18)}, 0.56)`);
          g.addColorStop(0.55, `rgba(${Math.round(topL * 0.72)}, ${Math.round(topL * 0.78)}, ${Math.round(topL * 0.88)}, 0.24)`);
          g.addColorStop(1.0, "rgba(40, 52, 72, 0.0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = "destination-in";
        const mask = ctx.createRadialGradient(64, 64, 16, 64, 64, 60);
        mask.addColorStop(0.0, "rgba(255,255,255,1)");
        mask.addColorStop(0.7, "rgba(255,255,255,0.75)");
        mask.addColorStop(1.0, "rgba(255,255,255,0)");
        ctx.fillStyle = mask;
        ctx.fillRect(0, 0, 128, 128);
        ctx.globalCompositeOperation = "source-over";
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        this.stormCloudTex = tex;
      }
    }
    if (!this.stormCloudMat) {
      this.stormCloudMat = new THREE.SpriteMaterial({
        map: this.stormCloudTex,
        color: 0x334155,
        transparent: true,
        opacity: 0.90,
        depthWrite: false,
      });
    }
    if (!this.stormGlowMat) {
      this.stormGlowMat = new THREE.SpriteMaterial({
        map: this.stormCloudTex,
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
    }
  }

  private buildStormCloudMesh(): THREE.Group {
    this.ensureStormCloudAssets();
    const g = new THREE.Group();
    const puffs: [number, number, number, number, number][] = [
      [0, 0.15, 0, 3.6, 2.3],
      [-1.35, -0.1, 0.35, 2.7, 1.9],
      [1.38, -0.08, -0.30, 2.8, 1.9],
      [0.25, 0.55, -0.75, 2.5, 1.8],
      [-0.45, 0.42, 0.78, 2.4, 1.75],
    ];
    for (const [x, y, z, w, h] of puffs) {
      const sp = new THREE.Sprite(this.stormCloudMat!);
      sp.position.set(x, y, z);
      sp.scale.set(w, h, 1);
      g.add(sp);
    }
    // Charged cyan electric glow inside the stormcloud belly!
    const core = new THREE.Sprite(this.stormGlowMat!);
    core.position.set(0, -0.25, 0);
    core.scale.set(2.8, 1.45, 1);
    g.add(core);
    return g;
  }

  private buildLightningBoltMesh(height = 8.5): THREE.Group {
    const g = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    });

    // Sculpt jagged 3D lightning segments from cloud top down to kart!
    const segs = 7;
    let px = 0, py = height, pz = 0;
    for (let i = 1; i <= segs; i++) {
      const frac = i / segs;
      const nx = i === segs ? 0 : (Math.random() - 0.5) * 1.45;
      const ny = height * (1 - frac);
      const nz = i === segs ? 0 : (Math.random() - 0.5) * 1.45;

      const a = new THREE.Vector3(px, py, pz);
      const b = new THREE.Vector3(nx, ny, nz);
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();

      const cylCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, len, 6), coreMat);
      cylCore.position.copy(a).addScaledVector(dir, 0.5);
      cylCore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      g.add(cylCore);

      const cylGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, len, 6), glowMat);
      cylGlow.position.copy(cylCore.position);
      cylGlow.quaternion.copy(cylCore.quaternion);
      g.add(cylGlow);

      // Side fork branch on middle segments
      if (i === 3 || i === 5) {
        const bx = nx + (Math.random() - 0.5) * 2.2;
        const by = ny - 1.3;
        const bz = nz + (Math.random() - 0.5) * 2.2;
        const bdir = new THREE.Vector3(bx - nx, by - ny, bz - nz);
        const blen = bdir.length();
        const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.02, blen, 5), glowMat);
        fork.position.set((nx + bx) * 0.5, (ny + by) * 0.5, (nz + bz) * 0.5);
        fork.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bdir.normalize());
        g.add(fork);
      }

      px = nx; py = ny; pz = nz;
    }
    return g;
  }

  private spawnScorchMark(x: number, groundY: number, z: number, scale = 1.0) {
    if (!this.fxGroup) return;
    if (!this.scorchGeo) {
      this.scorchGeo = new THREE.PlaneGeometry(3.4, 3.4);
      this.scorchGeo.rotateX(-Math.PI / 2);
    }
    if (!this.scorchTex) this.scorchTex = makeScorchTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: this.scorchTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const mesh = new THREE.Mesh(this.scorchGeo, mat);
    mesh.position.set(x, groundY + 0.055, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(scale);
    mesh.renderOrder = 6;
    this.fxGroup.add(mesh);
    this.scorches.push({ mesh, life: 14, maxLife: 14 });
    if (this.scorches.length > 10) {
      const old = this.scorches.shift()!;
      this.fxGroup.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
    }
  }

  private rollItem(rank: number, total: number): ItemType {
    const r = Math.random();
    // Classic fair rubber-band distribution across all 7 semi-realistic items!
    if (rank === 1) {
      // Leader: defensive traps & single boosts (never Storm or Boost x3!)
      if (r < 0.24) return "shield";
      if (r < 0.52) return "oil";
      if (r < 0.78) return "tnt";
      if (r < 0.94) return "boost";
      return "missile";
    }
    if (rank >= total) {
      // Trailing racer: high-impact comeback arsenal (Turbo x3, Badai Petir, Homing Missile, TNT)
      if (r < 0.26) return "boost3";
      if (r < 0.48) return "storm";
      if (r < 0.72) return "missile";
      if (r < 0.88) return "boost";
      return "tnt";
    }
    // Mid-pack (2nd / 3rd): balanced mix of all 7 items!
    if (r < 0.17) return "boost";
    if (r < 0.30) return "boost3";
    if (r < 0.50) return "missile";
    if (r < 0.68) return "tnt";
    if (r < 0.80) return "oil";
    if (r < 0.91) return "shield";
    return "storm";
  }

  private assignRolledItem(kart: KartState, item: ItemType) {
    kart.item = item;
    kart.itemCharges = item === "boost3" ? 3 : 1;
  }

  public useItem(kart: KartState, racers: KartState[], cb?: ItemCallbacks, dropBehind = false) {
    // Classic arcade shortcut: pressing Item key during roulette immediately stops & locks in the item!
    if (kart.roulette > 0 && kart.roulette < 1.65 && kart.finishTime === null) {
      kart.roulette = 0;
      const rolled = this.rollItem(kart.rank, racers.length);
      this.assignRolledItem(kart, rolled);
      cb?.onItemReady?.(kart, rolled);
      return;
    }
    if (!kart.item || kart.spinTime > 0 || kart.finishTime !== null) return;
    const item = kart.item;

    if (item === "boost3") {
      kart.itemCharges = Math.max(0, (kart.itemCharges || 1) - 1);
      if (kart.itemCharges <= 0) kart.item = null;
      cb?.onItemUse?.(kart, "boost3", false);
      kart.boostTime = Math.max(kart.boostTime, 1.28);
      kart.boostPower = Math.max(kart.boostPower, 17.5);
      cb?.onBoostIgnition?.(kart, 0xf97316);
      return;
    }

    kart.item = null;
    kart.itemCharges = 0;
    cb?.onItemUse?.(kart, item, dropBehind);

    if (item === "boost") {
      kart.boostTime = Math.max(kart.boostTime, 1.5);
      kart.boostPower = Math.max(kart.boostPower, 17.5);
      cb?.onBoostIgnition?.(kart, 0x38bdf8);
    } else if (item === "shield") {
      kart.shieldTime = this.shieldDuration;
    } else if (item === "oil") {
      this.dropOil(kart, cb);
    } else if (item === "missile") {
      this.fireMissile(kart, racers);
    } else if (item === "tnt") {
      this.launchTnt(kart, dropBehind);
    } else if (item === "storm") {
      this.castStorm(kart, racers, cb);
    }
  }

  private dropOil(kart: KartState, cb?: ItemCallbacks) {
    if (!this.fxGroup) this.initSceneContainers();
    if (!this.fxGroup) return;
    if (!this.oilGeo || !this.oilMat) {
      this.oilGeo = new THREE.PlaneGeometry(3.4, 3.4);
      this.oilGeo.rotateX(-Math.PI / 2);
      this.oilMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: OIL_SLICK_VERT,
        fragmentShader: OIL_SLICK_FRAG,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
    }
    const mesh = new THREE.Mesh(this.oilGeo, this.oilMat);
    mesh.renderOrder = 7;
    const fx = -Math.sin(kart.heading);
    const fz = -Math.cos(kart.heading);
    const ox = kart.pos.x - fx * 3.8;
    const oz = kart.pos.z - fz * 3.8;
    mesh.position.set(ox, kart.gy + 0.06, oz);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    this.fxGroup.add(mesh);
    this.oils.push({ mesh, life: 38 });
    cb?.onOilSplash?.(ox, kart.gy, oz, 8);
  }

  private launchTnt(kart: KartState, dropBehind: boolean) {
    if (!this.fxGroup) this.initSceneContainers();
    if (!this.fxGroup) return;
    const { group, boxMat } = this.buildTntMesh();
    const fx = -Math.sin(kart.heading);
    const fz = -Math.cos(kart.heading);

    if (dropBehind) {
      // Armed proximity mine dropped smoothly behind kart!
      group.position.set(kart.pos.x - fx * 3.6, kart.gy + 0.62, kart.pos.z - fz * 3.6);
      group.rotation.y = kart.heading;
      this.fxGroup.add(group);
      this.tnts.push({
        mesh: group,
        owner: kart,
        vx: 0,
        vy: 0,
        vz: 0,
        armed: true,
        fuse: 22.0,
        life: 24.0,
        lastIdx: kart.lastIdx,
        tickAcc: 0,
        sparkAcc: 0,
        graceT: 0.75,
        spinX: 0,
        spinZ: 0,
        baseEmissive: boxMat,
      });
    } else {
      // Parabolic forward throw!
      const throwSpd = Math.max(28, kart.speed + 24);
      group.position.set(kart.pos.x + fx * 2.4, kart.worldY + 1.45, kart.pos.z + fz * 2.4);
      group.rotation.y = kart.heading;
      this.fxGroup.add(group);
      this.tnts.push({
        mesh: group,
        owner: kart,
        vx: fx * throwSpd,
        vy: 10.8,
        vz: fz * throwSpd,
        armed: false,
        fuse: 2.4,
        life: 7.5,
        lastIdx: kart.lastIdx,
        tickAcc: 0,
        sparkAcc: 0,
        graceT: 0.35,
        spinX: 7.5,
        spinZ: (Math.random() - 0.5) * 4.2,
        baseEmissive: boxMat,
      });
    }
  }

  private castStorm(caster: KartState, racers: KartState[], cb?: ItemCallbacks) {
    if (!this.fxGroup) this.initSceneContainers();
    if (!this.fxGroup) return;
    cb?.onStormCast?.(caster);
    for (const r of racers) {
      if (r === caster || r.finishTime !== null) continue;
      const cloud = this.buildStormCloudMesh();
      cloud.position.set(r.pos.x, r.worldY + 8.6, r.pos.z);
      this.fxGroup.add(cloud);
      this.storms.push({
        owner: caster,
        target: r,
        cloud,
        bolt: null,
        phase: "telegraph",
        timer: 0.65,
        struck: false,
      });
    }
  }

  private fireMissile(kart: KartState, racers: KartState[]) {
    if (!this.fxGroup) this.initSceneContainers();
    if (!this.fxGroup) return;
    let best: KartState | null = null;
    let bestGap = 1e18;
    for (const r of racers) {
      if (r === kart || r.finishTime !== null) continue;
      const gap = r.progress - kart.progress;
      if (gap > 0 && gap < bestGap) {
        bestGap = gap;
        best = r;
      }
    }
    const mesh = this.buildMissileMesh();
    mesh.rotation.order = "YZX";
    mesh.rotation.y = kart.heading;
    mesh.rotation.z = Math.random() * Math.PI * 2;
    const fx = -Math.sin(kart.heading);
    const fz = -Math.cos(kart.heading);
    mesh.position.set(kart.pos.x + fx * 3.2, kart.gy + 1.05, kart.pos.z + fz * 3.2);
    this.fxGroup.add(mesh);

    let lockRing: THREE.Mesh | null = null;
    if (best) {
      if (!this.lockRingGeo) {
        this.lockRingGeo = new THREE.RingGeometry(1.72, 2.04, 24);
        this.lockRingGeo.rotateX(-Math.PI / 2);
      }
      if (!this.lockRingMat) {
        this.lockRingMat = new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
      }
      lockRing = new THREE.Mesh(this.lockRingGeo, this.lockRingMat);
      lockRing.renderOrder = 10;
      lockRing.position.set(best.pos.x, best.gy + 0.14, best.pos.z);
      this.fxGroup.add(lockRing);
    }

    this.missiles.push({
      mesh,
      lockRing,
      owner: kart,
      target: best,
      heading: kart.heading,
      speed: this.missileSpeed,
      life: 6.2,
      lastIdx: kart.lastIdx,
      warned: false,
      trailAcc: 0,
    });
  }

  private detonateTnt(tnt: TntEntry, racers: KartState[], track: TrackSplineData, tuning: PhysicsTuning, cb?: ItemCallbacks) {
    const px = tnt.mesh.position.x;
    const pz = tnt.mesh.position.z;
    const q = track.nearest(px, pz, tnt.lastIdx);
    const gy = track.sampleTrackGround(px, pz, q.idx).gy;
    const py = Math.max(gy + 0.4, tnt.mesh.position.y);

    cb?.onExplosion?.(px, py, pz, gy, 1.25);
    this.spawnScorchMark(px, gy, pz, 1.15);

    const blastR = 4.6;
    for (const r of racers) {
      if (r.finishTime !== null) continue;
      const dist = Math.hypot(r.pos.x - px, r.pos.z - pz);
      if (dist > blastR) continue;
      if (r.shieldTime > 0) {
        r.shieldTime = 0;
        cb?.onShieldBreak?.(r);
      } else {
        r.spinTime = Math.min(1.12, tuning.itemSpinTime * 0.90) * r.combinedStat.spinMul;
        r.spinDur = r.spinTime;
        r.spinKind = "heavy";
        r.spinDir = Math.random() < 0.5 ? 1 : -1;
        r.boostTime = 0;
        r.drifting = false;
        r.speed *= 0.36;
        r.grounded = false;
        r.worldY = r.gy + 0.16;
        r.vy = 6.2;
        r.landSquash = 0.26;
        const ang = Math.atan2(r.pos.z - pz, r.pos.x - px);
        r.bumpVx += Math.cos(ang) * 7.5;
        r.bumpVz += Math.sin(ang) * 7.5;
        cb?.onKartHit?.(r, "tnt", tnt.owner !== r ? tnt.owner : undefined);
      }
    }
  }

  private stepBiomeHazards(dt: number, racers: KartState[], track: TrackSplineData, cb?: ItemCallbacks) {
    for (const h of this.hazards) {
      h.cycleT += dt;
      h.fxAcc += dt;
      const p = track.pts[h.idx];
      const n = track.normals[h.idx];
      const tg = track.tangents[h.idx];

      if (h.kind === "crab") {
        // Scuttling reef crab oscillating smoothly across the road
        const prevLat = h.lat;
        const s = Math.sin(h.cycleT * h.speed);
        h.lat = h.latMin + (s * 0.5 + 0.5) * (h.latMax - h.latMin);
        const dir = Math.sign(h.lat - prevLat) || 1;
        const wx = p.x + n.x * h.lat;
        const wz = p.z + n.z * h.lat;
        const wy = track.sampleTrackGround(wx, wz, h.idx).gy;
        h.mesh.position.set(wx, wy + Math.abs(Math.sin(h.cycleT * 12)) * 0.08, wz);
        // Face across track tangent so claws snap toward oncoming karts!
        h.mesh.rotation.y = Math.atan2(-tg.x, -tg.z);
        h.mesh.rotation.z = Math.sin(h.cycleT * 14) * 0.07 * dir;
        const clawL = h.mesh.getObjectByName("ClawL");
        const clawR = h.mesh.getObjectByName("ClawR");
        if (clawL) clawL.rotation.x = Math.sin(h.cycleT * 9) * 0.28;
        if (clawR) clawR.rotation.x = Math.cos(h.cycleT * 9) * 0.28;
        h.hitX = wx; h.hitY = wy + 0.6; h.hitZ = wz;
        h.active = true;
        if (h.fxAcc > 0.22) {
          h.fxAcc = 0;
          cb?.onDust?.(wx, wy + 0.1, wz, 0xe6d199, -n.x * dir * 1.8, -n.z * dir * 1.8);
        }
      } else if (h.kind === "spore") {
        // 5.2s cycle: 0..2.4s charging/idle, 2.4..4.6s active toxic spore cloud, 4.6..5.2s fade
        const cyc = h.cycleT % 5.4;
        const cap = h.mesh.getObjectByName("SporeCap");
        const active = cyc >= 2.2 && cyc <= 4.7;
        h.active = active;
        if (cap) {
          const swell = active ? 1.18 + Math.sin(h.cycleT * 14) * 0.06 : 1.0 + Math.max(0, cyc - 1.5) * 0.22;
          cap.scale.set(swell, 2.05 - swell * 0.85, swell);
        }
        if (h.auxMesh) {
          h.auxMesh.visible = active;
          if (active) {
            const sc = 0.85 + Math.sin((cyc - 2.2) / 2.5 * Math.PI) * 0.30;
            h.auxMesh.scale.setScalar(sc);
            h.auxMesh.rotation.y += dt * 1.4;
          }
        }
        if (active && h.fxAcc > 0.24) {
          h.fxAcc = 0;
          cb?.onSporePuff?.(h.hitX, h.hitY + 0.2, h.hitZ, 2);
        }
      } else if (h.kind === "magma") {
        // 4.8s cycle: 0..2.2s bubbling telegraph -> launch glowing lava boulder onto road -> explode!
        const cyc = h.cycleT % 4.8;
        const side = h.speed; // +1 or -1 track side
        const rock = h.auxMesh;
        if (cyc < 2.2) {
          h.active = false;
          if (rock) rock.visible = false;
          if (cyc > 1.3 && h.fxAcc > 0.16) {
            h.fxAcc = 0;
            cb?.onFuseSparks?.(h.mesh.position.x, h.mesh.position.y + 1.3, h.mesh.position.z);
          }
        } else if (cyc < 3.65) {
          const u = (cyc - 2.2) / 1.45; // 0..1 parabolic flight across road
          const startLat = side * (track.half + 1.4);
          const endLat = -side * (track.half * 0.35);
          const curLat = startLat + (endLat - startLat) * u;
          const wx = p.x + n.x * curLat;
          const wz = p.z + n.z * curLat;
          const gy = track.sampleTrackGround(wx, wz, h.idx).gy;
          const arcY = Math.sin(u * Math.PI) * 8.2;
          const wy = gy + 0.8 + arcY;
          if (rock) {
            rock.visible = true;
            rock.position.set(wx, wy, wz);
            rock.rotation.x += dt * 6.5;
            rock.rotation.z += dt * 4.8;
          }
          h.hitX = wx; h.hitY = wy; h.hitZ = wz;
          h.active = arcY < 2.6;
          if (h.fxAcc > 0.07) {
            h.fxAcc = 0;
            cb?.onRocketTrail?.(wx, wy, wz, 0, 0);
          }
          // Detonate right as boulder slams into the volcanic road!
          if (u > 0.94 && rock && rock.visible) {
            rock.visible = false;
            h.active = false;
            cb?.onExplosion?.(wx, gy + 0.4, wz, gy, 0.92);
            this.spawnScorchMark(wx, gy, wz, 0.9);
          }
        } else {
          h.active = false;
          if (rock) rock.visible = false;
        }
      } else if (h.kind === "snowball" || h.kind === "boulder") {
        // Rolling giant snowball / canyon boulder oscillating cleanly across track bends!
        const prevLat = h.lat;
        const s = Math.sin(h.cycleT * h.speed);
        h.lat = h.latMin + (s * 0.5 + 0.5) * (h.latMax - h.latMin);
        const velLat = (h.lat - prevLat) / Math.max(dt, 0.008);
        const wx = p.x + n.x * h.lat;
        const wz = p.z + n.z * h.lat;
        const wy = track.sampleTrackGround(wx, wz, h.idx).gy;
        h.mesh.position.set(wx, wy, wz);
        h.mesh.rotation.y = Math.atan2(n.x, n.z);
        const body = h.mesh.getObjectByName("RollBody");
        if (body) body.rotation.x += (velLat * dt) / 1.35;
        h.hitX = wx; h.hitY = wy + 1.2; h.hitZ = wz;
        h.active = true;
        if (h.fxAcc > 0.14) {
          h.fxAcc = 0;
          cb?.onDust?.(
            wx,
            wy + 0.25,
            wz,
            h.kind === "snowball" ? 0xf4f9ff : 0xd4a97a,
            -n.x * Math.sign(velLat) * 2.2,
            -n.z * Math.sign(velLat) * 2.2
          );
        }
      }

      // Check collisions against racers!
      if (!h.active) continue;
      for (const k of racers) {
        if (k.finishTime !== null || k.hazardCd > 0) continue;
        const dx = k.pos.x - h.hitX;
        const dz = k.pos.z - h.hitZ;
        if (dx * dx + dz * dz > 36) continue;
        if (Math.abs(k.worldY + 0.8 - h.hitY) > 2.6) continue;
        if (!kartTouch(k, h.hitX, h.hitZ, h.radius)) continue;

        k.hazardCd = 1.15;
        if (k.shieldTime > 0) {
          k.shieldTime = 0;
          cb?.onShieldBreak?.(k);
          continue;
        }
        if (h.kind === "spore") {
          k.sporeTime = 2.6;
          k.speed *= 0.78;
          k.boostTime = 0;
          cb?.onSporePuff?.(k.pos.x, k.worldY + 0.5, k.pos.z, 5);
          cb?.onHazardHit?.(k, "spore");
        } else {
          k.spinTime = 0.86 * k.combinedStat.spinMul;
          k.spinDur = k.spinTime;
          k.spinKind = "heavy";
          k.spinDir = Math.random() < 0.5 ? 1 : -1;
          k.boostTime = 0;
          k.drifting = false;
          k.speed *= 0.48;
          k.grounded = false;
          k.worldY = k.gy + 0.14;
          k.vy = h.kind === "magma" ? 5.8 : 4.4;
          k.landSquash = 0.22;
          const ang = Math.atan2(k.pos.z - h.hitZ, k.pos.x - h.hitX);
          k.bumpVx += Math.cos(ang) * 6.5;
          k.bumpVz += Math.sin(ang) * 6.5;
          if (h.kind === "snowball") cb?.onSnowBurst?.(k.pos.x, k.worldY + 0.4, k.pos.z, 10);
          else if (h.kind === "magma") cb?.onExplosion?.(k.pos.x, k.worldY + 0.5, k.pos.z, k.gy, 0.95);
          else cb?.onBurst?.(k.pos.x, k.worldY + 0.5, k.pos.z, h.kind === "crab" ? 0xe6d199 : 0xd4a97a, 12);
          cb?.onHazardHit?.(k, h.kind);
        }
      }
    }
  }

  public stepItems(
    dt: number,
    racers: KartState[],
    track: TrackSplineData,
    tuning: PhysicsTuning,
    cb?: ItemCallbacks
  ) {
    this.elapsed += dt;
    if (this.oilMat) this.oilMat.uniforms.uTime.value = this.elapsed;

    // Update crate timers & respawn pop
    for (const c of this.crates) {
      if (!c.active) {
        c.timer -= dt;
        if (c.timer <= 0) {
          c.active = true;
          c.obj.visible = true;
          c.popT = 0.35;
        }
      } else if (c.popT > 0) {
        c.popT = Math.max(0, c.popT - dt);
        const s = 1 + c.popT * 1.9;
        c.obj.scale.setScalar(s);
        if (c.popT <= 0) c.obj.scale.setScalar(1);
      }
    }

    // Check crate pickups & oil hits for every racer
    for (const k of racers) {
      if (k.missileWarn > 0) k.missileWarn = Math.max(0, k.missileWarn - dt);
      if (k.finishTime !== null) continue;

      for (const c of this.crates) {
        if (!c.active) continue;
        const dx = k.pos.x - c.obj.position.x;
        const dz = k.pos.z - c.obj.position.z;
        if (dx * dx + dz * dz < 25 && kartTouch(k, c.obj.position.x, c.obj.position.z, 1.12)) {
          if (!k.item && k.roulette <= 0) {
            k.roulette = 1.95;
          }
          k.suspV -= 1.85;
          k.landSquash = Math.max(k.landSquash, 0.11);
          c.active = false;
          c.timer = this.boxRespawnTime;
          c.obj.visible = false;
          cb?.onCratePickup?.(k, c.obj.position, k.gy);
          break;
        }
      }

      for (let i = this.oils.length - 1; i >= 0; i--) {
        const o = this.oils[i];
        const dx = k.pos.x - o.mesh.position.x;
        const dz = k.pos.z - o.mesh.position.z;
        if (dx * dx + dz * dz < 36 && kartTouch(k, o.mesh.position.x, o.mesh.position.z, 1.32)) {
          if (k.shieldTime > 0) {
            k.shieldTime = 0;
            cb?.onShieldBreak?.(k);
          } else if (k.spinTime <= 0) {
            k.spinTime = Math.min(0.92, this.spinDuration * 0.72) * k.combinedStat.spinMul;
            k.spinDur = k.spinTime;
            k.spinKind = "oil";
            k.spinDir = Math.random() < 0.5 ? 1 : -1;
            k.boostTime = 0;
            k.drifting = false;
            k.speed *= 0.62;
            const rx = Math.cos(k.heading);
            const rz = -Math.sin(k.heading);
            k.bumpVx += rx * k.spinDir * 5.2;
            k.bumpVz += rz * k.spinDir * 5.2;
            k.rollV += k.spinDir * 2.8;
            k.suspV -= 1.6;
            cb?.onOilSplash?.(k.pos.x, k.gy, k.pos.z, 14);
            cb?.onKartHit?.(k, "oil");
          }
          this.fxGroup?.remove(o.mesh);
          this.oils.splice(i, 1);
        }
      }

      // Roulette slot-machine tick & completion
      if (k.roulette > 0) {
        const prevR = k.roulette;
        k.roulette -= dt;
        const prevStep = Math.floor(prevR * 10);
        const curStep = Math.floor(k.roulette * 10);
        if (curStep !== prevStep && k.roulette > 0) {
          cb?.onRouletteTick?.(k, 1 - k.roulette / 1.95);
        }
        if (k.roulette <= 0) {
          k.roulette = 0;
          const rolled = this.rollItem(k.rank, racers.length);
          this.assignRolledItem(k, rolled);
          cb?.onItemReady?.(k, rolled);
        }
      }
    }

    // Update homing missiles (with live contrail smoke, flickering thruster plume & target-lock reticle!)
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const mi = this.missiles[i];
      mi.life -= dt;
      mi.trailAcc += dt;

      if (mi.target && mi.target.finishTime === null) {
        const dx = mi.target.pos.x - mi.mesh.position.x;
        const dz = mi.target.pos.z - mi.mesh.position.z;
        const want = Math.atan2(-dx, -dz);
        let d = want - mi.heading;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        mi.heading += Math.max(-3.8 * dt, Math.min(3.8 * dt, d));

        if (mi.lockRing) {
          mi.lockRing.visible = true;
          mi.lockRing.position.set(mi.target.pos.x, mi.target.gy + 0.14, mi.target.pos.z);
          mi.lockRing.rotation.z += dt * 4.5;
          const pulse = 1.0 + Math.sin(this.elapsed * 16) * 0.12;
          mi.lockRing.scale.setScalar(pulse);
        }
      } else if (mi.lockRing) {
        mi.lockRing.visible = false;
      }

      const mfx = -Math.sin(mi.heading);
      const mfz = -Math.cos(mi.heading);
      mi.mesh.position.x += mfx * mi.speed * dt;
      mi.mesh.position.z += mfz * mi.speed * dt;
      mi.mesh.rotation.y = mi.heading;
      mi.mesh.rotation.z += dt * 8.5;

      const plume = mi.mesh.getObjectByName("MissilePlume");
      if (plume) {
        const fl = 0.82 + Math.sin(this.elapsed * 55 + i) * 0.28;
        plume.scale.set(1, 1, fl);
      }

      const q = track.nearest(mi.mesh.position.x, mi.mesh.position.z, mi.lastIdx);
      mi.lastIdx = q.idx;
      const sg = track.sampleTrackGround(mi.mesh.position.x, mi.mesh.position.z, q.idx);
      mi.mesh.position.y = sg.gy + 1.0;

      // Semi-realistic rocket propellant contrail smoke + embers
      if (mi.trailAcc >= 0.032) {
        mi.trailAcc = 0;
        cb?.onRocketTrail?.(
          mi.mesh.position.x - mfx * 1.15,
          mi.mesh.position.y,
          mi.mesh.position.z - mfz * 1.15,
          -mfx * 3.5,
          -mfz * 3.5
        );
      }

      if (!mi.warned && mi.target && mi.target.isPlayer && mi.target.finishTime === null) {
        const dist = Math.hypot(mi.target.pos.x - mi.mesh.position.x, mi.target.pos.z - mi.mesh.position.z);
        if (dist < 42) {
          mi.warned = true;
          if (mi.target.shieldTime <= 0 && mi.target.missileWarn <= 0) {
            mi.target.missileWarn = 1.5;
            cb?.onMissileWarning?.(mi.target);
          }
        }
      }

      let hit = false;
      let hitKart = false;
      for (const r of racers) {
        if (r === mi.owner || r.finishTime !== null) continue;
        const dx = r.pos.x - mi.mesh.position.x;
        const dz = r.pos.z - mi.mesh.position.z;
        if (dx * dx + dz * dz < 36 && kartTouch(r, mi.mesh.position.x, mi.mesh.position.z, 0.65)) {
          if (r.shieldTime > 0) {
            r.shieldTime = 0;
            cb?.onShieldBreak?.(r);
          } else {
            r.spinTime = Math.min(1.05, tuning.itemSpinTime * 0.85) * r.combinedStat.spinMul;
            r.spinDur = r.spinTime;
            r.spinKind = "heavy";
            r.spinDir = Math.random() < 0.5 ? 1 : -1;
            r.boostTime = 0;
            r.drifting = false;
            r.speed *= 0.42;
            r.grounded = false;
            r.worldY = r.gy + 0.14;
            r.vy = 5.6;
            r.landSquash = 0.24;
            cb?.onExplosion?.(r.pos.x, r.worldY + 0.8, r.pos.z, r.gy, 1.05);
            this.spawnScorchMark(r.pos.x, r.gy, r.pos.z, 0.92);
            cb?.onKartHit?.(r, "missile", mi.owner);
          }
          hit = true;
          hitKart = true;
          break;
        }
      }

      if (!hit && Math.abs(q.lateral) > track.half + 0.6) {
        hit = true;
      }
      if (hit || mi.life <= 0) {
        if (!hitKart) {
          cb?.onExplosion?.(mi.mesh.position.x, mi.mesh.position.y, mi.mesh.position.z, sg.gy, 0.85);
          this.spawnScorchMark(mi.mesh.position.x, sg.gy, mi.mesh.position.z, 0.8);
        }
        this.fxGroup?.remove(mi.mesh);
        if (mi.lockRing) this.fxGroup?.remove(mi.lockRing);
        this.missiles.splice(i, 1);
      }
    }

    // Update Bom TNT (parabolic flight, bounce, sizzling fuse, armed proximity mine, explosion!)
    for (let i = this.tnts.length - 1; i >= 0; i--) {
      const tnt = this.tnts[i];
      tnt.life -= dt;
      tnt.graceT = Math.max(0, tnt.graceT - dt);
      tnt.sparkAcc += dt;

      if (!tnt.armed) {
        tnt.vy -= 28.0 * dt;
        tnt.mesh.position.x += tnt.vx * dt;
        tnt.mesh.position.y += tnt.vy * dt;
        tnt.mesh.position.z += tnt.vz * dt;
        tnt.mesh.rotation.x += tnt.spinX * dt;
        tnt.mesh.rotation.z += tnt.spinZ * dt;

        const q = track.nearest(tnt.mesh.position.x, tnt.mesh.position.z, tnt.lastIdx);
        tnt.lastIdx = q.idx;
        const sg = track.sampleTrackGround(tnt.mesh.position.x, tnt.mesh.position.z, q.idx);

        // Bounce inside track walls
        if (Math.abs(q.lateral) > track.half - 0.9) {
          const side = Math.sign(q.lateral);
          const n = track.normals[q.idx];
          const dot = tnt.vx * n.x + tnt.vz * n.z;
          if (dot * side > 0) {
            tnt.vx -= 1.65 * dot * n.x;
            tnt.vz -= 1.65 * dot * n.z;
          }
        }

        if (tnt.mesh.position.y <= sg.gy + 0.62 && tnt.vy < 0) {
          tnt.mesh.position.y = sg.gy + 0.62;
          if (Math.abs(tnt.vy) > 4.2) {
            // Crisp single physical bounce before settling armed on asphalt!
            tnt.vy = -tnt.vy * 0.36;
            tnt.vx *= 0.45;
            tnt.vz *= 0.45;
          } else {
            tnt.armed = true;
            tnt.vx = 0; tnt.vy = 0; tnt.vz = 0;
            tnt.mesh.rotation.x = 0;
            tnt.mesh.rotation.z = 0;
          }
        }
      } else {
        tnt.fuse -= dt;
        // Urgent red glow & rhythmic pulse as detonation approaches!
        const urgent = tnt.fuse < 1.25;
        const rate = urgent ? 18.0 : 6.0;
        const blink = 0.5 + 0.5 * Math.sin(this.elapsed * rate);
        if (tnt.baseEmissive) {
          tnt.baseEmissive.emissive.setHex(urgent ? 0xff3b00 : 0xb91c1c);
          tnt.baseEmissive.emissiveIntensity = urgent ? 0.35 + blink * 0.95 : blink * 0.25;
        }
        const sc = 1.0 + (urgent ? blink * 0.14 : blink * 0.04);
        tnt.mesh.scale.setScalar(sc);

        tnt.tickAcc += dt;
        const tickInterval = urgent ? 0.24 : 0.72;
        if (tnt.fuse < 3.0 && tnt.tickAcc >= tickInterval) {
          tnt.tickAcc = 0;
          cb?.onTntTick?.(tnt.mesh.position.x, tnt.mesh.position.y, tnt.mesh.position.z, urgent);
        }
      }

      // Live sizzling sparks & wisps from burning fuse tip
      const fuseTip = tnt.mesh.getObjectByName("FuseTip");
      if (fuseTip) {
        fuseTip.scale.setScalar(0.85 + Math.sin(this.elapsed * 42 + i) * 0.35);
      }
      if (tnt.sparkAcc >= 0.065) {
        tnt.sparkAcc = 0;
        cb?.onFuseSparks?.(tnt.mesh.position.x, tnt.mesh.position.y + 0.92, tnt.mesh.position.z);
      }

      // Trigger detonation on direct kart impact / proximity OR fuse expiry!
      let boom = tnt.fuse <= 0 || tnt.life <= 0;
      if (!boom) {
        for (const r of racers) {
          if (r.finishTime !== null) continue;
          if (r === tnt.owner && tnt.graceT > 0) continue;
          const dx = r.pos.x - tnt.mesh.position.x;
          const dz = r.pos.z - tnt.mesh.position.z;
          if (dx * dx + dz * dz < 20 && Math.abs(r.worldY + 0.6 - tnt.mesh.position.y) < 2.2) {
            if (kartTouch(r, tnt.mesh.position.x, tnt.mesh.position.z, 1.35)) {
              boom = true;
              break;
            }
          }
        }
      }

      if (boom) {
        this.detonateTnt(tnt, racers, track, tuning, cb);
        this.fxGroup?.remove(tnt.mesh);
        tnt.baseEmissive?.dispose();
        this.tnts.splice(i, 1);
      }
    }

    // Update Badai Petir / Hujan Garam strikes!
    for (let i = this.storms.length - 1; i >= 0; i--) {
      const st = this.storms[i];
      st.timer -= dt;
      const r = st.target;
      st.cloud.position.set(r.pos.x, r.worldY + 8.4, r.pos.z);
      st.cloud.rotation.y += dt * 1.6;

      if (st.phase === "telegraph") {
        // Swirling pre-strike static sparks around stormcloud
        if (Math.random() < 0.35) {
          cb?.onBurst?.(r.pos.x, r.worldY + 7.6, r.pos.z, 0xbae6fd, 2);
        }
        if (st.timer <= 0) {
          st.phase = "flash";
          st.timer = 0.44;
          st.bolt = this.buildLightningBoltMesh(8.2);
          st.bolt.position.set(r.pos.x, r.worldY + 0.3, r.pos.z);
          this.fxGroup?.add(st.bolt);

          if (!st.struck && r.finishTime === null) {
            st.struck = true;
            if (r.shieldTime > 0) {
              r.shieldTime = 0;
              cb?.onShieldBreak?.(r);
              cb?.onLightningStrike?.(r, true, st.owner);
            } else {
              r.shockTime = 4.2;
              r.boostTime = 0;
              r.drifting = false;
              r.charge = 0;
              r.speed *= 0.62;
              r.grounded = false;
              r.worldY = r.gy + 0.12;
              r.vy = 3.4;
              r.landSquash = 0.20;
              cb?.onLightningStrike?.(r, false, st.owner);
              cb?.onKartHit?.(r, "storm", st.owner);
            }
          }
        }
      } else {
        if (st.bolt) {
          st.bolt.position.set(r.pos.x, r.worldY + 0.3, r.pos.z);
          st.bolt.visible = Math.sin(this.elapsed * 90 + i) > -0.35;
        }
        if (st.timer <= 0) {
          this.fxGroup?.remove(st.cloud);
          if (st.bolt) this.fxGroup?.remove(st.bolt);
          this.storms.splice(i, 1);
        }
      }
    }

    // Expire old oil puddles & scorch marks
    for (let i = this.oils.length - 1; i >= 0; i--) {
      this.oils[i].life -= dt;
      if (this.oils[i].life <= 0) {
        this.fxGroup?.remove(this.oils[i].mesh);
        this.oils.splice(i, 1);
      }
    }
    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const sc = this.scorches[i];
      sc.life -= dt;
      if (sc.life <= 0) {
        this.fxGroup?.remove(sc.mesh);
        (sc.mesh.material as THREE.Material).dispose();
        this.scorches.splice(i, 1);
      } else if (sc.life < 3.0) {
        (sc.mesh.material as THREE.MeshBasicMaterial).opacity = (sc.life / 3.0) * 0.78;
      }
    }

    // Step biome dynamic track hazards
    this.stepBiomeHazards(dt, racers, track, cb);

    // Tactical AI item usage for all 7 items!
    for (const r of racers) {
      if (r.isPlayer || !r.item || r.finishTime !== null || r.spinTime > 0) continue;
      const prof = AI_PROFILES[r.char.id] || AI_PROFILES.turbo;
      r.aiItemT -= dt;

      const hasTargetAhead = racers.some(
        (o) => o !== r && o.finishTime === null && o.progress - r.progress > 1.5 && o.progress - r.progress < 48
      );
      const hasCloseTargetAhead = racers.some(
        (o) => o !== r && o.finishTime === null && o.progress - r.progress > 2.5 && o.progress - r.progress < 22
      );
      const tailgaterBehind = racers.some(
        (o) => o !== r && o.finishTime === null && r.progress - o.progress > 1.5 && r.progress - o.progress < 22
      );
      const incomingMissile = this.missiles.some(
        (m) => m.target === r || (m.owner !== r && Math.hypot(m.mesh.position.x - r.pos.x, m.mesh.position.z - r.pos.z) < 24)
      );
      const incomingStorm = this.storms.some((st) => st.target === r && st.phase === "telegraph");

      if (r.item === "shield" && (incomingMissile || incomingStorm)) {
        this.useItem(r, racers, cb);
        r.aiItemT = prof.itemWait;
        continue;
      }
      if (r.item === "missile" && hasTargetAhead && r.aiItemT <= prof.itemWait * 0.5) {
        this.useItem(r, racers, cb);
        r.aiItemT = prof.itemWait;
        continue;
      }
      if (r.item === "tnt" && r.aiItemT <= prof.itemWait * 0.55) {
        if (tailgaterBehind) {
          this.useItem(r, racers, cb, true); // drop mine behind!
          r.aiItemT = prof.itemWait;
          continue;
        }
        if (hasCloseTargetAhead) {
          this.useItem(r, racers, cb, false); // lob forward!
          r.aiItemT = prof.itemWait;
          continue;
        }
      }
      if (r.item === "oil" && tailgaterBehind && r.aiItemT <= prof.itemWait * 0.6) {
        this.useItem(r, racers, cb);
        r.aiItemT = prof.itemWait;
        continue;
      }
      if (r.item === "boost3" && r.boostTime <= 0.15 && r.aiItemT <= 0) {
        this.useItem(r, racers, cb);
        r.aiItemT = 1.45 + Math.random() * 0.45; // pace out the 3 nitro charges!
        continue;
      }
      if (r.aiItemT <= 0) {
        r.aiItemT = prof.itemWait + Math.random() * 0.85;
        if (r.item === "missile" && !hasTargetAhead) {
          r.aiItemT = 0.45;
          continue;
        }
        if (r.item === "shield" && prof.def > 0.5 && !incomingMissile && !incomingStorm) {
          const closeRival = racers.some((o) => o !== r && Math.hypot(o.pos.x - r.pos.x, o.pos.z - r.pos.z) < 8);
          if (!closeRival) {
            r.aiItemT = 0.6;
            continue;
          }
        }
        const dropTntBehind = r.item === "tnt" && (r.rank === 1 || Math.random() < 0.45);
        this.useItem(r, racers, cb, dropTntBehind);
      }
    }
  }

  onRemoved() {
    this.resetAll();
    this.clearHazards();
    if (this.fxGroup && this.fxGroup.parent) this.fxGroup.parent.remove(this.fxGroup);
    if (this.hazardGroup && this.hazardGroup.parent) this.hazardGroup.parent.remove(this.hazardGroup);
    this.fxGroup = null;
    this.hazardGroup = null;
    this.oilGeo?.dispose();
    this.oilMat?.dispose();
    this.scorchGeo?.dispose();
    this.scorchTex?.dispose();
    this.lockRingGeo?.dispose();
    this.lockRingMat?.dispose();
    this.tntGeo?.dispose();
    this.tntTex?.dispose();
    this.tntFuseGeo?.dispose();
    this.tntFuseMat?.dispose();
    this.tntSparkGeo?.dispose();
    this.tntSparkMat?.dispose();
    this.stormCloudTex?.dispose();
    this.stormCloudMat?.dispose();
    this.stormGlowMat?.dispose();
    if (this.missileParts) {
      this.missileParts.bodyGeo.dispose();
      this.missileParts.noseGeo.dispose();
      this.missileParts.bellGeo.dispose();
      this.missileParts.flameGeo.dispose();
      this.missileParts.finGeos.forEach((g) => g.dispose());
      this.missileParts.bandAGeo.dispose();
      this.missileParts.bandBGeo.dispose();
      this.missileParts.bodyMat.dispose();
      this.missileParts.noseMat.dispose();
      this.missileParts.finMat.dispose();
      this.missileParts.bellMat.dispose();
      this.missileParts.flameMat.dispose();
    }
    this.missileParts = null;
  }
}
