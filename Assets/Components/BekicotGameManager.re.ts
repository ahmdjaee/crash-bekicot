// Production-Ready Master Game Orchestrator for Crash Bekicot
// Supports 4 Blender .glb karts, 5 dynamic semi-realistic tracks, 7 semi-realistic items, biome hazards & 5-Trek Cup mode!

import * as RE from "rogue-engine";
import * as THREE from "three";
import { SharedAssets } from "../Scripts/BekicotAssetLoader";
import {
  BEKICOT_CHARACTERS,
  BEKICOT_VEHICLES,
  BekicotSave,
  CharacterDef,
  CharacterId,
  CharacterMood,
  CUP_POINTS,
  DIFFICULTIES,
  DifficultyId,
  GameModeId,
  getCharacterById,
  getVehicleById,
  ITEM_META,
  pickCharacterBark,
  QualityId,
  SaveData,
  TouchSteerMode,
  TRACK_LIST,
  TrackId,
  VehicleDef,
  VehicleId,
} from "../Scripts/BekicotConfig";
import { BekicotChaseCamera } from "../Scripts/BekicotCamera";
import { BekicotCharacterStage } from "../Scripts/BekicotCharacterStage";
import { BekicotGamepadManager } from "../Scripts/BekicotGamepad";
import {
  animateIdleDriver,
  createKartState,
  KartInput,
  KartPhysicsCallbacks,
  KartState,
  placeKartOnGrid,
  resolveKartCollisions,
  stepKartPhysics,
  triggerKartEmote,
} from "../Scripts/BekicotKartPhysics";
import { BekicotMusicPlayer } from "../Scripts/BekicotMusic";
import { BekicotParticlePool } from "../Scripts/BekicotParticles";
import { BekicotUI, CupStandingRow, MenuStep } from "../Scripts/BekicotUI";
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
  @RE.props.checkbox() enableRumble = true;

  private phase: GamePhase = "loading";
  private track!: TrackSplineData;
  private save!: SaveData;
  private activeWorld: BuiltTrackWorld | null = null;
  private trophyMesh: THREE.Group | null = null;
  private dynamicKartsGroup: THREE.Group | null = null;
  private charStage: BekicotCharacterStage | null = null;
  private menuStep: MenuStep = "home";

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
  private gamepad = new BekicotGamepadManager();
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
  private onVisibilityChange: (() => void) | null = null;
  private onTouchUnlockAudio: (() => void) | null = null;
  private lastMobileVibrateMs = 0;
  private countdownT = 0;
  private lastCdStep = -1;
  private gasHeldEarly = false;
  private gasPressedWindow = false;
  private goLightTimer = 0;
  private finalLapMusicTriggered = false;
  private newRecordEarned = false;
  private restartConfirmOpen = false;
  private phaseBeforeConfirm: GamePhase = "racing";
  private prevPlayerRank = 1;
  private lastOvertakeBarkT = -10;
  private lastBoostBarkT = -10;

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
    this.charStage = new BekicotCharacterStage(scene, SharedAssets, this.envComp);

    this.audio.setVolume(this.save.sfxVol);
    this.audio.setMuted(this.save.muted);
    this.music.setVolume(this.save.musicVol);
    this.music.setMuted(this.save.muted);
    this.envComp?.applyQuality(this.save.quality);

    const container = RE.Runtime.uiContainer || RE.Runtime.rogueDOMContainer;
    if (container) {
      this.ui = new BekicotUI(container, this.track, this.save, {
        onSelectMode: (mode) => this.selectMode(mode),
        onMenuStepChange: (step) => this.handleMenuStepChange(step),
        onSelectTrack: (tid) => this.selectTrack(tid),
        onSelectCharacter: (charId) => this.selectCharacter(charId),
        onSelectVehicle: (vehicleId) => this.selectVehicle(vehicleId),
        onSelectDifficulty: (diff) => this.selectDifficulty(diff),
        onSelectQuality: (q) => this.selectQuality(q),
        onSelectTouchSteerMode: (mode) => this.selectTouchSteerMode(mode),
        onToggleAutoGas: (enabled) => this.toggleAutoGas(enabled),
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

    this.gamepad.rumbleEnabled = this.enableRumble;
    this.gamepad.setConnectionCallback((ev) => {
      this.ui?.setGamepadStatus(ev.connected, ev.displayName, this.gamepad.state.labels);
      if (ev.connected) {
        this.ui?.setInputMode("gamepad");
        this.ui?.showToast(`🎮 ${ev.displayName} Terhubung!`, 2.2, "#15803d");
        this.triggerRumble(0.18, 0.35, 90, 1);
      } else {
        this.ui?.setInputMode("keyboard");
        if (this.phase === "racing" || this.phase === "countdown") {
          this.setPaused(true);
          this.ui?.showToast(`🎮 ${ev.displayName} Terputus — Balapan Dijeda`, 2.6, "#b45309");
        } else {
          this.ui?.showToast(`🎮 ${ev.displayName} Terputus`, 2.0, "#475569");
        }
      }
    });
    // Detect already-connected gamepad right away if browser exposes it
    this.gamepad.update(0.016);

    if (typeof window !== "undefined") {
      this.onWindowKeyDown = (e: KeyboardEvent) => {
        if (e.repeat) return;
        this.unlockAudio();
        this.ui?.setInputMode("keyboard");
        if (
          e.code === "Escape" || e.code === "KeyR" || e.code === "KeyM" || e.code === "Enter" ||
          (this.phase === "menu" && (e.code === "ArrowLeft" || e.code === "ArrowRight" || e.code === "KeyA" || e.code === "KeyD"))
        ) {
          this.queuedHotkeys.add(e.code);
        }
      };
      window.addEventListener("keydown", this.onWindowKeyDown);

      this.onTouchUnlockAudio = () => {
        this.unlockAudio();
      };
      window.addEventListener("pointerdown", this.onTouchUnlockAudio, { passive: true });
      window.addEventListener("touchstart", this.onTouchUnlockAudio, { passive: true });

      this.onVisibilityChange = () => {
        if (typeof document !== "undefined" && document.hidden) {
          this.ui?.clearTouchInput();
          if (this.phase === "racing" || this.phase === "countdown") {
            this.setPaused(true);
          } else {
            this.audio.setEngineActive(false);
          }
        }
      };
      document.addEventListener("visibilitychange", this.onVisibilityChange);
    }
    this.bootstrapAssets();
  }

  private selectTouchSteerMode(mode: TouchSteerMode) {
    this.unlockAudio();
    if (this.enableAudio) this.audio.playUiClick();
    this.save.touchSteerMode = mode;
    BekicotSave.save(this.save);
    this.ui?.syncMenuSelection(this.save);
  }

  private toggleAutoGas(enabled: boolean) {
    this.unlockAudio();
    if (this.enableAudio) this.audio.playUiClick();
    this.save.autoGas = enabled;
    BekicotSave.save(this.save);
    this.ui?.syncMenuSelection(this.save);
  }

  private triggerRumble(strong: number, weak: number, durationMs: number, priority = 1) {
    if (!this.enableRumble || this.effectsIntensity <= 0) return;
    const scale = Math.min(1.2, this.effectsIntensity);
    this.gamepad.rumbleEnabled = this.enableRumble;
    this.gamepad.rumble(strong * scale, weak * scale, durationMs, priority);

    // Subtle mobile tactile vibration (Android Chrome) when playing on touch controls
    if (
      !this.gamepad.state.connected &&
      this.ui?.touch.active &&
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (priority >= 2 || now - this.lastMobileVibrateMs >= 130) {
        this.lastMobileVibrateMs = now;
        const ms = Math.max(12, Math.min(72, Math.round(durationMs * 0.24 * Math.max(strong, weak))));
        try {
          navigator.vibrate(ms);
        } catch {
          // ignore browser vibration restrictions
        }
      }
    }
  }

  private async bootstrapAssets() {
    this.phase = "loading";
    await SharedAssets.loadAll((pct, label) => {
      this.ui?.setLoadingProgress(pct, label);
    });

    // Hide static Editor fallback track meshes & fallback karts cleanly once Blender .glb world loads!
    this.hideStaticEditorFallback();

    // Build initial selected track world + 4 decoupled Character x Vehicle Blender .glb karts + CTR 3D Stage
    this.rebuildActiveTrackWorld(this.save.trackId);
    this.buildRacers(this.save.charId, this.save.vehicleId);
    this.charStage?.ensureBuilt();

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

  private buildRacers(playerCharId: CharacterId, playerVehicleId: VehicleId) {
    const scene = RE.Runtime.scene;
    if (!scene || !this.dynamicKartsGroup) return;

    // Clear previous runtime karts cleanly
    while (this.dynamicKartsGroup.children.length > 0) {
      this.dynamicKartsGroup.remove(this.dynamicKartsGroup.children[0]);
    }

    const playerChar = getCharacterById(playerCharId);
    const playerVeh = getVehicleById(playerVehicleId);
    const rivalChars = BEKICOT_CHARACTERS.filter((c) => c.id !== playerChar.id);

    // Pair the 3 rival characters with the 3 remaining unique vehicles (preferring each character's default vehicle)
    const usedVehicles = new Set<VehicleId>([playerVeh.id]);
    const rivalVehMap = new Map<CharacterId, VehicleDef>();
    for (const rv of rivalChars) {
      if (!usedVehicles.has(rv.defaultVehicleId)) {
        usedVehicles.add(rv.defaultVehicleId);
        rivalVehMap.set(rv.id, getVehicleById(rv.defaultVehicleId));
      }
    }
    const freeVehicles = BEKICOT_VEHICLES.filter((v) => !usedVehicles.has(v.id));
    let freeIdx = 0;
    for (const rv of rivalChars) {
      if (!rivalVehMap.has(rv.id)) {
        rivalVehMap.set(rv.id, freeVehicles[freeIdx++] || BEKICOT_VEHICLES[0]);
      }
    }

    const ordered: Array<{ char: CharacterDef; vehicle: VehicleDef }> = [
      { char: playerChar, vehicle: playerVeh },
      ...rivalChars.map((c) => ({ char: c, vehicle: rivalVehMap.get(c.id)! })),
    ];

    this.racers = [];
    ordered.forEach(({ char, vehicle }, idx) => {
      const isPlayer = idx === 0;
      const glbKart = SharedAssets.assembleKart(char, vehicle);
      let kartRoot: THREE.Object3D;
      if (glbKart) {
        kartRoot = glbKart;
        this.dynamicKartsGroup!.add(kartRoot);
        this.envComp?.applyCharacterAppearance(kartRoot, char, vehicle);
      } else {
        // Fallback to editor scene kart if GLB unavailable
        kartRoot = isPlayer && this.playerCtrl ? this.playerCtrl.object3d : this.rivalCtrls[idx - 1]?.object3d || new THREE.Group();
        kartRoot.visible = true;
        this.envComp?.applyCharacterAppearance(kartRoot, char, vehicle);
      }

      const k = createKartState(isPlayer ? "player" : `rival_${idx}`, isPlayer, char, kartRoot, vehicle);
      if (isPlayer) {
        this.player = k;
        if (this.playerCtrl) this.playerCtrl.kartState = k;
        this.envComp?.setShadowTarget(kartRoot);
      } else if (this.rivalCtrls[idx - 1]) {
        this.rivalCtrls[idx - 1].characterId = char.id;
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

  private spawnCharacterFlair(k: KartState, count = 10) {
    if (!this.particles) return;
    const { flairColor, flairColor2 } = k.char.personality;
    this.particles.spawnBurst(k.pos.x, k.worldY + 1.15, k.pos.z, flairColor, Math.ceil(count * 0.6));
    this.particles.spawnBurst(k.pos.x, k.worldY + 1.35, k.pos.z, flairColor2, Math.floor(count * 0.4));
  }

  private playCharacterReaction(
    k: KartState,
    mood: CharacterMood,
    opts?: { isRival?: boolean; priority?: boolean; emote?: "select" | "cheer" | "taunt" | "hurt" | "trick"; flair?: boolean }
  ) {
    if (opts?.emote) triggerKartEmote(k, opts.emote, opts.emote === "select" ? 1.15 : 1.05);
    if (opts?.flair) this.spawnCharacterFlair(k, 10);
    const quote = pickCharacterBark(k.char, mood);
    if (this.phase === "racing" || this.phase === "countdown") {
      this.ui?.showCharacterBark(k.char, quote, { isRival: opts?.isRival, priority: opts?.priority });
    }
    if (this.enableAudio) {
      this.audio.playCharacterVoice(k.char.id, mood, opts?.isRival ? 0.72 : 1.0);
    }
  }

  private handleMenuStepChange(step: MenuStep) {
    this.unlockAudio();
    if (this.enableAudio) this.audio.playUiClick();
    this.applyMenuStepVisuals(step, true);
  }

  private applyMenuStepVisuals(step: MenuStep, playGreeting = false) {
    const prevStep = this.menuStep;
    this.menuStep = step;
    const onStage = step === "character" || step === "vehicle";

    if (onStage && this.charStage) {
      if (this.activeWorld) this.activeWorld.root.visible = false;
      if (this.dynamicKartsGroup) this.dynamicKartsGroup.visible = false;
      const wasOnStage = prevStep === "character" || prevStep === "vehicle";
      this.charStage.show(step, this.save.charId, this.save.vehicleId, !wasOnStage);
      if (playGreeting && step === "character") {
        const hero = this.charStage.getActiveHero();
        if (hero) this.spawnCharacterFlair(hero, 14);
        if (this.enableAudio) this.audio.playCharacterVoice(this.save.charId, "select");
      }
    } else {
      this.charStage?.hide();
      if (this.activeWorld) this.activeWorld.root.visible = true;
      if (this.dynamicKartsGroup) this.dynamicKartsGroup.visible = true;
      this.envComp?.applyBiomeAtmosphere(this.track.def);
      if (this.player) this.envComp?.setShadowTarget(this.player.rig.root);
    }
  }

  private selectCharacter(charId: CharacterId) {
    this.unlockAudio();
    if (this.enableAudio) this.audio.playUiClick();
    const same = this.save.charId === charId;
    if (!same) {
      this.save.charId = charId;
      BekicotSave.save(this.save);
      this.buildRacers(charId, this.save.vehicleId);
      this.ui?.syncMenuSelection(this.save);
    }
    if (this.charStage?.active) {
      this.charStage.show(this.menuStep === "vehicle" ? "vehicle" : "character", charId, this.save.vehicleId, false);
      if (same) this.charStage.replayHeroSelectEmote();
      const hero = this.charStage.getActiveHero();
      if (hero) this.spawnCharacterFlair(hero, 14);
    } else if (this.player) {
      triggerKartEmote(this.player, "select", 1.15);
      this.spawnCharacterFlair(this.player, 14);
    }
    if (this.enableAudio) this.audio.playCharacterVoice(charId, "select");
    const chDef = getCharacterById(charId);
    this.ui?.updatePersonaSpotlight(chDef, same ? pickCharacterBark(chDef, "select") : chDef.personality.introQuote);
  }

  private selectVehicle(vehicleId: VehicleId) {
    this.unlockAudio();
    if (this.enableAudio) this.audio.playUiClick();
    if (this.save.vehicleId === vehicleId) return;
    this.save.vehicleId = vehicleId;
    BekicotSave.save(this.save);
    this.buildRacers(this.save.charId, vehicleId);
    this.ui?.syncMenuSelection(this.save);
    if (this.charStage?.active) {
      this.charStage.show("vehicle", this.save.charId, vehicleId, false);
      const hero = this.charStage.getActiveHero();
      if (hero) this.spawnCharacterFlair(hero, 10);
    } else if (this.player) {
      triggerKartEmote(this.player, "select", 0.75);
    }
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
    this.charStage?.hide();
    if (this.activeWorld) this.activeWorld.root.visible = true;
    if (this.dynamicKartsGroup) this.dynamicKartsGroup.visible = true;
    this.envComp?.applyBiomeAtmosphere(this.track.def);
    if (this.player) this.envComp?.setShadowTarget(this.player.rig.root);
    this.gamepad.stopRumble();
    this.particles?.clear();
    this.itemSys?.resetAll();
    this.activeWorld?.setStartLights(-1);
    this.audio.setEngineActive(false);
    this.gamepad.stopRumble();

    if (this.track.def.id !== this.save.trackId) {
      this.rebuildActiveTrackWorld(this.save.trackId);
    }
    this.placeAllOnGrid();
    const cam = RE.Runtime.camera;
    if (cam) this.chaseCam.reset(cam);

    this.restartConfirmOpen = false;
    this.ui?.setRestartConfirm(false);
    this.ui?.hideCharacterBark();
    this.ui?.setCountdown(null);
    this.ui?.syncMenuSelection(this.save);
    this.ui?.setMenuStep("home", false);
    this.applyMenuStepVisuals("home", false);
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
    this.prevPlayerRank = 4;
    this.lastOvertakeBarkT = -10;
    this.lastBoostBarkT = -10;
    this.ui?.hideCharacterBark();

    this.clearTrophy();
    this.charStage?.hide();
    if (this.activeWorld) this.activeWorld.root.visible = true;
    if (this.dynamicKartsGroup) this.dynamicKartsGroup.visible = true;
    this.envComp?.applyBiomeAtmosphere(this.track.def);
    if (this.player) this.envComp?.setShadowTarget(this.player.rig.root);
    this.gamepad.stopRumble();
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
    this.ui?.setCountdownActive(true);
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
      this.gamepad.stopRumble();
      this.music.setDucked(true);
      this.ui?.setScreen("paused");
    } else if (!paused && this.phase === "paused") {
      this.phase = this.countdownT > 0 ? "countdown" : "racing";
      this.music.setDucked(false);
      this.ui?.setScreen("racing");
      this.ui?.setCountdownActive(this.countdownT > 0);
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
    const dt = Math.min(RE.Runtime.deltaTime || 0.016, 0.05);
    const gp = this.gamepad.update(dt);
    if (this.phase === "loading") return;

    this.ui?.tickOverlay(dt);
    if (this.ui?.isPortraitBlocked()) {
      if (this.phase === "racing" || this.phase === "countdown") {
        this.setPaused(true);
      }
      return;
    }
    if (gp.hasActiveInput) {
      this.unlockAudio();
      this.ui?.setInputMode("gamepad");
    }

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
    if (hit("KeyM") || (gp.muteDown && this.phase !== "menu")) this.toggleMute();

    if (this.phase === "menu") {
      this.ui?.handleMenuKeyboard(hit, this.save);
      this.ui?.handleGamepadNavigation(gp, this.save, "menu", false, dt);
      const cam = RE.Runtime.camera;
      if (this.charStage?.active && cam) {
        this.charStage.update(cam, this.worldElapsed, dt);
      } else {
        for (const k of this.racers) animateIdleDriver(k, this.worldElapsed, 0, dt);
        if (cam && this.player) {
          this.chaseCam.updateShowcase(cam, this.player, dt);
        }
      }
      this.particles?.update(dt);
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
      this.ui?.handleGamepadNavigation(gp, this.save, "paused", true, dt);
      this.queuedHotkeys.clear();
      return;
    }

    if (this.phase === "paused") {
      if (hit("Escape")) {
        this.setPaused(false);
        return;
      }
      if (hit("KeyR") || gp.restartDown) {
        this.requestRestartConfirm();
        return;
      }
      this.ui?.handleGamepadNavigation(gp, this.save, "paused", false, dt);
      this.queuedHotkeys.clear();
      return;
    }

    if (hit("Escape") || gp.pauseDown) {
      if (this.phase === "racing" || this.phase === "countdown") {
        this.setPaused(true);
        return;
      }
    }
    if (this.phase === "result" && this.cupActive && this.cupRound < TRACK_LIST.length - 1 && hit("Enter")) {
      this.advanceCupRound();
      return;
    }
    if ((hit("KeyR") || gp.restartDown) && (this.phase === "racing" || this.phase === "countdown" || this.phase === "result")) {
      this.requestRestartConfirm();
      return;
    }
    if (this.phase === "result") {
      this.ui?.handleGamepadNavigation(gp, this.save, "result", false, dt);
    }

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

    const pRead = this.playerCtrl?.readPlayerInput(this.ui?.touch, this.gamepad.state, true);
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
      this.triggerRumble(0.08, 0.22, 55, 1);
    }

    for (const k of this.racers) animateIdleDriver(k, this.worldElapsed, k.isPlayer && gas ? 1 : 0, dt);

    if (this.enableAudio) {
      this.audio.update(gas ? 0.48 : 0.04, gas ? 1 : 0, false, true, false);
    }

    if (prevT > 0 && this.countdownT <= 0) {
      this.phase = "racing";
      this.ui?.setCountdownActive(false);
      this.goLightTimer = 2.6;
      this.activeWorld?.setStartLights(0);
      this.ui?.setCountdown("GAS!", "#4ade80");
      if (this.enableAudio) this.audio.playCountdown(true);
      this.triggerRumble(0.22, 0.42, 110, 1);

      if (this.player) {
        if (this.gasPressedWindow && gas) {
          this.player.boostTime = 1.25;
          this.player.boostPower = 16;
          this.player.speed = 20;
          if (this.enableAudio) this.audio.playBoost();
          this.triggerRumble(0.48, 0.75, 220, 2);
          const fx = -Math.sin(this.player.heading);
          const fz = -Math.cos(this.player.heading);
          this.particles?.spawnBoostIgnition(this.player.pos.x - fx * 1.2, this.player.worldY + 0.2, this.player.pos.z - fz * 1.2, 0x38bdf8, fx, fz);
          this.ui?.showToast("🚀 START BOOST!", 1.5, "#0284c7");
          this.playCharacterReaction(this.player, "startBoost", { priority: true, emote: "cheer", flair: true });
        } else if (this.gasHeldEarly && gas) {
          this.player.spinTime = 0.55;
          this.player.spinDur = 0.55;
          this.player.spinKind = "flood";
          if (this.enableAudio) this.audio.playEngineFlood();
          this.triggerRumble(0.55, 0.65, 240, 2);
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
          this.playCharacterReaction(this.player, "hit", { priority: true, emote: "hurt" });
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
        const lv = tier || (src === "pad" || src === "trick" ? 2 : 1);
        if (this.enableAudio) this.audio.playBoost(lv);
        this.triggerRumble(0.24 + 0.14 * lv, 0.44 + 0.14 * lv, 130 + 35 * lv, 2);
        const col = src === "trick" ? 0xffd23f : tier === 3 ? 0xc084fc : tier === 2 ? 0xff9f1c : 0x38bdf8;
        const fx = -Math.sin(k.heading);
        const fz = -Math.cos(k.heading);
        this.particles?.spawnBoostIgnition(k.pos.x - fx * 1.1, k.worldY + 0.15, k.pos.z - fz * 1.1, col, fx, fz);
        if (src === "drift") {
          const msg = tier === 3 ? "🔥 ULTRA DRIFT TURBO!" : tier === 2 ? "⚡ SUPER DRIFT TURBO!" : "💨 DRIFT TURBO!";
          this.ui?.showToast(msg, 1.2, tier === 3 ? "#9333ea" : tier === 2 ? "#ea580c" : "#0284c7");
          if ((tier || 0) >= 2 && this.raceTime - this.lastBoostBarkT > 4.2) {
            this.lastBoostBarkT = this.raceTime;
            this.playCharacterReaction(k, "boost", { emote: "cheer", flair: tier === 3 });
          } else {
            triggerKartEmote(k, "cheer", 0.75);
          }
        } else if (src === "pad") {
          this.ui?.showToast("⚡ BOOST PAD!", 1.1, "#0284c7");
          if (this.raceTime - this.lastBoostBarkT > 5.0) {
            this.lastBoostBarkT = this.raceTime;
            this.playCharacterReaction(k, "boost", { emote: "cheer" });
          }
        } else if (src === "trick") {
          this.ui?.showToast("✨ TRICK BOOST!", 1.35, "#d97706");
        } else if (src === "jump") {
          this.ui?.showToast("🚀 JUMP BOOST!", 1.15, "#0284c7");
        }
      },
      onChargeTier: (k, tier) => {
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playChargeTier(tier);
          this.triggerRumble(0.08 * tier, 0.22 + 0.09 * tier, 55, 1);
        }
      },
      onJump: (k) => {
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playJump();
          this.triggerRumble(0.14, 0.30, 75, 1);
        }
        this.particles?.spawnBurst(k.pos.x, k.worldY + 0.2, k.pos.z, 0xfbbf24, 6);
      },
      onLand: (k, impactVy) => {
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playLanding(impactVy);
          this.triggerRumble(Math.min(0.65, impactVy * 0.07), Math.min(0.55, impactVy * 0.06), 110, 2);
        }
      },
      onAirTrick: (k) => {
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playAirTrick();
          this.triggerRumble(0.24, 0.52, 115, 2);
          this.ui?.showToast("✨ AIR TRICK 360°!", 1.1, "#d97706");
          this.playCharacterReaction(k, "trick", { priority: true, emote: "trick", flair: true });
        } else {
          triggerKartEmote(k, "trick", 0.9);
          this.spawnCharacterFlair(k, 8);
        }
        this.particles?.spawnBurst(k.pos.x, k.worldY + 0.4, k.pos.z, k.char.personality.flairColor, 10);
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
          if (hard) {
            this.triggerRumble(Math.min(0.82, 0.42 + impact * 0.018), 0.62, 175, 3);
            if (impact > 18) this.chaseCam.triggerShake(0.28);
          } else {
            this.triggerRumble(0.18, 0.36, 75, 1);
          }
        }
      },
      onKartBump: (a, b, imp, mx, my, mz, bash) => {
        this.particles?.spawnKartCollisionFX(mx, my, mz, imp, !!bash);
        if ((a.isPlayer || b.isPlayer) && a.bumpSnd <= this.raceTime) {
          a.bumpSnd = b.bumpSnd = this.raceTime + (bash ? 0.28 : 0.22);
          const sfxStrength = Math.max(0.35, Math.min(1.30, (imp / 10.5) * (bash ? 1.2 : 1.0)));
          if (this.enableAudio) this.audio.playKartBump(sfxStrength, !!bash);
          if (bash) {
            this.chaseCam.triggerShake(0.26);
            this.triggerRumble(0.75, 0.78, 210, 3);
          } else if (imp >= 7.5) {
            this.chaseCam.triggerShake(0.14);
            this.triggerRumble(0.45, 0.52, 125, 2);
          } else if (imp >= 4.0) {
            this.chaseCam.triggerShake(0.06);
            this.triggerRumble(0.24, 0.34, 85, 1);
          }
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
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playWaterSplash();
          this.triggerRumble(0.22, 0.46, 120, 1);
        }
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
          this.triggerRumble(0.16, 0.32, 65, 1);
        }
      },
      onRouletteTick: (k, prog) => {
        if (k.isPlayer && this.enableAudio) this.audio.playRouletteTick(prog);
      },
      onItemReady: (k, item) => {
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playItemGet();
          this.triggerRumble(0.12, 0.28, 60, 1);
          this.ui?.showToast(`${ITEM_META[item].icon} ${ITEM_META[item].name.toUpperCase()}!`, 1.2, "#0f172a");
        }
      },
      onItemUse: (k, item, dropBehind) => {
        if (!k.isPlayer) return;
        if (item === "boost" || item === "boost3") this.triggerRumble(0.42, 0.65, 180, 2);
        else if (item === "missile" || item === "tnt" || item === "storm") this.triggerRumble(0.24, 0.42, 95, 1);
        if (!this.enableAudio) return;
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
          const itemKey = this.gamepad.state.connected ? this.gamepad.state.labels.item : "E";
          this.ui?.showToast(target.item === "shield" ? `⚠️ MISIL! PAKAI PERISAI (${itemKey})!` : "⚠️ MISIL MENDEKAT!", 1.4, "#dc2626");
        }
      },
      onShieldBreak: (k) => {
        this.particles?.spawnShieldShatter(k.pos.x, k.worldY + 0.5, k.pos.z);
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playShieldBreak();
          this.triggerRumble(0.45, 0.72, 165, 2);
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
            if (dist < 28) {
              this.chaseCam.triggerShake(0.45 * atten * scale);
              this.triggerRumble(0.75 * atten * scale, 0.65 * atten * scale, 220, 3);
            }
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
          const itemKey = this.gamepad.state.connected ? this.gamepad.state.labels.item : "E";
          this.ui?.showToast(
            this.player.item === "shield" ? `⛈️ AWAS BADAI PETIR! PAKAI PERISAI (${itemKey})!` : "⛈️ AWAS BADAI PETIR!",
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
          this.triggerRumble(0.88, 0.92, 340, 4);
        }
      },
      onSporePuff: (x, y, z, count) => this.particles?.spawnSporePuff(x, y, z, count),
      onSnowBurst: (x, y, z, count) => this.particles?.spawnSnowBurst(x, y, z, count),
      onDust: (x, y, z, col, vx, vz) => this.particles?.spawnDust(x, y, z, col, vx, vz),
      onHazardHit: (k, kind) => {
        if (!k.isPlayer) return;
        if (this.enableAudio) this.audio.playHazardHit(kind);
        this.chaseCam.triggerShake(kind === "spore" ? 0.25 : 0.50);
        this.triggerRumble(kind === "spore" ? 0.38 : 0.78, 0.72, kind === "spore" ? 180 : 260, 3);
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
        triggerKartEmote(k, "hurt", 1.1);
        if (k.isPlayer) {
          if (this.enableAudio) this.audio.playSpinHit(src);
          this.chaseCam.triggerShake(src === "missile" || src === "tnt" ? 0.68 : 0.52);
          this.triggerRumble(src === "oil" ? 0.55 : 0.90, 0.85, src === "oil" ? 240 : 340, 4);
          const hitMsg =
            src === "missile" ? "💥 KENA MISIL!" :
            src === "tnt" ? "🧨 TERKENA LEDAKAN BOM TNT!" :
            src === "storm" ? "⛈️ TERSENGAT BADAI PETIR!" :
            "🛢️ KEPLESET MINYAK!";
          this.ui?.showToast(hitMsg, 1.4, src === "storm" ? "#ca8a04" : "#dc2626");
          if (attacker && !attacker.isPlayer && Math.random() < 0.55) {
            // Cheeky CTR-style rival taunt when an AI rival hits you!
            this.playCharacterReaction(attacker, "taunt", { isRival: true, priority: true, emote: "taunt" });
          } else {
            this.playCharacterReaction(k, "hit", { priority: true, emote: "hurt" });
          }
        } else if (attacker?.isPlayer) {
          if (this.enableAudio) this.audio.playKartBump(1.2, true);
          const atkMsg =
            src === "tnt" ? `🧨 ${k.name.toUpperCase()} KENA BOM TNT!` :
            src === "storm" ? `⛈️ ${k.name.toUpperCase()} TERSENGAT PETIR!` :
            `🎯 ${k.name.toUpperCase()} KENA MISIL!`;
          this.ui?.showToast(atkMsg, 1.2, "#16a34a");
          this.playCharacterReaction(attacker, "taunt", { priority: true, emote: "taunt", flair: true });
        }
      },
      onBurst: (x, y, z, col, count) => this.particles?.spawnBurst(x, y, z, col, count),
    };

    let playerUseItem = false;
    let rearView = false;
    let playerInput: KartInput = { steer: 0, gas: false, brake: false, drift: false };
    if (this.phase === "racing" && this.playerCtrl) {
      const read = this.playerCtrl.readPlayerInput(this.ui?.touch, this.gamepad.state);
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
          playerInput.throttle ?? (playerInput.gas ? 1 : 0),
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

    // CTR-style live overtake callouts when taking or losing 1st place!
    if (this.phase === "racing" && this.player && this.raceTime > 5.0) {
      const cur = this.player.rank;
      if (cur !== this.prevPlayerRank) {
        if (cur === 1 && this.prevPlayerRank > 1 && this.raceTime - this.lastOvertakeBarkT > 6.5) {
          this.lastOvertakeBarkT = this.raceTime;
          this.playCharacterReaction(this.player, "taunt", { emote: "taunt", flair: true });
        } else if (this.prevPlayerRank === 1 && cur > 1 && this.raceTime - this.lastOvertakeBarkT > 7.5) {
          const leader = sorted[0];
          if (leader && !leader.isPlayer) {
            this.lastOvertakeBarkT = this.raceTime;
            this.playCharacterReaction(leader, "taunt", { isRival: true, emote: "taunt" });
          }
        }
        this.prevPlayerRank = cur;
      }
    }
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
    this.gamepad.stopRumble();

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

    if (this.enableAudio) {
      this.audio.playVictoryFanfare(this.player.rank === 1);
      const mood: CharacterMood = this.player.rank === 1 || cupPayload?.playerWonCup ? "win" : "lose";
      const cid = this.player.char.id;
      window.setTimeout(() => {
        if (this.phase === "result" && this.enableAudio) {
          this.audio.playCharacterVoice(cid, mood, 1.05);
        }
      }, 360);
    }
    this.ui?.hideCharacterBark();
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
    if (typeof window !== "undefined") {
      if (this.onWindowKeyDown) {
        window.removeEventListener("keydown", this.onWindowKeyDown);
        this.onWindowKeyDown = null;
      }
      if (this.onTouchUnlockAudio) {
        window.removeEventListener("pointerdown", this.onTouchUnlockAudio);
        window.removeEventListener("touchstart", this.onTouchUnlockAudio);
        this.onTouchUnlockAudio = null;
      }
    }
    if (typeof document !== "undefined" && this.onVisibilityChange) {
      document.removeEventListener("visibilitychange", this.onVisibilityChange);
      this.onVisibilityChange = null;
    }
    this.queuedHotkeys.clear();
    this.clearTrophy();
    this.charStage?.dispose();
    this.charStage = null;
    this.activeWorld?.dispose();
    this.activeWorld = null;
    if (this.dynamicKartsGroup && this.dynamicKartsGroup.parent) {
      this.dynamicKartsGroup.parent.remove(this.dynamicKartsGroup);
    }
    this.ui?.dispose();
    this.ui = null;
    this.gamepad.dispose();
    this.particles?.dispose();
    this.particles = null;
    this.audio.dispose();
    this.music.dispose();
  }

  onBeforeObjectRemoved() {
    this.onRemoved();
  }
}
