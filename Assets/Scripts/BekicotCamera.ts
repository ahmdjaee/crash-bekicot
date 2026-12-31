// Anti-dizzy Spring-Arm Chase Camera, Menu Showcase Orbit & Countdown Swoop (zero per-frame allocs)
import * as THREE from "three";
import { KartState } from "./BekicotKartPhysics";
import { TrackSplineData } from "./TrackSpline";

function adaptFovForAspect(baseFov: number, aspect: number, maxFov = 84): number {
  if (!aspect || aspect >= 1.2) return baseFov;
  const baseRad = (baseFov * Math.PI) / 180;
  const targetRad = 2 * Math.atan(Math.tan(baseRad * 0.5) * Math.pow(1.2 / Math.max(0.42, aspect), 0.56));
  return Math.min(maxFov, (targetRad * 180) / Math.PI);
}

export class BekicotChaseCamera {
  public distance = 8.4;
  public height = 3.55;
  public lookAhead = 6.0;
  public effectsIntensity = 1.0;

  private yaw: number | null = null;
  private back = 8.4;
  private shift = 0;
  private lookSide = 0;
  private swoopT = 0;
  private swoopDur = 1;
  private shakeT = 0;
  private shakeAmp = 0;
  private orbitAngle = 0.55;
  private tmpLook = new THREE.Vector3();

  public reset(cam: THREE.Camera) {
    this.yaw = null;
    this.back = this.distance;
    this.shift = 0;
    this.lookSide = 0;
    this.swoopT = 0;
    this.shakeT = 0;
    this.shakeAmp = 0;
    if (cam instanceof THREE.PerspectiveCamera) {
      cam.fov = 60;
      cam.near = 0.4;
      cam.far = 1400;
      cam.updateProjectionMatrix();
    }
  }

  public startSwoop(duration: number) {
    this.swoopT = duration;
    this.swoopDur = Math.max(0.1, duration);
    this.yaw = null;
  }

  public triggerShake(amp: number) {
    if (this.effectsIntensity <= 0) return;
    this.shakeAmp = Math.max(this.shakeAmp, amp * this.effectsIntensity);
    this.shakeT = 0.4;
  }

  public updateShowcase(cam: THREE.Camera, kart: KartState, dt: number) {
    this.orbitAngle += dt * 0.34;
    const aspect = cam instanceof THREE.PerspectiveCamera ? cam.aspect || 1.6 : 1.6;
    const isPortrait = aspect < 1.0;

    // Frame hero 3/4 front-right angle: on desktop offset kart to screen-left clear of right menu card;
    // on portrait mobile center kart horizontally & raise framing clear of bottom menu card!
    const fx = -Math.sin(kart.heading);
    const fz = -Math.cos(kart.heading);
    const rx = Math.cos(kart.heading);
    const rz = -Math.sin(kart.heading);
    const sweep = Math.sin(this.orbitAngle) * 0.28;
    const dist = isPortrait ? 6.1 : 5.15;
    const fwdDist = dist * Math.cos(0.42 + sweep);
    const sideDist = -dist * Math.sin(0.42 + sweep) - (isPortrait ? 0.2 : 0.85);

    const tx = kart.pos.x + fx * fwdDist + rx * sideDist;
    const tz = kart.pos.z + fz * fwdDist + rz * sideDist;
    const ty = kart.worldY + (isPortrait ? 2.25 : 2.02) + Math.sin(this.orbitAngle * 1.3) * 0.10;
    cam.position.set(tx, ty, tz);

    const sideLook = isPortrait ? 0 : 1.25;
    const lookY = kart.worldY + (isPortrait ? 0.65 : 1.05);
    this.tmpLook.set(kart.pos.x - rx * sideLook - fx * 0.2, lookY, kart.pos.z - rz * sideLook - fz * 0.2);
    cam.lookAt(this.tmpLook);
    if (cam instanceof THREE.PerspectiveCamera) {
      const wantFov = adaptFovForAspect(48, aspect, 72);
      if (Math.abs(cam.fov - wantFov) > 0.1) {
        cam.fov += (wantFov - cam.fov) * Math.min(1, 5 * dt);
        cam.updateProjectionMatrix();
      }
    }
  }

  public updatePodium(cam: THREE.Camera, kart: KartState, dt: number) {
    this.orbitAngle += dt * 0.55;
    const rad = 7.4;
    const tx = kart.pos.x + Math.sin(this.orbitAngle) * rad;
    const tz = kart.pos.z + Math.cos(this.orbitAngle) * rad;
    const ty = kart.worldY + 3.0;
    cam.position.x += (tx - cam.position.x) * Math.min(1, 4.5 * dt);
    cam.position.y += (ty - cam.position.y) * Math.min(1, 4.5 * dt);
    cam.position.z += (tz - cam.position.z) * Math.min(1, 4.5 * dt);
    this.tmpLook.set(kart.pos.x, kart.worldY + 1.1, kart.pos.z);
    cam.lookAt(this.tmpLook);
    if (cam instanceof THREE.PerspectiveCamera) {
      const wantFov = adaptFovForAspect(56, cam.aspect || 1.6, 76);
      if (Math.abs(cam.fov - wantFov) > 0.1) {
        cam.fov += (wantFov - cam.fov) * Math.min(1, 4 * dt);
        cam.updateProjectionMatrix();
      }
    }
  }

  public updateChase(
    cam: THREE.Camera,
    kart: KartState,
    track: TrackSplineData,
    topSpeed: number,
    dt: number,
    rearView = false
  ) {
    const safeDt = Math.min(dt || 0.016, 0.1);
    const aspect = cam instanceof THREE.PerspectiveCamera ? cam.aspect || 1.6 : 1.6;
    const portraitExtra = aspect < 1.0 ? (1.0 - aspect) * 1.9 : 0;
    const spdBack = Math.min(1, Math.abs(kart.speed) / Math.max(topSpeed, 1));
    const wantBack = this.distance + portraitExtra + spdBack * 0.8 + (kart.boostTime > 0 ? 1.15 : 0);
    this.back += (wantBack - this.back) * Math.min(1, 3.8 * safeDt);

    // Follow slide trajectory smoothly (-Z local forward -> fwd = (-sin y, 0, -cos y))
    const targetYaw = kart.heading + kart.driftOffset * 0.65;
    if (this.yaw === null) this.yaw = targetYaw;
    let dy = targetYaw - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dy * Math.min(1, 7.6 * safeDt);

    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);

    if (rearView) {
      // Rear-view mirror look-back camera (press C or Q!)
      cam.position.set(
        kart.pos.x + fx * (this.distance * 0.88),
        kart.worldY + this.height * 0.92,
        kart.pos.z + fz * (this.distance * 0.88)
      );
      this.tmpLook.set(kart.pos.x - fx * 10, kart.worldY + 1.2, kart.pos.z - fz * 10);
      cam.lookAt(this.tmpLook);
      return;
    }

    // Subtle outer-curve camera shift during drift so powerslide silhouette reads clearly
    const outShift = (kart.driftYaw - kart.driftOffset) * 0.85;
    this.shift += (outShift - this.shift) * Math.min(1, 8 * safeDt);

    const px = kart.pos.x - fx * this.back + rx * this.shift;
    const pz = kart.pos.z - fz * this.back + rz * this.shift;
    const baseY = kart.worldY;
    const wantY = baseY + this.height + (kart.hopT > 0 ? 0.35 : 0);

    if (this.swoopT > 0) {
      this.swoopT = Math.max(0, this.swoopT - safeDt);
      const q = Math.min(1, (1 - this.swoopT / this.swoopDur) * 0.16 + safeDt * 3.4);
      cam.position.x += (px - cam.position.x) * q;
      cam.position.z += (pz - cam.position.z) * q;
    } else {
      cam.position.x += (px - cam.position.x) * Math.min(1, 14 * safeDt);
      cam.position.z += (pz - cam.position.z) * Math.min(1, 14 * safeDt);
    }
    cam.position.y += (wantY - cam.position.y) * Math.min(1, 7.5 * safeDt);

    // Prevent camera from dipping under terrain (and keep camera smoothly inside tunnel vaults, including sunken underwater tunnels!)
    if (track.inTunnel(kart.lastIdx)) {
      const floorMin = kart.gy + 1.5;
      const ceilingCap = kart.gy + 6.6;
      if (cam.position.y < floorMin) cam.position.y = floorMin;
      if (cam.position.y > ceilingCap) cam.position.y = ceilingCap;
    } else {
      const groundY = track.groundHeightAt(cam.position.x, cam.position.z) + 1.5;
      if (cam.position.y < groundY) cam.position.y = groundY;
    }

    // Anti-dizzy shake ONLY on hard hits / missiles / oil
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - safeDt);
      cam.position.x += (Math.random() - 0.5) * this.shakeAmp;
      cam.position.y += (Math.random() - 0.5) * this.shakeAmp * 0.55;
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }

    // Gentle corner peek ahead
    let bend = 0;
    if (kart.speed > 8) {
      const ahead = Math.round(((9 + spdBack * 12) * track.N) / Math.max(track.trackLen, 1));
      const tg = track.tangents[(kart.lastIdx + ahead) % track.N];
      if (fx * tg.x + fz * tg.z > 0.4) {
        bend = Math.max(-1, Math.min(1, (fx * tg.z - fz * tg.x) * 1.7)) * spdBack;
      }
    }
    this.lookSide += (bend - this.lookSide) * Math.min(1, 3.2 * safeDt);

    this.tmpLook.set(
      kart.pos.x + fx * this.lookAhead + rx * this.lookSide * 1.4,
      baseY + 1.3,
      kart.pos.z + fz * this.lookAhead + rz * this.lookSide * 1.4
    );
    cam.lookAt(this.tmpLook);

    // Subtle anti-dizzy FOV kick (with smooth portrait mobile horizontal FOV compensation)
    if (cam instanceof THREE.PerspectiveCamera) {
      const baseFov = adaptFovForAspect(60, aspect, 84);
      const wantFov = baseFov + spdBack * 3.5 + (kart.boostTime > 0 ? 3.2 : 0) + (kart.drifting ? 1.2 : 0);
      if (Math.abs(cam.fov - wantFov) > 0.04) {
        cam.fov += (wantFov - cam.fov) * Math.min(1, 4.5 * safeDt);
        cam.updateProjectionMatrix();
      }
    }
  }
}
