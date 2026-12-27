// Animated Pantai Bekicot world FX: palms, crates, boost pads, lighthouse beacon, clouds, flags & start lights
import * as RE from "rogue-engine";
import * as THREE from "three";
import RealisticEnvironment from "./RealisticEnvironment.re";

@RE.registerComponent
export default class BekicotTrackFX extends RE.Component {
  @RE.props.num(0.2, 6, 0.1) crateSpinSpeed = 2.1;
  @RE.props.num(0, 0.2, 0.005) palmSwayStrength = 0.048;
  @RE.props.num(0, 5, 0.1) cloudDriftSpeed = 1.3;

  private elapsed = 0;
  private crates: { obj: THREE.Object3D; baseY: number; phase: number }[] = [];
  private palmCrowns: { obj: THREE.Object3D; phase: number }[] = [];
  private clouds: { obj: THREE.Object3D; speed: number }[] = [];
  private flags: { obj: THREE.Object3D; phase: number }[] = [];
  private beacons: THREE.Mesh[] = [];
  private lanterns: THREE.Mesh[] = [];
  private startLightsRed: THREE.Mesh[] = [];
  private startLightGreen: THREE.Mesh | null = null;
  private envComp: RealisticEnvironment | null = null;

  start() {
    this.crates = [];
    this.palmCrowns = [];
    this.clouds = [];
    this.flags = [];
    this.beacons = [];
    this.lanterns = [];
    this.startLightsRed = [];
    this.startLightGreen = null;
    this.envComp = RE.getComponent(RealisticEnvironment, this.object3d) || RE.getComponent(RealisticEnvironment) || null;

    let idx = 0;
    this.object3d.traverse((obj) => {
      const kind = obj.userData?.kind;
      if (kind === "itemCrate") {
        this.crates.push({ obj, baseY: obj.position.y, phase: idx * 0.9 });
        idx++;
      } else if (kind === "palmCrown") {
        this.palmCrowns.push({ obj, phase: idx * 1.13 });
        idx++;
      } else if (kind === "cloud") {
        this.clouds.push({ obj, speed: (obj.userData?.speed as number) || 1.0 });
      } else if (kind === "flag") {
        this.flags.push({ obj, phase: idx * 1.7 });
        idx++;
      } else if (kind === "beacon" && obj instanceof THREE.Mesh) {
        this.beacons.push(obj);
      } else if (kind === "lantern" && obj instanceof THREE.Mesh) {
        this.lanterns.push(obj);
      } else if (obj.name.startsWith("StartLightRed_") && obj instanceof THREE.Mesh) {
        this.startLightsRed.push(obj);
      } else if (obj.name === "StartLightGreen" && obj instanceof THREE.Mesh) {
        this.startLightGreen = obj;
      }
    });

    this.startLightsRed.sort((a, b) => a.name.localeCompare(b.name));
    this.setStartLights(-1);
  }

  public setStartLights(stage: number) {
    // stage: 3 -> 1 red, 2 -> 2 reds, 1 -> 3 reds, 0 -> green GO, -1 -> idle dim
    this.startLightsRed.forEach((mesh, k) => {
      const mat = mesh.material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) return;
      const on = stage > 0 && k < 4 - stage;
      mat.color.setHex(on ? 0xff2a2a : 0x451212);
      mat.emissive.setHex(on ? 0xff1e1e : 0x000000);
      mat.emissiveIntensity = on ? 2.4 : 0;
    });
    if (this.startLightGreen) {
      const mat = this.startLightGreen.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        const go = stage === 0;
        mat.color.setHex(go ? 0x22ff55 : 0x0d3618);
        mat.emissive.setHex(go ? 0x22ff55 : 0x000000);
        mat.emissiveIntensity = go ? 2.8 : 0;
      }
    }
  }

  update() {
    const dt = Math.min(RE.Runtime.deltaTime || 0.016, 0.05);
    this.elapsed += dt;

    for (const c of this.crates) {
      if (!c.obj.visible) continue;
      c.obj.rotation.y += this.crateSpinSpeed * dt;
      c.obj.rotation.x = Math.sin(this.elapsed * 2 + c.phase) * 0.14;
      c.obj.position.y = c.baseY + Math.sin(this.elapsed * 3.1 + c.phase) * 0.2;
    }

    for (const p of this.palmCrowns) {
      p.obj.rotation.z = Math.sin(this.elapsed * 1.45 + p.phase) * this.palmSwayStrength;
      p.obj.rotation.x = Math.cos(this.elapsed * 1.15 + p.phase) * (this.palmSwayStrength * 0.65);
    }

    for (const fl of this.flags) {
      fl.obj.rotation.y = Math.sin(this.elapsed * 4.2 + fl.phase) * 0.35;
    }

    for (const cl of this.clouds) {
      cl.obj.position.x += cl.speed * this.cloudDriftSpeed * dt;
      if (cl.obj.position.x > 460) cl.obj.position.x = -460;
    }

    // Scroll glowing chevrons on Boost Pads
    const boostTex = this.envComp?.getBoostTexture();
    if (boostTex) {
      boostTex.offset.y -= dt * 1.65;
    }

    const beaconPulse = 1.2 + Math.sin(this.elapsed * 3.2) * 0.7;
    for (const b of this.beacons) {
      const mat = b.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.emissiveIntensity = beaconPulse;
      }
    }

    const lanternPulse = 0.9 + Math.sin(this.elapsed * 4.5) * 0.35;
    for (const l of this.lanterns) {
      const mat = l.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.emissiveIntensity = lanternPulse;
      }
    }
  }
}
