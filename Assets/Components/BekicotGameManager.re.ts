// Production-Ready Master Game Orchestrator for Crash Bekicot
// Supports 4 Blender .glb karts, 5 dynamic semi-realistic tracks, 7 semi-realistic items, biome hazards & 5-Trek Cup mode!

import * as RE from "rogue-engine";
import * as THREE from "three";
import { SharedAssets } from "../Scripts/BekicotAssetLoader";
import {
  BEKICOT_CHARACTERS,
  BekicotSave,
  CharacterId,
  CUP_POINTS,
  DIFFICULTIES,
  DifficultyId,
  GameModeId,
  ITEM_META,
  QualityId,
  SaveData,
  TRACK_LIST,
  TrackId,
} from "../Scripts/BekicotConfig";
import { BekicotChaseCamera } from "../Scripts/BekicotCamera";
import {
  animateIdleDriver,
  createKartState,
  KartPhysicsCallbacks,
  KartState,
  placeKartOnGrid,
  resolveKartCollisions,
  stepKartPhysics,
} from "../Scripts/BekicotKartPhysics";
import { BekicotMusicPlayer } from "../Scripts/BekicotMusic";
import { BekicotParticlePool } from "../Scripts/BekicotParticles";
import { BekicotUI, CupStandingRow } from "../Scripts/BekicotUI";
import { buildTrackWorld, BuiltTrackWorld } from "../Scripts/BekicotWorldBuilder";
import { getTrackSpline, TrackSplineData } from "../Scripts/TrackSpline";
import { BekicotAudioEngine } from "./BekicotAudio";
import BekicotItemSystem, { ItemCallbacks } from "./BekicotItemSystem.re";
import BekicotKartController from "./BekicotKartController.re";
import BekicotRivalAI, { computeAIInput } from "./BekicotRivalAI.re";
import BekicotTrackFX from "./BekicotTrackFX.re";
import RealisticEnvironment from "./RealisticEnvironment.re";

type GamePhase = "loading" | "menu" | "countdown" | "racing" | "paused" | "result";

const FIXED_STEP = 1 / 60;

@RE.registerComponent
export default class BekicotGameManager extends RE.Component {
  @RE.props.group("Aturan Balapan")
  @RE.props.num(1, 8, 1) totalLaps = 4;
  @RE.props.checkbox() enableMusic = true;
  @RE.props.checkbox() enableAudio = true;

  @RE.props.group("Rasa Game (Anti-Pusing)")
  @RE.props.num(0, 1.5, 0.1) smokeIntensity = 1.0;
  @RE.props.num(0, 1.5, 0.1) effectsIntensity = 1.0;

  private phase: GamePhase = "loading";
  private track!: TrackSplineData;
  private save!: SaveData;
  private activeWorld: BuiltTrackWorld | null = null;
  private trophyMesh: THREE.Group | null = null;
  private dynamicKartsGroup: THREE.Group | null = null;

  private playerCtrl: BekicotKartController | null = null;
  private rivalCtrls: BekicotRivalAI[] = [];
  private envComp: RealisticEnvironment | null = null;
  private fxComp: BekicotTrackFX | null = null;
  private itemSys: BekicotItemSystem | null = null;

  private racers: KartState[] = [];
  private player: KartState | null = null;

  private audio = new BekicotAudioEngine();
  private music = new BekicotMusicPlayer();
  private chaseCam = new BekicotChaseCamera();
  private particles: BekicotParticlePool | null = null;
  private ui: BekicotUI | null = null;

  private accum = 0;
  private raceTime = 0;
  private worldElapsed = 0;
  private waterKartBuf = [
    { x: 0, z: 0, speedNorm: 0, inWater: false },
    { x: 0, z: 0, speedNorm: 0, inWater: false },
    { x: 0, z: 0, speedNorm: 0, inWater: false },
    { x: 0, z: 0, speedNorm: 0, inWater: false },
  ];
  private queuedHotkeys = new Set<string>();
  private onWindowKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private countdownT = 0;
  private lastCdStep = -1;
  private gasHeldEarly = false;
  private gasPressedWindow = false;
  private goLightTimer = 0;
  private finalLapMusicTriggered = false;
  private newRecordEarned = false;
  private restartConfirmOpen = false;
  private phaseBeforeConfirm: GamePhase = "racing";

  // Cup Championship state
  private cupActive = false;
  private cupRound = 0;
  private cupPoints = new Map<CharacterId, number>();

  start() {
    this.save = BekicotSave.load();
    this.track = getTrackSpline(this.save.trackId);

    const scene = RE.Runtime.scene;
    if (!scene) return;

    this.envComp = RE.getComponent(RealisticEnvironment, this.object3d) || RE.getComponent(RealisticEnvironment) || null;
    this.fxComp = RE.getComponent(BekicotTrackFX, this.object3d) || RE.getComponent(BekicotTrackFX) || null;
    this.itemSys = RE.getComponent(BekicotItemSystem, this.object3d) || RE.getComponent(BekicotItemSystem) || null;
    this.playerCtrl = RE.getComponent(BekicotKartController) || null;
    this.rivalCtrls = (RE.getComponents(BekicotRivalAI) || []).sort((a, b) => a.gridSlot - b.gridSlot);

    this.particles = new BekicotParticlePool(scene);
    this.dynamicKartsGroup = new THREE.Group();
    this.dynamicKartsGroup.name = "BlenderKartsRuntime";
    scene.add(this.dynamicKartsGroup);

    this.audio.setVolume(this.save.sfxVol);
    this.audio.setMuted(this.save.muted);
    this.music.setVolume(this.save.musicVol);
    this.music.setMuted(this.save.muted);
    this.envComp?.applyQuality(this.save.quality);

    const container = RE.Runtime.uiContainer || RE.Runtime.rogueDOMContainer;
    if (container) {
      this.ui = new BekicotUI(container, this.track, this.save, {
        onSelectMode: (mode) => this.selectMode(mode),
        onSelectTrack: (tid) => this.selectTrack(tid),
        onSelectCharacter: (charId) => this.selectCharacter(charId),
        onSelectDifficulty: (diff) => this.selectDifficulty(diff),
        onSelectQuality: (q) => this.selectQuality(q),
        onStartRace: () => this.startSelectedMode(),
        onNextCupRound: () => this.advanceCupRound(),
        onResume: () => this.setPaused(false),
        onRestart: () => this.executeRestart(),
        onConfirmRestart: () => this.confirmRestart(),
        onCancelRestart: () => this.cancelRestartConfirm(),
        onBackToMenu: () => this.enterMenu(),
        onToggleMute: () => this.toggleMute(),
        onMusicVol: (v) => {
          this.save.musicVol = v;
          this.music.setVolume(v);
          BekicotSave.save(this.save);
        },
        onSfxVol: (v) => {
          this.save.sfxVol = v;
          this.audio.setVolume(v);
          BekicotSave.save(this.save);
        },
        onPauseClick: () => {
          if (this.phase === "racing" || this.phase === "countdown") this.setPaused(true);
        },
      });
    }

    if (typeof window !== "undefined") {
      this.onWindowKeyDown = (e: KeyboardEvent) => {
        if (e.repeat) return;
        this.unlockAudio();
        if (e.code === "Escape" || e.code === "KeyR" || e.code === "KeyM" || e.code === "Enter") {
          this.queuedHotkeys.add(e.code);
        }
      };
      window.addEventListener("keydown", this.onWindowKeyDown);
    }
    this.bootstrapAssets();
  }

  private async bootstrapAssets() {
    this.phase = "loading";
    await SharedAssets.loadAll((pct, label) => {
      this.ui?.setLoadingProgress(pct, label);
    });

    // Hide static Editor fallback track meshes & fallback karts cleanly once Blender .glb world loads!
    this.hideStaticEditorFallback();

    // Build initial selected track world + 4 Blender .glb karts
    this.rebuildActiveTrackWorld(this.save.trackId);
    this.buildRacersForCharacter(this.save.charId);

    // Pre-compile all WebGL shaders while loading overlay is still visible -> ZERO mid-race shader-compile freezes!
    const renderer = RE.Runtime.renderer;
    const scene = RE.Runtime.scene;
    const cam = RE.Runtime.camera;
    if (renderer && scene && cam) {
      try {
        renderer.compile(scene, cam);
      } catch {
        // ignore
      }
    }

    this.ui?.hideLoading();
    this.enterMenu();
  }

  private hideStaticEditorFallback() {
    // Keep Ocean (used on Pantai Bekicot!), remove unused static editor fallback meshes to free scene graph & VRAM!
    for (const child of [...this.object3d.children]) {
      if (child.name !== "Ocean") {
        child.visible = false;
        this.object3d.remove(child);
      }
    }
    if (this.playerCtrl) this.playerCtrl.object3d.visible = false;
    for (const rv of this.rivalCtrls) rv.object3d.visible = false;
  }

  private rebuildActiveTrackWorld(trackId: TrackId) {
    const scene = RE.Runtime.scene;
    if (!scene) return;
    this.clearTrophy();
    if (this.activeWorld) {
      this.activeWorld.dispose();
      this.activeWorld = null;
    }
    this.track = getTrackSpline(trackId);
    this.activeWorld = buildTrackWorld(scene, this.track, SharedAssets, this.envComp);
    this.itemSys?.collectCrates(this.activeWorld.root, this.track);
    this.ui?.setMinimapTrack(this.track);
    this.audio.setBiome(trackId);
  }

  private buildRacersForCharacter(playerCharId: CharacterId) {
    const scene = RE.Runtime.scene;
    if (!scene || !this.dynamicKartsGroup) return;

    // Clear previous runtime karts cleanly
    while (this.dynamicKartsGroup.children.length > 0) {
      this.dynamicKartsGroup.remove(this.dynamicKartsGroup.children[0]);
    }

    const playerDef = BEKICOT_CHARACTERS.find((c) => c.id === playerCharId) || BEKICOT_CHARACTERS[0];
    const rivalDefs = BEKICOT_CHARACTERS.filter((c) => c.id !== playerDef.id);
    const ordered = [playerDef, ...rivalDefs];

    this.racers = [];
    ordered.forEach((def, idx) => {
      const isPlayer = idx === 0;
      const glbKart = SharedAssets.cloneKartForCharacter(def);
      let kartRoot: THREE.Object3D;
      if (glbKart) {
        kartRoot = glbKart;
        this.dynamicKartsGroup!.add(kartRoot);
        this.envComp?.applyCharacterAppearance(kartRoot, def);
      } else {
        // Fallback to editor scene kart if GLB unavailable
        kartRoot = isPlayer && this.playerCtrl ? this.playerCtrl.object3d : this.rivalCtrls[idx - 1]?.object3d || new THREE.Group();
        kartRoot.visible = true;
        this.envComp?.applyCharacterAppearance(kartRoot, def);
      }

      const k = createKartState(isPlayer ? "player" : `rival_${idx}`, isPlayer, def, kartRoot);
      if (isPlayer) {
        this.player = k;
        if (this.playerCtrl) this.playerCtrl.kartState = k;
        this.envComp?.setShadowTarget(kartRoot);
      } else if (this.rivalCtrls[idx - 1]) {
        this.rivalCtrls[idx - 1].characterId = def.id;
        this.rivalCtrls[idx - 1].kartState = k;
      }
      this.racers.push(k);
    });

    this.placeAllOnGrid();
  }

  private placeAllOnGrid() {
    this.racers.forEach((k, idx) => {
      const slotIdx = this.phase === "menu" ? idx : idx === 0 ? 3 : idx - 1;
      placeKartOnGrid(k, this.track, slotIdx);
      k.seed = 0.2 + idx * 0.21;
      k.aiLane = (idx - 1.5) * 2.1;
      k.startDelay = k.isPlayer ? 0 : 0.08 + Math.random() * 0.16;
    });
  }

  private selectMode(mode: GameModeId) {
    this.unlockAudio();
    if (this.enableAudio) this.audio.playUiClick();
    this.save.mode = mode;
    if (mode === "cup" && this.save.trackId !== "pantai") {
      this.save.trackId = "pantai";
      this.rebuildActiveTrackWorld("pantai");
      this.placeAllOnGrid();
    }
    BekicotSave.save(this.save);
    this.ui?.syncMenuSelection(this.save);
  }

  private selectTrack(trackId: TrackId) {
    this.unlockAudio();
    if (this.enableAudio) this.audio.playUiClick();
    if (this.save.trackId === trackId) return;
    this.save.trackId = trackId;
    BekicotSave.save(this.save);
    this.rebuildActiveTrackWorld(trackId);
    this.placeAllOnGrid();
    this.ui?.syncMenuSelection(this.save);
  }

  private selectCharacter(charId: CharacterId) {
    this.unlockAudio();
    if (this.enableAudio) this.audio.playUiClick();
    this.save.charId = charId;
    BekicotSave.save(this.save);
    this.buildRacersForCharacter(charId);
    this.ui?.syncMenuSelection(this.save);
  }

  private selectDifficulty(diff: DifficultyId) {
    this.unlockAudio();
    if (this.enableAudio) this.audio.playUiClick();
    this.save.diff = diff;
    BekicotSave.save(this.save);
    this.ui?.syncMenuSelection(this.save);
  }

  private selectQuality(q: QualityId) {
    this.unlockAudio();
    if (this.enableAudio) this.audio.playUiClick();
    this.save.quality = q;
    this.envComp?.applyQuality(q);
    BekicotSave.save(this.save);
    this.ui?.syncMenuSelection(this.save);
  }

  private toggleMute() {
    this.unlockAudio();
    this.save.muted = !this.save.muted;
    this.audio.setMuted(this.save.muted);
    this.music.setMuted(this.save.muted);
    BekicotSave.save(this.save);
    this.ui?.syncMenuSelection(this.save);
    this.ui?.showToast(this.save.muted ? "🔇 Audio Dimatikan" : "🔊 Audio Aktif", 1.1, "#334155");
  }

  private unlockAudio() {
    if (this.enableAudio) {
      this.audio.init();
      this.audio.setBiome(this.track.def.id);
    }
    if (this.enableMusic) this.music.unlock();
  }

  private startSelectedMode() {
    if (this.save.mode === "cup") {
      this.startCupChampionship();
    } else {
      this.cupActive = false;
      this.startCountdown();
    }
  }

  private startCupChampionship() {
    this.cupActive = true;
    this.cupRound = 0;
    this.cupPoints.clear();
    for (const c of BEKICOT_CHARACTERS) this.cupPoints.set(c.id, 0);
    const firstTrack = TRACK_LIST[0].id;
    if (this.track.def.id !== firstTrack) {
      this.rebuildActiveTrackWorld(firstTrack);
    }
    this.startCountdown();
  }

  private advanceCupRound() {
    if (!this.cupActive) return;
    this.cupRound++;
    if (this.cupRound >= TRACK_LIST.length) {
      this.enterMenu();
      return;
    }
    const nextTrack = TRACK_LIST[this.cupRound].id;
    this.rebuildActiveTrackWorld(nextTrack);
    this.startCountdown();
  }

  private clearTrophy() {
    if (this.trophyMesh) {
      if (this.trophyMesh.parent) this.trophyMesh.parent.remove(this.trophyMesh);
      this.trophyMesh = null;
    }
  }

  private spawnVictoryTrophy(kart: KartState) {
    this.clearTrophy();
    const scene = RE.Runtime.scene;
    if (!scene) return;
    const trophy = SharedAssets.cloneModel("prop_trophy");
    if (!trophy) return;
    const fx = -Math.sin(kart.heading);
    const fz = -Math.cos(kart.heading);
    const rx = Math.cos(kart.heading);
    const rz = -Math.sin(kart.heading);
    trophy.position.set(kart.pos.x + fx * 2.4 + rx * 1.4, kart.gy, kart.pos.z + fz * 2.4 + rz * 1.4);
    trophy.scale.setScalar(1.25);
    scene.add(trophy);
    this.trophyMesh = trophy;
  }

  private enterMenu() {
    this.phase = "menu";
    this.cupActive = false;
    this.accum = 0;
    this.raceTime = 0;
    this.clearTrophy();
    this.particles?.clear();
    this.itemSys?.resetAll();
    this.activeWorld?.setStartLights(-1);
    this.audio.setEngineActive(false);

    if (this.track.def.id !== this.save.trackId) {
      this.rebuildActiveTrackWorld(this.save.trackId);
    }
    this.placeAllOnGrid();
    const cam = RE.Runtime.camera;
    if (cam) this.chaseCam.reset(cam);

    this.restartConfirmOpen = false;
    this.ui?.setRestartConfirm(false);
    this.ui?.setCountdown(null);
    this.ui?.syncMenuSelection(this.save);
    this.ui?.setScreen("menu");

    this.music.setDucked(false);
    if (this.enableMusic) this.music.play("menu", this.track.def.id);
  }

  private startCountdown() {
    this.unlockAudio();
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.restartConfirmOpen = false;
    this.ui?.setRestartConfirm(false);
    this.phase = "countdown";
    this.accum = 0;
    this.raceTime = 0;
    this.countdownT = 3.2;
    this.lastCdStep = -1;
    this.gasHeldEarly = false;
    this.gasPressedWindow = false;
    this.goLightTimer = 0;
    this.finalLapMusicTriggered = false;
    this.newRecordEarned = false;

    this.clearTrophy();
    this.particles?.clear();
    this.itemSys?.resetAll();
    this.placeAllOnGrid();

    const cam = RE.Runtime.camera;
    if (cam) {
      this.syncCameraSettings();
      this.chaseCam.reset(cam);
      this.chaseCam.startSwoop(1.4);
    }

    this.ui?.setScreen("racing");
    this.ui?.setCountdown("3", "#f87171");
    this.music.setDucked(false);
    if (this.enableMusic) this.music.play("race", this.track.def.id);
  }

  private executeRestart() {
    this.restartConfirmOpen = false;
    this.ui?.setRestartConfirm(false);
    if (this.cupActive && this.phase === "result" && this.cupRound >= TRACK_LIST.length - 1) {
      this.startCupChampionship();
    } else {
      this.startCountdown();
    }
  }

  private requestRestartConfirm() {
    if (this.restartConfirmOpen) return;
    this.phaseBeforeConfirm = this.phase;
    this.restartConfirmOpen = true;
    this.audio.setEngineActive(false);
    this.music.setDucked(true);
    const isCupRestart = this.cupActive && this.phase === "result" && this.cupRound >= TRACK_LIST.length - 1;
    const msg = isCupRestart
      ? "Yakin ingin mengulang seri Kejuaraan dari awal?"
      : "Yakin ingin mengulang balapan dari awal? Progres lap saat ini akan direset.";
    this.ui?.setRestartConfirm(true, msg);
  }

  private confirmRestart() {
    if (!this.restartConfirmOpen) return;
    this.executeRestart();
  }

  private cancelRestartConfirm() {
    if (!this.restartConfirmOpen) return;
    this.restartConfirmOpen = false;
    this.ui?.setRestartConfirm(false);
    if (this.phaseBeforeConfirm === "racing" || this.phaseBeforeConfirm === "countdown") {
      this.music.setDucked(false);
    }
  }

  private setPaused(paused: boolean) {
    if (paused && (this.phase === "racing" || this.phase === "countdown")) {
      this.phase = "paused";
      this.audio.setEngineActive(false);
      this.music.setDucked(true);
      this.ui?.setScreen("paused");
    } else if (!paused && this.phase === "paused") {
      this.phase = this.countdownT > 0 ? "countdown" : "racing";
      this.music.setDucked(false);
      this.ui?.setScreen("racing");
    }
  }

  private syncCameraSettings() {
    if (this.playerCtrl) {
      this.chaseCam.distance = this.playerCtrl.cameraDistance;
      this.chaseCam.height = this.playerCtrl.cameraHeight;
      this.chaseCam.lookAhead = this.playerCtrl.cameraLookAhead;
    }
    this.chaseCam.effectsIntensity = this.effectsIntensity;
  }

  update() {
    if (this.phase === "loading") return;
    const dt = Math.min(RE.Runtime.deltaTime || 0.016, 0.05);
    this.worldElapsed += dt;
    for (let i = 0; i < 4; i++) {
      const r = this.racers[i];
      const slot = this.waterKartBuf[i];
      if (r) {
        slot.x = r.pos.x;
        slot.z = r.pos.z;
        slot.speedNorm = Math.min(1.4, Math.abs(r.speed) / 36);
        slot.inWater = r.inWater;
      } else {
        slot.inWater = false;
      }
    }
    this.activeWorld?.update(dt, this.worldElapsed, this.waterKartBuf);
    if (this.trophyMesh) this.trophyMesh.rotation.y += dt * 1.4;

    const kb = RE.Input.keyboard;
    const hit = (code: string) => {
      const q = this.queuedHotkeys.has(code);
      if (q) this.queuedHotkeys.delete(code);
      return kb.getKeyDown(code) || q;
    };
    if (hit("KeyM")) this.toggleMute();

    if (this.phase === "menu") {
      if (hit("Enter")) this.startSelectedMode();
      for (const k of this.racers) animateIdleDriver(k, this.worldElapsed, 0);
      const cam = RE.Runtime.camera;
      if (cam && this.player) {
        this.chaseCam.updateShowcase(cam, this.player, dt);
      }
      this.queuedHotkeys.clear();
      return;
    }

    if (this.restartConfirmOpen) {
      if (hit("Enter")) {
        this.confirmRestart();
        return;
      }
      if (hit("Escape") || hit("KeyR")) {
        this.cancelRestartConfirm();
        return;
      }
      this.queuedHotkeys.clear();
      return;
    }

    if (hit("Escape")) {
      if (this.phase === "racing" || this.phase === "countdown") this.setPaused(true);
      else if (this.phase === "paused") this.setPaused(false);
    }
    if (this.phase === "result" && this.cupActive && this.cupRound < TRACK_LIST.length - 1 && hit("Enter")) {
      this.advanceCupRound();
      return;
    }
    if (hit("KeyR") && (this.phase === "racing" || this.phase === "countdown" || this.phase === "paused" || this.phase === "result")) {
      this.requestRestartConfirm();
      return;
    }

    if (this.phase === "paused") return;
    if (this.phase === "countdown") {
      this.updateCountdown(dt);
      return;
    }
    if (this.phase === "racing" || this.phase === "result") {
      this.updateSimulation(dt);
    }
  }

  private updateCountdown(dt: number) {
    const prevT = this.countdownT;
    this.countdownT -= dt;

    const pRead = this.playerCtrl?.readPlayerInput(this.ui?.touch);
    const gas = !!pRead?.input.gas;

    if (this.countdownT > 1.35 && gas) this.gasHeldEarly = true;
    if (this.countdownT <= 1.08 && this.countdownT > 0 && gas && !this.gasHeldEarly) {
      this.gasPressedWindow = true;
    }

    const step = Math.ceil(this.countdownT);
    if (step !== this.lastCdStep && step >= 1 && step <= 3) {
      this.lastCdStep = step;
      this.activeWorld?.setStartLights(step);
      this.ui?.setCountdown(String(step), step === 1 ? "#fde047" : "#f87171");
      if (this.enableAudio) this.audio.playCountdown(false);
    }

    for (const k of this.racers) animateIdleDriver(k, this.worldElapsed, k.isPlayer && gas ? 1 : 0);

    if (this.enableAudio) {
      this.audio.update(gas ? 0.48 : 0.04, gas ? 1 : 0, false, true, false);
    }

    if (prevT > 0 && this.countdownT <= 0) {
      this.phase = "racing";
      this.goLightTimer = 2.6;
      this.activeWorld?.setStartLights(0);
      this.ui?.setCountdown("GAS!", "#4ade80");
      if (this.enableAudio) this.audio.playCountdown(true);

      if (this.player) {
        if (this.gasPressedWindow && gas) {
          this.player.boostTime = 1.25;
          this.player.boostPower = 16;
          this.player.speed = 20;
          if (this.enableAudio) this.audio.playBoost();
          const fx = -Math.sin(this.player.heading);
          const fz = -Math.cos(this.player.heading);
          this.particles?.spawnBoostIgnition(this.player.pos.x - fx * 1.2, this.player.worldY + 0.2, this.player.pos.z - fz * 1.2, 0x38bdf8, fx, fz);
          this.ui?.showToast("🚀 START BOOST!", 1.5, "#0284c7");
        } else if (this.gasHeldEarly && gas) {
          this.player.spinTime = 0.55;
          this.player.spinDur = 0.55;
          this.player.spinKind = "flood";
          if (this.enableAudio) this.audio.playEngineFlood();
          const fx = -Math.sin(this.player.heading);
          const fz = -Math.cos(this.player.heading);
          for (let m = 0; m < 6; m++) {
            this.particles?.spawnExhaustSmoke(
              this.player.pos.x - fx * 1.35 + (Math.random() - 0.5) * 0.65,
              this.player.worldY + 0.45,
              this.player.pos.z - fz * 1.35 + (Math.random() - 0.5) * 0.65,
              -fx * (1.8 + Math.random() * 2.2),
              -fz * (1.8 + Math.random() * 2.2),
              true
            );
          }
          this.ui?.showToast("💨 MESIN BANJIR! GAS SAAT ANGKA 1", 1.7, "#b91c1c");
        }
      }
      window.setTimeout(() => {
        if (this.phase === "racing") this.ui?.setCountdown(null);
      }, 720);
    }

    const cam = RE.Runtime.camera;
    if (cam && this.player && this.playerCtrl) {
      this.syncCameraSettings();
      this.chaseCam.updateChase(cam, this.player, this.track, this.playerCtrl.maxSpeed, dt);
    }
    if (this.player) {
      this.ui?.updateHUD(this.player, this.racers, this.totalLaps, 0, 2.4, dt);
    }
  }

  private updateSimulation(dt: number) {
    if (this.goLightTimer > 0) {
      this.goLightTimer = Math.max(0, this.goLightTimer - dt);
      if (this.goLightTimer <= 0) this.activeWorld?.setStartLights(-1);
    }

    const tuning = this.playerCtrl
      ? this.playerCtrl.getPhysicsTuning(this.smokeIntensity, this.effectsIntensity)
      : {
          topSpeed: 36, accel: 30, brake: 42, grip: 8.5, turn: 2.5,
          driftMinSpeed: 14, driftTurnMul: 1.75, gripDrift: 2.2,
          chargeT1: 0.7, chargeT2: 1.5, chargeT3: 2.4,
          boostT1: 0.7, boostT2: 1.2, boostT3: 1.9, boostPower: 14,
          itemSpinTime: 1.25, smoke: this.smokeIntensity, effects: this.effectsIntensity,
        };
    const diffCfg = DIFFICULTIES[this.save.diff];

    const physicsCallbacks: KartPhysicsCallbacks = {
      onBoost: (k, src, tier) => {
        if (!k.isPlayer) return;
        if (this.enableAudio) this.audio.playBoost(tier || (src === "pad" || src === "trick" ? 2 : 1));
        const col = src === "trick" ? 0xffd23f : tier === 3 ? 0xc084fc : tier === 2 ? 0xff9f1c : 0x38bdf8;
        const fx = -Math.sin(k.heading);
        const fz = -Math.cos(k.heading);
        this.particles?.spawnBoostIgnition(k.pos.x - fx * 1.1, k.worldY + 0.15, k.pos.z - fz * 1.1, col, fx, fz);
        if (src === "drift") {
          const msg = tier === 3 ? "🔥 ULTRA DRIFT TURBO!" : tier === 2 ? "⚡ SUPER DRIFT TURBO!" : "💨 DRIFT TURBO!";
          this.ui?.showToast(msg, 1.2, tier === 3 ? "#9333ea" : tier === 2 ? "#ea580c" : "#0284c7");
        } else if (src === "pad") {
          this.ui?.showToast("⚡ BOOST PAD!", 1.1, "#0284c7");
        } else if (src === "trick") {
          this.ui?.showToast("✨ TRICK BOOST!", 1.35, "#d97706");
        } else if (src === "jump") {
          this.ui?.showToast("🚀 JUMP BOOST!", 1.15, "#0284c7");
        }
      },
      onChargeTier: (k, tier) => {
        if (k.isPlayer && this.enableAudio) this.audio.playChargeTier(tier);
      },
      onJump: (k) => {
        if (k.isPlayer && this.enableAudio) this.audio.playJump();
        this.particles?.spawnBurst(k.pos.x, k.worldY + 0.2, k.pos.z, 0xfbbf24, 6);
      },
      onLand: (k, impactVy) => {
        if (k.isPlayer && this.enableAudio) this.audio.playLanding(impactVy);
      },
      onAirTrick: (k) => {
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playAirTrick();
          this.ui?.showToast("✨ AIR TRICK 360°!", 1.1, "#d97706");
        }
        this.particles?.spawnBurst(k.pos.x, k.worldY + 0.4, k.pos.z, 0xffd23f, 12);
      },
      onWallHit: (k, impact, hard, nx, nz) => {
        if (nx !== undefined && nz !== undefined) {
          this.particles?.spawnWallSparks(k.pos.x, k.worldY + 0.42, k.pos.z, nx, nz, hard ? 10 : 5);
        } else {
          this.particles?.spawnBurst(k.pos.x, k.worldY + 0.4, k.pos.z, 0xffaa00, hard ? 8 : 5);
        }
        if (k.isPlayer && k.wallSndT <= 0) {
          k.wallSndT = hard ? 0.42 : 0.55;
          if (this.enableAudio) this.audio.playWallHit(Math.min(1.35, (impact / 18) * (hard ? 1.15 : 0.72)), !!hard);
          if (hard && impact > 18) this.chaseCam.triggerShake(0.28);
        }
      },
      onKartBump: (a, b, imp, mx, my, mz, bash) => {
        this.particles?.spawnKartCollisionFX(mx, my, mz, imp, !!bash);
        if ((a.isPlayer || b.isPlayer) && a.bumpSnd <= this.raceTime) {
          a.bumpSnd = b.bumpSnd = this.raceTime + (bash ? 0.28 : 0.22);
          const sfxStrength = Math.max(0.35, Math.min(1.30, (imp / 10.5) * (bash ? 1.2 : 1.0)));
          if (this.enableAudio) this.audio.playKartBump(sfxStrength, !!bash);
          if (bash) this.chaseCam.triggerShake(0.26);
          else if (imp >= 7.5) this.chaseCam.triggerShake(0.14);
          else if (imp >= 4.0) this.chaseCam.triggerShake(0.06);
          if (bash) {
            const victim = a.spinTime > 0 ? a : b.spinTime > 0 ? b : null;
            if (victim && !victim.isPlayer) {
              this.ui?.showToast(`💥 TABRAK ${victim.name.toUpperCase()}!`, 1.1, "#0284c7");
            }
          }
        }
      },
      onDust: (x, y, z, col, vx, vz) => this.particles?.spawnDust(x, y, z, col, vx, vz),
      onTireSmoke: (x, y, z, col, vx, vz, inten) => this.particles?.spawnTireSmoke(x, y, z, col, vx, vz, inten),
      onExhaustSmoke: (x, y, z, vx, vz, dark) => this.particles?.spawnExhaustSmoke(x, y, z, vx, vz, dark),
      onSpark: (x, y, z, col, vx, vy, vz) => this.particles?.spawnSpark(x, y, z, col, vx, vy, vz),
      onSkidPoint: (id, side, x, y, z, col, alpha, width) => this.particles?.addSkidPoint(id, side, x, y, z, col, alpha, width),
      onSkidBreak: (id) => this.particles?.breakSkidTrail(id),
      onLandingRing: (x, y, z, col) => this.particles?.spawnLandingRing(x, y, z, col),
      onWaterSplash: (k, x, y, z) => {
        const fx = -Math.sin(k.heading);
        const fz = -Math.cos(k.heading);
        this.particles?.spawnWaterEntrySplash(x, y, z, fx, fz, Math.abs(k.speed));
        if (k.isPlayer && this.enableAudio) this.audio.playWaterSplash();
      },
      onWaterSpray: (x, y, z, vx, vy, vz, intensity) => this.particles?.spawnWaterSpray(x, y, z, vx, vy, vz, intensity),
      onWaterWake: (x, y, z, heading, intensity) => this.particles?.spawnWaterWake(x, y, z, heading, intensity),
      onSaltSpark: (x, y, z) => this.particles?.spawnSaltSpark(x, y, z),
      onLapComplete: (k, newLap) => this.handleLapComplete(k, newLap),
    };

    const itemCallbacks: ItemCallbacks = {
      onCratePickup: (k, pos, gy) => {
        this.particles?.spawnCrateSmash(pos.x, pos.y, pos.z, gy);
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playCrateBreak();
          this.chaseCam.triggerShake(0.12);
        }
      },
      onRouletteTick: (k, prog) => {
        if (k.isPlayer && this.enableAudio) this.audio.playRouletteTick(prog);
      },
      onItemReady: (k, item) => {
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playItemGet();
          this.ui?.showToast(`${ITEM_META[item].icon} ${ITEM_META[item].name.toUpperCase()}!`, 1.2, "#0f172a");
        }
      },
      onItemUse: (k, item, dropBehind) => {
        if (!k.isPlayer || !this.enableAudio) return;
        if (item === "boost" || item === "boost3") this.audio.playBoost(3);
        else if (item === "missile") this.audio.playMissileLaunch();
        else if (item === "shield") this.audio.playShieldOn();
        else if (item === "oil") this.audio.playOilDrop();
        else if (item === "tnt") {
          this.audio.playTntThrow(!!dropBehind);
          this.ui?.showToast(dropBehind ? "🧨 BOM TNT DITARUH DI BELAKANG!" : "🧨 LEMPAR BOM TNT!", 1.1, "#b91c1c");
        } else if (item === "storm") {
          this.audio.playStormCast();
        }
      },
      onMissileWarning: (target) => {
        if (target.isPlayer) {
          if (this.enableAudio) this.audio.playWarning();
          this.ui?.showToast(target.item === "shield" ? "⚠️ MISIL! PAKAI PERISAI (E)!" : "⚠️ MISIL MENDEKAT!", 1.4, "#dc2626");
        }
      },
      onShieldBreak: (k) => {
        this.particles?.spawnShieldShatter(k.pos.x, k.worldY + 0.5, k.pos.z);
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playShieldBreak();
          this.ui?.showToast("🛡️ PERISAI MENAHAN SERANGAN!", 1.3, "#0891b2");
        }
      },
      onExplosion: (x, y, z, gy, scale = 1.0) => {
        this.particles?.spawnExplosion(x, y, z, gy, scale);
        if (this.player) {
          const dist = Math.hypot(this.player.pos.x - x, this.player.pos.z - z);
          if (dist < 68) {
            const atten = Math.max(0.22, 1 - dist / 68);
            if (this.enableAudio) this.audio.playExplosion(atten * scale);
            if (dist < 28) this.chaseCam.triggerShake(0.45 * atten * scale);
          }
        }
      },
      onRocketTrail: (x, y, z, vx, vz) => this.particles?.spawnRocketTrail(x, y, z, vx, vz),
      onFuseSparks: (x, y, z) => this.particles?.spawnFuseSparks(x, y, z),
      onTntTick: (x, y, z, urgent) => {
        if (this.player && this.enableAudio) {
          const dist = Math.hypot(this.player.pos.x - x, this.player.pos.z - z);
          if (dist < 34) this.audio.playTntTick(urgent);
        }
      },
      onOilSplash: (x, y, z, count) => this.particles?.spawnOilSplash(x, y, z, count),
      onBoostIgnition: (k, col) => {
        const fx = -Math.sin(k.heading);
        const fz = -Math.cos(k.heading);
        this.particles?.spawnBoostIgnition(k.pos.x - fx * 1.1, k.worldY + 0.15, k.pos.z - fz * 1.1, col, fx, fz);
      },
      onStormCast: (caster) => {
        if (caster.isPlayer) {
          this.ui?.showToast("⛈️ BADAI PETIR DILUNCURKAN!", 1.35, "#ca8a04");
        } else if (this.player) {
          if (this.enableAudio) this.audio.playStormCast();
          this.ui?.showToast(
            this.player.item === "shield" ? "⛈️ AWAS BADAI PETIR! PAKAI PERISAI (E)!" : "⛈️ AWAS BADAI PETIR!",
            1.4,
            "#ca8a04"
          );
        }
      },
      onLightningStrike: (target, blocked, caster) => {
        this.particles?.spawnElectricBurst(target.pos.x, target.worldY, target.pos.z, 14);
        if (target.isPlayer || caster.isPlayer) {
          this.ui?.triggerLightningFlash(target.isPlayer ? 0.68 : 0.36);
          if (this.enableAudio) this.audio.playLightningStrike(target.isPlayer);
        }
        if (target.isPlayer && !blocked) {
          this.chaseCam.triggerShake(0.58);
        }
      },
      onSporePuff: (x, y, z, count) => this.particles?.spawnSporePuff(x, y, z, count),
      onSnowBurst: (x, y, z, count) => this.particles?.spawnSnowBurst(x, y, z, count),
      onDust: (x, y, z, col, vx, vz) => this.particles?.spawnDust(x, y, z, col, vx, vz),
      onHazardHit: (k, kind) => {
        if (!k.isPlayer) return;
        if (this.enableAudio) this.audio.playHazardHit(kind);
        this.chaseCam.triggerShake(kind === "spore" ? 0.25 : 0.50);
        const msgMap = {
          crab: "🦀 KENA CAPIT KEPITING KARANG!",
          spore: "🍄 TERKENA SPORA JAMUR BERACUN!",
          magma: "🌋 KENA BATU LAVA ERUPSI!",
          snowball: "❄️ TERTABRAK BOLA SALJU!",
          boulder: "🪨 KENA BATU NGARAI!",
        };
        this.ui?.showToast(msgMap[kind], 1.35, kind === "spore" ? "#4d7c0f" : "#dc2626");
      },
      onKartHit: (k, src, attacker) => {
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playSpinHit(src);
          this.chaseCam.triggerShake(src === "missile" || src === "tnt" ? 0.68 : 0.52);
          const hitMsg =
            src === "missile" ? "💥 KENA MISIL!" :
            src === "tnt" ? "🧨 TERKENA LEDAKAN BOM TNT!" :
            src === "storm" ? "⛈️ TERSENGAT BADAI PETIR!" :
            "🛢️ KEPLESET MINYAK!";
          this.ui?.showToast(hitMsg, 1.4, src === "storm" ? "#ca8a04" : "#dc2626");
        } else if (attacker?.isPlayer) {
          if (this.enableAudio) this.audio.playKartBump(1.2, true);
          const atkMsg =
            src === "tnt" ? `🧨 ${k.name.toUpperCase()} KENA BOM TNT!` :
            src === "storm" ? `⛈️ ${k.name.toUpperCase()} TERSENGAT PETIR!` :
            `🎯 ${k.name.toUpperCase()} KENA MISIL!`;
          this.ui?.showToast(atkMsg, 1.2, "#16a34a");
        }
      },
      onBurst: (x, y, z, col, count) => this.particles?.spawnBurst(x, y, z, col, count),
    };

    let playerUseItem = false;
    let rearView = false;
    let playerInput = { steer: 0, gas: false, brake: false, drift: false };
    if (this.phase === "racing" && this.playerCtrl) {
      const read = this.playerCtrl.readPlayerInput(this.ui?.touch);
      playerInput = read.input;
      playerUseItem = read.useItem;
      rearView = read.rearView;
    }

    if (playerUseItem && this.player && this.itemSys) {
      this.itemSys.useItem(this.player, this.racers, itemCallbacks, playerInput.brake);
    }

    // Smooth VSync-locked sub-stepping (eliminates 0-step/2-step 1/60 accumulator aliasing micro-stutter!)
    // Runs exactly 1 smooth step per frame at 60/75/120/144 Hz, and cleanly splits into 2 steps only on rare >25ms frames.
    const subSteps = dt > 0.025 ? 2 : 1;
    const stepDt = dt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      if (this.phase === "racing") this.raceTime += stepDt;

      const playerProg = this.player ? this.player.progress : 0;
      const activeHazards = this.itemSys ? this.itemSys.getActiveHazards() : [];
      for (const k of this.racers) {
        if (k.isPlayer) {
          const inp = this.phase === "racing" ? playerInput : { steer: 0, gas: false, brake: false, drift: false };
          stepKartPhysics(k, this.track, inp, tuning, stepDt, this.raceTime, physicsCallbacks);
        } else {
          const aiInp = computeAIInput(
            k, this.track, diffCfg, playerProg, this.racers,
            activeHazards, this.itemSys?.crates || [], stepDt
          );
          stepKartPhysics(k, this.track, aiInp, tuning, stepDt, this.raceTime, physicsCallbacks);
          if (k.boostTime <= 0 && k.aiTop !== null && k.speed > k.aiTop) {
            k.speed += (k.aiTop - k.speed) * Math.min(1, 3.2 * stepDt);
          }
        }
      }

      resolveKartCollisions(this.racers, stepDt, this.raceTime, physicsCallbacks, this.track);
      this.itemSys?.stepItems(stepDt, this.racers, this.track, tuning, itemCallbacks);
      this.updateRanks();
    }

    this.particles?.update(dt);

    if (this.enableAudio && this.player) {
      if (this.phase === "racing") {
        const offRoad = Math.abs(this.player.lateral) > this.track.half * 0.84;
        let nearbyShock = 0;
        if (this.player.shockTime <= 0) {
          for (const r of this.racers) {
            if (r === this.player || r.shockTime <= 0 || r.finishTime !== null) continue;
            const d = Math.hypot(r.pos.x - this.player.pos.x, r.pos.z - this.player.pos.z);
            if (d < 14) {
              const s = (1 - d / 14) * Math.min(1, r.shockTime / 0.75);
              if (s > nearbyShock) nearbyShock = s;
            }
          }
        }
        this.audio.update(
          Math.abs(this.player.speed) / Math.max(tuning.topSpeed, 1),
          playerInput.gas ? 1 : 0,
          this.player.drifting || (this.player.spinTime > 0 && this.player.spinKind === "oil"),
          this.player.grounded,
          this.player.boostTime > 0,
          this.player.onIce,
          offRoad,
          this.player.inWater,
          this.player.inTunnel,
          this.player.shockTime,
          nearbyShock
        );
      } else {
        this.audio.setEngineActive(false);
      }
    }

    const cam = RE.Runtime.camera;
    if (cam && this.player) {
      this.syncCameraSettings();
      if (this.phase === "result") {
        this.chaseCam.updatePodium(cam, this.player, dt);
      } else {
        this.chaseCam.updateChase(cam, this.player, this.track, tuning.topSpeed, dt, rearView);
      }
    }

    if (this.player && this.phase === "racing") {
      this.ui?.updateHUD(this.player, this.racers, this.totalLaps, this.raceTime, tuning.chargeT3, dt);
    }
  }

  private updateRanks() {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
      if (a.finishTime !== null) return -1;
      if (b.finishTime !== null) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((k, idx) => { k.rank = idx + 1; });
  }

  private handleLapComplete(k: KartState, newLap: number) {
    if (newLap > this.totalLaps && k.finishTime === null) {
      k.finishTime = this.raceTime;
      this.updateRanks();
      if (k.isPlayer) this.finishRace();
      return;
    }
    if (k.isPlayer) {
      const isFinal = newLap === this.totalLaps;
      if (this.enableAudio) this.audio.playLapFanfare(isFinal);
      this.ui?.showLapBanner(isFinal ? "🔥 LAP TERAKHIR!" : `LAP ${newLap}/${this.totalLaps}`, isFinal);
      if (isFinal && !this.finalLapMusicTriggered && this.enableMusic) {
        this.finalLapMusicTriggered = true;
        this.music.play("final");
      }
    }
  }

  private finishRace() {
    if (!this.player) return;
    this.phase = "result";

    for (const r of this.racers) {
      if (r.finishTime === null) {
        const remSamples = Math.max(1, this.totalLaps * this.track.N - r.progress);
        const remMeters = (remSamples / this.track.N) * this.track.trackLen;
        r.finishTime = this.raceTime + remMeters / Math.max(24, Math.abs(r.speed) || 30);
      }
    }
    this.updateRanks();

    const tid = this.track.def.id;
    const recKey = `${tid}_${this.save.diff}`;
    const prevBest = this.save.bestRace[recKey];
    if (this.player.rank === 1 && (prevBest === undefined || this.raceTime < prevBest)) {
      this.save.bestRace[recKey] = this.raceTime;
      this.newRecordEarned = true;
    }
    if (this.player.bestLap !== null) {
      const prevLap = this.save.bestLap[tid];
      if (prevLap === undefined || this.player.bestLap < prevLap) this.save.bestLap[tid] = this.player.bestLap;
    }

    let cupPayload: {
      roundIndex: number;
      totalRounds: number;
      standings: CupStandingRow[];
      isFinalRound: boolean;
      playerWonCup: boolean;
    } | undefined;

    if (this.cupActive) {
      const lastGainMap = new Map<CharacterId, number>();
      const roundOrder = [...this.racers].sort((a, b) => a.rank - b.rank);
      roundOrder.forEach((r, idx) => {
        const gain = CUP_POINTS[idx] || 1;
        lastGainMap.set(r.char.id, gain);
        this.cupPoints.set(r.char.id, (this.cupPoints.get(r.char.id) || 0) + gain);
      });

      const standings: CupStandingRow[] = roundOrder
        .map((r) => ({
          charId: r.char.id,
          name: r.name,
          icon: r.char.icon,
          isPlayer: r.isPlayer,
          points: this.cupPoints.get(r.char.id) || 0,
          lastGain: lastGainMap.get(r.char.id) || 0,
        }))
        .sort((a, b) => b.points - a.points || b.lastGain - a.lastGain);

      const isFinalRound = this.cupRound >= TRACK_LIST.length - 1;
      const playerWonCup = isFinalRound && standings[0]?.isPlayer;
      if (playerWonCup) {
        this.save.cupTrophies[this.save.diff] = true;
      }
      cupPayload = { roundIndex: this.cupRound, totalRounds: TRACK_LIST.length, standings, isFinalRound, playerWonCup };
    }

    BekicotSave.save(this.save);

    if (this.player.rank === 1 || cupPayload?.playerWonCup) {
      this.spawnVictoryTrophy(this.player);
    }

    if (this.enableAudio) this.audio.playVictoryFanfare(this.player.rank === 1);
    if (this.enableMusic) this.music.play("finish");

    this.ui?.showResults({
      racers: this.racers,
      trackId: tid,
      totalLaps: this.totalLaps,
      diff: this.save.diff,
      newRecord: this.newRecordEarned,
      cup: cupPayload,
    });
  }

  onRemoved() {
    if (typeof window !== "undefined" && this.onWindowKeyDown) {
      window.removeEventListener("keydown", this.onWindowKeyDown);
      this.onWindowKeyDown = null;
    }
    this.queuedHotkeys.clear();
    this.clearTrophy();
    this.activeWorld?.dispose();
    this.activeWorld = null;
    if (this.dynamicKartsGroup && this.dynamicKartsGroup.parent) {
      this.dynamicKartsGroup.parent.remove(this.dynamicKartsGroup);
    }
    this.ui?.dispose();
    this.ui = null;
    this.particles?.dispose();
    this.particles = null;
    this.audio.dispose();
    this.music.dispose();
  }

  onBeforeObjectRemoved() {
    this.onRemoved();
  }
}
