// Production & Preview static server for Crash Bekicot (serves standalone Build/ if present, else dev root)
import express from "express";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const BUILD_DIR = path.join(ROOT, "Build");
const PORT = Number(process.env.PORT || 3120);
const app = express();

if (fs.existsSync(path.join(BUILD_DIR, "index.html"))) {
  app.use(express.static(BUILD_DIR, { maxAge: 0 }));
  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Crash Bekicot PRODUCTION server running at http://127.0.0.1:${PORT}/ (serving Build/)`);
  });
} else {
  app.use("/dist", express.static(path.join(ROOT, "dist")));
  app.use("/Static", express.static(path.join(ROOT, "Static")));
  app.get("/getRefreshCount", (_req, res) => res.json(1));
  app.get("/getScenePlayerConfig", (_req, res) => {
    const rogueCfg = JSON.parse(fs.readFileSync(path.join(ROOT, "rogue-config.json"), "utf8"));
    const sceneJson = JSON.parse(fs.readFileSync(path.join(ROOT, "Assets/Scenes/PulauBekicot.rogueScene"), "utf8"));
    res.json({
      appConfig: { title: rogueCfg.title || "Crash Bekicot", scenes: rogueCfg.scenes || [], useHttps: false },
      sceneJson, assetPaths: {}, namedPrefabUUIDs: {}, namedModelUUIDs: {},
    });
  });
  app.get("/", (_req, res) => res.sendFile(path.join(ROOT, "index.html")));
  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Crash Bekicot DEV preview server running at http://127.0.0.1:${PORT}/`);
  });
}
