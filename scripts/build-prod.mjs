// Production standalone static web bundler for Crash Bekicot (Rogue Engine + Blender 5.3 GLB)
// Outputs self-contained deploy-ready static site into Build/ (works on Vercel, Netlify, Nginx, or npx serve!)

import fs from "fs";
import path from "path";
import webpack from "webpack";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const BUILD_DIR = path.join(ROOT, "Build");

function copyRecursive(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const sp = path.join(src, entry.name);
    const dp = path.join(dst, entry.name);
    if (entry.isDirectory()) copyRecursive(sp, dp);
    else fs.copyFileSync(sp, dp);
  }
}

// 1. Clean Build/
fs.rmSync(BUILD_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(BUILD_DIR, "dist"), { recursive: true });

// 2. Run clean Webpack 5 production build into Build/dist/ (minifies & drops source maps!)
const baseConfig = require(path.join(ROOT, "webpack.config.rogue.js"));
const prodConfig = {
  ...baseConfig,
  mode: "production",
  devtool: false,
  output: {
    ...baseConfig.output,
    path: path.join(BUILD_DIR, "dist"),
  },
  // Keep only non-deprecated Webpack 5 plugins
  plugins: [
    new webpack.DefinePlugin({
      "process.env": { NODE_ENV: '"production"' },
    }),
  ],
};

console.log("Compiling minified Webpack 5 production bundle...");
await new Promise((resolve, reject) => {
  webpack(prodConfig, (err, stats) => {
    if (err) return reject(err);
    if (stats.hasErrors()) {
      console.error(stats.toString({ colors: true, errors: true }));
      return reject(new Error("Webpack production build failed"));
    }
    console.log(stats.toString({ colors: true, chunks: false, modules: false }));
    resolve();
  });
});

// 3. Copy Rogue Engine runtime bundle & all Static assets (Blender .glb models, CC0 PBR textures, MP3 music)
fs.copyFileSync(path.join(ROOT, "dist/engine-bundle.js"), path.join(BUILD_DIR, "dist/engine-bundle.js"));
copyRecursive(path.join(ROOT, "Static"), path.join(BUILD_DIR, "Static"));

// 4. Write standalone scene-config.json (no Express dev server needed!)
const rogueCfg = JSON.parse(fs.readFileSync(path.join(ROOT, "rogue-config.json"), "utf8"));
const sceneJson = JSON.parse(fs.readFileSync(path.join(ROOT, "Assets/Scenes/PulauBekicot.rogueScene"), "utf8"));
fs.writeFileSync(
  path.join(BUILD_DIR, "scene-config.json"),
  JSON.stringify({
    appConfig: {
      title: rogueCfg.title || "Crash Bekicot",
      scenes: rogueCfg.scenes || [],
      useHttps: false,
    },
    sceneJson,
    assetPaths: {},
    namedPrefabUUIDs: {},
    namedModelUUIDs: {},
  })
);

// 5. Write standalone PWA Web App Manifest (requests Landscape Fullscreen on mobile!)
const manifestJson = {
  name: "Crash Bekicot – 3D Kart Racing",
  short_name: "Crash Bekicot",
  description: "Balap kart 3D semi-realistis dengan 4 karakter bekicot, 6 kendaraan, dan 5 lintasan bioma.",
  start_url: "./",
  display: "fullscreen",
  orientation: "landscape",
  background_color: "#081224",
  theme_color: "#081224",
};
fs.writeFileSync(path.join(BUILD_DIR, "manifest.webmanifest"), JSON.stringify(manifestJson, null, 2));

// 6. Write clean standalone production index.html (NO RE.Input.touch.init() which calls touchstart.preventDefault() and kills mobile taps!)
const prodHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
  <meta name="theme-color" content="#081224">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="apple-mobile-web-app-title" content="Crash Bekicot">
  <link rel="manifest" href="./manifest.webmanifest">
  <title>Crash Bekicot – 3D Kart Racing (Rogue Engine Edition)</title>
  <meta name="description" content="Balap kart 3D semi-realistis buatan Indonesia dengan 5 lintasan bioma (termasuk Ngarai Tirta dengan jembatan, terowongan, dan sungai), 4 karakter bekicot 3D Blender, 6 kart PBR, drift 3-tier, Air Trick 360°, item tempur, dan Kejuaraan Pulau Bekicot.">
  <style>
    html, body, #rogue-app {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      height: 100dvh;
      position: fixed;
      inset: 0;
      -webkit-user-select: none;
      user-select: none;
      -webkit-touch-callout: none;
      -webkit-tap-highlight-color: transparent;
      overscroll-behavior: none;
      touch-action: manipulation;
      background: #081224;
      overflow: hidden;
    }
    #rogue-canvas {
      touch-action: none;
    }
  </style>
</head>
<body>
  <noscript>Crash Bekicot memerlukan JavaScript dan WebGL untuk dimainkan.</noscript>
  <div id="rogue-app"></div>
  <script src="./dist/engine-bundle.js"></script>
  <script src="./dist/rogue-engine-user-scripts.js"></script>
  <script>
    if (typeof global === "undefined") { var global = window; }
    window["ROGUE_ISDEV"] = false;
    (async function boot() {
      const RE = window["rogue-engine"];
      const THREE = window["three"];
      RE.Input.mouse.init();
      RE.Input.keyboard.init();
      // Do NOT call RE.Input.touch.init(): Rogue Engine calls e.preventDefault() on #rogue-app touchstart,
      // which blocks all DOM button taps, sliders, and modal scrolling on mobile! Crash Bekicot handles multi-touch natively.

      const res = await fetch("./scene-config.json");
      const { appConfig, sceneJson, assetPaths, namedPrefabUUIDs, namedModelUUIDs } = await res.json();

      RE.Prefab.namedPrefabUUIDs = namedPrefabUUIDs || {};
      RE.Model.namedModelUUIDs = namedModelUUIDs || {};
      RE.AssetManager.setAssetPaths(assetPaths || {});
      RE.AssetManager.loadAssetConfigs(sceneJson.assetConfigs || {});

      const scene = new THREE.ObjectLoader().parse(sceneJson.scene);
      RE.App.fromJSON(appConfig);
      RE.App.activeCamera = sceneJson.initialCameraId;
      RE.App.sceneController = RE.Runtime;
      RE.App.currentScene = scene;
      RE.App.loadAudioListeners(RE.App.currentScene);
      RE.Runtime.scene = scene;

      RE.initComponents(RE.App.currentScene, sceneJson.components);
      await RE.AssetManager.preloadAssets();
      RE.Skybox.init(sceneJson.skybox);
      RE.Runtime.play(RE.App.currentScene);
    })();
  </script>
</body>
</html>`;

fs.writeFileSync(path.join(BUILD_DIR, "index.html"), prodHtml);

// Summary
let totalBytes = 0;
const walkSize = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walkSize(p);
    else totalBytes += fs.statSync(p).size;
  }
};
walkSize(BUILD_DIR);
console.log(`Production Build ready at ${BUILD_DIR} (${(totalBytes / (1024 * 1024)).toFixed(2)} MB total)`);
