// Complete Crash Bekicot Item System: Item Crates, Roulette, Boost, Homing 3D Missile, Oil Slick & Shield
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
  owner: KartState;
  target: KartState | null;
  heading: number;
  speed: number;
  life: number;
  lastIdx: number;
  warned: boolean;
}

export interface ItemCallbacks {
  onCratePickup?: (kart: KartState, pos: THREE.Vector3, groundY: number) => void;
  onRouletteTick?: (kart: KartState, progress: number) => void;
  onItemReady?: (kart: KartState, item: ItemType) => void;
  onItemUse?: (kart: KartState, item: ItemType) => void;
  onMissileWarning?: (target: KartState) => void;
  onShieldBreak?: (kart: KartState) => void;
  onKartHit?: (kart: KartState, source: "missile" | "oil", attacker?: KartState) => void;
  onBurst?: (x: number, y: number, z: number, color: number, count?: number) => void;
}

@RE.registerComponent
export default class BekicotItemSystem extends RE.Component {
  @RE.props.group("Konfigurasi Item")
  @RE.props.num(2, 12, 0.5) boxRespawnTime = 5.0;
  @RE.props.num(25, 70, 1) missileSpeed = 48;
  @RE.props.num(0.5, 2.5, 0.05) spinDuration = 1.25;
  @RE.props.num(3, 14, 0.5) shieldDuration = 8.0;

  public crates: CrateEntry[] = [];
  public oils: OilEntry[] = [];
  public missiles: MissileEntry[] = [];

  private fxGroup: THREE.Group | null = null;
  private oilGeo: THREE.CylinderGeometry | null = null;
  private oilMat: THREE.MeshStandardMaterial | null = null;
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
    this.collectCrates();
  }

  public collectCrates(rootObj?: THREE.Object3D) {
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
  }

  public resetAll() {
    if (this.fxGroup) {
      for (const o of this.oils) this.fxGroup.remove(o.mesh);
      for (const m of this.missiles) this.fxGroup.remove(m.mesh);
    }
    this.oils = [];
    this.missiles = [];
    for (const c of this.crates) {
      c.active = true;
      c.timer = 0;
      c.popT = 0;
      c.obj.visible = true;
      c.obj.scale.setScalar(1);
    }
  }

  private ensureMissileAssets() {
    if (this.missileParts) return this.missileParts;
    // Build rocket oriented toward -Z forward (matches kart forward convention)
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

    const flameGeo = new THREE.ConeGeometry(0.15, 0.65, 10, 1, true);
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.78);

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
      opacity: 0.85,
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
      return glb;
    }
    const A = this.ensureMissileAssets();
    const g = new THREE.Group();
    g.add(new THREE.Mesh(A.bodyGeo, A.bodyMat));
    g.add(new THREE.Mesh(A.noseGeo, A.noseMat));
    g.add(new THREE.Mesh(A.bellGeo, A.bellMat));
    g.add(new THREE.Mesh(A.flameGeo, A.flameMat));
    for (const fg of A.finGeos) g.add(new THREE.Mesh(fg, A.finMat));
    g.add(new THREE.Mesh(A.bandAGeo, A.noseMat));
    g.add(new THREE.Mesh(A.bandBGeo, A.noseMat));
    g.scale.setScalar(1.2);
    return g;
  }

  private rollItem(rank: number, total: number): ItemType {
    const r = Math.random();
    // Slight rubber-band fairness: trailing racers get boost/missile slightly more often; leader gets shield/oil
    if (rank === 1) {
      if (r < 0.25) return "boost";
      if (r < 0.58) return "oil";
      if (r < 0.88) return "shield";
      return "missile";
    }
    if (rank >= total) {
      if (r < 0.45) return "boost";
      if (r < 0.82) return "missile";
      if (r < 0.92) return "shield";
      return "oil";
    }
    if (r < 0.30) return "boost";
    if (r < 0.58) return "missile";
    if (r < 0.78) return "oil";
    return "shield";
  }

  public useItem(kart: KartState, racers: KartState[], cb?: ItemCallbacks) {
    // Classic arcade shortcut: pressing Item key during roulette immediately stops & locks in the item!
    if (kart.roulette > 0 && kart.roulette < 1.65 && kart.finishTime === null) {
      kart.roulette = 0;
      kart.item = this.rollItem(kart.rank, racers.length);
      cb?.onItemReady?.(kart, kart.item);
      return;
    }
    if (!kart.item || kart.spinTime > 0 || kart.finishTime !== null) return;
    const item = kart.item;
    kart.item = null;
    cb?.onItemUse?.(kart, item);

    if (item === "boost") {
      kart.boostTime = Math.max(kart.boostTime, 1.45);
      kart.boostPower = Math.max(kart.boostPower, 17);
      cb?.onBurst?.(kart.pos.x, kart.worldY + 0.5, kart.pos.z, 0x38bdf8, 10);
    } else if (item === "shield") {
      kart.shieldTime = this.shieldDuration;
    } else if (item === "oil") {
      this.dropOil(kart);
    } else if (item === "missile") {
      this.fireMissile(kart, racers);
    }
  }

  private dropOil(kart: KartState) {
    if (!this.fxGroup) this.initSceneContainers();
    if (!this.fxGroup) return;
    if (!this.oilGeo || !this.oilMat) {
      this.oilGeo = new THREE.CylinderGeometry(1.25, 1.45, 0.14, 14);
      // Lightweight glossy MeshStandardMaterial (zero expensive MeshPhysicalMaterial mid-race shader hitch!)
      this.oilMat = new THREE.MeshStandardMaterial({
        color: 0x0d0f14,
        roughness: 0.12,
        metalness: 0.35,
      });
    }
    const mesh = new THREE.Mesh(this.oilGeo, this.oilMat);
    const fx = -Math.sin(kart.heading);
    const fz = -Math.cos(kart.heading);
    mesh.position.set(kart.pos.x - fx * 3.8, kart.gy + 0.08, kart.pos.z - fz * 3.8);
    this.fxGroup.add(mesh);
    this.oils.push({ mesh, life: 36 });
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
    this.missiles.push({
      mesh,
      owner: kart,
      target: best,
      heading: kart.heading,
      speed: this.missileSpeed,
      life: 6.2,
      lastIdx: kart.lastIdx,
      warned: false,
    });
  }

  public stepItems(
    dt: number,
    racers: KartState[],
    track: TrackSplineData,
    tuning: PhysicsTuning,
    cb?: ItemCallbacks
  ) {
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
        if (dx * dx + dz * dz < 36 && kartTouch(k, c.obj.position.x, c.obj.position.z, 1.35)) {
          // Physical crate shatter always happens; only start roulette if slot is empty!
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
        if (dx * dx + dz * dz < 36 && kartTouch(k, o.mesh.position.x, o.mesh.position.z, 1.25)) {
          if (k.shieldTime > 0) {
            k.shieldTime = 0;
            cb?.onBurst?.(k.pos.x, k.worldY + 0.9, k.pos.z, 0x38e8ff, 10);
            cb?.onShieldBreak?.(k);
          } else if (k.spinTime <= 0) {
            // Realistic oil hydroplane fishtail skid (stays flat on tires, gentle sideways slip, NO beyblade helicopter spin!)
            k.spinTime = Math.min(0.92, this.spinDuration * 0.72) * k.char.stat.spinMul;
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
            cb?.onBurst?.(k.pos.x, k.worldY + 0.35, k.pos.z, 0x1e293b, 9);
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
          k.item = this.rollItem(k.rank, racers.length);
          cb?.onItemReady?.(k, k.item);
        }
      }
    }

    // Update homing missiles
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const mi = this.missiles[i];
      mi.life -= dt;

      if (mi.target && mi.target.finishTime === null) {
        const dx = mi.target.pos.x - mi.mesh.position.x;
        const dz = mi.target.pos.z - mi.mesh.position.z;
        const want = Math.atan2(-dx, -dz);
        let d = want - mi.heading;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        mi.heading += Math.max(-3.8 * dt, Math.min(3.8 * dt, d));
      }

      mi.mesh.position.x += -Math.sin(mi.heading) * mi.speed * dt;
      mi.mesh.position.z += -Math.cos(mi.heading) * mi.speed * dt;
      mi.mesh.rotation.y = mi.heading;
      mi.mesh.rotation.z += dt * 8.5;

      const q = track.nearest(mi.mesh.position.x, mi.mesh.position.z, mi.lastIdx);
      mi.lastIdx = q.idx;
      const sg = track.sampleTrackGround(mi.mesh.position.x, mi.mesh.position.z, q.idx);
      mi.mesh.position.y = sg.gy + 1.0;

      if (!mi.warned && mi.target && mi.target.isPlayer && mi.target.finishTime === null) {
        const dist = Math.hypot(mi.target.pos.x - mi.mesh.position.x, mi.target.pos.z - mi.mesh.position.z);
        if (dist < 40) {
          mi.warned = true;
          if (mi.target.shieldTime <= 0 && mi.target.missileWarn <= 0) {
            mi.target.missileWarn = 1.5;
            cb?.onMissileWarning?.(mi.target);
          }
        }
      }

      let hit = false;
      for (const r of racers) {
        if (r === mi.owner || r.finishTime !== null) continue;
        const dx = r.pos.x - mi.mesh.position.x;
        const dz = r.pos.z - mi.mesh.position.z;
        if (dx * dx + dz * dz < 36 && kartTouch(r, mi.mesh.position.x, mi.mesh.position.z, 0.6)) {
          if (r.shieldTime > 0) {
            r.shieldTime = 0;
            cb?.onBurst?.(r.pos.x, r.worldY + 0.9, r.pos.z, 0x38e8ff, 12);
            cb?.onShieldBreak?.(r);
          } else {
            // Missile blast: 1 clean eased 360-degree spin + air hop returning smoothly facing forward!
            r.spinTime = Math.min(1.05, tuning.itemSpinTime * 0.85) * r.char.stat.spinMul;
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
            cb?.onBurst?.(r.pos.x, r.worldY + 0.9, r.pos.z, 0xff5a1f, 14);
            cb?.onKartHit?.(r, "missile", mi.owner);
          }
          hit = true;
          break;
        }
      }

      if (Math.abs(q.lateral) > track.half + 0.6) hit = true;
      if (hit || mi.life <= 0) {
        this.fxGroup?.remove(mi.mesh);
        this.missiles.splice(i, 1);
      }
    }

    // Expire old oil puddles
    for (let i = this.oils.length - 1; i >= 0; i--) {
      this.oils[i].life -= dt;
      if (this.oils[i].life <= 0) {
        this.fxGroup?.remove(this.oils[i].mesh);
        this.oils.splice(i, 1);
      }
    }

    // Tactical AI item usage
    for (const r of racers) {
      if (r.isPlayer || !r.item || r.finishTime !== null || r.spinTime > 0) continue;
      const prof = AI_PROFILES[r.char.id] || AI_PROFILES.turbo;
      r.aiItemT -= dt;

      const hasTargetAhead = racers.some(
        (o) => o !== r && o.finishTime === null && o.progress - r.progress > 1.5 && o.progress - r.progress < 48
      );
      const tailgaterBehind = racers.some(
        (o) => o !== r && o.finishTime === null && r.progress - o.progress > 1.5 && r.progress - o.progress < 22
      );
      const incomingMissile = this.missiles.some(
        (m) => m.target === r || (m.owner !== r && Math.hypot(m.mesh.position.x - r.pos.x, m.mesh.position.z - r.pos.z) < 24)
      );

      if (r.item === "shield" && incomingMissile) {
        this.useItem(r, racers, cb);
        r.aiItemT = prof.itemWait;
        continue;
      }
      if (r.item === "missile" && hasTargetAhead && r.aiItemT <= prof.itemWait * 0.5) {
        this.useItem(r, racers, cb);
        r.aiItemT = prof.itemWait;
        continue;
      }
      if (r.item === "oil" && tailgaterBehind && r.aiItemT <= prof.itemWait * 0.6) {
        this.useItem(r, racers, cb);
        r.aiItemT = prof.itemWait;
        continue;
      }
      if (r.aiItemT <= 0) {
        r.aiItemT = prof.itemWait + Math.random() * 0.85;
        if (r.item === "missile" && !hasTargetAhead) {
          r.aiItemT = 0.45;
          continue;
        }
        if (r.item === "shield" && prof.def > 0.5 && !incomingMissile) {
          const closeRival = racers.some((o) => o !== r && Math.hypot(o.pos.x - r.pos.x, o.pos.z - r.pos.z) < 8);
          if (!closeRival) {
            r.aiItemT = 0.6;
            continue;
          }
        }
        this.useItem(r, racers, cb);
      }
    }
  }

  onRemoved() {
    this.resetAll();
    if (this.fxGroup && this.fxGroup.parent) this.fxGroup.parent.remove(this.fxGroup);
    this.fxGroup = null;
    this.oilGeo?.dispose();
    this.oilMat?.dispose();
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
