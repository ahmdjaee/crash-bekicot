// True CTR-Style 3D Camera-Pan Diorama Showcase Stage (Semi-Realistic Blender PBR Edition)!
// - STEP 1 (Pilih Karakter): Standalone posed characters (NO vehicle/kart!) standing proudly in
//   their own permanent 3D Blender PBR diorama worlds arranged in a 360° gallery (Bengkel Grand Prix,
//   Kawah Lava Bajak Laut, Dojo Shinobi Rimba Jamur, Observatorium Kosmik Nebula).
//   Switching characters smoothly glides the camera from bay to bay while morphing sky, sun & fog!
// - STEP 2 (Pilih Kendaraan): 4-stall Motorsport Pit Garage row built with Blender PBR workshop props
//   where your chosen character sits inside each of the 4 vehicles; switching smoothly glides the camera!
import * as THREE from "three";
import RealisticEnvironment from "../Components/RealisticEnvironment.re";
import { BekicotAssetLibrary } from "./BekicotAssetLoader";
import {
  BEKICOT_CHARACTERS,
  BEKICOT_VEHICLES,
  CharacterId,
  getCharacterById,
  getVehicleById,
  VehicleId,
} from "./BekicotConfig";
import { animateIdleDriver, createKartState, KartState, triggerKartEmote } from "./BekicotKartPhysics";

export type StageMode = "character" | "vehicle";

interface AtmospherePreset {
  skyZenith: number;
  skyMid: number;
  skyHorizon: number;
  sunGlow: number;
  sunColor: number;
  sunIntensity: number;
  sunDir: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  fogColor: number;
  fogDensity: number;
  hallFloorColor: number;
}

const CHAR_THEMES: Record<CharacterId, AtmospherePreset> = {
  turbo: {
    // Golden-Hour Motorsport Bengkel / Pit Garage & Grand Prix Stadium
    skyZenith: 0x154ca8,
    skyMid: 0x3b8ee0,
    skyHorizon: 0xffcf82,
    sunGlow: 0xffe59e,
    sunColor: 0xfff0cc,
    sunIntensity: 2.55,
    sunDir: [45, 65, 55],
    hemiSky: 0xd8eeff,
    hemiGround: 0x5c4636,
    fogColor: 0x9ec8eb,
    fogDensity: 0.0064,
    hallFloorColor: 0x262e3b,
  },
  karang: {
    // Fiery Volcanic Lava Cove & Pirate Cavern
    skyZenith: 0x180508,
    skyMid: 0x701610,
    skyHorizon: 0xff6a1f,
    sunGlow: 0xffb347,
    sunColor: 0xffc68a,
    sunIntensity: 2.4,
    sunDir: [-52, 42, -48],
    hemiSky: 0xffb480,
    hemiGround: 0x3a140c,
    fogColor: 0x6b2618,
    fogDensity: 0.0080,
    hallFloorColor: 0x211414,
  },
  kiko: {
    // Moonlit Shinobi Dojo & Bioluminescent Giant Mushroom Forest
    skyZenith: 0x071322,
    skyMid: 0x123a42,
    skyHorizon: 0x48b88a,
    sunGlow: 0xbefae2,
    sunColor: 0xd9fff0,
    sunIntensity: 2.15,
    sunDir: [34, 72, -46],
    hemiSky: 0xaef5da,
    hemiGround: 0x162922,
    fogColor: 0x19423f,
    fogDensity: 0.0082,
    hallFloorColor: 0x13221d,
  },
  luna: {
    // Deep-Space Cosmic Nebula & Starlight Observatory
    skyZenith: 0x050217,
    skyMid: 0x220e54,
    skyHorizon: 0x38bdf8,
    sunGlow: 0xe879f9,
    sunColor: 0xe6f4ff,
    sunIntensity: 2.25,
    sunDir: [-40, 62, 44],
    hemiSky: 0xd8c4ff,
    hemiGround: 0x180f38,
    fogColor: 0x1c1045,
    fogDensity: 0.0068,
    hallFloorColor: 0x0d0924,
  },
};

const GARAGE_THEME: AtmospherePreset = {
  skyZenith: 0x0b1528,
  skyMid: 0x1a2e4c,
  skyHorizon: 0x4b6a8a,
  sunGlow: 0xfbbf24,
  sunColor: 0xfff2dc,
  sunIntensity: 2.35,
  sunDir: [32, 62, 58],
  hemiSky: 0xcbe3ff,
  hemiGround: 0x2a313e,
  fogColor: 0x1c283b,
  fogDensity: 0.0072,
  hallFloorColor: 0x1e2532,
};

const BAY_RADIUS = 28.0;
const GARAGE_STALL_SPACING = 10.5;

function makeCheckerCanvasTexture(colorA: string, colorB: string, cells = 8): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    const step = size / cells;
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? colorA : colorB;
        ctx.fillRect(x * step, y * step, step, step);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeStallNumberTexture(num: string, accentHex: number, isSpecial = false): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    const hex = `#${accentHex.toString(16).padStart(6, "0")}`;
    ctx.fillStyle = isSpecial ? "#090f1f" : "#0f172a";
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, 256, isSpecial ? 28 : 16);
    ctx.fillRect(0, 112, 256, 16);
    if (isSpecial) {
      ctx.fillStyle = "#090f1f";
      ctx.font = "900 18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("★ SPECIAL EDITION ★", 128, 15);
    }
    ctx.fillStyle = isSpecial ? hex : "#f8fafc";
    ctx.font = isSpecial ? "900 54px sans-serif" : "900 62px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`PIT ${num}`, 128, isSpecial ? 72 : 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BekicotCharacterStage {
  public readonly root = new THREE.Group();
  public active = false;

  private scene: THREE.Scene;
  private assets: BekicotAssetLibrary;
  private envComp: RealisticEnvironment | null;

  private charHallGroup = new THREE.Group();
  private vehGarageGroup = new THREE.Group();

  // Character Hall (4 permanent stationary diorama bays at 0°, 90°, 180°, 270°)
  private rotundaFloorMat!: THREE.MeshStandardMaterial;
  private charBays: THREE.Group[] = [];
  private charMounts: THREE.Group[] = [];
  private charPedestals: THREE.Object3D[] = [];
  private charSlots: KartState[] = [];

  // Animated Blender diorama props inside each permanent character bay
  private turboTrophies: THREE.Object3D[] = [];
  private lavaTex: THREE.Texture | null = null;
  private lavaFallMat: THREE.MeshStandardMaterial | null = null;
  private lavaEmbers: THREE.Points | null = null;
  private lavaGlowLight: THREE.PointLight | null = null;
  private kikoFireflies: THREE.Points | null = null;
  private lunaRings: THREE.Group | null = null;
  private lunaCrystals: THREE.Object3D[] = [];
  private lunaPlanets: THREE.Object3D | null = null;
  private lunaStars: THREE.Points | null = null;

  // Vehicle Pit Garage (4 side-by-side stationary pit stalls)
  private vehStallAnchors: THREE.Group[] = [];
  private vehKartMounts: THREE.Group[] = [];
  private vehPedestals: THREE.Object3D[] = [];
  private vehSlots: KartState[] = [];

  private camKeyLight!: THREE.PointLight;
  private createdTextures: THREE.Texture[] = [];

  private mode: StageMode = "character";
  private activeCharId: CharacterId = "turbo";
  private activeVehicleId: VehicleId = "turbo";
  private smoothCharSlot = 0;
  private targetCharSlot = 0;
  private smoothVehSlot = 0;
  private targetVehSlot = 0;
  private lastBuiltVehChar: CharacterId | null = null;
  private built = false;

  private cA = new THREE.Color();
  private cB = new THREE.Color();
  private cMix = new THREE.Color();
  private tmpLook = new THREE.Vector3();

  constructor(scene: THREE.Scene, assets: BekicotAssetLibrary, envComp: RealisticEnvironment | null) {
    this.scene = scene;
    this.assets = assets;
    this.envComp = envComp;
    this.root.name = "CTRCharacterDioramaHall";
    this.root.visible = false;

    this.charHallGroup.name = "CTRCharacterHall360";
    this.vehGarageGroup.name = "CTRVehiclePitGarage";
    this.root.add(this.charHallGroup);
    this.root.add(this.vehGarageGroup);
    this.scene.add(this.root);
  }

  public ensureBuilt() {
    if (this.built) return;
    this.built = true;

    this.camKeyLight = new THREE.PointLight(0xfff6e5, 2.35, 22, 1.35);
    this.root.add(this.camKeyLight);

    this.buildCharacterHall();
    this.buildVehicleGarage();
  }

  private clonePBRFloorMat(pbrKey: string, tintHex: number, repeatX: number, repeatY: number, roughness = 0.82, metalness = 0.12): THREE.MeshStandardMaterial {
    const pack = this.assets.pbr.get(pbrKey);
    const cloneTex = (t?: THREE.Texture) => {
      if (!t) return null;
      const c = t.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(repeatX, repeatY);
      c.needsUpdate = true;
      this.createdTextures.push(c);
      return c;
    };
    return new THREE.MeshStandardMaterial({
      color: tintHex,
      map: cloneTex(pack?.color),
      normalMap: cloneTex(pack?.normal),
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: cloneTex(pack?.roughness),
      roughness,
      metalness,
    });
  }

  private addBlenderPedestal(parent: THREE.Group, accentHex: number, scale = 1.0, collectList?: THREE.Object3D[]) {
    const ped = this.assets.cloneModel("stage_pedestal");
    if (ped) {
      ped.scale.setScalar(scale);
      ped.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        if (o.name.startsWith("PedestalGlowRing")) {
          const mat = (o.material as THREE.MeshStandardMaterial).clone();
          mat.color.setHex(accentHex);
          mat.emissive.setHex(accentHex);
          mat.emissiveIntensity = 1.65;
          o.material = mat;
        }
        o.receiveShadow = true;
      });
      parent.add(ped);
      collectList?.push(ped);
      return ped;
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // 1. 360° CTR CHARACTER DIORAMA HALL (4 PERMANENT BLENDER PBR WORLDS, NO KARTS!)
  // ---------------------------------------------------------------------------
  private buildCharacterHall() {
    const asphaltPack = this.assets.pbr.get("asphalt");
    const floorGeo = new THREE.CircleGeometry(68, 48);
    floorGeo.rotateX(-Math.PI / 2);
    this.rotundaFloorMat = new THREE.MeshStandardMaterial({
      color: 0x262e3b,
      normalMap: asphaltPack?.normal || null,
      roughness: 0.78,
      metalness: 0.16,
    });
    const floor = new THREE.Mesh(floorGeo, this.rotundaFloorMat);
    floor.position.y = -0.34;
    floor.receiveShadow = true;
    this.charHallGroup.add(floor);

    const guideRing = new THREE.Mesh(
      new THREE.RingGeometry(BAY_RADIUS - 7.8, BAY_RADIUS - 7.45, 64),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.10, side: THREE.DoubleSide })
    );
    guideRing.rotation.x = -Math.PI / 2;
    guideRing.position.y = -0.30;
    this.charHallGroup.add(guideRing);

    BEKICOT_CHARACTERS.forEach((ch, idx) => {
      const angle = idx * (Math.PI * 0.5);
      const bay = new THREE.Group();
      bay.name = `CharBay_${ch.id}`;
      bay.position.set(Math.sin(angle) * BAY_RADIUS, 0, -Math.cos(angle) * BAY_RADIUS);
      bay.rotation.y = -angle; // Local +Z faces camera, local -Z extends into backdrop!

      const charMount = new THREE.Group();
      charMount.name = `CharMount_${ch.id}`;
      bay.add(charMount);

      this.charHallGroup.add(bay);
      this.charBays.push(bay);
      this.charMounts.push(charMount);

      if (ch.id === "turbo") this.populateTurboBengkelBay(bay);
      else if (ch.id === "karang") this.populateKarangLavaBay(bay);
      else if (ch.id === "kiko") this.populateKikoDojoBay(bay);
      else this.populateLunaCosmicBay(bay);
    });

    this.buildStandaloneCharacters();
  }

  private buildStandaloneCharacters() {
    this.charSlots = [];
    BEKICOT_CHARACTERS.forEach((ch, idx) => {
      const mount = this.charMounts[idx];
      if (!mount) return;
      while (mount.children.length > 0) mount.remove(mount.children[0]);

      // NO VEHICLE/KART on character select — standalone posed semi-realistic character!
      const mesh = this.assets.assembleStandaloneCharacter(ch) || new THREE.Group();
      const defaultVeh = getVehicleById(ch.defaultVehicleId);
      this.envComp?.applyCharacterAppearance(mesh, ch, defaultVeh);
      mount.add(mesh);

      const k = createKartState(`stand_char_${ch.id}`, idx === 0, ch, mesh, defaultVeh);
      k.seed = 0.2 + idx * 0.29;
      // Ground snail foot flush on top of Blender stage_pedestal (top surface y = 0.18 at scale 0.62 -> y = 0.112!)
      const pedTopY = 0.125;
      k.pos.set(0, pedTopY, 0);
      k.worldY = pedTopY;
      k.rig.root.position.set(0, pedTopY, 0);
      k.rig.root.scale.setScalar(1.42);
      k.rig.root.rotation.order = "YXZ";
      this.charSlots.push(k);
    });
  }

  // BAY 0: TURBO — BENGKEL GRAND PRIX (100% Semi-Realistic Blender PBR Workshop!)
  private populateTurboBengkelBay(bay: THREE.Group) {
    this.addBlenderPedestal(bay, 0xef4444, 0.68, this.charPedestals);

    // CC0 Photographic Asphalt Concrete Workshop Deck
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(17.5, 0.32, 16.0),
      this.clonePBRFloorMat("asphalt", 0x626c7c, 4, 4, 0.78, 0.14)
    );
    deck.position.set(0, -0.16, -2.5);
    deck.receiveShadow = true;
    bay.add(deck);

    // Checkered Pit-Lane Strip & Safety Lines
    const chkTex = makeCheckerCanvasTexture("#f8fafc", "#111827", 8);
    chkTex.repeat.set(5, 1);
    this.createdTextures.push(chkTex);
    const chkStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(13.5, 1.45),
      new THREE.MeshStandardMaterial({ map: chkTex, roughness: 0.68 })
    );
    chkStrip.rotation.x = -Math.PI / 2;
    chkStrip.position.set(0, 0.014, -3.9);
    bay.add(chkStrip);

    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (const side of [-1, 1]) {
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 8.8), yellowLineMat);
      ln.rotation.x = -Math.PI / 2;
      ln.position.set(side * 2.85, 0.016, -2.0);
      bay.add(ln);
    }

    // Blender Industrial Steel Workshop Gantry Arch (with upright TURBO #7 GRAND PRIX banner & LEDs!)
    const gantry = this.assets.cloneModel("stage_pit_gantry");
    if (gantry) {
      gantry.position.set(0, 0, -6.8);
      gantry.scale.setScalar(0.82);
      bay.add(gantry);
    }

    // Left Bengkel Props: Blender Rolling Mechanic Tool Chest + Sculpted Racing Tire Stack!
    const chest = this.assets.cloneModel("stage_toolchest");
    if (chest) {
      chest.position.set(-3.15, 0, -4.5);
      chest.rotation.y = 0.42;
      chest.scale.setScalar(0.95);
      bay.add(chest);
    }
    const tiresL = this.assets.cloneModel("stage_tire_stack");
    if (tiresL) {
      tiresL.position.set(-4.35, 0, -2.3);
      tiresL.rotation.y = 0.55;
      tiresL.scale.setScalar(0.92);
      bay.add(tiresL);
    }

    // Right Bengkel Props: Blender Pit Fuel/Air-Jack Tower + Oil Drum + Spinning Championship Trophy!
    const fuelRig = this.assets.cloneModel("stage_fuel_rig");
    if (fuelRig) {
      fuelRig.position.set(3.95, 0, -5.0);
      fuelRig.rotation.y = -0.35;
      fuelRig.scale.setScalar(0.92);
      bay.add(fuelRig);
    }
    const tiresR = this.assets.cloneModel("stage_tire_stack");
    if (tiresR) {
      tiresR.position.set(4.15, 0, -2.1);
      tiresR.rotation.y = -2.35;
      tiresR.scale.setScalar(0.88);
      bay.add(tiresR);
    }
    // Championship Golden Trophy proudly displayed on clean beveled metallic motorsport plinth!
    const standMat = this.clonePBRFloorMat("metal", 0x991b1b, 2, 1, 0.34, 0.52);
    const standCol = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.58, 0.86, 20), standMat);
    standCol.position.set(2.75, 0.43, -3.7);
    standCol.castShadow = true;
    standCol.receiveShadow = true;
    bay.add(standCol);
    const standCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.50, 0.10, 20),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.82 })
    );
    standCap.position.set(2.75, 0.90, -3.7);
    bay.add(standCap);
    const trophy = this.assets.cloneModel("prop_trophy");
    if (trophy) {
      trophy.position.set(2.75, 0.96, -3.7);
      trophy.scale.setScalar(0.74);
      bay.add(trophy);
      this.turboTrophies.push(trophy);
    }

    // Warm Motorsport Workshop Lighting
    const rim = new THREE.PointLight(0xfbbf24, 3.8, 22, 1.35);
    rim.position.set(0, 3.4, -3.8);
    bay.add(rim);
    const overhead = new THREE.PointLight(0xfff3d4, 2.5, 18, 1.4);
    overhead.position.set(0, 3.8, -0.8);
    bay.add(overhead);
  }

  // BAY 1: KAPTEN KARANG — KAWAH LAVA & HARTA BAJAK LAUT (Blender Volcanic Basalt + Oak Barrels & Gold Chest!)
  private populateKarangLavaBay(bay: THREE.Group) {
    this.addBlenderPedestal(bay, 0xff6b00, 0.68, this.charPedestals);

    // Rugged CC0 Photographic Basalt Volcanic Island Slab
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 5.2, 0.44, 16),
      this.clonePBRFloorMat("basalt", 0x5c4c4a, 2, 2, 0.90, 0.08)
    );
    island.position.set(0, -0.20, 0.15);
    island.receiveShadow = true;
    bay.add(island);

    // Rich Incandescent Molten Magma Lake surrounding the basalt rock island!
    if (this.assets.lavaTex) {
      this.lavaTex = this.assets.lavaTex.clone();
      this.lavaTex.wrapS = this.lavaTex.wrapT = THREE.RepeatWrapping;
      this.lavaTex.repeat.set(4, 3);
      this.lavaTex.needsUpdate = true;
      this.createdTextures.push(this.lavaTex);
    }
    const lavaMat = new THREE.MeshStandardMaterial({
      color: 0x8c1800,
      map: this.lavaTex,
      emissiveMap: this.lavaTex,
      emissive: new THREE.Color(0xff3800),
      emissiveIntensity: 0.72,
      roughness: 0.38,
      metalness: 0.06,
    });
    const lavaLake = new THREE.Mesh(new THREE.CircleGeometry(14.5, 32), lavaMat);
    lavaLake.rotation.x = -Math.PI / 2;
    lavaLake.position.set(0, -0.26, -4.5);
    bay.add(lavaLake);

    // Upgraded High-Detail Blender Craggy Basalt Volcano Arch with Glowing Magma Veins!
    const vArch = this.assets.cloneModel("prop_volcano_arch");
    if (vArch) {
      vArch.position.set(0, -0.25, -8.8);
      vArch.scale.setScalar(0.32);
      bay.add(vArch);
    }

    // Twin Flowing Molten Lava Cascades pouring cleanly behind the volcano arch!
    this.lavaFallMat = new THREE.MeshStandardMaterial({
      color: 0xd93800,
      map: this.lavaTex,
      emissiveMap: this.lavaTex,
      emissive: new THREE.Color(0xff6600),
      emissiveIntensity: 1.75,
      roughness: 0.24,
    });
    for (const [fx, fw, fh, fz] of [
      [-1.35, 0.95, 4.0, -9.9],
      [1.25, 0.78, 3.7, -10.1],
    ] as [number, number, number, number][]) {
      const fall = new THREE.Mesh(new THREE.CylinderGeometry(fw * 0.44, fw * 0.64, fh, 12, 1, true), this.lavaFallMat);
      fall.position.set(fx, fh * 0.46 - 0.25, fz);
      bay.add(fall);
    }

    // Blender Hexagonal Columnar Basalt Spires framing left & right volcanic shores!
    for (const [bx, bz, sc, ry] of [
      [-4.6, -5.8, 0.68, 0.4],
      [4.7, -5.6, 0.72, -0.9],
      [-6.4, -9.2, 0.88, 1.5],
      [6.5, -9.4, 0.84, -1.6],
    ] as [number, number, number, number][]) {
      const spire = this.assets.cloneModel("prop_basalt_spire");
      if (spire) {
        spire.position.set(bx, -0.22, bz);
        spire.scale.setScalar(sc);
        spire.rotation.y = ry;
        bay.add(spire);
      }
    }

    // Blender Weathered Oak Pirate Rum Barrels & Open Brass Gold Treasure Chest cleanly flanking island edges!
    const pirateLoot = this.assets.cloneModel("stage_pirate_treasure");
    if (pirateLoot) {
      pirateLoot.position.set(2.65, 0.0, -2.5);
      pirateLoot.rotation.y = -0.38;
      pirateLoot.scale.setScalar(0.84);
      bay.add(pirateLoot);
    }
    const pirateLeft = this.assets.cloneModel("stage_pirate_treasure");
    if (pirateLeft) {
      pirateLeft.traverse((o) => {
        if (o.name.startsWith("TreasureChest")) o.visible = false;
      });
      pirateLeft.position.set(-1.95, 0.0, -2.55);
      pirateLeft.rotation.y = 0.52;
      pirateLeft.scale.setScalar(0.90);
      bay.add(pirateLeft);
    }

    // Rising Volcanic Ember Sparks
    const emberCount = 72;
    const ePos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      ePos[i * 3] = (Math.random() - 0.5) * 14;
      ePos[i * 3 + 1] = 0.2 + Math.random() * 5.2;
      ePos[i * 3 + 2] = -1.8 - Math.random() * 10.5;
    }
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute("position", new THREE.BufferAttribute(ePos, 3));
    this.lavaEmbers = new THREE.Points(
      eGeo,
      new THREE.PointsMaterial({
        color: 0xffa62b,
        size: 0.18,
        transparent: true,
        opacity: 0.90,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bay.add(this.lavaEmbers);

    this.lavaGlowLight = new THREE.PointLight(0xff4d00, 5.2, 22, 1.25);
    this.lavaGlowLight.position.set(0, 2.1, -5.2);
    bay.add(this.lavaGlowLight);
    const upperGlow = new THREE.PointLight(0xffaa33, 2.6, 18, 1.4);
    upperGlow.position.set(-2.8, 3.8, -1.8);
    bay.add(upperGlow);
  }

  // BAY 2: KIKO — DOJO SHINOBI RIMBA JAMUR (Blender Torii Gate, Stone Tōrō, Textured Mushrooms & Bamboo!)
  private populateKikoDojoBay(bay: THREE.Group) {
    this.addBlenderPedestal(bay, 0x10b981, 0.68, this.charPedestals);

    // CC0 Photographic Mossy Stone Dojo Courtyard Deck
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(11.0, 11.8, 0.30, 32),
      this.clonePBRFloorMat("moss", 0x455c4e, 5, 5, 0.88, 0.06)
    );
    deck.position.set(0, -0.15, -2.8);
    deck.receiveShadow = true;
    bay.add(deck);

    // Subtle emerald zen energy ring inlaid around pedestal
    const zenRing = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 2.94, 48),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
    );
    zenRing.rotation.x = -Math.PI / 2;
    zenRing.position.set(0, 0.015, 0);
    bay.add(zenRing);

    // Authentic Blender Curved-Roof Vermilion Shinobi Torii Gate + Hanging Ribbed Chōchin Lanterns!
    const torii = this.assets.cloneModel("stage_torii_dojo");
    if (torii) {
      torii.position.set(0, 0, -6.6);
      torii.scale.setScalar(0.84);
      bay.add(torii);
    }

    // Twin Carved Mossy Japanese Stone Tōrō Lanterns flanking courtyard!
    for (const side of [-1, 1]) {
      const toro = this.assets.cloneModel("stage_toro_lantern");
      if (toro) {
        toro.position.set(side * 2.85, 0, -3.5);
        toro.scale.setScalar(0.86);
        bay.add(toro);
      }
    }

    // Upgraded Semi-Realistic Textured Giant Rimba Mushrooms!
    for (const [x, z, sc, ry] of [
      [-4.6, -6.4, 0.38, 0.4],
      [4.7, -6.6, 0.42, -0.7],
      [-6.4, -9.8, 0.46, 1.2],
      [6.5, -10.0, 0.44, -1.4],
    ] as [number, number, number, number][]) {
      const m = this.assets.cloneModel("prop_mushroom_giant");
      if (m) {
        m.position.set(x, -0.05, z);
        m.scale.setScalar(sc);
        m.rotation.y = ry;
        bay.add(m);
      }
    }

    // Blender Segmented Bamboo Culm Groves with Hanging Leaf Sprigs!
    for (const [bx, bz, sc, ry] of [
      [-4.1, -4.4, 0.85, 0.3],
      [4.2, -4.6, 0.88, -0.8],
      [-5.6, -7.8, 0.95, 1.4],
      [5.7, -8.0, 0.92, -1.8],
    ] as [number, number, number, number][]) {
      const bam = this.assets.cloneModel("stage_bamboo_clump");
      if (bam) {
        bam.position.set(bx, 0, bz);
        bam.scale.setScalar(sc);
        bam.rotation.y = ry;
        bay.add(bam);
      }
    }

    // Glowing Pale Full Moon softly peeking behind the curved Torii roof
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 22, 16),
      new THREE.MeshBasicMaterial({ color: 0xd9fff0 })
    );
    moon.position.set(2.4, 3.9, -14.2);
    bay.add(moon);

    // Drifting Emerald Forest Fireflies
    const ffCount = 64;
    const pos = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 13;
      pos[i * 3 + 1] = 0.4 + Math.random() * 4.2;
      pos[i * 3 + 2] = -1.6 - Math.random() * 10.0;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.kikoFireflies = new THREE.Points(
      ffGeo,
      new THREE.PointsMaterial({
        color: 0x6ee7b7,
        size: 0.18,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bay.add(this.kikoFireflies);

    const rim = new THREE.PointLight(0x34d399, 4.2, 20, 1.3);
    rim.position.set(0, 3.2, -4.0);
    bay.add(rim);
    const lanternLight = new THREE.PointLight(0xffcf70, 2.2, 15, 1.4);
    lanternLight.position.set(0, 2.4, -5.8);
    bay.add(lanternLight);
  }

  // BAY 3: LUNA — OBSERVATORIUM KOSMIK NEBULA (Blender Astro Pylons, Quartz Crystals & Banded Planets!)
  private populateLunaCosmicBay(bay: THREE.Group) {
    this.addBlenderPedestal(bay, 0x38bdf8, 0.68, this.charPedestals);

    // Brushed Dark Aerospace Metallic Astro Launchpad Deck
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(9.2, 10.0, 0.30, 8),
      this.clonePBRFloorMat("metal", 0x161238, 4, 4, 0.42, 0.58)
    );
    deck.position.set(0, -0.15, -2.4);
    deck.receiveShadow = true;
    bay.add(deck);

    for (const [rIn, rOut, col, op] of [
      [2.65, 2.78, 0x38bdf8, 0.55],
      [3.95, 4.06, 0xe879f9, 0.42],
    ] as [number, number, number, number][]) {
      const hr = new THREE.Mesh(
        new THREE.RingGeometry(rIn, rOut, 48),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide })
      );
      hr.rotation.x = -Math.PI / 2;
      hr.position.set(0, 0.018, 0);
      bay.add(hr);
    }

    // 4 Blender Aerospace Titanium Astro Launch Pylons framing the launchpad!
    for (const [px, pz, ry, sc] of [
      [-3.5, -3.2, 0.35, 0.82],
      [3.5, -3.2, -0.35, 0.82],
      [-5.1, -6.8, 0.25, 0.96],
      [5.1, -6.8, -0.25, 0.96],
    ] as [number, number, number, number][]) {
      const pylon = this.assets.cloneModel("stage_astro_pylon");
      if (pylon) {
        pylon.position.set(px, 0, pz);
        pylon.rotation.y = ry;
        pylon.scale.setScalar(sc);
        bay.add(pylon);
      }
    }

    // Dual Spinning Holographic Orbital Rings framed cleanly BEHIND Luna (zero clipping!)
    this.lunaRings = new THREE.Group();
    this.lunaRings.position.set(0, 1.85, -4.8);
    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(3.15, 0.048, 10, 56),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
    );
    ring1.rotation.set(1.18, 0.32, 0);
    this.lunaRings.add(ring1);
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(3.75, 0.042, 10, 56),
      new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.58 })
    );
    ring2.rotation.set(1.36, -0.38, 0);
    this.lunaRings.add(ring2);
    bay.add(this.lunaRings);

    // Blender Banded Nebula Gas Giant with Dual Planetary Rings + Cratered Pastel Moon!
    const planets = this.assets.cloneModel("stage_cosmic_planets");
    if (planets) {
      planets.position.set(0, 0.2, -13.2);
      planets.scale.setScalar(0.86);
      bay.add(planets);
      this.lunaPlanets = planets;
    }

    // 4 Bobbing Blender Multi-Shard Cosmic Quartz Crystal Clusters!
    const crySpots: [number, number, number, number][] = [
      [-3.7, 1.95, -5.6, 0.68],
      [3.8, 2.10, -5.8, 0.72],
      [-2.3, 2.95, -8.2, 0.76],
      [2.5, 3.10, -8.4, 0.74],
    ];
    for (const [cx, cy, cz, sc] of crySpots) {
      const cl = this.assets.cloneModel("stage_cosmic_crystal");
      if (cl) {
        cl.position.set(cx, cy, cz);
        cl.scale.setScalar(sc);
        cl.userData.baseY = cy;
        bay.add(cl);
        this.lunaCrystals.push(cl);
      }
    }

    // Shimmering 3D Starfield
    const stCount = 150;
    const sPos = new Float32Array(stCount * 3);
    for (let i = 0; i < stCount; i++) {
      sPos[i * 3] = (Math.random() - 0.5) * 32;
      sPos[i * 3 + 1] = 0.6 + Math.random() * 12;
      sPos[i * 3 + 2] = -4.2 - Math.random() * 18;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
    this.lunaStars = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({
        color: 0xe0f2fe,
        size: 0.20,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bay.add(this.lunaStars);

    const rim = new THREE.PointLight(0x38bdf8, 4.5, 22, 1.3);
    rim.position.set(0, 3.2, -4.0);
    bay.add(rim);
    const mag = new THREE.PointLight(0xe879f9, 2.8, 18, 1.4);
    mag.position.set(3.2, 2.4, -3.2);
    bay.add(mag);
  }

  // ---------------------------------------------------------------------------
  // 2. MULTI-STALL MOTORSPORT PIT GARAGE ROW (6 VEHICLES INCL. 2 SPECIAL STALLS!)
  // ---------------------------------------------------------------------------
  private buildVehicleGarage() {
    this.vehGarageGroup.visible = false;

    const count = BEKICOT_VEHICLES.length;
    const centerOffset = (count - 1) * 0.5;
    const totalSpan = count * GARAGE_STALL_SPACING;
    const floorW = totalSpan + 22;
    const wallW = totalSpan + 16;
    const laneW = totalSpan + 12;

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(floorW, 0.36, 26),
      this.clonePBRFloorMat("asphalt", 0x525c6e, Math.round(floorW / 4.5), 6, 0.68, 0.22)
    );
    floor.position.set(0, -0.18, -1.5);
    floor.receiveShadow = true;
    this.vehGarageGroup.add(floor);

    const chkTex = makeCheckerCanvasTexture("#f1f5f9", "#0f172a", 8);
    chkTex.repeat.set(Math.round(laneW / 3.4), 1);
    this.createdTextures.push(chkTex);
    const laneStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(laneW, 1.35),
      new THREE.MeshStandardMaterial({ map: chkTex, roughness: 0.65 })
    );
    laneStrip.rotation.x = -Math.PI / 2;
    laneStrip.position.set(0, 0.015, 3.2);
    this.vehGarageGroup.add(laneStrip);

    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallW, 5.4, 0.55),
      this.clonePBRFloorMat("metal", 0x222c3e, Math.round(wallW / 4.8), 2, 0.58, 0.38)
    );
    backWall.position.set(0, 2.7, -7.4);
    this.vehGarageGroup.add(backWall);

    const steelMat = this.clonePBRFloorMat("metal", 0x3b485c, 2, 4, 0.36, 0.74);
    const headerBeam = new THREE.Mesh(new THREE.BoxGeometry(wallW, 0.55, 1.4), steelMat);
    headerBeam.position.set(0, 5.05, -6.7);
    this.vehGarageGroup.add(headerBeam);

    const ledMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

    // Divider pillars + Blender Racing Tire Stacks between stalls!
    for (let d = 0; d <= count; d++) {
      const dx = (d - count * 0.5) * GARAGE_STALL_SPACING;
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.58, 5.2, 0.68), steelMat);
      col.position.set(dx, 2.6, -6.7);
      this.vehGarageGroup.add(col);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.75, 5.2), steelMat);
      rail.position.set(dx, 0.38, -3.4);
      this.vehGarageGroup.add(rail);

      if (d > 0 && d < count) {
        const tires = this.assets.cloneModel("stage_tire_stack");
        if (tires) {
          tires.position.set(dx - 0.15, 0, -5.95);
          tires.rotation.y = 0.35;
          tires.scale.setScalar(0.78);
          this.vehGarageGroup.add(tires);
        }
      }
    }

    // Build each Pit Stall with Blender PBR Pedestals, Tool Chests & Fuel Rigs (+ VIP lighting for Special stalls!)
    BEKICOT_VEHICLES.forEach((veh, idx) => {
      const sx = (idx - centerOffset) * GARAGE_STALL_SPACING;
      const stall = new THREE.Group();
      stall.name = `VehStall_${veh.id}`;
      stall.position.set(sx, 0, 0);

      this.addBlenderPedestal(stall, veh.boostHex, 0.96, this.vehPedestals);

      const led = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.12, 0.24),
        veh.special ? new THREE.MeshBasicMaterial({ color: veh.boostHex }) : ledMat
      );
      led.position.set(0, 4.65, -6.3);
      stall.add(led);

      const signTex = makeStallNumberTexture(`0${idx + 1}`, veh.boostHex, !!veh.special);
      this.createdTextures.push(signTex);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(3.35, 1.50),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      sign.position.set(0, 3.25, -7.08);
      stall.add(sign);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(7.8, veh.special ? 0.18 : 0.14, 0.08),
        new THREE.MeshBasicMaterial({ color: veh.boostHex })
      );
      stripe.position.set(0, 2.15, -7.09);
      stall.add(stripe);

      if (veh.special) {
        // Prestigious luminous VIP floor ring framing the special vehicle pedestal!
        const vipRing = new THREE.Mesh(
          new THREE.RingGeometry(2.58, 2.74, 48),
          new THREE.MeshBasicMaterial({ color: veh.boostHex, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
        );
        vipRing.rotation.x = -Math.PI / 2;
        vipRing.position.set(0, 0.018, 0);
        stall.add(vipRing);
      }

      // Blender Rolling Mechanic Tool Chest back-left inside each stall!
      const chest = this.assets.cloneModel("stage_toolchest");
      if (chest) {
        chest.scale.setScalar(0.84);
        chest.position.set(-3.15, 0.0, -5.5);
        chest.rotation.y = 0.28;
        stall.add(chest);
      }

      // Blender Pit Fuel Rig back-right inside each stall!
      const fuel = this.assets.cloneModel("stage_fuel_rig");
      if (fuel) {
        fuel.scale.setScalar(0.76);
        fuel.position.set(3.45, 0.0, -5.7);
        fuel.rotation.y = -0.32;
        stall.add(fuel);
      }

      const light = new THREE.PointLight(veh.boostHex, veh.special ? 4.6 : 3.6, 18, 1.32);
      light.position.set(0, 3.5, -3.6);
      stall.add(light);

      const kartMount = new THREE.Group();
      kartMount.name = `VehKartMount_${veh.id}`;
      stall.add(kartMount);

      this.vehGarageGroup.add(stall);
      this.vehStallAnchors.push(stall);
      this.vehKartMounts.push(kartMount);
    });
  }

  // ---------------------------------------------------------------------------
  // 3. SHOW / HIDE / REBUILD VEHICLE GARAGE KARTS
  // ---------------------------------------------------------------------------
  public show(mode: StageMode, charId: CharacterId, vehicleId: VehicleId, snapImmediately = false) {
    this.ensureBuilt();
    const modeChanged = this.mode !== mode || !this.active;

    this.mode = mode;
    this.activeCharId = charId;
    this.activeVehicleId = vehicleId;
    this.active = true;
    this.root.visible = true;

    this.charHallGroup.visible = mode === "character";
    this.vehGarageGroup.visible = mode === "vehicle";

    if (mode === "character") {
      if (this.charSlots.length === 0) {
        this.buildStandaloneCharacters();
      }
      const nextIdx = Math.max(0, BEKICOT_CHARACTERS.findIndex((c) => c.id === charId));
      this.targetCharSlot = nextIdx;
      if (snapImmediately || modeChanged) {
        this.smoothCharSlot = nextIdx;
        this.applyBlendedCharacterAtmosphere(this.smoothCharSlot);
      }
      const hero = this.charSlots[nextIdx];
      if (hero) triggerKartEmote(hero, "select", 1.15);
      const bay = this.charBays[nextIdx];
      if (bay) this.envComp?.setShadowTarget(bay);
    } else {
      if (this.vehSlots.length === 0 || this.lastBuiltVehChar !== charId) {
        this.rebuildVehicleGarageKarts(charId);
      }
      const nextIdx = Math.max(0, BEKICOT_VEHICLES.findIndex((v) => v.id === vehicleId));
      this.targetVehSlot = nextIdx;
      if (snapImmediately || modeChanged) {
        this.smoothVehSlot = nextIdx;
      }
      this.applyAtmospherePreset(GARAGE_THEME);
      const hero = this.vehSlots[nextIdx];
      if (hero) triggerKartEmote(hero, "select", 1.15);
      const stall = this.vehStallAnchors[nextIdx];
      if (stall) this.envComp?.setShadowTarget(stall);
    }
  }

  public hide() {
    this.active = false;
    this.root.visible = false;
  }

  public getActiveHero(): KartState | null {
    return this.mode === "character"
      ? this.charSlots[this.targetCharSlot] || null
      : this.vehSlots[this.targetVehSlot] || null;
  }

  public replayHeroSelectEmote() {
    const hero = this.getActiveHero();
    if (hero) triggerKartEmote(hero, "select", 1.15);
  }

  private rebuildVehicleGarageKarts(charId: CharacterId) {
    this.lastBuiltVehChar = charId;
    this.vehSlots = [];
    const ch = getCharacterById(charId);
    BEKICOT_VEHICLES.forEach((veh, idx) => {
      const mount = this.vehKartMounts[idx];
      if (!mount) return;
      while (mount.children.length > 0) mount.remove(mount.children[0]);
      const mesh = this.assets.assembleKart(ch, veh) || new THREE.Group();
      this.envComp?.applyCharacterAppearance(mesh, ch, veh);
      mount.add(mesh);

      const k = createKartState(`stall_veh_${veh.id}`, idx === 0, ch, mesh, veh);
      k.seed = 0.25 + idx * 0.31;
      k.pos.set(0, 0.175, 0);
      k.worldY = 0.175;
      k.rig.root.position.set(0, 0.175, 0);
      k.rig.root.scale.setScalar(1.04 * k.scale);
      k.rig.root.rotation.order = "YXZ";
      this.vehSlots.push(k);
    });
  }

  private blendHex(hexA: number, hexB: number, t: number): number {
    this.cA.setHex(hexA);
    this.cB.setHex(hexB);
    this.cMix.copy(this.cA).lerp(this.cB, t);
    return this.cMix.getHex();
  }

  private applyAtmospherePreset(preset: AtmospherePreset) {
    this.envComp?.applyCustomAtmosphere({
      skyZenith: preset.skyZenith,
      skyMid: preset.skyMid,
      skyHorizon: preset.skyHorizon,
      sunGlow: preset.sunGlow,
      sunColor: preset.sunColor,
      sunIntensity: preset.sunIntensity,
      sunDir: preset.sunDir,
      hemiSky: preset.hemiSky,
      hemiGround: preset.hemiGround,
      fogColor: preset.fogColor,
      fogDensity: preset.fogDensity,
      showOcean: false,
    });
  }

  private applyBlendedCharacterAtmosphere(slotPos: number) {
    const count = BEKICOT_CHARACTERS.length;
    const wrapped = ((slotPos % count) + count) % count;
    const i0 = Math.floor(wrapped) % count;
    const i1 = (i0 + 1) % count;
    const frac = wrapped - Math.floor(wrapped);
    const u = frac * frac * (3 - 2 * frac);

    const a = CHAR_THEMES[BEKICOT_CHARACTERS[i0].id] || CHAR_THEMES.turbo;
    const b = CHAR_THEMES[BEKICOT_CHARACTERS[i1].id] || CHAR_THEMES.turbo;

    const hallFloorHex = this.blendHex(a.hallFloorColor, b.hallFloorColor, u);
    this.rotundaFloorMat.color.setHex(hallFloorHex);

    this.envComp?.applyCustomAtmosphere({
      skyZenith: this.blendHex(a.skyZenith, b.skyZenith, u),
      skyMid: this.blendHex(a.skyMid, b.skyMid, u),
      skyHorizon: this.blendHex(a.skyHorizon, b.skyHorizon, u),
      sunGlow: this.blendHex(a.sunGlow, b.sunGlow, u),
      sunColor: this.blendHex(a.sunColor, b.sunColor, u),
      sunIntensity: a.sunIntensity + (b.sunIntensity - a.sunIntensity) * u,
      sunDir: [
        a.sunDir[0] + (b.sunDir[0] - a.sunDir[0]) * u,
        a.sunDir[1] + (b.sunDir[1] - a.sunDir[1]) * u,
        a.sunDir[2] + (b.sunDir[2] - a.sunDir[2]) * u,
      ],
      hemiSky: this.blendHex(a.hemiSky, b.hemiSky, u),
      hemiGround: this.blendHex(a.hemiGround, b.hemiGround, u),
      fogColor: this.blendHex(a.fogColor, b.fogColor, u),
      fogDensity: a.fogDensity + (b.fogDensity - a.fogDensity) * u,
      showOcean: false,
    });
  }

  // ---------------------------------------------------------------------------
  // 4. PER-FRAME CAMERA PAN + STATIONARY DIORAMA ANIMATIONS
  // ---------------------------------------------------------------------------
  public update(cam: THREE.Camera, elapsed: number, dt: number) {
    if (!this.active) return;

    if (this.mode === "character") {
      this.updateCharacterHall(cam, elapsed, dt);
    } else {
      this.updateVehicleGarage(cam, elapsed, dt);
    }

    if (cam instanceof THREE.PerspectiveCamera) {
      const aspect = cam.aspect || 1.6;
      const baseRad = (46 * Math.PI) / 180;
      const wantFov =
        aspect >= 1.2
          ? 46
          : Math.min(72, (2 * Math.atan(Math.tan(baseRad * 0.5) * Math.pow(1.2 / Math.max(0.42, aspect), 0.56)) * 180) / Math.PI);
      if (Math.abs(cam.fov - wantFov) > 0.1) {
        cam.fov += (wantFov - cam.fov) * Math.min(1, 6 * dt);
        cam.updateProjectionMatrix();
      }
    }
  }

  private updateCharacterHall(cam: THREE.Camera, elapsed: number, dt: number) {
    const count = BEKICOT_CHARACTERS.length;

    let diff = this.targetCharSlot - this.smoothCharSlot;
    while (diff > count * 0.5) diff -= count;
    while (diff < -count * 0.5) diff += count;
    this.smoothCharSlot += diff * Math.min(1, 5.4 * dt);
    if (Math.abs(diff) < 0.0015) this.smoothCharSlot = this.targetCharSlot;

    this.applyBlendedCharacterAtmosphere(this.smoothCharSlot);

    for (const ped of this.charPedestals) ped.rotation.y += dt * 0.18;
    for (const tr of this.turboTrophies) tr.rotation.y = elapsed * 0.9;

    if (this.lavaTex) {
      this.lavaTex.offset.y = -elapsed * 0.14;
      this.lavaTex.offset.x = Math.sin(elapsed * 0.4) * 0.06;
    }
    if (this.lavaFallMat) {
      this.lavaFallMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 4.2) * 0.25;
    }
    if (this.lavaGlowLight) {
      this.lavaGlowLight.intensity = 5.0 + Math.sin(elapsed * 5.1) * 0.65;
    }
    if (this.lavaEmbers) {
      const posAttr = this.lavaEmbers.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + dt * (0.9 + (i % 5) * 0.22);
        if (y > 5.4) y = 0.25;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }
    if (this.kikoFireflies) {
      this.kikoFireflies.position.y = Math.sin(elapsed * 1.15) * 0.22;
      this.kikoFireflies.rotation.y = elapsed * 0.06;
    }
    if (this.lunaRings) this.lunaRings.rotation.y = elapsed * 0.42;
    if (this.lunaStars) this.lunaStars.rotation.y = elapsed * 0.025;
    if (this.lunaPlanets) this.lunaPlanets.position.y = 0.2 + Math.sin(elapsed * 0.6) * 0.10;
    this.lunaCrystals.forEach((c, i) => {
      const baseY = typeof c.userData.baseY === "number" ? c.userData.baseY : c.position.y;
      c.rotation.y = elapsed * (0.85 + i * 0.14);
      c.position.y = baseY + Math.sin(elapsed * 2.1 + i * 1.6) * 0.18;
    });

    // Standalone characters stay stationary in their own themed bays with expressive CTR idle animation!
    for (let i = 0; i < this.charSlots.length; i++) {
      const k = this.charSlots[i];
      const isFocused = i === this.targetCharSlot;
      const idleTurn = Math.sin(elapsed * 0.62 + k.seed * 4) * (isFocused ? 0.18 : 0.08);
      k.heading = Math.PI + 0.22 + idleTurn;
      k.rig.root.rotation.set(0, k.heading, 0);
      animateIdleDriver(k, elapsed, 0, dt);
    }

    // TRUE CTR CAMERA GLIDE: camera sweeps smoothly from Bay A -> Bay B!
    const angle = this.smoothCharSlot * (Math.PI * 0.5);
    const dirX = Math.sin(angle);
    const dirZ = -Math.cos(angle);
    const rightX = Math.cos(angle);
    const rightZ = Math.sin(angle);

    const frac = Math.min(0.5, Math.abs(this.smoothCharSlot - Math.round(this.smoothCharSlot)));
    const midArc = Math.min(1, Math.max(Math.sin(frac * Math.PI), Math.max(0, Math.abs(diff) - 0.55) * 0.85));

    // Generous portrait/hero framing for standalone standing characters (headroom clear of top banner!)
    const camDistFromBay = 5.85 + midArc * 4.6;
    const camR = BAY_RADIUS - camDistFromBay;
    const sway = (1 - midArc) * Math.sin(elapsed * 0.44) * 0.18;
    const bobY = Math.cos(elapsed * 0.55) * 0.04;

    cam.position.set(
      dirX * camR + rightX * sway,
      2.02 + midArc * 0.52 + bobY,
      dirZ * camR + rightZ * sway
    );

    const isPortrait = cam instanceof THREE.PerspectiveCamera && (cam.aspect || 1.6) < 1.0;
    const lookR = BAY_RADIUS - 0.45;
    this.tmpLook.set(dirX * lookR, (isPortrait ? 0.72 : 1.12) + midArc * 0.28, dirZ * lookR);
    cam.lookAt(this.tmpLook);

    this.camKeyLight.position.set(
      dirX * (BAY_RADIUS - 4.0) + rightX * 2.6,
      3.5,
      dirZ * (BAY_RADIUS - 4.0) + rightZ * 2.6
    );
  }

  private updateVehicleGarage(cam: THREE.Camera, elapsed: number, dt: number) {
    const diff = this.targetVehSlot - this.smoothVehSlot;
    this.smoothVehSlot += diff * Math.min(1, 5.8 * dt);
    if (Math.abs(diff) < 0.0015) this.smoothVehSlot = this.targetVehSlot;

    for (const ped of this.vehPedestals) ped.rotation.y += dt * 0.22;

    for (let i = 0; i < this.vehSlots.length; i++) {
      const k = this.vehSlots[i];
      const isFocused = i === this.targetVehSlot;
      const idleTurn = Math.sin(elapsed * 0.65 + k.seed * 4) * (isFocused ? 0.22 : 0.10);
      k.heading = Math.PI + 0.32 + idleTurn;
      k.rig.root.rotation.set(0, k.heading, 0);
      animateIdleDriver(k, elapsed, 0, dt);
    }

    const centerOffset = (BEKICOT_VEHICLES.length - 1) * 0.5;
    const focusX = (this.smoothVehSlot - centerOffset) * GARAGE_STALL_SPACING;
    const moveBlend = Math.min(1, Math.abs(diff) * 1.15);
    const sway = (1 - moveBlend) * Math.sin(elapsed * 0.45) * 0.22;
    const bobY = Math.cos(elapsed * 0.55) * 0.05;

    const isPortrait = cam instanceof THREE.PerspectiveCamera && (cam.aspect || 1.6) < 1.0;
    cam.position.set(focusX + sway, (isPortrait ? 2.48 : 2.28) + moveBlend * 0.38 + bobY, (isPortrait ? 7.65 : 6.75) + moveBlend * 1.45);
    this.tmpLook.set(focusX, isPortrait ? 0.56 : 0.96, -0.45);
    cam.lookAt(this.tmpLook);

    this.camKeyLight.position.set(focusX + 3.2, 4.1, 4.8);
  }

  public dispose() {
    if (this.root.parent) this.root.parent.remove(this.root);
    for (const tex of this.createdTextures) tex.dispose();
    this.createdTextures = [];
    this.charSlots = [];
    this.vehSlots = [];
    this.charBays = [];
    this.charMounts = [];
    this.charPedestals = [];
    this.vehStallAnchors = [];
    this.vehKartMounts = [];
    this.vehPedestals = [];
    this.built = false;
  }
}
