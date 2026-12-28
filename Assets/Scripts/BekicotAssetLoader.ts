// Async Blender .glb Model & CC0 Photographic PBR Texture Loader (100% offline, cached)
import * as RE from "rogue-engine";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { CharacterDef } from "./BekicotConfig";

export interface PBRPack {
  color?: THREE.Texture;
  normal?: THREE.Texture;
  roughness?: THREE.Texture;
}

export function resolveStaticUrl(relPath: string): string {
  const clean = relPath.replace(/^\/+/, "");
  if (typeof window !== "undefined") {
    const loc = window.location;
    // Production standalone Build/ or custom preview port (e.g. 3120): serve from same origin ./Static/
    if (loc && loc.port && loc.port !== "3110") {
      return `./Static/${clean}`;
    }
    if (typeof RE.isDev === "function" && !RE.isDev()) {
      return `./Static/${clean}`;
    }
  }
  if (typeof RE.getStaticPath === "function") {
    return RE.getStaticPath(clean);
  }
  return `./Static/${clean}`;
}

const MODEL_MANIFEST: Record<string, string> = {
  kart_turbo: "models/kart_turbo.glb",
  kart_besi: "models/kart_besi.glb",
  kart_hantu: "models/kart_hantu.glb",
  kart_gesit: "models/kart_gesit.glb",
  prop_start_gate: "models/prop_start_gate.glb",
  prop_lighthouse: "models/prop_lighthouse.glb",
  prop_shipwreck_arch: "models/prop_shipwreck_arch.glb",
  prop_palm_tree: "models/prop_palm_tree.glb",
  prop_beach_hut: "models/prop_beach_hut.glb",
  prop_mushroom_giant: "models/prop_mushroom_giant.glb",
  prop_pine_snow: "models/prop_pine_snow.glb",
  prop_volcano_arch: "models/prop_volcano_arch.glb",
  prop_bridge_tower: "models/prop_bridge_tower.glb",
  prop_tunnel_portal: "models/prop_tunnel_portal.glb",
  prop_aqua_portal: "models/prop_aqua_portal.glb",
  prop_waterwheel_mill: "models/prop_waterwheel_mill.glb",
  prop_crate: "models/prop_crate.glb",
  prop_missile: "models/prop_missile.glb",
  prop_trophy: "models/prop_trophy.glb",
};

const PBR_MANIFEST: Record<string, ("color" | "normal" | "roughness")[]> = {
  asphalt: ["color", "normal", "roughness"],
  dirt: ["color", "normal", "roughness"],
  ground: ["color", "normal", "roughness"],
  grass: ["color", "normal", "roughness"],
  moss: ["color", "normal", "roughness"],
  snow: ["color", "normal", "roughness"],
  rock: ["color", "normal", "roughness"],
  basalt: ["color", "normal", "roughness"],
  bark: ["color", "normal", "roughness"],
  planks: ["color", "normal", "roughness"],
  thatch: ["color", "normal", "roughness"],
  plaster: ["color", "normal", "roughness"],
  rubber: ["normal", "roughness"],
  metal: ["normal", "roughness"],
};

export class BekicotAssetLibrary {
  private gltfLoader = new GLTFLoader();
  private texLoader = new THREE.TextureLoader();
  private models = new Map<string, THREE.Group>();
  public pbr = new Map<string, PBRPack>();
  public ready = false;
  private loadPromise: Promise<void> | null = null;

  public async loadAll(onProgress?: (pct: number, label: string) => void): Promise<void> {
    if (this.ready) return;
    if (this.loadPromise) return this.loadPromise;

    const modelEntries = Object.entries(MODEL_MANIFEST);
    const pbrTasks: { key: string; map: "color" | "normal" | "roughness" }[] = [];
    for (const [key, maps] of Object.entries(PBR_MANIFEST)) {
      for (const map of maps) pbrTasks.push({ key, map });
    }
    const total = modelEntries.length + pbrTasks.length;
    let done = 0;

    const tick = (label: string) => {
      done++;
      onProgress?.(Math.min(100, Math.round((done / total) * 100)), label);
    };

    this.loadPromise = (async () => {
      // Load all CC0 PBR textures in parallel
      await Promise.all(
        pbrTasks.map(
          ({ key, map }) =>
            new Promise<void>((resolve) => {
              const url = resolveStaticUrl(`textures/pbr/${key}_${map}.jpg`);
              this.texLoader.load(
                url,
                (tex) => {
                  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
                  tex.anisotropy = 8;
                  if (map === "color") tex.colorSpace = THREE.SRGBColorSpace;
                  let pack = this.pbr.get(key);
                  if (!pack) {
                    pack = {};
                    this.pbr.set(key, pack);
                  }
                  pack[map] = tex;
                  tick(`Tekstur PBR: ${key}`);
                  resolve();
                },
                undefined,
                () => {
                  tick(`Tekstur PBR: ${key}`);
                  resolve();
                }
              );
            })
        )
      );

      // Load all 15 Blender .glb models in parallel
      await Promise.all(
        modelEntries.map(
          ([key, rel]) =>
            new Promise<void>((resolve) => {
              const url = resolveStaticUrl(rel);
              this.gltfLoader.load(
                url,
                (gltf) => {
                  const grp = gltf.scene || new THREE.Group();
                  grp.name = key;
                  this.models.set(key, grp);
                  tick(`Model 3D: ${key}`);
                  resolve();
                },
                undefined,
                () => {
                  tick(`Model 3D: ${key}`);
                  resolve();
                }
              );
            })
        )
      );

      this.ready = true;
    })();

    return this.loadPromise;
  }

  public hasModel(key: string): boolean {
    return this.models.has(key);
  }

  public cloneModel(key: string): THREE.Group | null {
    const src = this.models.get(key);
    if (!src) return null;
    const cloned = src.clone(true);
    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return cloned;
  }

  public cloneKartForCharacter(charDef: CharacterDef): THREE.Group | null {
    const key = `kart_${charDef.id}`;
    const cloned = this.cloneModel(key);
    if (!cloned) return null;

    // Clone materials per kart instance so flames/shield/character tweaks stay isolated
    const matMap = new Map<THREE.Material, THREE.Material>();
    const rubberPack = this.pbr.get("rubber");
    const metalPack = this.pbr.get("metal");

    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const orig = obj.material;
      if (orig instanceof THREE.Material) {
        let m = matMap.get(orig);
        if (!m) {
          m = orig.clone();
          if (m instanceof THREE.MeshStandardMaterial) {
            if (obj.name.startsWith("TireMesh") && rubberPack) {
              if (rubberPack.normal) {
                m.normalMap = rubberPack.normal;
                m.normalScale.set(1.1, 1.1);
              }
              if (rubberPack.roughness) m.roughnessMap = rubberPack.roughness;
              m.roughness = 0.85;
            } else if ((obj.name.startsWith("ExhaustPipe") || obj.name.startsWith("RimMesh")) && metalPack) {
              if (metalPack.normal) {
                m.normalMap = metalPack.normal;
                m.normalScale.set(0.35, 0.35);
              }
              m.metalness = 0.94;
              m.roughness = 0.14;
            }
          }
          matMap.set(orig, m);
        }
        obj.material = m;
      }
      if (obj.name.startsWith("ExhaustFlame")) {
        obj.visible = false;
      }
    });

    // Grounded soft contact shadow disc
    const shadowGeo = new THREE.CircleGeometry(1.85, 22);
    shadowGeo.rotateX(-Math.PI / 2);
    const blob = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ color: 0x09111f, transparent: true, opacity: 0.38, depthWrite: false })
    );
    blob.name = "BlobShadow";
    blob.position.set(0, 0.05, 0);
    cloned.add(blob);

    return cloned;
  }

  public dispose() {
    this.pbr.forEach((pack) => {
      pack.color?.dispose();
      pack.normal?.dispose();
      pack.roughness?.dispose();
    });
    this.pbr.clear();
    this.models.clear();
    this.ready = false;
    this.loadPromise = null;
  }
}

export const SharedAssets = new BekicotAssetLibrary();
