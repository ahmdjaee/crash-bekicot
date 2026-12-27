// GPU-Instanced Zero-Alloc Particle, Burst, Crate-Smash Plank & Asphalt Skidmark Pool
// Renders up to 140 puffs + 120 skids + 42 flying crate planks in ONLY 3 DRAW CALLS total!
import * as THREE from "three";

interface PuffSlot {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number;
  baseScale: number; gravity: number;
  active: boolean;
}

interface SkidSlot {
  x: number; y: number; z: number; heading: number;
  life: number;
  active: boolean;
}

interface RingSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number; maxLife: number;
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

const PUFF_COUNT = 140;
const SKID_COUNT = 120;
const PLANK_COUNT = 42;

export class BekicotParticlePool {
  private group: THREE.Group;
  private puffGeo: THREE.SphereGeometry;
  private skidGeo: THREE.PlaneGeometry;
  private ringGeo: THREE.RingGeometry;
  private plankGeo: THREE.BoxGeometry;

  private puffMesh: THREE.InstancedMesh;
  private skidMesh: THREE.InstancedMesh;
  private plankMesh: THREE.InstancedMesh;

  private puffs: PuffSlot[] = [];
  private skids: SkidSlot[] = [];
  private rings: RingSlot[] = [];
  private planks: PlankSlot[] = [];
  private puffCursor = 0;
  private skidCursor = 0;
  private ringCursor = 0;
  private plankCursor = 0;

  // Reusable scratch objects (0 GC per frame!)
  private dummyObj = new THREE.Object3D();
  private zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  private tmpCol = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.name = "BekicotParticlePool";
    scene.add(this.group);

    this.puffGeo = new THREE.SphereGeometry(0.19, 6, 5);
    this.skidGeo = new THREE.PlaneGeometry(0.36, 0.95);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.ringGeo = new THREE.RingGeometry(0.8, 1.35, 18);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.plankGeo = new THREE.BoxGeometry(0.46, 0.08, 0.15);

    // 1. Single GPU-InstancedMesh for all 140 dust/spark/burst particles (1 draw call!)
    const puffMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, depthWrite: false });
    this.puffMesh = new THREE.InstancedMesh(this.puffGeo, puffMat, PUFF_COUNT);
    this.puffMesh.name = "InstancedPuffs";
    this.puffMesh.frustumCulled = false;
    this.puffMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < PUFF_COUNT; i++) {
      this.puffMesh.setMatrixAt(i, this.zeroMat);
      this.puffMesh.setColorAt(i, this.tmpCol.setHex(0xffffff));
      this.puffs.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.3, baseScale: 1, gravity: 4, active: false });
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
    this.group.add(this.puffMesh);

    // 2. Single GPU-InstancedMesh for all 120 drift tire skidmarks (1 draw call!)
    const skidMat = new THREE.MeshBasicMaterial({ color: 0x15181e, transparent: true, opacity: 0.40, depthWrite: false });
    this.skidMesh = new THREE.InstancedMesh(this.skidGeo, skidMat, SKID_COUNT);
    this.skidMesh.name = "InstancedSkids";
    this.skidMesh.frustumCulled = false;
    this.skidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < SKID_COUNT; i++) {
      this.skidMesh.setMatrixAt(i, this.zeroMat);
      this.skids.push({ x: 0, y: 0, z: 0, heading: 0, life: 0, active: false });
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.skidMesh);

    // 3. Single GPU-InstancedMesh for all 42 flying wooden crate planks (1 draw call!)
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

    // 4. 8 shockwave landing rings
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({ mesh, mat, life: 0, maxLife: 0.38, active: false });
    }
  }

  private allocPuff(x: number, y: number, z: number, color: number, maxLife: number, baseScale: number, gravity: number, vx: number, vy: number, vz: number) {
    const idx = this.puffCursor;
    this.puffCursor = (this.puffCursor + 1) % PUFF_COUNT;
    const s = this.puffs[idx];
    s.active = true;
    s.life = 0;
    s.maxLife = maxLife;
    s.baseScale = baseScale;
    s.gravity = gravity;
    s.x = x; s.y = y; s.z = z;
    s.vx = vx; s.vy = vy; s.vz = vz;
    this.puffMesh.setColorAt(idx, this.tmpCol.setHex(color));
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
  }

  public spawnDust(x: number, y: number, z: number, color: number, vx = 0, vz = 0) {
    this.allocPuff(
      x, y, z, color,
      0.34 + Math.random() * 0.14,
      0.65 + Math.random() * 0.45,
      1.6,
      vx + (Math.random() - 0.5) * 2.2,
      0.8 + Math.random() * 0.9,
      vz + (Math.random() - 0.5) * 2.2
    );
  }

  public spawnSpark(x: number, y: number, z: number, color: number) {
    this.allocPuff(
      x, y, z, color,
      0.22 + Math.random() * 0.1,
      0.45 + Math.random() * 0.32,
      6.5,
      (Math.random() - 0.5) * 4.5,
      1.6 + Math.random() * 2.2,
      (Math.random() - 0.5) * 4.5
    );
  }

  public spawnBurst(x: number, y: number, z: number, color: number, count = 8, spread = 5.5) {
    const n = Math.min(14, count);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const spd = spread * (0.45 + Math.random() * 0.65);
      this.allocPuff(
        x, y, z, color,
        0.28 + Math.random() * 0.14,
        0.55 + Math.random() * 0.4,
        8.0,
        Math.cos(ang) * spd,
        2.0 + Math.random() * 3.0,
        Math.sin(ang) * spd
      );
    }
  }

  public spawnSkid(x: number, y: number, z: number, heading: number) {
    const idx = this.skidCursor;
    this.skidCursor = (this.skidCursor + 1) % SKID_COUNT;
    const s = this.skids[idx];
    s.active = true;
    s.life = 4.2;
    s.x = x; s.y = y; s.z = z;
    s.heading = heading;
    this.dummyObj.position.set(x, y, z);
    this.dummyObj.rotation.set(0, heading, 0);
    this.dummyObj.scale.set(1, 1, 1);
    this.dummyObj.updateMatrix();
    this.skidMesh.setMatrixAt(idx, this.dummyObj.matrix);
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  public spawnLandingRing(x: number, y: number, z: number, color: number) {
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.rings.length;
    r.active = true;
    r.life = 0;
    r.maxLife = 0.36;
    r.mat.color.setHex(color);
    r.mat.opacity = 0.85;
    r.mesh.position.set(x, y, z);
    r.mesh.scale.setScalar(0.6);
    r.mesh.visible = true;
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
    this.spawnBurst(x, y + 0.1, z, 0x38bdf8, 6, 4.8);
  }

  public spawnWallSparks(x: number, y: number, z: number, nx: number, nz: number, count = 6) {
    for (let i = 0; i < count; i++) {
      this.allocPuff(
        x, y, z,
        i % 2 === 0 ? 0xffd23f : 0xff7b1c,
        0.24 + Math.random() * 0.14,
        0.48 + Math.random() * 0.35,
        10.5,
        nx * (3.5 + Math.random() * 5.0) + (Math.random() - 0.5) * 4.2,
        2.0 + Math.random() * 3.4,
        nz * (3.5 + Math.random() * 5.0) + (Math.random() - 0.5) * 4.2
      );
    }
  }

  public update(dt: number) {
    let puffDirty = false;
    for (let i = 0; i < PUFF_COUNT; i++) {
      const s = this.puffs[i];
      if (!s.active) continue;
      puffDirty = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.puffMesh.setMatrixAt(i, this.zeroMat);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy -= s.gravity * dt;
      const u = s.life / s.maxLife;
      const sc = s.baseScale * (1 - u * 0.85);
      this.dummyObj.position.set(s.x, s.y, s.z);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.setScalar(sc);
      this.dummyObj.updateMatrix();
      this.puffMesh.setMatrixAt(i, this.dummyObj.matrix);
    }
    if (puffDirty) this.puffMesh.instanceMatrix.needsUpdate = true;

    let skidDirty = false;
    for (let i = 0; i < SKID_COUNT; i++) {
      const s = this.skids[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.skidMesh.setMatrixAt(i, this.zeroMat);
        skidDirty = true;
      } else if (s.life < 0.8) {
        const sc = Math.max(0.01, s.life / 0.8);
        this.dummyObj.position.set(s.x, s.y, s.z);
        this.dummyObj.rotation.set(0, s.heading, 0);
        this.dummyObj.scale.set(sc, 1, sc);
        this.dummyObj.updateMatrix();
        this.skidMesh.setMatrixAt(i, this.dummyObj.matrix);
        skidDirty = true;
      }
    }
    if (skidDirty) this.skidMesh.instanceMatrix.needsUpdate = true;

    for (const r of this.rings) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const u = r.life / r.maxLife;
      r.mesh.scale.setScalar(0.6 + u * 2.6);
      r.mat.opacity = (1 - u) * 0.82;
    }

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
  }

  public clear() {
    for (let i = 0; i < PUFF_COUNT; i++) {
      this.puffs[i].active = false;
      this.puffMesh.setMatrixAt(i, this.zeroMat);
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < SKID_COUNT; i++) {
      this.skids[i].active = false;
      this.skidMesh.setMatrixAt(i, this.zeroMat);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < PLANK_COUNT; i++) {
      this.planks[i].active = false;
      this.plankMesh.setMatrixAt(i, this.zeroMat);
    }
    this.plankMesh.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
  }

  public dispose() {
    if (this.group.parent) this.group.parent.remove(this.group);
    this.puffGeo.dispose();
    this.skidGeo.dispose();
    this.ringGeo.dispose();
    this.plankGeo.dispose();
    (this.puffMesh.material as THREE.Material).dispose();
    (this.skidMesh.material as THREE.Material).dispose();
    (this.plankMesh.material as THREE.Material).dispose();
    for (const r of this.rings) r.mat.dispose();
  }
}
