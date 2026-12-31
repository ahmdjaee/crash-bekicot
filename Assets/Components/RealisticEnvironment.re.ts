// Semi-realistic PBR material enhancer, procedural 512px normal/roughness maps, HDR sky IBL & tracking sun shadows
import * as RE from "rogue-engine";
import * as THREE from "three";
import { CharacterDef, QualityId, TrackDef, VehicleDef } from "../Scripts/BekicotConfig";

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

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function heightToNormalMap(heightCanvas: HTMLCanvasElement, strength = 2.4): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  const [outCanvas, outCtx] = makeCanvas(w, h);
  const out = outCtx.createImageData(w, h);
  const d = out.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      d[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  outCtx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// 512x256 sun-baked coastal asphalt: U = along track (repeating), V = across road (0..1)
function createCoastalAsphaltTextures() {
  const w = 512;
  const h = 256;
  const rng = mulberry32(101);
  const [albC, alb] = makeCanvas(w, h);
  const [hC, hCtx] = makeCanvas(w, h);
  const [rC, rCtx] = makeCanvas(w, h);

  alb.fillStyle = "#484d57";
  alb.fillRect(0, 0, w, h);
  hCtx.fillStyle = "#808080";
  hCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = "#d2d2d2";
  rCtx.fillRect(0, 0, w, h);

  // Fine mineral asphalt aggregate
  for (let i = 0; i < 24000; i++) {
    const x = Math.floor(rng() * w);
    const y = Math.floor(rng() * h);
    const v = rng();
    const shade = Math.floor(54 + v * 58);
    const sz = rng() > 0.86 ? 2 : 1;
    alb.fillStyle = rng() > 0.92 ? `rgba(205,186,142,0.34)` : `rgb(${shade},${shade + 2},${shade + 5})`;
    alb.fillRect(x, y, sz, sz);

    const hv = Math.floor(85 + v * 120);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(x, y, sz, sz);

    const rv = Math.floor(165 + (1 - v) * 80);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, sz, sz);
  }

  // Polished darker rubber racing grooves along U (at V=0.30 and V=0.70)
  for (const vy of [h * 0.30, h * 0.70]) {
    const grad = alb.createLinearGradient(0, vy - 24, 0, vy + 24);
    grad.addColorStop(0, "rgba(18,20,26,0)");
    grad.addColorStop(0.5, "rgba(18,20,26,0.30)");
    grad.addColorStop(1, "rgba(18,20,26,0)");
    alb.fillStyle = grad;
    alb.fillRect(0, vy - 24, w, 48);

    const rGrad = rCtx.createLinearGradient(0, vy - 22, 0, vy + 22);
    rGrad.addColorStop(0, "rgba(115,115,115,0)");
    rGrad.addColorStop(0.5, "rgba(115,115,115,0.52)");
    rGrad.addColorStop(1, "rgba(115,115,115,0)");
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(0, vy - 22, w, 44);
  }

  // Subtle weathered tar hairline cracks
  alb.strokeStyle = "rgba(25,27,32,0.35)";
  hCtx.strokeStyle = "rgba(35,35,35,0.65)";
  alb.lineWidth = 1.2;
  hCtx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    let x = rng() * w;
    let y = h * 0.16 + rng() * h * 0.68;
    alb.beginPath();
    hCtx.beginPath();
    alb.moveTo(x, y);
    hCtx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += 8 + rng() * 18;
      y += (rng() - 0.5) * 12;
      if (x >= w) {
        alb.stroke();
        hCtx.stroke();
        x %= w;
        alb.beginPath();
        hCtx.beginPath();
        alb.moveTo(x, y);
        hCtx.moveTo(x, y);
      } else {
        alb.lineTo(x, y);
        hCtx.lineTo(x, y);
      }
    }
    alb.stroke();
    hCtx.stroke();
  }

  // Wind-blown golden beach sand encroaching softly along edges (V near 0 and 1)
  for (const [y0, dir] of [[0, 1], [h, -1]] as [number, number][]) {
    const gr = alb.createLinearGradient(0, y0, 0, y0 + dir * h * 0.17);
    gr.addColorStop(0, "rgba(224,202,150,0.88)");
    gr.addColorStop(0.6, "rgba(218,195,142,0.32)");
    gr.addColorStop(1, "rgba(218,195,142,0)");
    alb.fillStyle = gr;
    alb.fillRect(0, Math.min(y0, y0 + dir * h * 0.17), w, h * 0.17);

    for (let i = 0; i < 2000; i++) {
      const t = Math.pow(rng(), 2.2) * h * 0.21;
      alb.fillStyle = "rgba(232,212,162,0.58)";
      alb.fillRect(rng() * w, y0 + dir * t, 2, 1.5);
    }
  }

  // Sun-faded painted white edge lines + center dashed amber racing line
  alb.fillStyle = "rgba(246,244,236,0.9)";
  alb.fillRect(0, h * 0.075, w, h * 0.032);
  alb.fillRect(0, h * 0.893, w, h * 0.032);
  // Subtle paint wear speckles
  for (let i = 0; i < 280; i++) {
    alb.fillStyle = "rgba(74,79,88,0.55)";
    const y = rng() < 0.5 ? h * 0.075 : h * 0.893;
    alb.fillRect(rng() * w, y + rng() * h * 0.032, 3 + rng() * 5, 2);
  }
  // Dashed warm gold centerline
  alb.fillStyle = "rgba(251,191,36,0.88)";
  alb.fillRect(w * 0.12, h * 0.486, w * 0.28, h * 0.028);
  alb.fillRect(w * 0.62, h * 0.486, w * 0.28, h * 0.028);

  const map = new THREE.CanvasTexture(albC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 12;

  const normalMap = heightToNormalMap(hC, 2.2);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.CanvasTexture(rC);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = 8;

  return { map, normalMap, roughnessMap };
}

// 512x512 neutral-tinted wind-rippled beach sand (multiplied by rich island vertex colors!)
function createSandDetailTextures() {
  const size = 512;
  const rng = mulberry32(202);
  const [albC, alb] = makeCanvas(size);
  const [hC, hCtx] = makeCanvas(size);

  alb.fillStyle = "#f4f1ea";
  alb.fillRect(0, 0, size, size);
  hCtx.fillStyle = "#808080";
  hCtx.fillRect(0, 0, size, size);

  // Seamless tileable wind-blown sand ripples
  for (let y = 0; y < size; y += 2) {
    const baseWave = Math.sin((y / size) * Math.PI * 2 * 14);
    for (let x = 0; x < size; x += 4) {
      const shift = Math.sin((x / size) * Math.PI * 2 * 3) * 0.45;
      const r = Math.sin(((y / size) * 14 + shift) * Math.PI * 2) * 0.5 + 0.5;
      const g = Math.floor(96 + r * 62);
      hCtx.fillStyle = `rgb(${g},${g},${g})`;
      hCtx.fillRect(x, y, 4, 2);

      const shade = Math.floor(230 + (r - 0.5) * 26);
      alb.fillStyle = `rgb(${shade},${shade - 3},${shade - 10})`;
      alb.fillRect(x, y, 4, 2);
    }
    void baseWave;
  }

  // Crisp coral & quartz sand sparkle grains
  for (let i = 0; i < 20000; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    const v = rng();
    alb.fillStyle =
      v < 0.45 ? "rgba(135,112,78,0.22)" : v < 0.9 ? "rgba(255,253,246,0.38)" : "rgba(88,74,56,0.28)";
    alb.fillRect(x, y, v > 0.96 ? 2 : 1, 1);

    const hv = Math.floor(95 + v * 90);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.45)`;
    hCtx.fillRect(x, y, 1, 1);
  }

  const map = new THREE.CanvasTexture(albC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const normalMap = heightToNormalMap(hC, 1.85);
  return { map, normalMap };
}

function createCoastalRockTextures() {
  const size = 256;
  const rng = mulberry32(505);
  const [albC, alb] = makeCanvas(size);
  const [hC, hCtx] = makeCanvas(size);

  alb.fillStyle = "#b5aba0";
  alb.fillRect(0, 0, size, size);
  hCtx.fillStyle = "#808080";
  hCtx.fillRect(0, 0, size, size);

  // Horizontal coastal limestone strata bands
  for (let y = 0; y < size; y += 12) {
    const tone = Math.floor(138 + rng() * 58);
    alb.fillStyle = `rgba(${tone},${tone - 6},${tone - 14},0.35)`;
    alb.fillRect(0, y, size, 6 + rng() * 8);
    const ht = Math.floor(65 + rng() * 120);
    hCtx.fillStyle = `rgba(${ht},${ht},${ht},0.45)`;
    hCtx.fillRect(0, y, size, 6 + rng() * 8);
  }

  for (let i = 0; i < 1100; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 3 + rng() * 16;
    const v = Math.floor(110 + rng() * 90);
    alb.fillStyle = `rgba(${v},${v - 5},${v - 12},0.22)`;
    alb.beginPath();
    alb.arc(x, y, r, 0, Math.PI * 2);
    alb.fill();

    const hv = Math.floor(35 + rng() * 195);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.34)`;
    hCtx.beginPath();
    hCtx.arc(x, y, r, 0, Math.PI * 2);
    hCtx.fill();
  }

  const map = new THREE.CanvasTexture(albC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = 8;

  const normalMap = heightToNormalMap(hC, 3.3);
  normalMap.repeat.set(2, 2);
  return { map, normalMap };
}

function createBarkTextures() {
  const size = 256;
  const rng = mulberry32(404);
  const [albC, alb] = makeCanvas(size);
  const [hC, hCtx] = makeCanvas(size);

  alb.fillStyle = "#765334";
  alb.fillRect(0, 0, size, size);
  hCtx.fillStyle = "#808080";
  hCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 16) {
    alb.fillStyle = "rgba(44,28,15,0.58)";
    alb.fillRect(0, y, size, 4);
    alb.fillStyle = "rgba(168,128,84,0.34)";
    alb.fillRect(0, y + 4, size, 3);
    hCtx.fillStyle = "#303030";
    hCtx.fillRect(0, y, size, 4);
    hCtx.fillStyle = "#dcdcdc";
    hCtx.fillRect(0, y + 4, size, 5);
  }
  for (let i = 0; i < 4000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const c = Math.floor(62 + rng() * 58);
    alb.fillStyle = `rgba(${c + 32},${c + 10},${c - 12},0.35)`;
    alb.fillRect(x, y, 2, 5);
  }

  const map = new THREE.CanvasTexture(albC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 3);

  const normalMap = heightToNormalMap(hC, 3.0);
  normalMap.repeat.set(1, 3);
  return { map, normalMap };
}

function createWoodPlankTextures() {
  const size = 256;
  const rng = mulberry32(612);
  const [albC, alb] = makeCanvas(size);
  const [hC, hCtx] = makeCanvas(size);

  alb.fillStyle = "#7a5230";
  alb.fillRect(0, 0, size, size);
  hCtx.fillStyle = "#909090";
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6; i++) {
    const y = Math.floor((i * size) / 6);
    alb.fillStyle = "#3a2210";
    alb.fillRect(0, y, size, 3);
    hCtx.fillStyle = "#181818";
    hCtx.fillRect(0, y, size, 3);
  }
  for (let i = 0; i < 2400; i++) {
    const y = rng() * size;
    alb.fillStyle = rng() > 0.5 ? "rgba(180,136,88,0.22)" : "rgba(45,25,10,0.26)";
    alb.fillRect(0, y, size, 1.5);
    const hv = Math.floor(110 + rng() * 70);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.35)`;
    hCtx.fillRect(rng() * size, y, 22, 1.5);
  }

  const map = new THREE.CanvasTexture(albC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  const normalMap = heightToNormalMap(hC, 2.8);
  normalMap.repeat.set(2, 2);
  return { map, normalMap };
}

function createItemCrateTextures() {
  const size = 256;
  const rng = mulberry32(606);
  const [albC, alb] = makeCanvas(size);
  const [hC, hCtx] = makeCanvas(size);

  // Classic Crash Bekicot radiant sapphire-blue & gold item crate
  const gr = alb.createLinearGradient(0, 0, size, size);
  gr.addColorStop(0, "#1d6fe8");
  gr.addColorStop(1, "#0f429c");
  alb.fillStyle = gr;
  alb.fillRect(0, 0, size, size);
  hCtx.fillStyle = "#888888";
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4; i++) {
    const y = i * 64;
    alb.fillStyle = "rgba(8,26,72,0.5)";
    alb.fillRect(0, y, size, 4);
    hCtx.fillStyle = "#222222";
    hCtx.fillRect(0, y, size, 4);
  }
  for (let i = 0; i < 900; i++) {
    alb.fillStyle = rng() > 0.5 ? "rgba(155,220,255,0.16)" : "rgba(10,30,80,0.18)";
    alb.fillRect(0, rng() * size, size, 1.5);
  }

  // Metallic gold reinforced rim frame
  alb.strokeStyle = "#f59e0b";
  alb.lineWidth = 24;
  alb.strokeRect(12, 12, size - 24, size - 24);
  alb.strokeStyle = "#fde68a";
  alb.lineWidth = 5;
  alb.strokeRect(22, 22, size - 44, size - 44);

  hCtx.strokeStyle = "#ececec";
  hCtx.lineWidth = 22;
  hCtx.strokeRect(12, 12, size - 24, size - 24);

  // Crisp glowing "?" emblem
  alb.fillStyle = "rgba(0,0,0,0.35)";
  alb.font = "900 132px system-ui, sans-serif";
  alb.textAlign = "center";
  alb.textBaseline = "middle";
  alb.fillText("?", size / 2 + 5, size / 2 + 11);
  alb.fillStyle = "#fffbeb";
  alb.fillText("?", size / 2, size / 2 + 6);

  const map = new THREE.CanvasTexture(albC);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = heightToNormalMap(hC, 2.5);
  return { map, normalMap };
}

function createBoostChevronTexture() {
  const [c, g] = makeCanvas(256, 256);
  g.fillStyle = "#082f49";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#38bdf8";
  g.lineWidth = 24;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (let k = 0; k < 2; k++) {
    const y = 36 + k * 116;
    g.beginPath();
    g.moveTo(34, y + 66);
    g.lineTo(128, y);
    g.lineTo(222, y + 66);
    g.stroke();
  }
  g.strokeStyle = "#e0f2fe";
  g.lineWidth = 9;
  for (let k = 0; k < 2; k++) {
    const y = 36 + k * 116;
    g.beginPath();
    g.moveTo(34, y + 66);
    g.lineTo(128, y);
    g.lineTo(222, y + 66);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = 8;
  return tex;
}

function createRampChevronTexture() {
  const [c, g] = makeCanvas(256, 256);
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = "#fbbf24";
  g.lineWidth = 26;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (let k = 0; k < 2; k++) {
    const y = 40 + k * 108;
    g.beginPath();
    g.moveTo(30, y + 66);
    g.lineTo(128, y);
    g.lineTo(226, y + 66);
    g.stroke();
  }
  g.strokeStyle = "#fffbeb";
  g.lineWidth = 9;
  for (let k = 0; k < 2; k++) {
    const y = 40 + k * 108;
    g.beginPath();
    g.moveTo(30, y + 66);
    g.lineTo(128, y);
    g.lineTo(226, y + 66);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1.5);
  return tex;
}

function createCheckerTexture() {
  const [c, g] = makeCanvas(256, 64);
  const cw = 32;
  const ch = 32;
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 2 ? "#161920" : "#f5f4ef";
      g.fillRect(x * cw, y * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createStartBannerTexture() {
  const [c, g] = makeCanvas(512, 128);
  const gr = g.createLinearGradient(0, 0, 512, 128);
  gr.addColorStop(0, "#0c4a6e");
  gr.addColorStop(0.5, "#0369a1");
  gr.addColorStop(1, "#0c4a6e");
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = "#fbbf24";
  g.lineWidth = 8;
  g.strokeRect(5, 5, 502, 118);
  g.fillStyle = "#fde047";
  g.textAlign = "center";
  g.font = "900 46px system-ui, Arial, sans-serif";
  g.fillText("CRASH BEKICOT", 256, 62);
  g.fillStyle = "#f8fafc";
  g.font = "800 24px system-ui, Arial, sans-serif";
  g.fillText("PANTAI BEKICOT · GRAND PRIX", 256, 100);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createPirateSailTexture() {
  const [c, g] = makeCanvas(256, 128);
  const rng = mulberry32(991);
  g.fillStyle = "#efe3ca";
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = "#b92b27";
  g.fillRect(0, 38, 256, 22);
  for (let i = 0; i < 450; i++) {
    g.fillStyle = "rgba(110,80,45,0.11)";
    g.fillRect(rng() * 256, rng() * 128, 3, 3);
  }
  // Tattered bottom edge
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  g.moveTo(0, 128);
  for (let x = 0; x <= 256; x += 16) g.lineTo(x, 120 - rng() * 28);
  g.lineTo(256, 128);
  g.fill();
  for (const [x, y, r] of [[60, 40, 8], [176, 68, 10], [212, 30, 6]]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTurnSignTexture(turnRight: boolean) {
  const [c, g] = makeCanvas(256, 128);
  g.fillStyle = "#f59e0b";
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "#18181b";
  g.lineWidth = 10;
  g.strokeRect(5, 5, 246, 118);
  g.fillStyle = "#18181b";
  for (let k = 0; k < 3; k++) {
    const x = 44 + k * 66;
    g.beginPath();
    if (turnRight) {
      g.moveTo(x, 22);
      g.lineTo(x + 28, 22);
      g.lineTo(x + 56, 64);
      g.lineTo(x + 28, 106);
      g.lineTo(x, 106);
      g.lineTo(x + 28, 64);
    } else {
      g.moveTo(x + 56, 22);
      g.lineTo(x + 28, 22);
      g.lineTo(x, 64);
      g.lineTo(x + 28, 106);
      g.lineTo(x + 56, 106);
      g.lineTo(x + 28, 64);
    }
    g.closePath();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPalmFrondTexture() {
  const [c, g] = makeCanvas(256, 512);
  g.clearRect(0, 0, 256, 512);
  // Central sunlit yellow-green rachis stem
  const stemGrad = g.createLinearGradient(0, 0, 0, 512);
  stemGrad.addColorStop(0, "#7ea838");
  stemGrad.addColorStop(1, "#4e8d2e");
  g.fillStyle = stemGrad;
  g.fillRect(122, 16, 12, 476);

  // 24 pairs of feathered tropical coconut leaflets sweeping gracefully outward & upward
  for (let i = 0; i < 24; i++) {
    const u = i / 23;
    const y = 34 + u * 448;
    const env = Math.sin(Math.pow(u, 0.82) * Math.PI);
    const len = 24 + env * 96;
    const thick = 7 + env * 5;
    for (const side of [-1, 1]) {
      const grad = g.createLinearGradient(128, y, 128 + side * len, y + 26);
      grad.addColorStop(0, i % 2 === 0 ? "#2d7c34" : "#388e3c");
      grad.addColorStop(0.65, i % 2 === 0 ? "#43a047" : "#55b54c");
      grad.addColorStop(1, "#72c44d");
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(128, y - thick * 0.45);
      g.quadraticCurveTo(128 + side * len * 0.55, y - 4, 128 + side * len, y + 28);
      g.quadraticCurveTo(128 + side * len * 0.52, y + thick + 6, 128, y + thick * 0.55);
      g.closePath();
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createTireTextures() {
  const size = 128;
  const [hC, hCtx] = makeCanvas(size);
  hCtx.fillStyle = "#686868";
  hCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = "#e6e6e6";
  for (let y = 0; y < size; y += 16) {
    hCtx.fillRect(10, y, 42, 9);
    hCtx.fillRect(74, y + 8, 42, 9);
  }
  const normalMap = heightToNormalMap(hC, 3.0);
  normalMap.repeat.set(1, 3);
  return { normalMap };
}

function createSnailShellTextures(tone: string) {
  const size = 256;
  const seed = tone === "coastal" ? 701 : tone === "spectral" ? 702 : tone === "iron" ? 703 : 700;
  const rng = mulberry32(seed);
  const [albC, alb] = makeCanvas(size);
  const [hC, hCtx] = makeCanvas(size);
  const [rC, rCtx] = makeCanvas(size);

  const palettes: Record<string, [string, string, string, string]> = {
    amber: ["#965424", "#46200b", "#e6c38d", "#c27c3d"],
    iron: ["#5b6675", "#272e38", "#b4becb", "#778496"],
    spectral: ["#6d28d9", "#2e1065", "#e9d5ff", "#9333ea"],
    coastal: ["#1d6f82", "#0f3847", "#d4f1f4", "#3898ad"],
  };
  const [baseCol, darkCol, lightCol, midCol] = palettes[tone] || palettes.amber;

  const grad = alb.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, darkCol);
  grad.addColorStop(0.18, baseCol);
  grad.addColorStop(0.34, lightCol);
  grad.addColorStop(0.46, darkCol);
  grad.addColorStop(0.66, midCol);
  grad.addColorStop(0.84, lightCol);
  grad.addColorStop(1.0, darkCol);
  alb.fillStyle = grad;
  alb.fillRect(0, 0, size, size);

  hCtx.fillStyle = "#808080";
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#484848";
  rCtx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 2) {
    const wave = Math.sin(x * 0.35 + rng() * 0.6) * 0.5 + 0.5;
    const ridge = Math.floor(85 + wave * 115);
    hCtx.fillStyle = `rgb(${ridge},${ridge},${ridge})`;
    hCtx.fillRect(x, 0, 2, size);

    if (rng() > 0.55) {
      alb.fillStyle = rng() > 0.45 ? "rgba(25,12,5,0.26)" : "rgba(255,240,210,0.24)";
      const y0 = rng() * size;
      const h0 = 18 + rng() * 68;
      alb.fillRect(x, y0, 3 + rng() * 4, h0);
    }

    const rv = Math.floor(38 + (1 - wave) * 62);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, 0, 2, size);
  }

  const map = new THREE.CanvasTexture(albC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const normalMap = heightToNormalMap(hC, 2.4);
  const roughnessMap = new THREE.CanvasTexture(rC);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, normalMap, roughnessMap };
}

function createSnailSkinTextures(tone: string) {
  const size = 256;
  const seed = tone === "sandy" ? 901 : tone === "olive" ? 902 : tone === "ghost" ? 903 : 900;
  const rng = mulberry32(seed);
  const [albC, alb] = makeCanvas(size);
  const [hC, hCtx] = makeCanvas(size);

  const skinBases: Record<string, [number, number, number]> = {
    natural: [152, 134, 102],
    olive: [116, 148, 102],
    ghost: [186, 174, 240],
    sandy: [182, 162, 124],
  };
  const [br, bg, bb] = skinBases[tone] || skinBases.natural;

  const grad = alb.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, `rgb(${Math.min(255, br + 24)},${Math.min(255, bg + 22)},${Math.min(255, bb + 18)})`);
  grad.addColorStop(0.5, `rgb(${Math.max(0, br - 18)},${Math.max(0, bg - 16)},${Math.max(0, bb - 14)})`);
  grad.addColorStop(1.0, `rgb(${Math.min(255, br + 24)},${Math.min(255, bg + 22)},${Math.min(255, bb + 18)})`);
  alb.fillStyle = grad;
  alb.fillRect(0, 0, size, size);

  hCtx.fillStyle = "#323232";
  hCtx.fillRect(0, 0, size, size);

  for (let row = 0; row < 28; row++) {
    for (let col = 0; col < 18; col++) {
      const cx = (col + (row % 2) * 0.5) * (size / 18) + (rng() - 0.5) * 4;
      const cy = row * (size / 28) + (rng() - 0.5) * 3;
      const rx = 5.0 + rng() * 3.2;
      const ry = 3.6 + rng() * 2.4;

      const v = rng();
      alb.fillStyle = `rgba(${Math.min(255, br + Math.floor((v - 0.4) * 36))},${Math.min(255, bg + Math.floor((v - 0.4) * 32))},${Math.min(255, bb + Math.floor((v - 0.4) * 26))},0.72)`;
      alb.beginPath();
      alb.ellipse(cx, cy, rx, ry, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
      alb.fill();

      const hg = hCtx.createRadialGradient(cx, cy, 0.5, cx, cy, rx);
      hg.addColorStop(0, "rgba(242,242,242,0.95)");
      hg.addColorStop(0.7, "rgba(165,165,165,0.75)");
      hg.addColorStop(1, "rgba(45,45,45,0)");
      hCtx.fillStyle = hg;
      hCtx.beginPath();
      hCtx.ellipse(cx, cy, rx * 1.08, ry * 1.08, 0, 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(albC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const normalMap = heightToNormalMap(hC, 2.8);
  return { map, normalMap };
}

function createTropicalEnvTexture(renderer: THREE.WebGLRenderer): THREE.Texture {
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);

  // Smooth, realistic soft studio-outdoor sky dome IBL (NO harsh cyan/orange stripe artifacts on car paint!)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, "#4b7ec4");
  grad.addColorStop(0.28, "#8bbbe6");
  grad.addColorStop(0.49, "#dbe9f5");
  grad.addColorStop(0.55, "#c9c4b8");
  grad.addColorStop(0.76, "#7b7870");
  grad.addColorStop(1.0, "#3b3e44");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft overhead studio fill & warm directional sunlight lobe for clean automotive highlights
  const sunX = w * 0.66;
  const sunY = h * 0.28;
  const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 72);
  sg.addColorStop(0, "rgba(255,252,244,0.95)");
  sg.addColorStop(0.35, "rgba(255,244,220,0.52)");
  sg.addColorStop(1, "rgba(255,240,210,0)");
  ctx.fillStyle = sg;
  ctx.fillRect(sunX - 74, sunY - 74, 148, 148);

  const fillX = w * 0.22;
  const fillY = h * 0.34;
  const fg = ctx.createRadialGradient(fillX, fillY, 4, fillX, fillY, 80);
  fg.addColorStop(0, "rgba(235,244,255,0.45)");
  fg.addColorStop(1, "rgba(235,244,255,0)");
  ctx.fillStyle = fg;
  ctx.fillRect(fillX - 82, fillY - 82, 164, 164);

  const equirect = new THREE.CanvasTexture(c);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return envRT.texture;
}

@RE.registerComponent
export default class RealisticEnvironment extends RE.Component {
  @RE.props.group("Visual & Pencahayaan Semi-Realistis")
  @RE.props.num(0.5, 1.8, 0.05) exposure = 1.00;
  @RE.props.num(0.2, 2.5, 0.05) envIntensity = 0.72;
  @RE.props.num(0.5, 3.8, 0.05) sunIntensity = 2.35;
  @RE.props.num(0, 0.004, 0.0001) fogDensity = 0.00075;

  private envTex: THREE.Texture | null = null;
  private skyDome: THREE.Mesh | null = null;
  private createdTextures: THREE.Texture[] = [];
  private sunLight: THREE.DirectionalLight | null = null;
  private sunOffset = new THREE.Vector3(95, 78, 52);
  private followTarget: THREE.Object3D | null = null;

  private shellSets: Record<string, ReturnType<typeof createSnailShellTextures>> = {};
  private skinSets: Record<string, ReturnType<typeof createSnailSkinTextures>> = {};
  private tireTex: ReturnType<typeof createTireTextures> | null = null;
  private boostTex: THREE.CanvasTexture | null = null;
  private rampTex: THREE.CanvasTexture | null = null;
  private checkerTex: THREE.CanvasTexture | null = null;
  private crateTex: THREE.CanvasTexture | null = null;
  private palmFrondTex: THREE.CanvasTexture | null = null;
  private signTexR: THREE.CanvasTexture | null = null;
  private signTexL: THREE.CanvasTexture | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private oceanObj: THREE.Object3D | null = null;

  private initializedPBR = false;

  start() {
    this.setupLightingAndPBR();
  }

  public setShadowTarget(obj: THREE.Object3D | null) {
    this.followTarget = obj;
  }

  public getBoostTexture(): THREE.CanvasTexture | null { return this.boostTex; }
  public getRampTexture(): THREE.CanvasTexture | null { return this.rampTex; }
  public getCheckerTexture(): THREE.CanvasTexture | null { return this.checkerTex; }
  public getCrateTexture(): THREE.CanvasTexture | null { return this.crateTex; }
  public getPalmFrondTexture(): THREE.CanvasTexture | null { return this.palmFrondTex; }
  public getTurnSignTexture(right: boolean): THREE.CanvasTexture | null { return right ? this.signTexR : this.signTexL; }

  public applyQuality(quality: QualityId) {
    const renderer = RE.Runtime.renderer;
    if (!renderer) return;
    const dpr = window.devicePixelRatio || 1;
    if (quality === "high") {
      // Cap at 1.5x DPR for silky 60 FPS on integrated GPUs while staying razor-sharp!
      renderer.setPixelRatio(Math.min(1.5, dpr));
      renderer.shadowMap.enabled = true;
    } else if (quality === "medium") {
      renderer.setPixelRatio(Math.min(1.25, dpr));
      renderer.shadowMap.enabled = true;
    } else {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
    }
  }

  public applyCustomAtmosphere(preset: {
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
    showOcean?: boolean;
  }) {
    const scene = RE.Runtime.scene;
    if (!scene) return;
    this.setupLightingAndPBR();

    this.sunOffset.set(preset.sunDir[0], preset.sunDir[1], preset.sunDir[2]);
    this.sunIntensity = preset.sunIntensity;
    this.fogDensity = preset.fogDensity;

    if (this.sunLight) {
      this.sunLight.color.setHex(preset.sunColor);
      this.sunLight.intensity = preset.sunIntensity;
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(preset.hemiSky);
      this.hemiLight.groundColor.setHex(preset.hemiGround);
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.setHex(preset.fogColor);
      scene.fog.density = preset.fogDensity;
    }
    if (scene.background instanceof THREE.Color) {
      scene.background.setHex(preset.skyMid);
    } else {
      scene.background = new THREE.Color(preset.skyMid);
    }
    if (this.skyMat) {
      this.skyMat.uniforms.uZenith.value.setHex(preset.skyZenith);
      this.skyMat.uniforms.uMidSky.value.setHex(preset.skyMid);
      this.skyMat.uniforms.uHorizon.value.setHex(preset.skyHorizon);
      this.skyMat.uniforms.uSunGlow.value.setHex(preset.sunGlow);
      this.skyMat.uniforms.uSunDir.value.copy(this.sunOffset).normalize();
    }
    if (this.oceanObj) {
      this.oceanObj.visible = !!preset.showOcean;
    }
  }

  public applyBiomeAtmosphere(def: TrackDef) {
    const scene = RE.Runtime.scene;
    if (!scene) return;
    this.setupLightingAndPBR();

    this.sunOffset.set(def.sunDir[0], def.sunDir[1], def.sunDir[2]);
    this.sunIntensity = def.sunIntensity;
    this.fogDensity = def.fogDensity;

    if (this.sunLight) {
      this.sunLight.color.setHex(def.sunColor);
      this.sunLight.intensity = def.sunIntensity;
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(def.hemiSky);
      this.hemiLight.groundColor.setHex(def.hemiGround);
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.setHex(def.fogColor);
      scene.fog.density = def.fogDensity;
    }
    scene.background = new THREE.Color(def.skyMid);
    if (this.skyMat) {
      this.skyMat.uniforms.uZenith.value.setHex(def.skyZenith);
      this.skyMat.uniforms.uMidSky.value.setHex(def.skyMid);
      this.skyMat.uniforms.uHorizon.value.setHex(def.skyHorizon);
      this.skyMat.uniforms.uSunGlow.value.setHex(def.sunGlow);
      this.skyMat.uniforms.uSunDir.value.copy(this.sunOffset).normalize();
    }
    if (this.oceanObj) {
      this.oceanObj.visible = def.id === "pantai";
    }
  }

  private ensureCharacterTextures() {
    if (!this.tireTex) {
      this.tireTex = createTireTextures();
      this.createdTextures.push(this.tireTex.normalMap);
    }
    if (!this.shellSets.amber) {
      this.shellSets = {
        amber: createSnailShellTextures("amber"),
        iron: createSnailShellTextures("iron"),
        spectral: createSnailShellTextures("spectral"),
        coastal: createSnailShellTextures("coastal"),
      };
      this.createdTextures.push(
        ...Object.values(this.shellSets).flatMap((s) => [s.map, s.normalMap, s.roughnessMap])
      );
    }
    if (!this.skinSets.natural) {
      this.skinSets = {
        natural: createSnailSkinTextures("natural"),
        olive: createSnailSkinTextures("olive"),
        ghost: createSnailSkinTextures("ghost"),
        sandy: createSnailSkinTextures("sandy"),
      };
      this.createdTextures.push(...Object.values(this.skinSets).flatMap((s) => [s.map, s.normalMap]));
    }
  }

  private setupLightingAndPBR() {
    if (this.initializedPBR) return;
    const scene = RE.Runtime.scene;
    const renderer = RE.Runtime.renderer;
    if (!scene || !renderer) return;
    this.initializedPBR = true;

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = this.exposure;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    this.envTex = createTropicalEnvTexture(renderer);
    scene.environment = this.envTex;
    if ("environmentIntensity" in scene) {
      (scene as unknown as { environmentIntensity: number }).environmentIntensity = this.envIntensity;
    }

    scene.fog = new THREE.FogExp2(0x9bd6f2, this.fogDensity);

    // Semi-realistic GLSL Tropical Sky Dome (deep cerulean zenith, golden horizon scattering, sunlit cumulus wisps)
    // Hide Rogue's default washed-out procedural skybox safely after init so our custom HDR sky shines!
    try {
      const sb = RE.Skybox as unknown as { enabled?: boolean; mesh?: THREE.Object3D };
      if (sb && typeof sb.enabled === "boolean") sb.enabled = false;
      if (sb && sb.mesh) sb.mesh.visible = false;
    } catch {
      // ignore
    }
    const skyGeo = new THREE.SphereGeometry(1180, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSunDir: { value: this.sunOffset.clone().normalize() },
        uZenith: { value: new THREE.Color(0x145cb3) },
        uMidSky: { value: new THREE.Color(0x46aee8) },
        uHorizon: { value: new THREE.Color(0xdfeffa) },
        uSunGlow: { value: new THREE.Color(0xffebc2) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uSunGlow;
        varying vec3 vDir;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.04; a *= 0.5; }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.24, h));
          col = mix(col, uZenith, smoothstep(0.20, 0.82, h));

          // Golden sun scattering & crisp solar disc
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunGlow * pow(sunDot, 7.0) * 0.36;
          col += vec3(1.0, 0.97, 0.88) * pow(sunDot, 180.0) * 1.15;

          // Soft sunlit tropical cloud bands in upper sky
          if (d.y > 0.04) {
            vec2 cuv = d.xz / (d.y + 0.16) * 1.35;
            float c = fbm(cuv + vec2(1.7, -0.9));
            float mask = smoothstep(0.50, 0.76, c) * smoothstep(0.04, 0.22, d.y) * (1.0 - smoothstep(0.55, 0.95, d.y));
            vec3 cloudCol = mix(vec3(0.92, 0.96, 1.0), vec3(1.0, 0.97, 0.91), pow(sunDot, 3.0));
            col = mix(col, cloudCol, mask * 0.52);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMat = skyMat;
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.name = "TropicalSkyDome";
    scene.add(this.skyDome);

    const asphalt = createCoastalAsphaltTextures();
    const sand = createSandDetailTextures();
    const rock = createCoastalRockTextures();
    const bark = createBarkTextures();
    const plank = createWoodPlankTextures();
    const crate = createItemCrateTextures();
    const boost = createBoostChevronTexture();
    const ramp = createRampChevronTexture();
    const checker = createCheckerTexture();
    const banner = createStartBannerTexture();
    const sail = createPirateSailTexture();
    const signR = createTurnSignTexture(true);
    const signL = createTurnSignTexture(false);
    const palmFrond = createPalmFrondTexture();

    this.boostTex = boost;
    this.rampTex = ramp;
    this.checkerTex = checker;
    this.crateTex = crate.map;
    this.palmFrondTex = palmFrond;
    this.signTexR = signR;
    this.signTexL = signL;
    this.ensureCharacterTextures();
    const tire = this.tireTex!;

    this.createdTextures.push(
      asphalt.map, asphalt.normalMap, asphalt.roughnessMap,
      sand.map, sand.normalMap,
      rock.map, rock.normalMap,
      bark.map, bark.normalMap,
      plank.map, plank.normalMap,
      crate.map, crate.normalMap,
      boost, ramp, checker, banner, sail, signR, signL, palmFrond
    );

    scene.traverse((obj) => {
      if (obj instanceof THREE.HemisphereLight) {
        this.hemiLight = obj;
      }
      if (obj.name === "Ocean") {
        this.oceanObj = obj;
      }
      if (obj instanceof THREE.DirectionalLight && obj.name === "SunLight") {
        this.sunLight = obj;
        obj.intensity = this.sunIntensity;
        obj.color.setHex(0xfff1d6);
        obj.castShadow = true;
        // 1024x1024 with tight 50m tracking frustum -> crisp shadow texel density at 4x less GPU cost!
        obj.shadow.mapSize.set(1024, 1024);
        obj.shadow.camera.left = -50;
        obj.shadow.camera.right = 50;
        obj.shadow.camera.top = 50;
        obj.shadow.camera.bottom = -50;
        obj.shadow.camera.near = 10;
        obj.shadow.camera.far = 260;
        obj.shadow.normalBias = 0.045;
        obj.shadow.bias = -0.0005;
        obj.shadow.camera.updateProjectionMatrix();
        if (!obj.target.parent) scene.add(obj.target);
      }

      if (!(obj instanceof THREE.Mesh)) return;
      const mat = obj.material;
      if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial || mat instanceof THREE.MeshPhysicalMaterial)) return;

      const nm = obj.name || "";
      const pnm = obj.parent?.name || "";

      if (nm === "PantaiRoad" && mat instanceof THREE.MeshStandardMaterial) {
        mat.map = asphalt.map;
        mat.normalMap = asphalt.normalMap;
        mat.normalScale.set(0.85, 0.85);
        mat.roughnessMap = asphalt.roughnessMap;
        mat.roughness = 0.86;
        mat.metalness = 0.05;
        mat.color.setHex(0xffffff);
        mat.needsUpdate = true;
        obj.receiveShadow = true;
      } else if (nm === "IslandTerrain" && mat instanceof THREE.MeshStandardMaterial) {
        mat.map = sand.map;
        mat.normalMap = sand.normalMap;
        mat.normalScale.set(0.68, 0.68);
        mat.roughness = 0.88;
        mat.metalness = 0.02;
        mat.color.setHex(0xffffff);
        mat.needsUpdate = true;
        obj.receiveShadow = true;
      } else if ((nm === "RockRidgeR" || nm === "RockRidgeL" || nm.startsWith("CoastalRock") || nm === "CoralPillarRock") && mat instanceof THREE.MeshStandardMaterial) {
        mat.map = rock.map;
        mat.normalMap = rock.normalMap;
        mat.normalScale.set(1.15, 1.15);
        mat.roughness = 0.90;
        mat.metalness = 0.04;
        mat.needsUpdate = true;
        obj.castShadow = true;
        obj.receiveShadow = true;
      } else if ((nm === "TrunkSeg" || pnm.startsWith("PalmTree_")) && nm === "TrunkSeg" && mat instanceof THREE.MeshStandardMaterial) {
        mat.map = bark.map;
        mat.normalMap = bark.normalMap;
        mat.normalScale.set(1.2, 1.2);
        mat.roughness = 0.92;
        mat.color.setHex(0xffffff);
        mat.needsUpdate = true;
        obj.castShadow = true;
      } else if (nm === "PalmFrond") {
        obj.material = new THREE.MeshStandardMaterial({
          map: palmFrond,
          alphaTest: 0.35,
          roughness: 0.56,
          metalness: 0.02,
          side: THREE.DoubleSide,
        });
        obj.castShadow = true;
      } else if ((nm === "ShipWood" || nm === "PierWood" || nm === "HutWood") && mat instanceof THREE.MeshStandardMaterial) {
        mat.map = plank.map;
        mat.normalMap = plank.normalMap;
        mat.normalScale.set(1.0, 1.0);
        mat.roughness = 0.84;
        mat.needsUpdate = true;
        obj.castShadow = true;
        obj.receiveShadow = true;
      } else if (nm === "ShipSail") {
        obj.material = new THREE.MeshStandardMaterial({
          map: sail,
          roughness: 0.85,
          metalness: 0.0,
          side: THREE.DoubleSide,
          alphaTest: 0.42,
          emissive: new THREE.Color(0x4a3e2c),
          emissiveIntensity: 0.28,
        });
        obj.castShadow = true;
      } else if (nm === "CrateCore" && mat instanceof THREE.MeshStandardMaterial) {
        mat.map = crate.map;
        mat.normalMap = crate.normalMap;
        mat.normalScale.set(0.9, 0.9);
        mat.roughness = 0.34;
        mat.metalness = 0.18;
        mat.emissive.setHex(0x1e40af);
        mat.emissiveIntensity = 0.35;
        mat.color.setHex(0xffffff);
        mat.needsUpdate = true;
        obj.castShadow = true;
      } else if (nm === "BoostPadSurface") {
        obj.material = new THREE.MeshStandardMaterial({
          map: boost,
          emissiveMap: boost,
          emissive: new THREE.Color(0x38bdf8),
          emissiveIntensity: 1.15,
          roughness: 0.25,
          metalness: 0.2,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
      } else if (nm === "RampChevron") {
        obj.material = new THREE.MeshBasicMaterial({
          map: ramp,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
        });
      } else if (nm === "StartFinishLine") {
        obj.material = new THREE.MeshStandardMaterial({
          map: checker,
          roughness: 0.78,
          metalness: 0.04,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
        obj.receiveShadow = true;
      } else if (nm === "StartBannerBoard") {
        obj.material = new THREE.MeshStandardMaterial({
          map: banner,
          roughness: 0.45,
          metalness: 0.1,
          emissive: new THREE.Color(0x0c4a6e),
          emissiveIntensity: 0.25,
        });
      } else if (nm === "TurnSignFaceR") {
        obj.material = new THREE.MeshStandardMaterial({ map: signR, roughness: 0.45, metalness: 0.1 });
      } else if (nm === "TurnSignFaceL") {
        obj.material = new THREE.MeshStandardMaterial({ map: signL, roughness: 0.45, metalness: 0.1 });
      } else if (nm === "TireMesh" && mat instanceof THREE.MeshStandardMaterial) {
        mat.normalMap = tire.normalMap;
        mat.normalScale.set(1.0, 1.0);
        mat.roughness = 0.80;
        mat.metalness = 0.06;
        mat.needsUpdate = true;
        obj.castShadow = true;
      } else if ((nm === "ExhaustPipe" || nm === "RimMesh") && mat instanceof THREE.MeshStandardMaterial) {
        mat.metalness = 0.95;
        mat.roughness = 0.10;
        mat.envMapIntensity = 1.55;
        mat.needsUpdate = true;
        obj.castShadow = true;
      }
    });
  }

  // Preserve clean Blender Studio PBR materials & textures on decoupled Character + Vehicle GLBs!
  public applyCharacterAppearance(kartRoot: THREE.Object3D, _charDef: CharacterDef, vehicleDef: VehicleDef) {
    this.ensureCharacterTextures();
    const isGhostVehicle = !!vehicleDef.translucentGhost;

    kartRoot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const nm = obj.name || "";

      if (nm.startsWith("ExhaustFlame")) {
        if (obj.material instanceof THREE.ShaderMaterial && obj.material.uniforms?.uColor) {
          obj.material.uniforms.uColor.value.setHex(vehicleDef.flameHex);
        } else {
          obj.material = new THREE.MeshBasicMaterial({
            color: new THREE.Color(vehicleDef.flameHex),
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
        }
        obj.castShadow = false;
        return;
      }

      const mat = obj.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        if (mat.map) {
          mat.map.anisotropy = 8;
          mat.map.needsUpdate = true;
        }
        if (nm.includes("Tire")) {
          mat.roughness = 0.88;
          mat.metalness = 0.02;
          mat.envMapIntensity = 0.25;
        } else if (nm.includes("Eyeball")) {
          mat.roughness = 0.06;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.85;
        } else if (nm.includes("HoloVisor") || nm.includes("HoloCape")) {
          mat.transparent = true;
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
          mat.envMapIntensity = 0.9;
        } else if (nm.includes("Shell") || nm.includes("Helmet") || nm.includes("KartNose") || nm.includes("KartChassis") || nm.includes("HeadGear")) {
          mat.envMapIntensity = 0.65;
        } else {
          mat.envMapIntensity = 0.55;
        }
        // Apply Phantom GT's translucent sheen to the vehicle bodywork only (keeps driver opaque & crisp!)
        const isVehicleBody = nm.includes("KartChassis") || nm.includes("KartNose") || nm.includes("KartBody");
        if (isGhostVehicle && isVehicleBody) {
          mat.transparent = true;
          mat.opacity = 0.92;
        }
        mat.needsUpdate = true;
      }
      const isMajorPart =
        nm.includes("KartChassis") || nm.includes("KartNose") || nm.includes("Shell") ||
        nm.includes("Helmet") || nm.includes("HeadGear") || nm.includes("TorsoOutfit") ||
        nm.includes("Tire") || nm.includes("CarbonFrame") || nm.includes("Torso_Jacket");
      obj.castShadow = isMajorPart;
      obj.receiveShadow = false;
    });
  }

  update() {
    const renderer = RE.Runtime.renderer;
    const scene = RE.Runtime.scene;
    if (renderer) renderer.toneMappingExposure = this.exposure;
    if (scene && "environmentIntensity" in scene) {
      (scene as unknown as { environmentIntensity: number }).environmentIntensity = this.envIntensity;
    }
    if (scene && scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = this.fogDensity;
    }
    if (this.sunLight) {
      this.sunLight.intensity = this.sunIntensity;
      // Follow player kart so 2048x2048 shadows stay razor-sharp across the entire 800m circuit!
      if (this.followTarget) {
        const tx = this.followTarget.position.x;
        const ty = this.followTarget.position.y;
        const tz = this.followTarget.position.z;
        this.sunLight.target.position.set(tx, ty, tz);
        this.sunLight.position.set(tx + this.sunOffset.x, ty + this.sunOffset.y, tz + this.sunOffset.z);
        this.sunLight.target.updateMatrixWorld();
      }
    }
  }

  onRemoved() {
    for (const tex of this.createdTextures) tex.dispose();
    this.createdTextures = [];
    if (this.skyDome) {
      if (this.skyDome.parent) this.skyDome.parent.remove(this.skyDome);
      this.skyDome.geometry.dispose();
      (this.skyDome.material as THREE.Material).dispose();
      this.skyDome = null;
    }
    if (this.envTex) {
      if (RE.Runtime.scene && RE.Runtime.scene.environment === this.envTex) {
        RE.Runtime.scene.environment = null;
      }
      this.envTex.dispose();
      this.envTex = null;
    }
  }
}
