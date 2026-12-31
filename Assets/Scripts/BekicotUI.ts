// Production-ready Crash Bekicot UI: Loading Overlay, Mode Tabs (Balap Cepat / Kejuaraan 5-Trek),
// 5-Track Selector, 4 Blender Kart Selector, Quality & Audio Settings, Live Minimap HUD, Cup Standings & Podium!

import {
  ALL_ITEMS,
  BEKICOT_CHARACTERS,
  BEKICOT_VEHICLES,
  CharacterDef,
  CharacterId,
  combineKartStats,
  DIFFICULTIES,
  DifficultyId,
  formatRaceTime,
  GameModeId,
  getCharacterById,
  getTrackById,
  getVehicleById,
  isMobileTouchDevice,
  ITEM_META,
  pickCharacterBark,
  QualityId,
  SaveData,
  TouchSteerMode,
  TRACK_LIST,
  TrackId,
  VehicleId,
} from "./BekicotConfig";
import { GamepadButtonLabels, GamepadSnapshot } from "./BekicotGamepad";
import { KartState } from "./BekicotKartPhysics";
import { TrackSplineData } from "./TrackSpline";

export interface TouchInputState {
  active: boolean;
  autoGas: boolean;
  left: boolean;
  right: boolean;
  steer: number;
  analogSteer: boolean;
  gas: boolean;
  drift: boolean;
  brake: boolean;
  rearView: boolean;
  itemQueued: boolean;
}

export interface CupStandingRow {
  charId: CharacterId;
  name: string;
  icon: string;
  isPlayer: boolean;
  points: number;
  lastGain: number;
}

export type MenuStep = "home" | "character" | "vehicle" | "track";

export interface UIActions {
  onSelectMode: (mode: GameModeId) => void;
  onMenuStepChange: (step: MenuStep) => void;
  onSelectTrack: (trackId: TrackId) => void;
  onSelectCharacter: (charId: CharacterId) => void;
  onSelectVehicle: (vehicleId: VehicleId) => void;
  onSelectDifficulty: (diff: DifficultyId) => void;
  onSelectQuality: (q: QualityId) => void;
  onSelectTouchSteerMode: (mode: TouchSteerMode) => void;
  onToggleAutoGas: (enabled: boolean) => void;
  onStartRace: () => void;
  onNextCupRound: () => void;
  onResume: () => void;
  onRestart: () => void;
  onConfirmRestart: () => void;
  onCancelRestart: () => void;
  onBackToMenu: () => void;
  onToggleMute: () => void;
  onMusicVol: (v: number) => void;
  onSfxVol: (v: number) => void;
  onPauseClick: () => void;
}

export class BekicotUI {
  private root: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private actions: UIActions;
  public touch: TouchInputState = {
    active: false,
    autoGas: true,
    left: false,
    right: false,
    steer: 0,
    analogSteer: false,
    gas: false,
    drift: false,
    brake: false,
    rearView: false,
    itemQueued: false,
  };

  // Cached DOM refs
  private loadingEl!: HTMLDivElement;
  private loadBarEl!: HTMLElement;
  private loadTextEl!: HTMLElement;
  private menuEl!: HTMLDivElement;
  private hudEl!: HTMLDivElement;
  private pauseEl!: HTMLDivElement;
  private resultEl!: HTMLDivElement;
  private helpEl!: HTMLDivElement;
  private settingsEl!: HTMLDivElement;
  private confirmRestartEl!: HTMLDivElement;
  private rotateOverlayEl!: HTMLDivElement;
  private stepHomeEl!: HTMLElement;
  private stepCharEl!: HTMLElement;
  private stepVehEl!: HTMLElement;
  private stepTrackEl!: HTMLElement;
  private stepCrumbsEl!: HTMLElement;
  private homeLoadoutEl!: HTMLElement;
  private charSpdEl!: HTMLElement;
  private charAccEl!: HTMLElement;
  private charDrfEl!: HTMLElement;
  private vehHeroIcoEl!: HTMLElement;
  private vehHeroNameEl!: HTMLElement;
  private vehHeroTagEl!: HTMLElement;
  private vehSpecialBadgeEl!: HTMLElement;
  private vehInfoCardEl!: HTMLElement;
  private vehDriverChipEl!: HTMLElement;
  private trackLoadoutChipEl!: HTMLElement;
  private trackSubtitleEl!: HTMLElement;
  private vehNextBtnEl!: HTMLButtonElement;
  private settingsMuteBtnEl!: HTMLButtonElement;
  private confirmRestartMsgEl!: HTMLElement;
  private countdownEl!: HTMLDivElement;
  private lapBannerEl!: HTMLDivElement;
  private wrongWayEl!: HTMLDivElement;
  private iceBadgeEl!: HTMLDivElement;
  private waterBadgeEl!: HTMLDivElement;
  private shockBadgeEl!: HTMLDivElement;
  private sporeBadgeEl!: HTMLDivElement;
  private lightningFlashEl!: HTMLDivElement;
  private boostVignetteEl!: HTMLDivElement;
  private toastEl!: HTMLDivElement;
  private barkEl!: HTMLDivElement;
  private barkAvatarEl!: HTMLElement;
  private barkNameEl!: HTMLElement;
  private barkTagEl!: HTMLElement;
  private barkTextEl!: HTMLElement;
  private personaCardEl!: HTMLElement;
  private personaIcoEl!: HTMLElement;
  private personaNameEl!: HTMLElement;
  private personaStyleEl!: HTMLElement;
  private personaEpithetEl!: HTMLElement;
  private personaQuoteEl!: HTMLElement;
  private minimapCanvas!: HTMLCanvasElement;
  private minimapCtx!: CanvasRenderingContext2D;

  private hudTrackBadgeEl!: HTMLElement;
  private hudLapEl!: HTMLElement;
  private hudPosEl!: HTMLElement;
  private hudTimeEl!: HTMLElement;
  private hudSpdEl!: HTMLElement;
  private hudItemIconEl!: HTMLElement;
  private hudItemNameEl!: HTMLElement;
  private hudItemChargesEl!: HTMLElement;
  private hudItemBoxEl!: HTMLElement;
  private boostFillEl!: HTMLElement;
  private boostLabelEl!: HTMLElement;
  private muteBtnEl!: HTMLButtonElement;
  private fsBtnEl!: HTMLButtonElement;
  private gpPillEl!: HTMLButtonElement;
  private menuGpHintEl!: HTMLElement;
  private controlsHintEl!: HTMLElement;
  private hudPauseBtnEl!: HTMLButtonElement;
  private touchWrapEl!: HTMLElement;
  private touchSteerPadEl!: HTMLElement;
  private touchLeftEl!: HTMLElement;
  private touchRightEl!: HTMLElement;
  private touchJoyBaseEl!: HTMLElement;
  private touchJoyKnobEl!: HTMLElement;
  private touchDriftBtnEl!: HTMLButtonElement;
  private touchBrakeBtnEl!: HTMLButtonElement;
  private touchGasBtnEl!: HTMLButtonElement;
  private touchItemBtnEl!: HTMLButtonElement;
  private touchRearBtnEl!: HTMLButtonElement;
  private menuTrackBadgeEl!: HTMLElement;
  private menuBestEl!: HTMLElement;
  private trackGridWrapEl!: HTMLElement;
  private cupInfoEl!: HTMLElement;
  private comboTitleEl!: HTMLElement;
  private comboDescEl!: HTMLElement;
  private comboSpdEl!: HTMLElement;
  private comboAccEl!: HTMLElement;
  private comboDrfEl!: HTMLElement;
  private startBtnEl!: HTMLButtonElement;
  private confettiEl!: HTMLDivElement;

  private inputMode: "keyboard" | "gamepad" | "touch" = "keyboard";
  private isTouchCapable = false;
  private isCountdownActive = false;
  private touchSteerMode: TouchSteerMode = "buttons";
  private gpConnected = false;
  private gpName = "";
  private gpLabels: GamepadButtonLabels = {
    confirm: "A",
    back: "B",
    item: "X",
    rear: "Y",
    gas: "RT / A",
    brake: "LT / B",
    drift: "LB / RB",
    start: "Start",
    select: "Back",
    tntDrop: "LT+X",
  };
  private currentMode: GameModeId = "arcade";
  private menuStep: MenuStep = "home";
  private isCupFinalResult = false;
  private gpFocusVisible = false;
  private gpFocusedEl: HTMLElement | null = null;
  private homeFocusIdx = 0; // 0=arcade, 1=cup, 2=settings, 3=help
  private trackFocusRow: "track" | "diff" | "start" = "start";
  private settingsFocusIdx = 0; // 0=qual, 1=music, 2=sfx, 3=mute, 4=close
  private pauseFocusIdx = 0;
  private resultFocusIdx = 0;
  private confirmFocusIdx = 1; // 0 = cancel, 1 = confirm
  private onPointerClearFocus: (() => void) | null = null;
  private onContextMenuBlock: ((e: Event) => void) | null = null;
  private onTouchWindowBlur: (() => void) | null = null;
  private onFsChange: (() => void) | null = null;
  private onOrientationResize: (() => void) | null = null;
  private portraitBlocked = false;
  private steerPointerId: number | null = null;
  private joyPointerId: number | null = null;
  private btnPointers = new Map<string, number>();

  private mapBounds = { minX: -120, maxX: 120, minZ: -100, maxZ: 70 };
  private trackPoints2D: { x: number; y: number }[] = [];
  private minimapBg: HTMLCanvasElement | null = null;
  private minimapTimer = 0;
  private hudCache = {
    lap: "",
    pos: "",
    time: "",
    spd: "",
    wrongWay: false,
    onIce: false,
    inWater: false,
    shocked: false,
    spored: false,
    boosting: false,
    itemIcon: "",
    itemName: "",
    itemCharges: "",
    itemClass: "",
    boostW: "",
    boostBg: "",
    boostLbl: "",
    boostCol: "",
  };
  private toastTimer = 0;
  private barkTimer = 0;
  private barkLockTimer = 0;
  private lapBannerTimer = 0;
  private lightningFlashTimer = 0;
  private lastScreen = "";

  constructor(container: HTMLElement, track: TrackSplineData, save: SaveData, actions: UIActions) {
    this.actions = actions;
    container.querySelector("#bk-ui-root")?.remove();
    document.querySelector("#bk-ui-style")?.remove();

    // Ensure Rogue UI container sits above canvas and NEVER lets Rogue Engine's ontouchstart.preventDefault() kill mobile taps!
    container.style.zIndex = "30";
    const appEl = document.getElementById("rogue-app");
    if (appEl) {
      appEl.ontouchstart = null;
      appEl.ontouchmove = null;
      appEl.ontouchend = null;
    }

    this.styleEl = document.createElement("style");
    this.styleEl.id = "bk-ui-style";
    this.styleEl.textContent = UI_CSS;
    document.head.appendChild(this.styleEl);

    this.root = document.createElement("div");
    this.root.id = "bk-ui-root";
    this.root.innerHTML = this.buildHTML(save);
    container.appendChild(this.root);

    this.bindRefs();
    this.isTouchCapable = isMobileTouchDevice();
    this.touch.active = this.isTouchCapable;
    this.touch.autoGas = save.autoGas;
    this.touchSteerMode = save.touchSteerMode;
    if (this.isTouchCapable) {
      this.inputMode = "touch";
      this.root.classList.add("bk-touch-mode");
    }
    this.setMinimapTrack(track);
    this.wireEvents();
    this.syncMenuSelection(save);
    this.syncTouchLayout();
    this.updateOrientationState();
  }

  private buildHTML(save: SaveData): string {
    const isCoarse = isMobileTouchDevice();

    const trackCards = TRACK_LIST.map(
      (t) => `
      <button class="bk-track-btn" data-track="${t.id}" type="button">
        <span class="bk-track-ico">${t.icon}</span>
        <span class="bk-track-nm">${t.name}</span>
      </button>`
    ).join("");

    const charCards = BEKICOT_CHARACTERS.map(
      (c) => `
      <button class="bk-pick-card bk-char-card" data-char="${c.id}" type="button">
        <span class="bk-pick-ico">${c.icon}</span>
        <span class="bk-pick-nm">${c.name}</span>
        <span class="bk-pick-trait">${c.shortTrait}</span>
      </button>`
    ).join("");

    const vehCards = BEKICOT_VEHICLES.map(
      (v) => `
      <button class="bk-pick-card bk-veh-card${v.special ? " bk-special-card" : ""}" data-veh="${v.id}" type="button">
        ${v.special ? `<span class="bk-sp-pill">★ SPECIAL</span>` : ""}
        <span class="bk-pick-ico">${v.icon}</span>
        <span class="bk-pick-nm">${v.name}</span>
        <span class="bk-pick-trait">${v.shortTrait}</span>
      </button>`
    ).join("");

    const diffBtns = (["easy", "normal", "hard"] as DifficultyId[])
      .map((id) => `<button class="bk-diff-btn" data-diff="${id}" type="button">${DIFFICULTIES[id].name}</button>`)
      .join("");

    const qualBtns: [QualityId, string][] = [["high", "Tinggi"], ["medium", "Sedang"], ["low", "Ringan"]];
    const qualHtml = qualBtns
      .map(([id, lbl]) => `<button class="bk-qual-btn" data-qual="${id}" type="button">${lbl}</button>`)
      .join("");

    return `
      <!-- LOADING OVERLAY -->
      <div id="bk-loading" class="bk-loading">
        <div class="bk-load-box">
          <div class="bk-logo-kicker">ROGUE ENGINE · BLENDER PBR · SEMI-REALISTIC</div>
          <h1 class="bk-logo" style="font-size:44px;">Crash <em>Bekicot</em></h1>
          <div class="bk-load-track"><div id="bk-load-bar" class="bk-load-bar"></div></div>
          <div id="bk-load-text" class="bk-load-text">Memuat 4 karakter Bekicot unik &amp; kart PBR...</div>
        </div>
      </div>

      <!-- MULTI-STEP CONSOLE MENU OVERLAY -->
      <div id="bk-menu" class="bk-overlay bk-hidden" data-step="home">
        <div class="bk-menu-top-bar">
          <div class="bk-top-left">
            <div class="bk-badge-track" id="bk-menu-track-badge">🏖️ Pantai Bekicot</div>
            <div class="bk-step-crumbs bk-hidden" id="bk-step-crumbs">
              <button class="bk-crumb" data-jump="character" type="button"><span>1</span> Karakter</button>
              <i class="bk-crumb-sep">›</i>
              <button class="bk-crumb" data-jump="vehicle" type="button"><span>2</span> Kendaraan</button>
              <i class="bk-crumb-sep">›</i>
              <button class="bk-crumb" data-jump="track" type="button"><span>3</span> Lintasan</button>
            </div>
          </div>
          <div class="bk-top-actions">
            <button id="bk-btn-gamepad" class="bk-icon-pill bk-gp-pill bk-hidden" type="button" title="Lihat tombol Gamepad">🎮 Gamepad</button>
            <button id="bk-btn-fs" class="bk-icon-pill ${isCoarse ? "" : "bk-hidden"}" type="button" title="Layar Penuh">⛶</button>
            <button id="bk-btn-settings" class="bk-icon-pill" type="button">⚙️ <span class="bk-pill-lbl">Pengaturan</span></button>
            <button id="bk-btn-help" class="bk-icon-pill" type="button">❓ <span class="bk-pill-lbl">Cara Main</span></button>
            <button id="bk-btn-mute" class="bk-icon-pill" type="button">${save.muted ? `🔇 <span class="bk-pill-lbl">Bisu</span>` : `🔊 <span class="bk-pill-lbl">Audio</span>`}</button>
          </div>
        </div>

        <!-- STEP 1: HOME / MENU UTAMA -->
        <div id="bk-step-home" class="bk-step bk-home-shell">
          <div class="bk-home-brand">
            <div class="bk-logo-kicker">ROGUE ENGINE · BLENDER PBR · SEMI-REALISTIC</div>
            <h1 class="bk-logo">Crash <em>Bekicot</em></h1>
            <p class="bk-home-sub">Balapan kart 3D Pulau Bekicot dengan 4 karakter berkepribadian unik, 6 kart custom (2 Special) &amp; 5 lintasan bioma.</p>
            <div class="bk-home-loadout" id="bk-home-loadout">🏁 Turbo + 🏎️ Aero Formula</div>
            <div class="bk-gp-menu-hint bk-hidden" id="bk-menu-gp-hint"></div>
          </div>

          <div class="bk-home-card">
            <button id="bk-home-arcade" class="bk-hero-mode-btn bk-hero-arcade" type="button">
              <span class="bk-hm-ico">🏁</span>
              <span class="bk-hm-text">
                <b>BALAP CEPAT</b>
                <small>Pilih karakter, kendaraan &amp; 1 dari ${TRACK_LIST.length} trek</small>
              </span>
              <span class="bk-hm-arr">▶</span>
            </button>
            <button id="bk-home-cup" class="bk-hero-mode-btn bk-hero-cup" type="button">
              <span class="bk-hm-ico">🏆</span>
              <span class="bk-hm-text">
                <b>KEJUARAAN PULAU</b>
                <small>Seri ${TRACK_LIST.length} trek beruntun · Raih piala juara</small>
              </span>
              <span class="bk-hm-arr">▶</span>
            </button>
            <div class="bk-home-sub-actions">
              <button id="bk-home-settings" class="bk-btn-ghost" type="button">⚙️ Pengaturan</button>
              <button id="bk-home-help" class="bk-btn-ghost" type="button">❓ Cara Main</button>
            </div>
          </div>
        </div>

        <!-- STEP 2: CTR-STYLE CAMERA-PAN CHARACTER STAGE -->
        <div id="bk-step-character" class="bk-step bk-carousel-step bk-hidden">
          <div class="bk-stage-banner">
            <span class="bk-stage-kicker" id="bk-char-stage-kicker">🔧 BENGKEL GRAND PRIX · GESER KAMERA ◀ ▶</span>
          </div>

          <button id="bk-char-prev" class="bk-arrow-btn bk-arrow-left" type="button" aria-label="Karakter Sebelumnya">◀</button>
          <button id="bk-char-next" class="bk-arrow-btn bk-arrow-right" type="button" aria-label="Karakter Berikutnya">▶</button>

          <div class="bk-dock">
            <div class="bk-persona-card bk-dock-card" id="bk-char-persona">
              <div class="bk-persona-head">
                <div class="bk-persona-ico" id="bk-persona-ico">🏁</div>
                <div>
                  <div class="bk-persona-top">
                    <span class="bk-persona-name" id="bk-persona-name">Turbo</span>
                    <span class="bk-persona-style" id="bk-persona-style">Energik · Pro Racer</span>
                  </div>
                  <div class="bk-persona-epithet" id="bk-persona-epithet">Si Juara Pantang Mundur</div>
                </div>
              </div>
              <div class="bk-persona-quote" id="bk-persona-quote">“Ayo gaspol! Nomor 7 nggak pernah kasih kendor!”</div>
              <div class="bk-stats bk-inline-stats">
                <div class="bk-stat-row"><span>SPD</span><div class="bk-bar-track"><div id="bk-char-spd" class="bk-bar-fill" style="width:60%;background:#38bdf8;"></div></div></div>
                <div class="bk-stat-row"><span>ACC</span><div class="bk-bar-track"><div id="bk-char-acc" class="bk-bar-fill" style="width:60%;background:#fb923c;"></div></div></div>
                <div class="bk-stat-row"><span>DRF</span><div class="bk-bar-track"><div id="bk-char-drf" class="bk-bar-fill" style="width:60%;background:#c084fc;"></div></div></div>
              </div>
            </div>

            <div class="bk-dock-right">
              <div class="bk-pick-grid" id="bk-char-grid">${charCards}</div>
              <div class="bk-step-nav">
                <button id="bk-char-back" class="bk-btn-ghost bk-nav-back" type="button">◀ Menu Utama (Esc)</button>
                <button id="bk-char-next-step" class="bk-btn-primary bk-nav-next" type="button">Pilih Kendaraan ▶ <span>(ENTER)</span></button>
              </div>
            </div>
          </div>
        </div>

        <!-- STEP 3: MOTORSPORT PIT GARAGE VEHICLE SELECT -->
        <div id="bk-step-vehicle" class="bk-step bk-carousel-step bk-hidden">
          <div class="bk-stage-banner">
            <span class="bk-stage-kicker">🔧 GARASI PIT STOP · GESER KAMERA ◀ ▶</span>
          </div>

          <button id="bk-veh-prev" class="bk-arrow-btn bk-arrow-left" type="button" aria-label="Kendaraan Sebelumnya">◀</button>
          <button id="bk-veh-next" class="bk-arrow-btn bk-arrow-right" type="button" aria-label="Kendaraan Berikutnya">▶</button>

          <div class="bk-dock">
            <div class="bk-dock-card bk-veh-info-card" id="bk-veh-info-card">
              <div class="bk-veh-chip-row">
                <div class="bk-veh-driver-chip" id="bk-veh-driver-chip">Pembalap: 🏁 Turbo</div>
                <div class="bk-veh-special-badge bk-hidden" id="bk-veh-special-badge">★ SPECIAL</div>
              </div>
              <div class="bk-persona-head" style="margin-bottom:4px;">
                <div class="bk-persona-ico bk-veh-ico-box" id="bk-veh-hero-ico">🏎️</div>
                <div>
                  <div class="bk-persona-name" id="bk-veh-hero-name">Aero Formula</div>
                  <div class="bk-persona-epithet" id="bk-veh-hero-tag">Chassis aerodinamis seimbang</div>
                </div>
              </div>
              <div class="bk-combo-mini-head">
                <span id="bk-combo-title">🏁 Turbo + 🏎️ Aero Formula</span>
                <small id="bk-combo-desc">Seimbang · Seimbang</small>
              </div>
              <div class="bk-stats bk-inline-stats">
                <div class="bk-stat-row"><span>SPD</span><div class="bk-bar-track"><div id="bk-combo-spd" class="bk-bar-fill" style="width:60%;background:#38bdf8;"></div></div></div>
                <div class="bk-stat-row"><span>ACC</span><div class="bk-bar-track"><div id="bk-combo-acc" class="bk-bar-fill" style="width:60%;background:#fb923c;"></div></div></div>
                <div class="bk-stat-row"><span>DRF</span><div class="bk-bar-track"><div id="bk-combo-drf" class="bk-bar-fill" style="width:60%;background:#c084fc;"></div></div></div>
              </div>
            </div>

            <div class="bk-dock-right">
              <div class="bk-pick-grid" id="bk-veh-grid">${vehCards}</div>
              <div class="bk-step-nav">
                <button id="bk-veh-back" class="bk-btn-ghost bk-nav-back" type="button">◀ Karakter (Esc)</button>
                <button id="bk-veh-next-step" class="bk-btn-primary bk-nav-next" type="button">Pilih Lintasan ▶ <span>(ENTER)</span></button>
              </div>
            </div>
          </div>
        </div>

        <!-- STEP 4: TRACK & DIFFICULTY (LIVE 3D TRACK PREVIEW) -->
        <div id="bk-step-track" class="bk-step bk-track-step bk-hidden">
          <div class="bk-dock bk-track-dock">
            <div class="bk-dock-card bk-track-left">
              <div id="bk-track-wrap">
                <div class="bk-section-title">Pilih Lintasan (Live 3D)</div>
                <div class="bk-track-grid">${trackCards}</div>
                <div class="bk-track-sub" id="bk-track-sub">Teluk Tropis · Mercusuar · Gapura Kapal</div>
              </div>
              <div id="bk-cup-info" class="bk-cup-info bk-hidden">
                <b>🏆 Seri Kejuaraan Pulau Bekicot (${TRACK_LIST.length} Ronde)</b>
                <span>🏖️ Pantai → 🍄 Rimba → 🌋 Kawah → ❄️ Salju → 🌉 Ngarai · Poin 9 · 6 · 3 · 1</span>
              </div>
              <div class="bk-record-pill" id="bk-menu-best" style="margin-top:7px;">🏆 Rekor Terbaik: --:--.-</div>
            </div>

            <div class="bk-dock-right bk-track-right">
              <div class="bk-track-loadout-chip" id="bk-track-loadout-chip">🏁 Turbo + 🏎️ Aero Formula</div>
              <div class="bk-section-title" style="margin-top:6px;">Tingkat Kesulitan</div>
              <div class="bk-diff-row" id="bk-diff-row">${diffBtns}</div>
              <div class="bk-step-nav" style="margin-top:8px;">
                <button id="bk-track-back" class="bk-btn-ghost bk-nav-back" type="button">◀ Kendaraan (Esc)</button>
                <button id="bk-btn-start" class="bk-btn-primary bk-nav-next" type="button">🏁 MULAI BALAPAN <span>(ENTER)</span></button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- SETTINGS MODAL -->
      <div id="bk-settings" class="bk-modal bk-hidden">
        <div class="bk-modal-card bk-settings-card">
          <h2>⚙️ PENGATURAN</h2>
          <div class="bk-section-title" style="text-align:left;margin-top:10px;">Kualitas Grafis</div>
          <div class="bk-diff-row" id="bk-qual-row">${qualHtml}</div>
          <div class="bk-section-title" style="text-align:left;margin-top:10px;">Kontrol Sentuh (Mobile)</div>
          <div class="bk-row-2col bk-mobile-cfg-row">
            <div class="bk-diff-row bk-2col-row" id="bk-tsteer-row">
              <button class="bk-tsteer-btn" data-tsteer="buttons" type="button">◀ ▶ Panah</button>
              <button class="bk-tsteer-btn" data-tsteer="joystick" type="button">🕹️ Joystick</button>
            </div>
            <div class="bk-diff-row bk-2col-row" id="bk-autogas-row">
              <button class="bk-autogas-btn" data-autogas="1" type="button">⚡ Auto-Gas</button>
              <button class="bk-autogas-btn" data-autogas="0" type="button">🦶 Manual</button>
            </div>
          </div>
          <div class="bk-vol-row bk-settings-vol">
            <label id="bk-vol-music-wrap">🎵 Musik <input id="bk-vol-music" type="range" min="0" max="100" value="${Math.round(save.musicVol * 100)}"></label>
            <label id="bk-vol-sfx-wrap">🔊 SFX <input id="bk-vol-sfx" type="range" min="0" max="100" value="${Math.round(save.sfxVol * 100)}"></label>
          </div>
          <button id="bk-settings-mute" class="bk-btn-ghost" type="button">${save.muted ? "🔇 Audio: Bisu (Klik Aktifkan)" : "🔊 Audio: Aktif (Klik Bisukan)"}</button>
          <button id="bk-settings-close" class="bk-btn-primary" type="button">✓ Simpan &amp; Tutup</button>
        </div>
      </div>

      <!-- IN-RACE HUD -->
      <div id="bk-hud" class="bk-hud bk-hidden">
        <div id="bk-boost-vignette" class="bk-boost-vignette"></div>
        <div id="bk-lightning-flash" class="bk-lightning-flash"></div>
        <div class="bk-hud-top">
          <div class="bk-pill bk-pill-track" id="bk-hud-track">🏖️ Pantai Bekicot</div>
          <div class="bk-pill bk-pill-lap" id="bk-hud-lap">LAP 1/4</div>
          <div class="bk-pill bk-pill-pos" id="bk-hud-pos">POS 1/4</div>
          <div class="bk-pill bk-pill-time" id="bk-hud-time">0:00.0</div>
          <button id="bk-hud-pause" class="bk-pill bk-pill-btn" type="button">⏸ Jeda (Esc)</button>
        </div>

        <div id="bk-item-box" class="bk-item-box">
          <span id="bk-item-charges" class="bk-item-charges bk-hidden">×3</span>
          <div id="bk-item-icon" class="bk-item-icon">—</div>
          <div id="bk-item-name" class="bk-item-name">ITEM KOSONG</div>
        </div>

        <canvas id="bk-minimap" width="166" height="166"></canvas>

        <div id="bk-ice-badge" class="bk-ice-badge bk-hidden">❄️ ZONA ES LICIN · DRIFT 2×</div>
        <div id="bk-water-badge" class="bk-water-badge bk-hidden">💦 ARUNG AIR · BOOST UNTUK MELUNCUR!</div>
        <div id="bk-shock-badge" class="bk-shock-badge bk-hidden">⛈️ TERSENGAT PETIR · KECEPATAN TURUN!</div>
        <div id="bk-spore-badge" class="bk-spore-badge bk-hidden">🍄 SPORA JAMUR · KECEPATAN TURUN!</div>
        <div id="bk-wrongway" class="bk-wrongway bk-hidden">↩ SALAH ARAH!<small>PUTAR BALIK!</small></div>
        <div id="bk-countdown" class="bk-countdown bk-hidden">3</div>
        <div id="bk-lap-banner" class="bk-lap-banner bk-hidden"></div>

        <div class="bk-speed-panel">
          <div class="bk-spd-num" id="bk-hud-spd">0</div>
          <div class="bk-spd-unit">KM/H</div>
          <div class="bk-boost-bar"><div id="bk-boost-fill" class="bk-boost-fill"></div></div>
          <div id="bk-boost-label" class="bk-boost-label">DRIFT (SPASI)</div>
        </div>

        <div id="bk-bark" class="bk-bark">
          <div id="bk-bark-avatar" class="bk-bark-avatar">🏁</div>
          <div class="bk-bark-body">
            <div class="bk-bark-head">
              <span id="bk-bark-name" class="bk-bark-name">Turbo</span>
              <span id="bk-bark-tag" class="bk-bark-tag bk-hidden">RIVAL</span>
            </div>
            <div id="bk-bark-text" class="bk-bark-text">GASPOL!</div>
          </div>
        </div>

        <div id="bk-controls-hint" class="bk-controls-hint ${isCoarse ? "bk-hidden" : ""}">
          <b>WASD / Panah</b> Stir · <b>Spasi</b> Drift &amp; Air Trick · <b>E</b> Item · <b>C</b> Spion · <b>R</b> Ulang · <b>M</b> Bisu
        </div>

        <div class="bk-touch-wrap ${isCoarse ? "" : "bk-hidden"}" id="bk-touch-wrap">
          <div class="bk-touch-left">
            <div class="bk-t-steer-pad" id="bk-t-steer-pad" aria-label="Stir Kiri dan Kanan">
              <div class="bk-t-dir" id="bk-t-left">◀</div>
              <div class="bk-t-dir-sep"></div>
              <div class="bk-t-dir" id="bk-t-right">▶</div>
            </div>
            <div class="bk-t-joy-base bk-hidden" id="bk-t-joystick" aria-label="Joystick Stir Analog">
              <div class="bk-t-joy-ring"></div>
              <div class="bk-t-joy-knob" id="bk-t-joy-knob"></div>
            </div>
          </div>
          <div class="bk-touch-right">
            <div class="bk-touch-right-top">
              <button id="bk-t-rear" class="bk-t-btn bk-t-rear" type="button" aria-label="Spion Belakang">👁️<small>SPION</small></button>
              <button id="bk-t-item" class="bk-t-btn bk-t-item" type="button" aria-label="Pakai Item"><span class="bk-ti-ico">🎁</span><small>ITEM</small></button>
            </div>
            <div class="bk-touch-right-bot">
              <button id="bk-t-brake" class="bk-t-btn bk-t-brake" type="button">REM</button>
              <button id="bk-t-gas" class="bk-t-btn bk-t-gas bk-hidden" type="button">GAS</button>
              <button id="bk-t-drift" class="bk-t-btn bk-t-drift" type="button"><span>DRIFT</span><small>TRICK</small></button>
            </div>
          </div>
        </div>
      </div>

      <!-- PAUSE MODAL -->
      <div id="bk-pause" class="bk-modal bk-hidden">
        <div class="bk-modal-card">
          <h2>⏸ JEDA BALAPAN</h2>
          <div class="bk-vol-row" style="margin:12px 0;">
            <label id="bk-p-music-wrap">🎵 Musik <input id="bk-p-music" type="range" min="0" max="100" value="${Math.round(save.musicVol * 100)}"></label>
            <label id="bk-p-sfx-wrap">🔊 SFX <input id="bk-p-sfx" type="range" min="0" max="100" value="${Math.round(save.sfxVol * 100)}"></label>
          </div>
          <button id="bk-p-resume" class="bk-btn-primary" type="button">▶ Lanjut Balapan</button>
          <button id="bk-p-fs" class="bk-btn-ghost ${isCoarse ? "" : "bk-hidden"}" type="button">⛶ Layar Penuh</button>
          <button id="bk-p-restart" class="bk-btn-ghost" type="button">↻ Ulangi Balapan (R)</button>
          <button id="bk-p-menu" class="bk-btn-ghost" type="button">🏠 Kembali ke Menu</button>
        </div>
      </div>

      <!-- RESULT / PODIUM & CUP STANDINGS MODAL -->
      <div id="bk-result" class="bk-modal bk-hidden">
        <div id="bk-confetti" class="bk-confetti"></div>
        <div class="bk-modal-card bk-result-card">
          <div id="bk-res-kicker" class="bk-res-kicker">PANTAI BEKICOT · 4 LAP</div>
          <h2 id="bk-res-title">🏆 JUARA 1!</h2>
          <div id="bk-res-badge" class="bk-res-badge bk-hidden">✨ REKOR BARU!</div>
          <div id="bk-res-quote" class="bk-res-quote"></div>
          <div class="bk-res-panels">
            <div>
              <div class="bk-sub-label">Hasil Ronde</div>
              <div id="bk-res-rows" class="bk-res-rows"></div>
            </div>
            <div id="bk-cup-standings-wrap" class="bk-hidden">
              <div class="bk-sub-label">Klasemen Kejuaraan</div>
              <div id="bk-cup-rows" class="bk-res-rows"></div>
            </div>
          </div>
          <div class="bk-res-actions">
            <button id="bk-r-next" class="bk-btn-primary bk-hidden" type="button">▶ Ronde Berikutnya (ENTER)</button>
            <button id="bk-r-again" class="bk-btn-primary" type="button">↻ Balapan Lagi (R)</button>
            <button id="bk-r-menu" class="bk-btn-ghost" type="button">🏠 Menu Utama</button>
          </div>
        </div>
      </div>

      <!-- HELP MODAL -->
      <div id="bk-help" class="bk-modal bk-hidden">
        <div class="bk-modal-card bk-help-card">
          <h2>❓ Cara Main Crash Bekicot</h2>
          <ul>
            <li><b>Start Boost:</b> Tekan <b>W / ↑</b> tepat saat hitungan <b>1</b>. Terlalu awal membuat mesin banjir!</li>
            <li><b>Drift 3-Tier:</b> Tahan <b>Spasi</b> sambil belok lalu setir balik agar cepat penuh: <span style="color:#38bdf8;font-weight:700;">Biru</span> → <span style="color:#fb923c;font-weight:700;">Oranye</span> → <span style="color:#c084fc;font-weight:700;">Ungu</span>. Lepas Spasi untuk turbo!</li>
            <li><b>Air Trick 360°:</b> Saat melayang dari ramp ski-jump, tekan <b>Spasi</b> di udara untuk putaran &amp; Trick Boost saat mendarat.</li>
            <li><b>7 Item Tempur (E):</b> ⚡ Boost, 🔥 <b>Turbo ×3</b> (3 kali pakai), 🚀 Misil Pencari, 🧨 <b>Bom TNT</b> (<b>E</b> lempar ke depan · <b>S+E</b> taruh di belakang!), 🛢️ Minyak, 🛡️ Perisai Plasma, dan ⛈️ <b>Badai Petir</b> (sambar &amp; lambatkan semua rival!).</li>
            <li><b>Zona Es (Puncak Salju):</b> Grip lebih licin, tapi pengisian Drift <b>2× lebih cepat</b>!</li>
            <li><b>Ngarai Tirta (Trek Panjang):</b> Lintasi Jembatan Gantung &amp; Viaduk Batu, Terowongan Gua &amp; Terowongan Bawah Air, serta Zona Arung Air (pakai Boost agar meluncur tanpa hambatan air!).</li>
            <li><b>Spion Belakang (C / Q):</b> Tahan untuk melihat rival atau misil yang mengejar di belakangmu.</li>
            <li><b>🎮 Gamepad / Controller:</b> <b>Left Stick / D-Pad</b> Stir &amp; Navigasi Menu · <b>RT / A</b> (R2 / ✕) Gas · <b>LT / B</b> (L2 / ○) Rem · <b>LB / RB</b> (L1 / R1) Drift &amp; Air Trick · <b>X</b> (□) Item (<b>LT+X</b> taruh TNT di belakang) · <b>Y</b> (△) Spion · <b>Start</b> Jeda · <b>Back</b> Ulangi. <i>(Jika gamepad sudah tercolok namun belum terdeteksi, tekan tombol apa saja di gamepad agar browser mengenalinya.)</i></li>
            <li><b>📱 Kontrol Mobile / Layar Sentuh:</b> Geser jari di pad <b>◀ ▶</b> (atau pilih <b>Joystick Analog</b> di Pengaturan) untuk stir · <b>Auto-Gas</b> aktif otomatis saat balapan (bisa diubah ke Manual) · Saat hitungan mundur <b>1</b>, tap tombol <b>🚀 START!</b> untuk Start Boost · Tahan <b>DRIFT</b> untuk drift &amp; Air Trick 360° · Tap <b>ITEM</b> (atau kotak item atas) untuk menembak (tahan <b>REM + ITEM</b> untuk taruh TNT di belakang) · Tahan <b>👁️ SPION</b> untuk melihat belakang · Geser kiri/kanan pada panggung 3D untuk ganti karakter/kart.</li>
          </ul>
          <button id="bk-help-close" class="bk-btn-primary" type="button">Siap Balapan!</button>
        </div>
      </div>

      <!-- GLOBAL TOAST (visible across Menu, Racing, Pause & Results!) -->
      <div id="bk-toast" class="bk-toast"></div>

      <!-- RESTART CONFIRM MODAL -->
      <div id="bk-confirm-restart" class="bk-modal bk-confirm-modal bk-hidden" role="alertdialog" aria-modal="true">
        <div class="bk-modal-card bk-confirm-card">
          <h2>↻ Ulangi Balapan?</h2>
          <p id="bk-cr-msg" class="bk-confirm-msg">Yakin ingin mengulang balapan dari awal? Progres lap saat ini akan direset.</p>
          <div class="bk-confirm-actions">
            <button id="bk-cr-no" class="bk-btn-ghost" type="button">Batal (Esc)</button>
            <button id="bk-cr-yes" class="bk-btn-primary" type="button">↻ Ya, Ulangi (Enter)</button>
          </div>
        </div>
      </div>

      <!-- MOBILE LANDSCAPE ENFORCEMENT OVERLAY -->
      <div id="bk-rotate-overlay" class="bk-rotate-overlay bk-hidden" role="dialog" aria-modal="true">
        <div class="bk-rotate-card">
          <div class="bk-rotate-icon" aria-hidden="true">
            <div class="bk-phone-frame"><span></span></div>
          </div>
          <h2>Putar HP ke Mode Landscape</h2>
          <p><b>Crash Bekicot</b> dirancang dalam mode layar mendatar (<b>landscape</b>) agar lintasan 3D dan kontrol sentuh lebih lega.</p>
          <button id="bk-rotate-fs" class="bk-btn-primary" type="button">⛶ Buka Mode Landscape (Layar Penuh)</button>
        </div>
      </div>
    `;
  }

  private bindRefs() {
    this.loadingEl = this.root.querySelector("#bk-loading")!;
    this.loadBarEl = this.root.querySelector("#bk-load-bar")!;
    this.loadTextEl = this.root.querySelector("#bk-load-text")!;
    this.menuEl = this.root.querySelector("#bk-menu")!;
    this.hudEl = this.root.querySelector("#bk-hud")!;
    this.pauseEl = this.root.querySelector("#bk-pause")!;
    this.resultEl = this.root.querySelector("#bk-result")!;
    this.helpEl = this.root.querySelector("#bk-help")!;
    this.settingsEl = this.root.querySelector("#bk-settings")!;
    this.confirmRestartEl = this.root.querySelector("#bk-confirm-restart")!;
    this.rotateOverlayEl = this.root.querySelector("#bk-rotate-overlay")!;
    this.stepHomeEl = this.root.querySelector("#bk-step-home")!;
    this.stepCharEl = this.root.querySelector("#bk-step-character")!;
    this.stepVehEl = this.root.querySelector("#bk-step-vehicle")!;
    this.stepTrackEl = this.root.querySelector("#bk-step-track")!;
    this.stepCrumbsEl = this.root.querySelector("#bk-step-crumbs")!;
    this.homeLoadoutEl = this.root.querySelector("#bk-home-loadout")!;
    this.charSpdEl = this.root.querySelector("#bk-char-spd")!;
    this.charAccEl = this.root.querySelector("#bk-char-acc")!;
    this.charDrfEl = this.root.querySelector("#bk-char-drf")!;
    this.vehHeroIcoEl = this.root.querySelector("#bk-veh-hero-ico")!;
    this.vehHeroNameEl = this.root.querySelector("#bk-veh-hero-name")!;
    this.vehHeroTagEl = this.root.querySelector("#bk-veh-hero-tag")!;
    this.vehSpecialBadgeEl = this.root.querySelector("#bk-veh-special-badge")!;
    this.vehInfoCardEl = this.root.querySelector("#bk-veh-info-card")!;
    this.vehDriverChipEl = this.root.querySelector("#bk-veh-driver-chip")!;
    this.trackLoadoutChipEl = this.root.querySelector("#bk-track-loadout-chip")!;
    this.trackSubtitleEl = this.root.querySelector("#bk-track-sub")!;
    this.vehNextBtnEl = this.root.querySelector("#bk-veh-next-step")!;
    this.settingsMuteBtnEl = this.root.querySelector("#bk-settings-mute")!;
    this.confirmRestartMsgEl = this.root.querySelector("#bk-cr-msg")!;
    this.countdownEl = this.root.querySelector("#bk-countdown")!;
    this.lapBannerEl = this.root.querySelector("#bk-lap-banner")!;
    this.wrongWayEl = this.root.querySelector("#bk-wrongway")!;
    this.iceBadgeEl = this.root.querySelector("#bk-ice-badge")!;
    this.waterBadgeEl = this.root.querySelector("#bk-water-badge")!;
    this.shockBadgeEl = this.root.querySelector("#bk-shock-badge")!;
    this.sporeBadgeEl = this.root.querySelector("#bk-spore-badge")!;
    this.lightningFlashEl = this.root.querySelector("#bk-lightning-flash")!;
    this.boostVignetteEl = this.root.querySelector("#bk-boost-vignette")!;
    this.toastEl = this.root.querySelector("#bk-toast")!;
    this.barkEl = this.root.querySelector("#bk-bark")!;
    this.barkAvatarEl = this.root.querySelector("#bk-bark-avatar")!;
    this.barkNameEl = this.root.querySelector("#bk-bark-name")!;
    this.barkTagEl = this.root.querySelector("#bk-bark-tag")!;
    this.barkTextEl = this.root.querySelector("#bk-bark-text")!;
    this.personaCardEl = this.root.querySelector("#bk-char-persona")!;
    this.personaIcoEl = this.root.querySelector("#bk-persona-ico")!;
    this.personaNameEl = this.root.querySelector("#bk-persona-name")!;
    this.personaStyleEl = this.root.querySelector("#bk-persona-style")!;
    this.personaEpithetEl = this.root.querySelector("#bk-persona-epithet")!;
    this.personaQuoteEl = this.root.querySelector("#bk-persona-quote")!;
    this.minimapCanvas = this.root.querySelector("#bk-minimap")!;
    this.minimapCtx = this.minimapCanvas.getContext("2d")!;

    this.hudTrackBadgeEl = this.root.querySelector("#bk-hud-track")!;
    this.hudLapEl = this.root.querySelector("#bk-hud-lap")!;
    this.hudPosEl = this.root.querySelector("#bk-hud-pos")!;
    this.hudTimeEl = this.root.querySelector("#bk-hud-time")!;
    this.hudSpdEl = this.root.querySelector("#bk-hud-spd")!;
    this.hudItemIconEl = this.root.querySelector("#bk-item-icon")!;
    this.hudItemNameEl = this.root.querySelector("#bk-item-name")!;
    this.hudItemChargesEl = this.root.querySelector("#bk-item-charges")!;
    this.hudItemBoxEl = this.root.querySelector("#bk-item-box")!;
    this.boostFillEl = this.root.querySelector("#bk-boost-fill")!;
    this.boostLabelEl = this.root.querySelector("#bk-boost-label")!;
    this.muteBtnEl = this.root.querySelector("#bk-btn-mute")!;
    this.fsBtnEl = this.root.querySelector("#bk-btn-fs")!;
    this.gpPillEl = this.root.querySelector("#bk-btn-gamepad")!;
    this.menuGpHintEl = this.root.querySelector("#bk-menu-gp-hint")!;
    this.controlsHintEl = this.root.querySelector("#bk-controls-hint")!;
    this.hudPauseBtnEl = this.root.querySelector("#bk-hud-pause")!;
    this.touchWrapEl = this.root.querySelector("#bk-touch-wrap")!;
    this.touchSteerPadEl = this.root.querySelector("#bk-t-steer-pad")!;
    this.touchLeftEl = this.root.querySelector("#bk-t-left")!;
    this.touchRightEl = this.root.querySelector("#bk-t-right")!;
    this.touchJoyBaseEl = this.root.querySelector("#bk-t-joystick")!;
    this.touchJoyKnobEl = this.root.querySelector("#bk-t-joy-knob")!;
    this.touchDriftBtnEl = this.root.querySelector("#bk-t-drift")!;
    this.touchBrakeBtnEl = this.root.querySelector("#bk-t-brake")!;
    this.touchGasBtnEl = this.root.querySelector("#bk-t-gas")!;
    this.touchItemBtnEl = this.root.querySelector("#bk-t-item")!;
    this.touchRearBtnEl = this.root.querySelector("#bk-t-rear")!;
    this.menuTrackBadgeEl = this.root.querySelector("#bk-menu-track-badge")!;
    this.menuBestEl = this.root.querySelector("#bk-menu-best")!;
    this.trackGridWrapEl = this.root.querySelector("#bk-track-wrap")!;
    this.cupInfoEl = this.root.querySelector("#bk-cup-info")!;
    this.comboTitleEl = this.root.querySelector("#bk-combo-title")!;
    this.comboDescEl = this.root.querySelector("#bk-combo-desc")!;
    this.comboSpdEl = this.root.querySelector("#bk-combo-spd")!;
    this.comboAccEl = this.root.querySelector("#bk-combo-acc")!;
    this.comboDrfEl = this.root.querySelector("#bk-combo-drf")!;
    this.startBtnEl = this.root.querySelector("#bk-btn-start")!;
    this.confettiEl = this.root.querySelector("#bk-confetti")!;
  }

  public setLoadingProgress(pct: number, label: string) {
    this.loadBarEl.style.width = `${pct}%`;
    this.loadTextEl.textContent = `${label} (${pct}%)`;
  }

  public hideLoading() {
    this.loadingEl.classList.add("bk-hidden");
  }

  public setMinimapTrack(track: TrackSplineData) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of track.pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 22;
    this.mapBounds = { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
    this.trackPoints2D = track.pts.map((p) => this.worldToMap(p.x, p.z));
    this.hudTrackBadgeEl.textContent = `${track.def.icon} ${track.def.name}`;

    // Pre-bake static track outline onto offscreen canvas ONCE (eliminates 200-segment Canvas2D stroke every frame!)
    if (!this.minimapBg) {
      this.minimapBg = document.createElement("canvas");
      this.minimapBg.width = this.minimapCanvas.width;
      this.minimapBg.height = this.minimapCanvas.height;
    }
    const bctx = this.minimapBg.getContext("2d")!;
    bctx.clearRect(0, 0, this.minimapBg.width, this.minimapBg.height);
    if (this.trackPoints2D.length > 2) {
      bctx.save();
      bctx.beginPath();
      bctx.moveTo(this.trackPoints2D[0].x, this.trackPoints2D[0].y);
      for (let i = 1; i < this.trackPoints2D.length; i++) bctx.lineTo(this.trackPoints2D[i].x, this.trackPoints2D[i].y);
      bctx.closePath();
      bctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
      bctx.lineWidth = 10;
      bctx.lineJoin = "round";
      bctx.stroke();
      bctx.strokeStyle = "#e2e8f0";
      bctx.lineWidth = 5;
      bctx.stroke();
      const s = this.trackPoints2D[0];
      bctx.fillStyle = "#fde047";
      bctx.beginPath();
      bctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    }
    this.minimapTimer = 99;
  }

  private worldToMap(x: number, z: number): { x: number; y: number } {
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const spanX = this.mapBounds.maxX - this.mapBounds.minX;
    const spanZ = this.mapBounds.maxZ - this.mapBounds.minZ;
    const span = Math.max(spanX, spanZ);
    const ox = (w - (spanX / span) * (w - 22)) * 0.5;
    const oy = (h - (spanZ / span) * (h - 22)) * 0.5;
    return {
      x: ox + ((x - this.mapBounds.minX) / span) * (w - 22),
      y: oy + ((z - this.mapBounds.minZ) / span) * (h - 22),
    };
  }

  private wireEvents() {
    // Home step buttons -> select mode & advance to CTR Character Select!
    this.root.querySelector("#bk-home-arcade")?.addEventListener("click", () => {
      this.actions.onSelectMode("arcade");
      this.setMenuStep("character", true);
    });
    this.root.querySelector("#bk-home-cup")?.addEventListener("click", () => {
      this.actions.onSelectMode("cup");
      this.setMenuStep("character", true);
    });
    this.root.querySelector("#bk-home-settings")?.addEventListener("click", () => this.setSettingsOpen(true));
    this.root.querySelector("#bk-home-help")?.addEventListener("click", () => this.setHelpOpen(true));

    // Top step breadcrumbs
    this.root.querySelectorAll<HTMLButtonElement>(".bk-crumb").forEach((btn) => {
      btn.addEventListener("click", () => {
        const jump = btn.dataset.jump as MenuStep;
        if (jump) this.setMenuStep(jump, true);
      });
    });

    // Character Carousel arrows & navigation
    this.root.querySelector("#bk-char-prev")?.addEventListener("click", () => this.cycleCharacter(-1));
    this.root.querySelector("#bk-char-next")?.addEventListener("click", () => this.cycleCharacter(1));
    this.root.querySelector("#bk-char-back")?.addEventListener("click", () => this.setMenuStep("home", true));
    this.root.querySelector("#bk-char-next-step")?.addEventListener("click", () => this.setMenuStep("vehicle", true));

    // Vehicle Garage Carousel arrows & navigation
    this.root.querySelector("#bk-veh-prev")?.addEventListener("click", () => this.cycleVehicle(-1));
    this.root.querySelector("#bk-veh-next")?.addEventListener("click", () => this.cycleVehicle(1));
    this.root.querySelector("#bk-veh-back")?.addEventListener("click", () => this.setMenuStep("character", true));
    this.root.querySelector("#bk-veh-next-step")?.addEventListener("click", () => this.setMenuStep("track", true));

    // Track step navigation
    this.root.querySelector("#bk-track-back")?.addEventListener("click", () => this.setMenuStep("vehicle", true));

    this.root.querySelectorAll<HTMLButtonElement>(".bk-track-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.dataset.track as TrackId;
        if (tid) this.actions.onSelectTrack(tid);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>(".bk-char-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.char as CharacterId;
        if (id) this.actions.onSelectCharacter(id);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>(".bk-veh-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.veh as VehicleId;
        if (id) this.actions.onSelectVehicle(id);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>(".bk-diff-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const diff = btn.dataset.diff as DifficultyId;
        if (diff) this.actions.onSelectDifficulty(diff);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>(".bk-qual-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = btn.dataset.qual as QualityId;
        if (q) this.actions.onSelectQuality(q);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>(".bk-tsteer-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.tsteer as TouchSteerMode;
        if (mode) this.actions.onSelectTouchSteerMode(mode);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>(".bk-autogas-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const enabled = btn.dataset.autogas === "1";
        this.actions.onToggleAutoGas(enabled);
      });
    });

    this.root.querySelector("#bk-btn-start")?.addEventListener("click", () => this.actions.onStartRace());
    this.root.querySelector("#bk-btn-mute")?.addEventListener("click", () => this.actions.onToggleMute());
    this.root.querySelector("#bk-btn-fs")?.addEventListener("click", () => this.toggleFullscreen());
    this.root.querySelector("#bk-p-fs")?.addEventListener("click", () => this.toggleFullscreen());
    this.root.querySelector("#bk-rotate-fs")?.addEventListener("click", () => this.enterLandscapeFullscreen());
    this.root.querySelector("#bk-btn-settings")?.addEventListener("click", () => this.setSettingsOpen(true));
    this.root.querySelector("#bk-settings-mute")?.addEventListener("click", () => this.actions.onToggleMute());
    this.root.querySelector("#bk-settings-close")?.addEventListener("click", () => this.setSettingsOpen(false));
    this.root.querySelector("#bk-btn-gamepad")?.addEventListener("click", () => this.setHelpOpen(true));
    this.root.querySelector("#bk-btn-help")?.addEventListener("click", () => this.setHelpOpen(true));
    this.root.querySelector("#bk-help-close")?.addEventListener("click", () => this.setHelpOpen(false));
    this.root.querySelector("#bk-hud-pause")?.addEventListener("click", () => this.actions.onPauseClick());

    // Prevent long-press mobile context menus across the game overlay
    this.onContextMenuBlock = (e: Event) => {
      e.preventDefault();
    };
    this.root.addEventListener("contextmenu", this.onContextMenuBlock);

    this.onPointerClearFocus = (e?: PointerEvent) => {
      if (this.gpFocusVisible) this.clearGamepadFocus();
      if (e && e.pointerType === "touch") {
        this.enableTouchMode();
      }
    };
    this.root.addEventListener("pointerdown", this.onPointerClearFocus as EventListener, { passive: true });

    this.onTouchWindowBlur = () => this.clearTouchInput();
    window.addEventListener("blur", this.onTouchWindowBlur);

    this.onFsChange = () => {
      this.syncFullscreenButton();
      this.updateOrientationState();
    };
    document.addEventListener("fullscreenchange", this.onFsChange);
    this.syncFullscreenButton();

    this.onOrientationResize = () => {
      this.updateOrientationState();
    };
    window.addEventListener("resize", this.onOrientationResize, { passive: true });
    window.addEventListener("orientationchange", this.onOrientationResize, { passive: true });

    this.root.querySelector("#bk-p-resume")?.addEventListener("click", () => this.actions.onResume());
    this.root.querySelector("#bk-p-restart")?.addEventListener("click", () => this.actions.onRestart());
    this.root.querySelector("#bk-p-menu")?.addEventListener("click", () => this.actions.onBackToMenu());
    this.root.querySelector("#bk-r-next")?.addEventListener("click", () => this.actions.onNextCupRound());
    this.root.querySelector("#bk-r-again")?.addEventListener("click", () => this.actions.onRestart());
    this.root.querySelector("#bk-r-menu")?.addEventListener("click", () => this.actions.onBackToMenu());
    this.root.querySelector("#bk-cr-yes")?.addEventListener("click", () => this.actions.onConfirmRestart());
    this.root.querySelector("#bk-cr-no")?.addEventListener("click", () => this.actions.onCancelRestart());

    const bindVol = (id: string, cb: (v: number) => void, mirrorId: string) => {
      const el = this.root.querySelector<HTMLInputElement>(id);
      const mirror = this.root.querySelector<HTMLInputElement>(mirrorId);
      el?.addEventListener("input", () => {
        const v = Number(el.value) / 100;
        if (mirror) mirror.value = el.value;
        cb(v);
      });
    };
    bindVol("#bk-vol-music", (v) => this.actions.onMusicVol(v), "#bk-p-music");
    bindVol("#bk-p-music", (v) => this.actions.onMusicVol(v), "#bk-vol-music");
    bindVol("#bk-vol-sfx", (v) => this.actions.onSfxVol(v), "#bk-p-sfx");
    bindVol("#bk-p-sfx", (v) => this.actions.onSfxVol(v), "#bk-vol-sfx");

    // Swipe Left/Right on 3D Character & Vehicle Showcase stages for natural mobile browsing!
    const bindStageSwipe = (el: HTMLElement, onSwipe: (dir: number) => void) => {
      let startX = 0;
      let startY = 0;
      let swipeId: number | null = null;
      let fired = false;
      el.addEventListener("pointerdown", (e: PointerEvent) => {
        if (e.pointerType !== "touch") return;
        const target = e.target as HTMLElement | null;
        if (target && target.closest("button, input, .bk-dock")) return;
        swipeId = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        fired = false;
      });
      el.addEventListener("pointermove", (e: PointerEvent) => {
        if (swipeId !== e.pointerId || fired) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          fired = true;
          onSwipe(dx < 0 ? 1 : -1);
        }
      });
      const reset = (e: PointerEvent) => {
        if (swipeId === e.pointerId) swipeId = null;
      };
      el.addEventListener("pointerup", reset);
      el.addEventListener("pointercancel", reset);
    };
    bindStageSwipe(this.stepCharEl, (dir) => this.cycleCharacter(dir));
    bindStageSwipe(this.stepVehEl, (dir) => this.cycleVehicle(dir));

    // --- PRO MULTI-TOUCH RACING CONTROLS ---
    // 1A. Slide-friendly unified Left/Right Steering Pad (supports sliding thumb smoothly without lifting!)
    const updateSteerPad = (clientX: number) => {
      const rect = this.touchSteerPadEl.getBoundingClientRect();
      const mid = rect.left + rect.width * 0.5;
      const isRight = clientX >= mid;
      this.touch.left = !isRight;
      this.touch.right = isRight;
      this.touch.steer = isRight ? 1 : -1;
      this.touch.analogSteer = false;
      this.touchLeftEl.classList.toggle("pressed", !isRight);
      this.touchRightEl.classList.toggle("pressed", isRight);
    };
    const releaseSteerPad = () => {
      this.steerPointerId = null;
      this.touch.left = false;
      this.touch.right = false;
      if (!this.touch.analogSteer) this.touch.steer = 0;
      this.touchLeftEl.classList.remove("pressed");
      this.touchRightEl.classList.remove("pressed");
    };
    this.touchSteerPadEl.addEventListener("pointerdown", (e: PointerEvent) => {
      e.preventDefault();
      this.enableTouchMode();
      this.steerPointerId = e.pointerId;
      try { this.touchSteerPadEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      updateSteerPad(e.clientX);
    });
    this.touchSteerPadEl.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.steerPointerId !== e.pointerId) return;
      e.preventDefault();
      updateSteerPad(e.clientX);
    });
    this.touchSteerPadEl.addEventListener("pointerup", (e: PointerEvent) => {
      if (this.steerPointerId === e.pointerId) releaseSteerPad();
    });
    this.touchSteerPadEl.addEventListener("pointercancel", (e: PointerEvent) => {
      if (this.steerPointerId === e.pointerId) releaseSteerPad();
    });
    this.touchSteerPadEl.addEventListener("lostpointercapture", () => {
      if (this.steerPointerId !== null) releaseSteerPad();
    });

    // 1B. Analog Virtual Joystick (smooth continuous -1..+1 steering with deadzone & spring return!)
    const updateJoystick = (clientX: number, clientY: number) => {
      const rect = this.touchJoyBaseEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = Math.max(32, rect.width * 0.36);
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(maxR, dist);
      const ang = dist > 0.001 ? Math.atan2(dy, dx) : 0;
      const kx = Math.cos(ang) * clampedDist;
      const ky = Math.sin(ang) * clampedDist * 0.42;
      this.touchJoyKnobEl.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;

      const rawX = Math.max(-1, Math.min(1, dx / maxR));
      const mag = Math.abs(rawX);
      const deadzone = 0.10;
      let steerVal = 0;
      if (mag > deadzone) {
        const norm = Math.min(1, (mag - deadzone) / (1 - deadzone));
        steerVal = (rawX < 0 ? -1 : 1) * norm * (0.70 + 0.30 * norm);
      }
      this.touch.steer = steerVal;
      this.touch.analogSteer = true;
      this.touch.left = steerVal < -0.25;
      this.touch.right = steerVal > 0.25;
    };
    const releaseJoystick = () => {
      this.joyPointerId = null;
      this.touch.steer = 0;
      this.touch.analogSteer = false;
      this.touch.left = false;
      this.touch.right = false;
      this.touchJoyKnobEl.style.transform = "translate3d(0, 0, 0)";
      this.touchJoyBaseEl.classList.remove("pressed");
    };
    this.touchJoyBaseEl.addEventListener("pointerdown", (e: PointerEvent) => {
      e.preventDefault();
      this.enableTouchMode();
      this.joyPointerId = e.pointerId;
      this.touchJoyBaseEl.classList.add("pressed");
      try { this.touchJoyBaseEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      updateJoystick(e.clientX, e.clientY);
    });
    this.touchJoyBaseEl.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.joyPointerId !== e.pointerId) return;
      e.preventDefault();
      updateJoystick(e.clientX, e.clientY);
    });
    this.touchJoyBaseEl.addEventListener("pointerup", (e: PointerEvent) => {
      if (this.joyPointerId === e.pointerId) releaseJoystick();
    });
    this.touchJoyBaseEl.addEventListener("pointercancel", (e: PointerEvent) => {
      if (this.joyPointerId === e.pointerId) releaseJoystick();
    });
    this.touchJoyBaseEl.addEventListener("lostpointercapture", () => {
      if (this.joyPointerId !== null) releaseJoystick();
    });

    // 2. Multi-touch pointer-captured right-hand action buttons (never drop mid-drift!)
    const bindCaptureHold = (btn: HTMLButtonElement, key: "drift" | "brake" | "gas" | "rearView") => {
      const release = (e?: PointerEvent) => {
        if (e && this.btnPointers.get(key) !== e.pointerId) return;
        this.btnPointers.delete(key);
        this.touch[key] = false;
        btn.classList.remove("pressed");
      };
      btn.addEventListener("pointerdown", (e: PointerEvent) => {
        e.preventDefault();
        this.enableTouchMode();
        this.btnPointers.set(key, e.pointerId);
        this.touch[key] = true;
        btn.classList.add("pressed");
        try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      });
      btn.addEventListener("pointerup", release);
      btn.addEventListener("pointercancel", release);
      btn.addEventListener("lostpointercapture", () => release());
    };
    bindCaptureHold(this.touchDriftBtnEl, "drift");
    bindCaptureHold(this.touchBrakeBtnEl, "brake");
    bindCaptureHold(this.touchGasBtnEl, "gas");
    bindCaptureHold(this.touchRearBtnEl, "rearView");

    // 3. Item tap button (+ tapping top HUD item box directly also uses item on touch!)
    const triggerItemTap = (e: PointerEvent) => {
      e.preventDefault();
      this.enableTouchMode();
      this.touch.itemQueued = true;
      this.touchItemBtnEl.classList.add("pressed");
      window.setTimeout(() => this.touchItemBtnEl.classList.remove("pressed"), 140);
    };
    this.touchItemBtnEl.addEventListener("pointerdown", triggerItemTap);
    this.hudItemBoxEl.addEventListener("pointerdown", (e: PointerEvent) => {
      if (e.pointerType === "touch" || this.touch.active) triggerItemTap(e);
    });
  }

  public isPortraitBlocked(): boolean {
    return this.portraitBlocked;
  }

  public updateOrientationState() {
    if (typeof window === "undefined") return;
    const isPortrait = window.innerHeight > window.innerWidth + 10;
    const shouldBlock = this.isTouchCapable && isPortrait;
    this.portraitBlocked = shouldBlock;
    this.rotateOverlayEl?.classList.toggle("bk-hidden", !shouldBlock);
    if (shouldBlock) {
      this.clearTouchInput();
    }
  }

  public async enterLandscapeFullscreen() {
    try {
      const docEl = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
      const doc = document as Document & { webkitFullscreenElement?: Element };
      const isFs = !!(document.fullscreenElement || doc.webkitFullscreenElement);
      if (!isFs) {
        if (docEl.requestFullscreen) await docEl.requestFullscreen();
        else if (docEl.webkitRequestFullscreen) await docEl.webkitRequestFullscreen();
      }
      const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      if (orient && typeof orient.lock === "function") {
        await orient.lock("landscape");
      }
    } catch {
      // Fallback on iOS Safari / locked orientation: prompt user to rotate physically
      this.showToast("📱 Putar HP Anda ke posisi mendatar (Landscape)", 2.2, "#0284c7");
    }
    this.syncFullscreenButton();
    this.updateOrientationState();
  }

  public enableTouchMode() {
    this.isTouchCapable = true;
    this.touch.active = true;
    this.inputMode = "touch";
    this.root.classList.add("bk-touch-mode");
    this.syncTouchLayout();
    this.updateOrientationState();
    this.refreshInputPrompts();
  }

  public clearTouchInput() {
    this.steerPointerId = null;
    this.joyPointerId = null;
    this.btnPointers.clear();
    this.touch.left = false;
    this.touch.right = false;
    this.touch.steer = 0;
    this.touch.analogSteer = false;
    this.touch.gas = false;
    this.touch.drift = false;
    this.touch.brake = false;
    this.touch.rearView = false;
    this.touch.itemQueued = false;
    this.touchLeftEl?.classList.remove("pressed");
    this.touchRightEl?.classList.remove("pressed");
    this.touchJoyBaseEl?.classList.remove("pressed");
    if (this.touchJoyKnobEl) this.touchJoyKnobEl.style.transform = "translate3d(0, 0, 0)";
    this.touchDriftBtnEl?.classList.remove("pressed");
    this.touchBrakeBtnEl?.classList.remove("pressed");
    this.touchGasBtnEl?.classList.remove("pressed");
    this.touchRearBtnEl?.classList.remove("pressed");
    this.touchItemBtnEl?.classList.remove("pressed");
  }

  public setCountdownActive(active: boolean) {
    this.isCountdownActive = active;
    this.syncTouchLayout();
  }

  private syncTouchLayout() {
    const showTouch = this.touch.active && !(this.inputMode === "gamepad" && this.gpConnected);
    this.root.classList.toggle("bk-touch-mode", showTouch);
    this.touchWrapEl.classList.toggle("bk-hidden", !showTouch);
    this.controlsHintEl.classList.toggle("bk-hidden", showTouch);

    // Steering mode: slide-pad buttons vs analog joystick
    const useJoy = this.touchSteerMode === "joystick";
    this.touchSteerPadEl.classList.toggle("bk-hidden", useJoy);
    this.touchJoyBaseEl.classList.toggle("bk-hidden", !useJoy);

    // Gas / Start-Boost pedal: visible whenever Manual Gas is chosen OR during 3-2-1 Countdown (for Start Boost!)
    const showGasBtn = !this.touch.autoGas || this.isCountdownActive;
    this.touchGasBtnEl.classList.toggle("bk-hidden", !showGasBtn);
    this.touchGasBtnEl.classList.toggle("bk-t-startboost", this.isCountdownActive);
    if (this.isCountdownActive) {
      this.touchGasBtnEl.innerHTML = `🚀<span>GAS 1!</span>`;
    } else {
      this.touchGasBtnEl.innerHTML = `GAS`;
    }

    // Fullscreen pill visible on touch devices or when fullscreen API exists on compact screens
    const canFs =
      typeof document !== "undefined" &&
      (!!document.fullscreenEnabled || !!(document as unknown as { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled);
    const showFs = canFs && (this.isTouchCapable || window.innerWidth <= 960);
    this.fsBtnEl.classList.toggle("bk-hidden", !showFs);
    this.root.querySelector("#bk-p-fs")?.classList.toggle("bk-hidden", !showFs);
  }

  private syncFullscreenButton() {
    const isFs = !!(document.fullscreenElement || (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement);
    if (this.fsBtnEl) this.fsBtnEl.textContent = isFs ? "🗗" : "⛶";
    const pFs = this.root.querySelector<HTMLButtonElement>("#bk-p-fs");
    if (pFs) pFs.textContent = isFs ? "🗗 Keluar Layar Penuh" : "⛶ Layar Penuh (Landscape)";
  }

  private async toggleFullscreen() {
    try {
      const docEl = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
      const doc = document as Document & { webkitExitFullscreen?: () => Promise<void>; webkitFullscreenElement?: Element };
      const isFs = !!(document.fullscreenElement || doc.webkitFullscreenElement);
      if (!isFs) {
        if (docEl.requestFullscreen) await docEl.requestFullscreen();
        else if (docEl.webkitRequestFullscreen) await docEl.webkitRequestFullscreen();
        // Best-effort landscape orientation lock on Android Chrome (safely ignored on desktop/iOS)
        const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        if (this.isTouchCapable && orient && typeof orient.lock === "function") {
          orient.lock("landscape").catch(() => {});
        }
      } else {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      }
    } catch {
      // iOS Safari or browser policy blocked fullscreen; stay graceful
    }
    this.syncFullscreenButton();
  }

  private activeCharId: CharacterId = "turbo";
  private activeVehId: VehicleId = "turbo";

  private cycleCharacter(dir: number) {
    const ci = BEKICOT_CHARACTERS.findIndex((c) => c.id === this.activeCharId);
    const next = BEKICOT_CHARACTERS[(ci + dir + BEKICOT_CHARACTERS.length) % BEKICOT_CHARACTERS.length];
    this.actions.onSelectCharacter(next.id);
  }

  private cycleVehicle(dir: number) {
    const vi = BEKICOT_VEHICLES.findIndex((v) => v.id === this.activeVehId);
    const next = BEKICOT_VEHICLES[(vi + dir + BEKICOT_VEHICLES.length) % BEKICOT_VEHICLES.length];
    this.actions.onSelectVehicle(next.id);
  }

  public getMenuStep(): MenuStep {
    return this.menuStep;
  }

  public setMenuStep(step: MenuStep, notify = false) {
    this.menuStep = step;
    this.menuEl.dataset.step = step;
    this.stepHomeEl.classList.toggle("bk-hidden", step !== "home");
    this.stepCharEl.classList.toggle("bk-hidden", step !== "character");
    this.stepVehEl.classList.toggle("bk-hidden", step !== "vehicle");
    this.stepTrackEl.classList.toggle("bk-hidden", step !== "track");

    const showCrumbs = step !== "home";
    this.stepCrumbsEl.classList.toggle("bk-hidden", !showCrumbs);
    this.menuTrackBadgeEl.classList.toggle("bk-hidden", showCrumbs);

    const order: MenuStep[] = ["character", "vehicle", "track"];
    const curOrd = order.indexOf(step);
    this.root.querySelectorAll<HTMLButtonElement>(".bk-crumb").forEach((btn) => {
      const idx = order.indexOf(btn.dataset.jump as MenuStep);
      btn.classList.toggle("active", idx === curOrd);
      btn.classList.toggle("done", idx >= 0 && curOrd > idx);
    });

    this.homeFocusIdx = 0;
    this.trackFocusRow = "start";
    if (this.inputMode === "gamepad" && this.gpConnected && this.lastScreen === "menu") {
      this.syncMenuFocusVisual();
    }
    if (notify) this.actions.onMenuStepChange(step);
  }

  public isSettingsOpen(): boolean {
    return !this.settingsEl.classList.contains("bk-hidden");
  }

  public setSettingsOpen(open: boolean) {
    this.settingsEl.classList.toggle("bk-hidden", !open);
    if (open) {
      this.settingsFocusIdx = 0;
      if (this.gpFocusVisible) this.syncSettingsFocusVisual();
    } else if (this.gpFocusVisible && this.lastScreen === "menu") {
      this.syncMenuFocusVisual();
    }
  }

  public handleMenuKeyboard(hit: (code: string) => boolean, save: SaveData) {
    if (this.isHelpOpen()) {
      if (hit("Escape") || hit("Enter")) this.setHelpOpen(false);
      return;
    }
    if (this.isSettingsOpen()) {
      if (hit("Escape") || hit("Enter")) this.setSettingsOpen(false);
      return;
    }

    if (this.menuStep === "home") {
      if (hit("Enter")) {
        this.actions.onSelectMode(save.mode);
        this.setMenuStep("character", true);
      }
      return;
    }

    if (this.menuStep === "character") {
      if (hit("ArrowLeft") || hit("KeyA")) this.cycleCharacter(-1);
      else if (hit("ArrowRight") || hit("KeyD")) this.cycleCharacter(1);
      else if (hit("Enter")) this.setMenuStep("vehicle", true);
      else if (hit("Escape")) this.setMenuStep("home", true);
      return;
    }

    if (this.menuStep === "vehicle") {
      if (hit("ArrowLeft") || hit("KeyA")) this.cycleVehicle(-1);
      else if (hit("ArrowRight") || hit("KeyD")) this.cycleVehicle(1);
      else if (hit("Enter")) this.setMenuStep("track", true);
      else if (hit("Escape")) this.setMenuStep("character", true);
      return;
    }

    if (this.menuStep === "track") {
      if (save.mode !== "cup") {
        if (hit("ArrowLeft") || hit("KeyA")) {
          const ti = TRACK_LIST.findIndex((t) => t.id === save.trackId);
          this.actions.onSelectTrack(TRACK_LIST[(ti - 1 + TRACK_LIST.length) % TRACK_LIST.length].id);
        } else if (hit("ArrowRight") || hit("KeyD")) {
          const ti = TRACK_LIST.findIndex((t) => t.id === save.trackId);
          this.actions.onSelectTrack(TRACK_LIST[(ti + 1) % TRACK_LIST.length].id);
        }
      }
      if (hit("Enter")) this.actions.onStartRace();
      else if (hit("Escape")) this.setMenuStep("vehicle", true);
    }
  }

  public syncMenuSelection(save: SaveData) {
    this.activeCharId = save.charId;
    this.activeVehId = save.vehicleId;
    const tr = getTrackById(save.trackId);
    this.menuTrackBadgeEl.innerHTML = `${tr.icon} ${tr.name} <small>${tr.subtitle}</small>`;
    this.trackSubtitleEl.textContent = `${tr.icon} ${tr.name} — ${tr.subtitle}`;

    this.root.querySelectorAll<HTMLButtonElement>(".bk-track-btn").forEach((b) => b.classList.toggle("active", b.dataset.track === save.trackId));
    this.root.querySelectorAll<HTMLButtonElement>(".bk-char-card").forEach((b) => b.classList.toggle("active", b.dataset.char === save.charId));
    this.root.querySelectorAll<HTMLButtonElement>(".bk-veh-card").forEach((b) => b.classList.toggle("active", b.dataset.veh === save.vehicleId));
    this.root.querySelectorAll<HTMLButtonElement>(".bk-diff-btn").forEach((b) => b.classList.toggle("active", b.dataset.diff === save.diff));
    this.root.querySelectorAll<HTMLButtonElement>(".bk-qual-btn").forEach((b) => b.classList.toggle("active", b.dataset.qual === save.quality));
    this.root.querySelectorAll<HTMLButtonElement>(".bk-tsteer-btn").forEach((b) => b.classList.toggle("active", b.dataset.tsteer === save.touchSteerMode));
    this.root.querySelectorAll<HTMLButtonElement>(".bk-autogas-btn").forEach((b) => b.classList.toggle("active", (b.dataset.autogas === "1") === save.autoGas));
    this.touchSteerMode = save.touchSteerMode;
    this.touch.autoGas = save.autoGas;
    this.syncTouchLayout();

    const selChar = getCharacterById(save.charId);
    const selVeh = getVehicleById(save.vehicleId);
    const combo = combineKartStats(selChar, selVeh);

    // Character screen stats
    this.charSpdEl.style.width = `${Math.round((selChar.bars.SPD / 5) * 100)}%`;
    this.charAccEl.style.width = `${Math.round((selChar.bars.ACC / 5) * 100)}%`;
    this.charDrfEl.style.width = `${Math.round((selChar.bars.DRF / 5) * 100)}%`;

    // Vehicle screen hero & combined stats
    this.vehDriverChipEl.textContent = `Pembalap: ${selChar.icon} ${selChar.name}`;
    this.vehHeroIcoEl.textContent = selVeh.icon;
    this.vehHeroNameEl.textContent = selVeh.name;
    this.vehHeroTagEl.textContent = selVeh.tagline;
    const isSpec = !!selVeh.special;
    this.vehSpecialBadgeEl.classList.toggle("bk-hidden", !isSpec);
    if (isSpec) {
      this.vehSpecialBadgeEl.textContent = selVeh.specialBadge || "★ SPECIAL";
      const spHex = `#${selVeh.boostHex.toString(16).padStart(6, "0")}`;
      this.vehSpecialBadgeEl.style.borderColor = spHex;
      this.vehSpecialBadgeEl.style.color = spHex;
      this.vehInfoCardEl.style.borderColor = spHex;
      this.vehHeroIcoEl.style.borderColor = spHex;
    } else {
      this.vehInfoCardEl.style.borderColor = "rgba(56, 189, 248, 0.45)";
      this.vehHeroIcoEl.style.borderColor = "#38bdf8";
    }
    this.comboTitleEl.textContent = `${selChar.icon} ${selChar.name}  +  ${selVeh.icon} ${selVeh.name}`;
    this.comboDescEl.textContent = `${selChar.shortTrait} · ${selVeh.shortTrait}`;
    this.comboSpdEl.style.width = `${Math.round((combo.bars.SPD / 5) * 100)}%`;
    this.comboAccEl.style.width = `${Math.round((combo.bars.ACC / 5) * 100)}%`;
    this.comboDrfEl.style.width = `${Math.round((combo.bars.DRF / 5) * 100)}%`;

    // Home & Track active loadout chips
    const trophyCount = (["easy", "normal", "hard"] as DifficultyId[]).filter((d) => save.cupTrophies[d]).length;
    const cupStr = trophyCount > 0 ? ` · 🏆 ${trophyCount}/3 Piala` : "";
    this.homeLoadoutEl.textContent = `${selChar.icon} ${selChar.name} + ${selVeh.icon} ${selVeh.name}${cupStr}`;
    this.trackLoadoutChipEl.textContent = `${selChar.icon} ${selChar.name} + ${selVeh.icon} ${selVeh.name}`;

    this.updatePersonaSpotlight(selChar);

    this.currentMode = save.mode;
    this.trackGridWrapEl.classList.toggle("bk-hidden", save.mode === "cup");
    this.cupInfoEl.classList.toggle("bk-hidden", save.mode !== "cup");
    this.refreshInputPrompts();

    this.muteBtnEl.innerHTML = save.muted ? `🔇 <span class="bk-pill-lbl">Bisu</span>` : `🔊 <span class="bk-pill-lbl">Audio</span>`;
    this.settingsMuteBtnEl.textContent = save.muted ? "🔇 Audio: Bisu (Klik Aktifkan)" : "🔊 Audio: Aktif (Klik Bisukan)";

    const best = save.bestRace[`${save.trackId}_${save.diff}`];
    const lap = save.bestLap[save.trackId];
    const lapStr = lap ? ` · Best Lap ${formatRaceTime(lap)}` : "";
    this.menuBestEl.textContent = best
      ? `🏆 Rekor ${tr.name} (${DIFFICULTIES[save.diff].name}): ${formatRaceTime(best)}${lapStr}${cupStr}`
      : `🏆 ${tr.name} (${DIFFICULTIES[save.diff].name}): Belum ada rekor${lapStr}${cupStr}`;
  }

  public isHelpOpen(): boolean {
    return !this.helpEl.classList.contains("bk-hidden");
  }

  public setHelpOpen(open: boolean) {
    this.helpEl.classList.toggle("bk-hidden", !open);
    if (open && this.gpFocusVisible) {
      this.applyGamepadFocus(this.root.querySelector<HTMLElement>("#bk-help-close"));
    } else if (!open && this.gpFocusVisible && this.lastScreen === "menu") {
      this.syncMenuFocusVisual();
    }
  }

  public setGamepadStatus(connected: boolean, displayName: string, labels: GamepadButtonLabels) {
    this.gpConnected = connected;
    this.gpName = displayName;
    this.gpLabels = labels;
    this.gpPillEl.classList.toggle("bk-hidden", !connected);
    if (connected) {
      this.gpPillEl.innerHTML = `<span class="bk-gp-dot"></span>🎮 ${displayName || "Gamepad"}`;
      this.menuGpHintEl.classList.remove("bk-hidden");
      this.menuGpHintEl.innerHTML = `🎮 <b>D-Pad / Stick</b> Navigasi · <b>${labels.confirm}/${labels.start}</b> Mulai · <b>${labels.rear}</b> Cara Main · <b>${labels.item}</b> Audio`;
    } else {
      this.menuGpHintEl.classList.add("bk-hidden");
      this.clearGamepadFocus();
    }
    this.refreshInputPrompts();
  }

  public setInputMode(mode: "keyboard" | "gamepad" | "touch") {
    if (this.inputMode === mode) return;
    this.inputMode = mode;
    if (mode !== "gamepad") this.clearGamepadFocus();
    if (mode === "touch") {
      this.isTouchCapable = true;
      this.touch.active = true;
    } else if (mode === "keyboard" && !this.isTouchCapable) {
      this.touch.active = false;
    }
    this.syncTouchLayout();
    this.refreshInputPrompts();
  }

  private refreshInputPrompts() {
    const gp = this.inputMode === "gamepad" && this.gpConnected;
    const tc = this.touch.active && !gp;
    const l = this.gpLabels;

    this.startBtnEl.innerHTML =
      this.currentMode === "cup"
        ? tc
          ? `🏆 MULAI KEJUARAAN`
          : `🏆 MULAI KEJUARAAN <span>(${gp ? `${l.confirm} / ${l.start}` : "ENTER"})</span>`
        : tc
        ? `🏁 MULAI BALAPAN`
        : `🏁 MULAI BALAPAN <span>(${gp ? `${l.confirm} / ${l.start}` : "ENTER"})</span>`;

    this.vehNextBtnEl.innerHTML =
      this.currentMode === "cup"
        ? tc
          ? `Siap Kejuaraan ▶`
          : `Siap Kejuaraan ▶ <span>(${gp ? l.confirm : "ENTER"})</span>`
        : tc
        ? `Pilih Lintasan ▶`
        : `Pilih Lintasan ▶ <span>(${gp ? l.confirm : "ENTER"})</span>`;

    const cNext = this.root.querySelector<HTMLButtonElement>("#bk-char-next-step");
    if (cNext) cNext.innerHTML = tc ? `Pilih Kendaraan ▶` : `Pilih Kendaraan ▶ <span>(${gp ? l.confirm : "ENTER"})</span>`;
    const cBack = this.root.querySelector<HTMLButtonElement>("#bk-char-back");
    if (cBack) cBack.textContent = gp ? `◀ Menu (${l.back})` : tc ? "◀ Menu" : "◀ Menu Utama (Esc)";
    const vBack = this.root.querySelector<HTMLButtonElement>("#bk-veh-back");
    if (vBack) vBack.textContent = gp ? `◀ Karakter (${l.back})` : tc ? "◀ Karakter" : "◀ Karakter (Esc)";
    const tBack = this.root.querySelector<HTMLButtonElement>("#bk-track-back");
    if (tBack) tBack.textContent = gp ? `◀ Kendaraan (${l.back})` : tc ? "◀ Kendaraan" : "◀ Kendaraan (Esc)";

    this.hudPauseBtnEl.textContent = gp ? `⏸ Jeda (${l.start})` : tc ? "⏸" : "⏸ Jeda (Esc)";

    this.controlsHintEl.innerHTML = gp
      ? `🎮 <b>Stick / D-Pad</b> Stir · <b>${l.gas}</b> Gas · <b>${l.brake}</b> Rem · <b>${l.drift}</b> Drift &amp; Trick · <b>${l.item}</b> Item · <b>${l.rear}</b> Spion · <b>${l.start}</b> Jeda`
      : `<b>WASD / Panah</b> Stir · <b>Spasi</b> Drift &amp; Air Trick · <b>E</b> Item · <b>C</b> Spion · <b>R</b> Ulang · <b>M</b> Bisu`;

    const pResume = this.root.querySelector<HTMLButtonElement>("#bk-p-resume");
    const pRestart = this.root.querySelector<HTMLButtonElement>("#bk-p-restart");
    const rNext = this.root.querySelector<HTMLButtonElement>("#bk-r-next");
    const rAgain = this.root.querySelector<HTMLButtonElement>("#bk-r-again");
    const crNo = this.root.querySelector<HTMLButtonElement>("#bk-cr-no");
    const crYes = this.root.querySelector<HTMLButtonElement>("#bk-cr-yes");

    if (pResume) pResume.textContent = gp ? `▶ Lanjut Balapan (${l.confirm} / ${l.back})` : "▶ Lanjut Balapan";
    if (pRestart) pRestart.textContent = gp ? `↻ Ulangi Balapan (${l.select})` : "↻ Ulangi Balapan (R)";
    if (rNext) rNext.textContent = gp ? `▶ Ronde Berikutnya (${l.confirm})` : "▶ Ronde Berikutnya (ENTER)";
    if (rAgain) {
      const againLbl = this.isCupFinalResult ? "↻ Ulangi Kejuaraan" : "↻ Balapan Lagi";
      rAgain.textContent = gp ? `${againLbl} (${l.confirm})` : `${againLbl} (R)`;
    }
    if (crNo) crNo.textContent = gp ? `Batal (${l.back})` : "Batal (Esc)";
    if (crYes) crYes.textContent = gp ? `↻ Ya, Ulangi (${l.confirm})` : "↻ Ya, Ulangi (Enter)";

    // Force HUD cache refresh for drift / item button hints on next frame
    this.hudCache.boostLbl = "";
    this.hudCache.itemName = "";
  }

  private clearGamepadFocus() {
    this.gpFocusVisible = false;
    if (this.gpFocusedEl) {
      this.gpFocusedEl.classList.remove("bk-gp-focus");
      this.gpFocusedEl = null;
    }
  }

  private applyGamepadFocus(el: HTMLElement | null) {
    if (this.gpFocusedEl && this.gpFocusedEl !== el) {
      this.gpFocusedEl.classList.remove("bk-gp-focus");
    }
    this.gpFocusedEl = el;
    this.gpFocusVisible = !!el;
    if (el) el.classList.add("bk-gp-focus");
  }

  private syncMenuFocusVisual() {
    if (this.menuStep === "home") {
      const ids = ["#bk-home-arcade", "#bk-home-cup", "#bk-home-settings", "#bk-home-help"];
      this.applyGamepadFocus(this.root.querySelector<HTMLElement>(ids[this.homeFocusIdx] || ids[0]));
    } else if (this.menuStep === "character") {
      this.applyGamepadFocus(this.root.querySelector<HTMLElement>("#bk-char-grid"));
    } else if (this.menuStep === "vehicle") {
      this.applyGamepadFocus(this.root.querySelector<HTMLElement>("#bk-veh-grid"));
    } else {
      const map: Record<typeof this.trackFocusRow, string> = {
        track: "#bk-track-wrap",
        diff: "#bk-diff-row",
        start: "#bk-btn-start",
      };
      this.applyGamepadFocus(this.root.querySelector<HTMLElement>(map[this.trackFocusRow]));
    }
  }

  private syncSettingsFocusVisual() {
    const ids = ["#bk-qual-row", "#bk-vol-music-wrap", "#bk-vol-sfx-wrap", "#bk-settings-mute", "#bk-settings-close"];
    this.applyGamepadFocus(this.root.querySelector<HTMLElement>(ids[this.settingsFocusIdx] || ids[0]));
  }

  private syncPauseFocusVisual() {
    const ids = ["#bk-p-resume", "#bk-p-music-wrap", "#bk-p-sfx-wrap", "#bk-p-restart", "#bk-p-menu"];
    this.applyGamepadFocus(this.root.querySelector<HTMLElement>(ids[this.pauseFocusIdx] || ids[0]));
  }

  private getVisibleResultButtons(): HTMLButtonElement[] {
    const ids = ["#bk-r-next", "#bk-r-again", "#bk-r-menu"];
    const out: HTMLButtonElement[] = [];
    for (const id of ids) {
      const btn = this.root.querySelector<HTMLButtonElement>(id);
      if (btn && !btn.classList.contains("bk-hidden")) out.push(btn);
    }
    return out;
  }

  private syncResultFocusVisual() {
    const btns = this.getVisibleResultButtons();
    if (btns.length === 0) return;
    this.resultFocusIdx = ((this.resultFocusIdx % btns.length) + btns.length) % btns.length;
    this.applyGamepadFocus(btns[this.resultFocusIdx]);
  }

  private syncConfirmFocusVisual() {
    const id = this.confirmFocusIdx === 1 ? "#bk-cr-yes" : "#bk-cr-no";
    this.applyGamepadFocus(this.root.querySelector<HTMLElement>(id));
  }

  private adjustSlider(primaryId: string, mirrorId: string, deltaPct: number, cb: (v: number) => void) {
    const el = this.root.querySelector<HTMLInputElement>(primaryId);
    if (!el) return;
    const next = Math.max(0, Math.min(100, Math.round(Number(el.value) + deltaPct)));
    el.value = String(next);
    const mirror = this.root.querySelector<HTMLInputElement>(mirrorId);
    if (mirror) mirror.value = String(next);
    cb(next / 100);
  }

  public handleGamepadNavigation(
    gp: GamepadSnapshot,
    save: SaveData,
    screen: "menu" | "paused" | "result",
    restartConfirmOpen: boolean,
    dt: number
  ) {
    if (!gp.connected) return;

    // 1. Restart Confirm Dialog (highest priority modal)
    if (restartConfirmOpen) {
      if (gp.navLeft || gp.navRight || gp.navUp || gp.navDown) {
        this.confirmFocusIdx = this.confirmFocusIdx === 1 ? 0 : 1;
        this.syncConfirmFocusVisual();
      } else if (!this.gpFocusVisible && (gp.confirmDown || gp.cancelDown)) {
        this.syncConfirmFocusVisual();
      }
      if (gp.confirmDown) {
        if (this.confirmFocusIdx === 1) this.actions.onConfirmRestart();
        else this.actions.onCancelRestart();
      } else if (gp.cancelDown || gp.restartDown) {
        this.actions.onCancelRestart();
      }
      return;
    }

    // 2. Help Modal
    if (this.isHelpOpen()) {
      const card = this.root.querySelector<HTMLElement>(".bk-help-card");
      if (card) {
        if (Math.abs(gp.scrollY) > 0.22) card.scrollTop += gp.scrollY * 320 * dt;
        if (gp.navDown) card.scrollTop += 64;
        if (gp.navUp) card.scrollTop -= 64;
      }
      if (gp.confirmDown || gp.cancelDown || gp.helpDown || gp.pauseDown) {
        this.setHelpOpen(false);
      }
      return;
    }

    // 2B. Settings Modal
    if (this.isSettingsOpen()) {
      const total = 5;
      if (gp.navUp || gp.navDown) {
        this.settingsFocusIdx = (this.settingsFocusIdx + (gp.navDown ? 1 : -1) + total) % total;
        this.syncSettingsFocusVisual();
      }
      if (gp.navLeft || gp.navRight) {
        const dir = gp.navRight ? 1 : -1;
        this.syncSettingsFocusVisual();
        if (this.settingsFocusIdx === 0) {
          const list: QualityId[] = ["high", "medium", "low"];
          const qi = list.indexOf(save.quality);
          this.actions.onSelectQuality(list[(qi + dir + list.length) % list.length]);
        } else if (this.settingsFocusIdx === 1) {
          this.adjustSlider("#bk-vol-music", "#bk-p-music", dir * 5, (v) => this.actions.onMusicVol(v));
        } else if (this.settingsFocusIdx === 2) {
          this.adjustSlider("#bk-vol-sfx", "#bk-p-sfx", dir * 5, (v) => this.actions.onSfxVol(v));
        }
      }
      if (gp.confirmDown) {
        if (this.settingsFocusIdx === 3) this.actions.onToggleMute();
        else if (this.settingsFocusIdx === 4) this.setSettingsOpen(false);
        else {
          this.settingsFocusIdx = 4;
          this.syncSettingsFocusVisual();
        }
      } else if (gp.cancelDown || gp.pauseDown) {
        this.setSettingsOpen(false);
      }
      return;
    }

    // 3. Multi-Step Console Menu
    if (screen === "menu") {
      if (gp.helpDown) {
        this.setHelpOpen(true);
        return;
      }
      if (gp.itemDown || gp.muteDown) {
        this.actions.onToggleMute();
        return;
      }

      if (this.menuStep === "home") {
        const total = 4;
        if (gp.navUp || gp.navDown || gp.navLeft || gp.navRight) {
          const step = gp.navDown || gp.navRight ? 1 : -1;
          this.homeFocusIdx = (this.homeFocusIdx + step + total) % total;
          this.syncMenuFocusVisual();
        }
        if (gp.confirmDown || gp.pauseDown) {
          if (this.homeFocusIdx === 0) {
            this.actions.onSelectMode("arcade");
            this.setMenuStep("character", true);
          } else if (this.homeFocusIdx === 1) {
            this.actions.onSelectMode("cup");
            this.setMenuStep("character", true);
          } else if (this.homeFocusIdx === 2) {
            this.setSettingsOpen(true);
          } else {
            this.setHelpOpen(true);
          }
        }
        return;
      }

      if (this.menuStep === "character") {
        if (gp.navLeft || gp.navRight) {
          this.cycleCharacter(gp.navRight ? 1 : -1);
          this.syncMenuFocusVisual();
        }
        if (gp.confirmDown || gp.pauseDown) {
          this.setMenuStep("vehicle", true);
        } else if (gp.cancelDown) {
          this.setMenuStep("home", true);
        }
        return;
      }

      if (this.menuStep === "vehicle") {
        if (gp.navLeft || gp.navRight) {
          this.cycleVehicle(gp.navRight ? 1 : -1);
          this.syncMenuFocusVisual();
        }
        if (gp.confirmDown || gp.pauseDown) {
          this.setMenuStep("track", true);
        } else if (gp.cancelDown) {
          this.setMenuStep("character", true);
        }
        return;
      }

      // Step 4: Track & Difficulty
      const rows: Array<"track" | "diff" | "start"> = save.mode === "cup" ? ["diff", "start"] : ["track", "diff", "start"];
      let rIdx = rows.indexOf(this.trackFocusRow);
      if (rIdx < 0) {
        this.trackFocusRow = "start";
        rIdx = rows.length - 1;
      }
      if (gp.navUp || gp.navDown) {
        rIdx = (rIdx + (gp.navDown ? 1 : -1) + rows.length) % rows.length;
        this.trackFocusRow = rows[rIdx];
        this.syncMenuFocusVisual();
      }
      if (gp.navLeft || gp.navRight) {
        const dir = gp.navRight ? 1 : -1;
        this.syncMenuFocusVisual();
        if (this.trackFocusRow === "track") {
          const ti = TRACK_LIST.findIndex((t) => t.id === save.trackId);
          this.actions.onSelectTrack(TRACK_LIST[(ti + dir + TRACK_LIST.length) % TRACK_LIST.length].id);
        } else if (this.trackFocusRow === "diff") {
          const list: DifficultyId[] = ["easy", "normal", "hard"];
          const di = list.indexOf(save.diff);
          this.actions.onSelectDifficulty(list[(di + dir + list.length) % list.length]);
        }
      }
      if (gp.pauseDown) {
        this.actions.onStartRace();
      } else if (gp.confirmDown) {
        if (this.trackFocusRow === "start") this.actions.onStartRace();
        else {
          this.trackFocusRow = rows[Math.min(rows.length - 1, rIdx + 1)];
          this.syncMenuFocusVisual();
        }
      } else if (gp.cancelDown) {
        this.setMenuStep("vehicle", true);
      }
      return;
    }

    // 4. Pause Modal
    if (screen === "paused") {
      if (gp.cancelDown || gp.pauseDown) {
        this.actions.onResume();
        return;
      }
      const total = 5;
      if (gp.navUp || gp.navDown) {
        const step = gp.navDown ? 1 : -1;
        this.pauseFocusIdx = (this.pauseFocusIdx + step + total) % total;
        this.syncPauseFocusVisual();
      }
      if ((gp.navLeft || gp.navRight) && (this.pauseFocusIdx === 1 || this.pauseFocusIdx === 2)) {
        const dir = gp.navRight ? 1 : -1;
        this.syncPauseFocusVisual();
        if (this.pauseFocusIdx === 1) {
          this.adjustSlider("#bk-p-music", "#bk-vol-music", dir * 5, (v) => this.actions.onMusicVol(v));
        } else {
          this.adjustSlider("#bk-p-sfx", "#bk-vol-sfx", dir * 5, (v) => this.actions.onSfxVol(v));
        }
      }
      if (gp.confirmDown) {
        if (this.pauseFocusIdx === 0) this.actions.onResume();
        else if (this.pauseFocusIdx === 3) this.actions.onRestart();
        else if (this.pauseFocusIdx === 4) this.actions.onBackToMenu();
        else {
          this.pauseFocusIdx = 0;
          this.syncPauseFocusVisual();
        }
      }
      return;
    }

    // 5. Result / Podium Modal
    if (screen === "result") {
      const btns = this.getVisibleResultButtons();
      if (btns.length === 0) return;
      if (gp.navUp || gp.navDown || gp.navLeft || gp.navRight) {
        const step = gp.navDown || gp.navRight ? 1 : -1;
        this.resultFocusIdx = (this.resultFocusIdx + step + btns.length) % btns.length;
        this.syncResultFocusVisual();
      }
      if (gp.confirmDown) {
        const target = btns[this.resultFocusIdx] || btns[0];
        target?.click();
      } else if (gp.pauseDown) {
        btns[0]?.click();
      }
    }
  }

  public setScreen(screen: "menu" | "racing" | "paused" | "result") {
    if (this.lastScreen === screen) return;
    this.lastScreen = screen;
    this.menuEl.classList.toggle("bk-hidden", screen !== "menu");
    this.hudEl.classList.toggle("bk-hidden", screen === "menu");
    this.pauseEl.classList.toggle("bk-hidden", screen !== "paused");
    this.resultEl.classList.toggle("bk-hidden", screen !== "result");
    if (screen !== "racing") {
      this.clearTouchInput();
      this.isCountdownActive = false;
    }
    this.syncTouchLayout();
    if (screen !== "menu") {
      this.helpEl.classList.add("bk-hidden");
      this.settingsEl.classList.add("bk-hidden");
    }
    if (screen !== "result") this.confettiEl.innerHTML = "";

    // Reset gamepad focus cleanly for the newly entered screen
    if (screen === "menu") {
      this.homeFocusIdx = 0;
      this.trackFocusRow = "start";
      if (this.inputMode === "gamepad" && this.gpConnected) this.syncMenuFocusVisual();
      else this.clearGamepadFocus();
    } else if (screen === "paused") {
      this.pauseFocusIdx = 0;
      if (this.inputMode === "gamepad" && this.gpConnected) this.syncPauseFocusVisual();
      else this.clearGamepadFocus();
    } else if (screen === "result") {
      this.resultFocusIdx = 0;
      if (this.inputMode === "gamepad" && this.gpConnected) this.syncResultFocusVisual();
      else this.clearGamepadFocus();
    } else {
      this.clearGamepadFocus();
    }
  }

  public setRestartConfirm(open: boolean, message?: string) {
    if (message) this.confirmRestartMsgEl.textContent = message;
    this.confirmRestartEl.classList.toggle("bk-hidden", !open);
    if (open) {
      this.confirmFocusIdx = 1;
      if (this.inputMode === "gamepad" && this.gpConnected) this.syncConfirmFocusVisual();
    } else if (this.inputMode === "gamepad" && this.gpConnected) {
      if (this.lastScreen === "paused") this.syncPauseFocusVisual();
      else if (this.lastScreen === "result") this.syncResultFocusVisual();
      else this.clearGamepadFocus();
    }
  }

  public setCountdown(text: string | null, accent?: string) {
    if (!text) {
      this.countdownEl.classList.add("bk-hidden");
      return;
    }
    this.countdownEl.classList.remove("bk-hidden");
    this.countdownEl.textContent = text;
    this.countdownEl.style.color = accent || "#fde047";
  }

  public updatePersonaSpotlight(char: CharacterDef, customQuote?: string) {
    const accent = `#${char.accentHex.toString(16).padStart(6, "0")}`;
    const stageNames: Record<CharacterId, string> = {
      turbo: "🔧 BENGKEL GRAND PRIX",
      karang: "🌋 KAWAH LAVA BAJAK LAUT",
      kiko: "⛩️ DOJO SHINOBI RIMBA JAMUR",
      luna: "🌌 OBSERVATORIUM KOSMIK NEBULA",
    };
    const kickerEl = this.root.querySelector<HTMLElement>("#bk-char-stage-kicker");
    if (kickerEl) {
      kickerEl.textContent = `${stageNames[char.id] || "PILIH PEMBALAP"} · GESER KAMERA ◀ ▶`;
    }
    this.personaCardEl.style.borderColor = accent;
    this.personaIcoEl.style.borderColor = accent;
    this.personaIcoEl.textContent = char.icon;
    this.personaNameEl.textContent = char.name;
    this.personaStyleEl.textContent = char.personality.styleLabel;
    this.personaStyleEl.style.color = accent;
    this.personaEpithetEl.textContent = char.personality.epithet;
    this.personaQuoteEl.textContent = `“${customQuote || char.personality.introQuote}”`;
    this.personaCardEl.classList.remove("pop");
    void this.personaCardEl.offsetWidth;
    this.personaCardEl.classList.add("pop");
  }

  public showCharacterBark(
    char: CharacterDef,
    text: string,
    opts?: { isRival?: boolean; duration?: number; priority?: boolean }
  ) {
    if (!opts?.priority && this.barkLockTimer > 0) return;
    const accent = `#${char.accentHex.toString(16).padStart(6, "0")}`;
    this.barkEl.style.borderColor = accent;
    this.barkAvatarEl.style.borderColor = accent;
    this.barkAvatarEl.textContent = char.icon;
    this.barkNameEl.textContent = char.name;
    this.barkNameEl.style.color = accent;
    this.barkTagEl.classList.toggle("bk-hidden", !opts?.isRival);
    this.barkTextEl.textContent = `“${text}”`;
    this.barkEl.classList.remove("show");
    void this.barkEl.offsetWidth;
    this.barkEl.classList.add("show");
    this.barkTimer = opts?.duration ?? 2.15;
    this.barkLockTimer = opts?.priority ? 1.15 : 2.55;
  }

  public hideCharacterBark() {
    this.barkTimer = 0;
    this.barkLockTimer = 0;
    this.barkEl.classList.remove("show");
  }

  public showToast(msg: string, duration = 1.4, color = "#0ea5e9") {
    this.toastEl.textContent = msg;
    this.toastEl.style.background = color;
    this.toastEl.style.opacity = "1";
    this.toastTimer = duration;
  }

  public showLapBanner(text: string, isFinal = false) {
    this.lapBannerEl.textContent = text;
    this.lapBannerEl.style.color = isFinal ? "#f87171" : "#fde047";
    this.lapBannerEl.classList.remove("bk-hidden");
    this.lapBannerTimer = 1.8;
  }

  public triggerLightningFlash(strength = 0.65) {
    this.lightningFlashTimer = 0.34;
    this.lightningFlashEl.style.opacity = String(Math.min(0.75, Math.max(0.2, strength)));
  }

  public tickOverlay(dt: number) {
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer <= 0) this.toastEl.style.opacity = "0";
    }
    if (this.barkLockTimer > 0) {
      this.barkLockTimer = Math.max(0, this.barkLockTimer - dt);
    }
    if (this.barkTimer > 0) {
      this.barkTimer = Math.max(0, this.barkTimer - dt);
      if (this.barkTimer <= 0) this.barkEl.classList.remove("show");
    }
    if (this.lapBannerTimer > 0) {
      this.lapBannerTimer = Math.max(0, this.lapBannerTimer - dt);
      if (this.lapBannerTimer <= 0) this.lapBannerEl.classList.add("bk-hidden");
    }
    if (this.lightningFlashTimer > 0) {
      this.lightningFlashTimer = Math.max(0, this.lightningFlashTimer - dt);
      this.lightningFlashEl.style.opacity = String(Math.max(0, (this.lightningFlashTimer / 0.34) * 0.58));
    }
  }

  public updateHUD(
    player: KartState,
    racers: KartState[],
    totalLaps: number,
    raceTime: number,
    chargeT3: number,
    dt: number
  ) {

    const c = this.hudCache;
    const dispLap = Math.min(totalLaps, player.lap);
    const lapTxt = `LAP ${dispLap}/${totalLaps}`;
    if (lapTxt !== c.lap) { c.lap = lapTxt; this.hudLapEl.textContent = lapTxt; }
    const posTxt = `POS ${player.rank}/${racers.length}`;
    if (posTxt !== c.pos) { c.pos = posTxt; this.hudPosEl.textContent = posTxt; }
    const timeTxt = formatRaceTime(raceTime);
    if (timeTxt !== c.time) { c.time = timeTxt; this.hudTimeEl.textContent = timeTxt; }
    const spdTxt = String(Math.round(Math.abs(player.speed) * 3.15));
    if (spdTxt !== c.spd) { c.spd = spdTxt; this.hudSpdEl.textContent = spdTxt; }

    if (player.wrongWay !== c.wrongWay) {
      c.wrongWay = player.wrongWay;
      this.wrongWayEl.classList.toggle("bk-hidden", !player.wrongWay);
    }
    if (player.onIce !== c.onIce) {
      c.onIce = player.onIce;
      this.iceBadgeEl.classList.toggle("bk-hidden", !player.onIce);
    }
    if (player.inWater !== c.inWater) {
      c.inWater = player.inWater;
      this.waterBadgeEl.classList.toggle("bk-hidden", !player.inWater);
    }
    const shocked = player.shockTime > 0;
    if (shocked !== c.shocked) {
      c.shocked = shocked;
      this.shockBadgeEl.classList.toggle("bk-hidden", !shocked);
    }
    const spored = player.sporeTime > 0 && !shocked;
    if (spored !== c.spored) {
      c.spored = spored;
      this.sporeBadgeEl.classList.toggle("bk-hidden", !spored);
    }
    const boostingNow = player.boostTime > 0;
    if (boostingNow !== c.boosting) {
      c.boosting = boostingNow;
      this.boostVignetteEl.classList.toggle("active", boostingNow);
    }

    const useGpHints = this.inputMode === "gamepad" && this.gpConnected;
    const useTouchHints = this.touch.active && !useGpHints;
    const itemBtnLbl = useGpHints ? this.gpLabels.item : useTouchHints ? "TAP" : "E";
    const driftBtnLbl = useGpHints ? this.gpLabels.drift : useTouchHints ? "DRIFT" : "SPASI";

    let itemIcon = "—";
    let itemName = "ITEM KOSONG";
    let itemCharges = "";
    let itemClass = "";
    if (player.roulette > 0) {
      const pick = ALL_ITEMS[Math.floor(performance.now() / 75) % ALL_ITEMS.length];
      itemIcon = ITEM_META[pick].icon;
      itemName = player.roulette < 1.65 ? `${itemBtnLbl} · STOP ACAK!` : "ACAK ITEM...";
      itemClass = "rolling";
    } else if (player.item) {
      const meta = ITEM_META[player.item];
      itemIcon = meta.icon;
      if (player.item === "tnt") {
        itemName = useGpHints
          ? `${this.gpLabels.item} Lempar · ${this.gpLabels.tntDrop} Taruh`
          : useTouchHints
          ? "TAP Lempar · REM+TAP Taruh"
          : meta.hint || `E · ${meta.name}`;
      } else {
        itemName = `${itemBtnLbl} · ${meta.name}`;
      }
      if (player.item === "boost3" && player.itemCharges > 0) {
        itemCharges = `×${player.itemCharges}`;
      }
      itemClass = "ready";
    }
    if (itemIcon !== c.itemIcon) { c.itemIcon = itemIcon; this.hudItemIconEl.textContent = itemIcon; }
    if (itemName !== c.itemName) { c.itemName = itemName; this.hudItemNameEl.textContent = itemName; }
    if (itemCharges !== c.itemCharges) {
      c.itemCharges = itemCharges;
      this.hudItemChargesEl.textContent = itemCharges;
      this.hudItemChargesEl.classList.toggle("bk-hidden", !itemCharges);
    }
    if (itemClass !== c.itemClass) {
      c.itemClass = itemClass;
      this.hudItemBoxEl.classList.toggle("rolling", itemClass === "rolling");
      this.hudItemBoxEl.classList.toggle("ready", itemClass === "ready");
    }

    // Live mobile touch button feedback (shows current item emoji + drift tier glow + airborne TRICK cue!)
    if (useTouchHints) {
      this.touchItemBtnEl.classList.toggle("ready", itemClass === "ready");
      this.touchItemBtnEl.classList.toggle("rolling", itemClass === "rolling");
      const tiIco = this.touchItemBtnEl.querySelector<HTMLElement>(".bk-ti-ico");
      const tiSub = this.touchItemBtnEl.querySelector<HTMLElement>("small");
      if (tiIco) tiIco.textContent = itemClass ? itemIcon : "🎁";
      if (tiSub) tiSub.textContent = itemCharges ? `ITEM ${itemCharges}` : itemClass === "rolling" ? "STOP!" : "ITEM";

      const isAir = !player.grounded && player.airY > 0.4 && !player.airTricked;
      const tier = player.drifting ? player.chargeLv : 0;
      this.touchDriftBtnEl.classList.toggle("tier-1", tier === 1);
      this.touchDriftBtnEl.classList.toggle("tier-2", tier === 2);
      this.touchDriftBtnEl.classList.toggle("tier-3", tier === 3);
      this.touchDriftBtnEl.classList.toggle("air-trick", isAir);
      const dMain = this.touchDriftBtnEl.querySelector<HTMLElement>("span");
      if (dMain) dMain.textContent = isAir ? "360°!" : "DRIFT";
    }

    let boostW = "0%";
    let boostBg = "";
    let boostLbl = useTouchHints ? "TAHAN DRIFT" : `DRIFT (${driftBtnLbl})`;
    let boostCol = "#94a3b8";
    if (player.boostTime > 0) {
      boostW = `${Math.min(100, Math.round((player.boostTime / 1.8) * 100))}%`;
      boostBg = "linear-gradient(90deg, #38bdf8, #22d3ee)";
      boostLbl = "TURBO AKTIF!";
      boostCol = "#38bdf8";
    } else if (player.drifting && player.charge > 0.05) {
      boostW = `${Math.min(100, Math.round((player.charge / chargeT3) * 100))}%`;
      if (player.chargeLv === 3) {
        boostBg = "linear-gradient(90deg, #a855f7, #e879f9)";
        boostLbl = "DRIFT UNGU · MAX!";
        boostCol = "#e879f9";
      } else if (player.chargeLv === 2) {
        boostBg = "linear-gradient(90deg, #f97316, #fbbf24)";
        boostLbl = "DRIFT ORANYE";
        boostCol = "#fb923c";
      } else if (player.chargeLv === 1) {
        boostBg = "linear-gradient(90deg, #0ea5e9, #38bdf8)";
        boostLbl = "DRIFT BIRU";
        boostCol = "#38bdf8";
      } else {
        boostBg = "linear-gradient(90deg, #94a3b8, #e2e8f0)";
        boostLbl = "MENGISI DRIFT...";
        boostCol = "#cbd5e1";
      }
    }
    if (boostW !== c.boostW) { c.boostW = boostW; this.boostFillEl.style.width = boostW; }
    if (boostBg && boostBg !== c.boostBg) { c.boostBg = boostBg; this.boostFillEl.style.background = boostBg; }
    if (boostLbl !== c.boostLbl) { c.boostLbl = boostLbl; this.boostLabelEl.textContent = boostLbl; }
    if (boostCol !== c.boostCol) { c.boostCol = boostCol; this.boostLabelEl.style.color = boostCol; }

    this.minimapTimer += dt;
    if (this.minimapTimer >= 0.05) {
      this.minimapTimer = 0;
      this.drawMinimap(racers);
    }
  }

  private drawMinimap(racers: KartState[]) {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this.minimapBg) {
      ctx.drawImage(this.minimapBg, 0, 0);
    }

    for (const r of racers) {
      if (r.isPlayer) continue;
      const p = this.worldToMap(r.pos.x, r.pos.z);
      ctx.fillStyle = `#${r.char.accentHex.toString(16).padStart(6, "0")}`;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const pl = racers.find((r) => r.isPlayer);
    if (pl) {
      const p = this.worldToMap(pl.pos.x, pl.pos.z);
      ctx.fillStyle = "#22c55e";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  public showResults(opts: {
    racers: KartState[];
    trackId: TrackId;
    totalLaps: number;
    diff: DifficultyId;
    newRecord: boolean;
    cup?: {
      roundIndex: number;
      totalRounds: number;
      standings: CupStandingRow[];
      isFinalRound: boolean;
      playerWonCup: boolean;
    };
  }) {
    const { racers, trackId, totalLaps, diff, newRecord, cup } = opts;
    const tr = getTrackById(trackId);
    const sorted = [...racers].sort((a, b) => a.rank - b.rank);
    const player = racers.find((r) => r.isPlayer);
    const rank = player ? player.rank : 1;

    const titleEl = this.root.querySelector("#bk-res-title")!;
    const kickerEl = this.root.querySelector("#bk-res-kicker")!;
    const badgeEl = this.root.querySelector("#bk-res-badge")!;
    const rowsEl = this.root.querySelector("#bk-res-rows")!;
    const cupWrap = this.root.querySelector("#bk-cup-standings-wrap")!;
    const cupRows = this.root.querySelector("#bk-cup-rows")!;
    const nextBtn = this.root.querySelector<HTMLButtonElement>("#bk-r-next")!;
    const againBtn = this.root.querySelector<HTMLButtonElement>("#bk-r-again")!;

    if (cup) {
      kickerEl.textContent = `KEJUARAAN RONDE ${cup.roundIndex + 1}/${cup.totalRounds} · ${tr.name.toUpperCase()} · ${DIFFICULTIES[diff].name.toUpperCase()}`;
      if (cup.isFinalRound) {
        titleEl.textContent = cup.playerWonCup ? "🏆 JUARA KEJUARAAN PULAU BEKICOT!" : "🏁 KEJUARAAN SELESAI!";
      } else {
        titleEl.textContent = rank === 1 ? "🏆 MENANG RONDE INI!" : `🏁 FINIS POSISI KE-${rank}`;
      }
    } else {
      kickerEl.textContent = `${tr.name.toUpperCase()} · ${DIFFICULTIES[diff].name.toUpperCase()} · ${totalLaps} LAP`;
      titleEl.textContent =
        rank === 1 ? "🏆 JUARA 1!" : rank === 2 ? "🥈 POSISI KE-2!" : rank === 3 ? "🥉 POSISI KE-3!" : "🏁 FINIS KE-4";
    }

    badgeEl.classList.toggle("bk-hidden", !newRecord && !(cup?.isFinalRound && cup.playerWonCup));
    badgeEl.textContent = cup?.isFinalRound && cup.playerWonCup ? "🏆 PIALA KEJUARAAN DIRAIH!" : "✨ REKOR BARU!";

    const quoteEl = this.root.querySelector<HTMLElement>("#bk-res-quote");
    if (quoteEl && player) {
      const accent = `#${player.char.accentHex.toString(16).padStart(6, "0")}`;
      const won = rank === 1 || !!(cup?.isFinalRound && cup.playerWonCup);
      const quote = pickCharacterBark(player.char, won ? "win" : "lose");
      quoteEl.style.borderColor = accent;
      quoteEl.innerHTML = `<span class="bk-rq-who" style="color:${accent}">${player.char.icon} ${player.char.name}:</span> “${quote}”`;
    }

    const medals = ["🥇", "🥈", "🥉", "4️⃣"];
    rowsEl.innerHTML = sorted
      .map((r, idx) => {
        const timeText = r.finishTime !== null ? formatRaceTime(r.finishTime) : "—";
        const bestText = r.bestLap !== null ? `Best ${formatRaceTime(r.bestLap)}` : "";
        return `
          <div class="bk-res-row ${r.isPlayer ? "is-player" : ""}">
            <span>${medals[idx] || idx + 1}</span>
            <span>${r.char.icon} ${r.name}${r.isPlayer ? " (Kamu)" : ""} <small class="bk-res-veh">${r.vehicle.icon} ${r.vehicle.name}</small></span>
            <span class="bk-res-best">${bestText}</span>
            <span class="bk-res-time">${timeText}</span>
          </div>`;
      })
      .join("");

    if (cup) {
      cupWrap.classList.remove("bk-hidden");
      cupRows.innerHTML = cup.standings
        .map(
          (row, idx) => `
          <div class="bk-res-row ${row.isPlayer ? "is-player" : ""}">
            <span>${medals[idx] || idx + 1}</span>
            <span>${row.icon} ${row.name}${row.isPlayer ? " (Kamu)" : ""}</span>
            <span class="bk-res-best">+${row.lastGain} pts</span>
            <span class="bk-res-time">${row.points} pts</span>
          </div>`
        )
        .join("");
      nextBtn.classList.toggle("bk-hidden", cup.isFinalRound);
      againBtn.classList.toggle("bk-hidden", !cup.isFinalRound);
      this.isCupFinalResult = cup.isFinalRound;
    } else {
      cupWrap.classList.add("bk-hidden");
      nextBtn.classList.add("bk-hidden");
      againBtn.classList.remove("bk-hidden");
      this.isCupFinalResult = false;
    }
    this.refreshInputPrompts();

    // Confetti celebration on win!
    if (rank === 1 || (cup?.isFinalRound && cup.playerWonCup)) {
      this.spawnConfetti();
    }

    this.setScreen("result");
  }

  private spawnConfetti() {
    const colors = ["#fbbf24", "#38bdf8", "#f43f5e", "#4ade80", "#c084fc", "#fb923c"];
    let html = "";
    for (let i = 0; i < 42; i++) {
      const left = (i * 2.4 + Math.random() * 2) % 100;
      const delay = (Math.random() * 1.4).toFixed(2);
      const dur = (2.2 + Math.random() * 1.6).toFixed(2);
      const col = colors[i % colors.length];
      html += `<i style="left:${left}%;background:${col};animation-delay:${delay}s;animation-duration:${dur}s;"></i>`;
    }
    this.confettiEl.innerHTML = html;
  }

  public dispose() {
    this.clearTouchInput();
    if (this.onPointerClearFocus) {
      this.root.removeEventListener("pointerdown", this.onPointerClearFocus as EventListener);
      this.onPointerClearFocus = null;
    }
    if (this.onContextMenuBlock) {
      this.root.removeEventListener("contextmenu", this.onContextMenuBlock);
      this.onContextMenuBlock = null;
    }
    if (this.onTouchWindowBlur) {
      window.removeEventListener("blur", this.onTouchWindowBlur);
      this.onTouchWindowBlur = null;
    }
    if (this.onFsChange) {
      document.removeEventListener("fullscreenchange", this.onFsChange);
      this.onFsChange = null;
    }
    if (this.onOrientationResize) {
      window.removeEventListener("resize", this.onOrientationResize);
      window.removeEventListener("orientationchange", this.onOrientationResize);
      this.onOrientationResize = null;
    }
    this.root.remove();
    this.styleEl.remove();
  }
}

const UI_CSS = `
#bk-ui-root {
  position: absolute;
  inset: 0;
  pointer-events: none;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color: #f8fafc;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  overscroll-behavior: none;
  z-index: 40;
}
#bk-ui-root * {
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
}
#bk-ui-root button { touch-action: manipulation; }
#bk-ui-root input[type="range"] { touch-action: pan-x; }
.bk-modal-card, .bk-help-card { touch-action: pan-y; }
.bk-hidden { display: none !important; }

/* LOADING */
.bk-loading {
  position: absolute;
  inset: 0;
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 50% 35%, #0c4a6e, #081224 72%);
  z-index: 60;
}
.bk-load-box { text-align: center; width: min(420px, 90%); }
.bk-load-track {
  margin: 18px 0 10px;
  height: 10px;
  background: rgba(255, 255, 255, 0.14);
  border-radius: 99px;
  overflow: hidden;
}
.bk-load-bar {
  height: 100%;
  width: 8%;
  background: linear-gradient(90deg, #38bdf8, #fbbf24);
  transition: width 120ms ease;
}
.bk-load-text { font-size: 13px; color: #cbd5e1; font-weight: 600; }

/* MULTI-STEP CONSOLE MENU */
.bk-overlay {
  position: absolute;
  inset: 0;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: max(14px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
  background: linear-gradient(180deg, rgba(6, 14, 30, 0.38) 0%, rgba(6, 14, 30, 0.02) 34%, rgba(6, 14, 30, 0.10) 64%, rgba(6, 14, 30, 0.72) 100%);
}
.bk-overlay[data-step="character"],
.bk-overlay[data-step="vehicle"] {
  background: linear-gradient(180deg, rgba(6, 12, 26, 0.30) 0%, rgba(6, 12, 26, 0.0) 28%, rgba(6, 12, 26, 0.0) 64%, rgba(6, 12, 26, 0.74) 100%);
}
.bk-menu-top-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; z-index: 5; }
.bk-top-left { display: flex; align-items: center; gap: 8px; }
.bk-step-crumbs {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  background: rgba(10, 18, 36, 0.84);
  border: 1px solid rgba(255, 255, 255, 0.16);
  padding: 5px 10px;
  border-radius: 999px;
}
.bk-crumb {
  background: transparent;
  border: none;
  color: #94a3b8;
  font-weight: 800;
  font-size: 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 999px;
}
.bk-crumb span {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: rgba(148, 163, 184, 0.22);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10.5px;
}
.bk-crumb.active { color: #fef08a; background: rgba(251, 191, 36, 0.18); }
.bk-crumb.active span { background: #fbbf24; color: #0f172a; }
.bk-crumb.done { color: #86efac; }
.bk-crumb.done span { background: #22c55e; color: #052e16; }
.bk-crumb-sep { font-style: normal; color: #475569; font-weight: 900; }

.bk-step { flex: 1; display: flex; min-height: 0; position: relative; }

/* STEP 1: HOME SCREEN */
.bk-home-shell { justify-content: space-between; align-items: flex-end; gap: 22px; }
.bk-home-brand { flex: 1 1 260px; max-width: 440px; padding-bottom: 6px; }
.bk-home-sub { margin: 8px 0 12px; font-size: 13.5px; line-height: 1.48; color: #e2e8f0; text-shadow: 0 2px 12px rgba(0, 0, 0, 0.58); }
.bk-home-loadout {
  display: inline-block;
  background: rgba(10, 18, 36, 0.84);
  border: 1px solid rgba(56, 189, 248, 0.42);
  color: #e0f2fe;
  padding: 7px 13px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 800;
}
.bk-home-card {
  width: min(370px, 46vw);
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: rgba(10, 18, 36, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 20px;
  padding: 15px;
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.48);
}
.bk-hero-mode-btn {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  text-align: left;
  padding: 14px 15px;
  border-radius: 14px;
  border: 2px solid rgba(255, 255, 255, 0.12);
  color: #fff;
  cursor: pointer;
  transition: transform 140ms ease, filter 140ms ease;
}
.bk-hero-mode-btn:hover { transform: translateY(-2px); filter: brightness(1.08); }
.bk-hero-arcade {
  background: linear-gradient(135deg, #f59e0b, #ef4444);
  border-color: rgba(254, 240, 138, 0.45);
  box-shadow: 0 10px 26px rgba(239, 68, 68, 0.34);
}
.bk-hero-cup {
  background: linear-gradient(135deg, #0284c7, #4f46e5);
  border-color: rgba(186, 230, 253, 0.40);
  box-shadow: 0 10px 26px rgba(37, 99, 235, 0.32);
}
.bk-hm-ico { font-size: 28px; line-height: 1; }
.bk-hm-text { flex: 1; }
.bk-hm-text b { display: block; font-size: 16px; font-weight: 900; letter-spacing: 0.4px; }
.bk-hm-text small { display: block; font-size: 11px; opacity: 0.90; margin-top: 2px; }
.bk-hm-arr { font-size: 16px; opacity: 0.85; font-weight: 900; }
.bk-home-sub-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.bk-home-sub-actions .bk-btn-ghost { margin-top: 0; padding: 9px 10px; font-size: 12.5px; }

/* STEP 2 & 3: CTR CHARACTER & VEHICLE CAROUSEL */
.bk-carousel-step { flex-direction: column; justify-content: space-between; align-items: stretch; }
.bk-stage-banner { text-align: center; margin-top: 4px; pointer-events: none; }
.bk-stage-kicker {
  display: inline-block;
  background: rgba(10, 18, 36, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.16);
  padding: 5px 15px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 1.8px;
  color: #fde68a;
}
.bk-arrow-btn {
  position: absolute;
  top: 42%;
  transform: translateY(-50%);
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.28);
  background: rgba(10, 18, 36, 0.80);
  color: #f8fafc;
  font-size: 22px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.42);
  transition: transform 130ms ease, background 130ms ease, border-color 130ms ease;
  z-index: 6;
}
.bk-arrow-btn:hover { background: rgba(30, 41, 59, 0.96); border-color: #fbbf24; transform: translateY(-50%) scale(1.08); }
.bk-arrow-left { left: 6px; }
.bk-arrow-right { right: 6px; }

/* BOTTOM CONSOLE DOCK (Steps 2, 3, 4) */
.bk-dock {
  display: grid;
  grid-template-columns: minmax(250px, 1fr) minmax(320px, 1.15fr);
  align-items: end;
  gap: 14px;
  width: 100%;
  margin-top: auto;
}
.bk-dock-card {
  margin: 0 !important;
  padding: 11px 13px;
  border-radius: 15px;
  background: rgba(10, 18, 36, 0.88);
  border: 1.5px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.42);
}
.bk-dock-right {
  background: rgba(10, 18, 36, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 15px;
  padding: 10px 12px;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.42);
}
.bk-inline-stats { margin-top: 7px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.bk-step-nav { display: grid; grid-template-columns: auto 1fr; gap: 8px; margin-top: 8px; }
.bk-nav-back { margin-top: 0 !important; width: auto !important; padding: 10px 13px !important; font-size: 12.5px !important; white-space: nowrap; }
.bk-nav-next { margin-top: 0 !important; padding: 10px 14px !important; font-size: 13.5px !important; }

.bk-veh-info-card { border-color: rgba(56, 189, 248, 0.45); transition: border-color 180ms ease; }
.bk-veh-chip-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
.bk-veh-driver-chip, .bk-track-loadout-chip {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  color: #bae6fd;
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.35);
  padding: 3px 9px;
  border-radius: 999px;
}
.bk-track-loadout-chip { margin-bottom: 6px; }
.bk-veh-special-badge {
  display: inline-block;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.7px;
  color: #fbbf24;
  background: rgba(251, 191, 36, 0.16);
  border: 1px solid #fbbf24;
  padding: 2.5px 9px;
  border-radius: 999px;
  text-transform: uppercase;
}
.bk-veh-ico-box { border-color: #38bdf8; }
.bk-combo-mini-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-top: 4px; font-size: 11.5px; font-weight: 800; color: #fde68a; }
.bk-combo-mini-head small { color: #94a3b8; font-weight: 600; font-size: 10px; }

.bk-track-step { align-items: flex-end; }
.bk-track-dock { grid-template-columns: 1.35fr 1fr; }
.bk-track-sub { margin-top: 6px; font-size: 11.5px; color: #cbd5e1; font-weight: 600; }
.bk-settings-card { width: min(440px, 100%); }
.bk-settings-vol { flex-direction: column; gap: 10px; margin: 14px 0 8px; }

@media (max-width: 780px) {
  .bk-home-shell { flex-direction: column; align-items: stretch; }
  .bk-home-card { width: 100%; }
  .bk-dock, .bk-track-dock { grid-template-columns: 1fr; gap: 8px; }
  .bk-arrow-btn { width: 42px; height: 42px; font-size: 18px; top: 34%; }
}
.bk-badge-track {
  background: rgba(12, 20, 38, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.16);
  padding: 8px 14px;
  border-radius: 999px;
  font-weight: 800;
  font-size: 14px;
  color: #fde047;
}
.bk-badge-track small { color: #cbd5e1; font-weight: 500; margin-left: 8px; }
.bk-top-actions { display: flex; gap: 8px; }
.bk-icon-pill {
  background: rgba(15, 23, 42, 0.80);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #f8fafc;
  padding: 8px 14px;
  border-radius: 999px;
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
}
.bk-icon-pill:hover { background: rgba(30, 41, 59, 0.94); }
.bk-gp-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-color: rgba(74, 222, 128, 0.52);
  background: rgba(6, 78, 59, 0.78);
  color: #bbf7d0;
}
.bk-gp-pill:hover { background: rgba(6, 95, 70, 0.92); }
.bk-gp-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #4ade80;
  box-shadow: 0 0 8px #4ade80;
}
.bk-gp-menu-hint {
  margin-top: 8px;
  display: inline-block;
  background: rgba(15, 23, 42, 0.80);
  border: 1px solid rgba(74, 222, 128, 0.35);
  color: #d1fae5;
  padding: 6px 12px;
  border-radius: 10px;
  font-size: 11.5px;
  line-height: 1.4;
}
.bk-gp-focus {
  outline: 2.5px solid #fbbf24 !important;
  outline-offset: 3px;
  border-radius: 12px;
  box-shadow: 0 0 0 5px rgba(251, 191, 36, 0.24), 0 0 18px rgba(251, 191, 36, 0.32) !important;
}

.bk-menu-shell { display: flex; justify-content: space-between; align-items: flex-end; gap: 18px; flex-wrap: nowrap; min-height: 0; }
.bk-menu-left { flex: 1 1 220px; min-width: 0; max-width: 390px; padding-bottom: 6px; }
.bk-logo-kicker { font-size: 11px; letter-spacing: 2px; font-weight: 800; color: #38bdf8; margin-bottom: 5px; }
.bk-logo { margin: 0; font-size: clamp(30px, 4.4vw, 54px); line-height: 0.96; font-weight: 900; letter-spacing: -1px; text-shadow: 0 6px 24px rgba(0, 0, 0, 0.48); }
.bk-logo em { font-style: normal; color: #fbbf24; }
.bk-persona-card {
  margin: 10px 0 11px;
  padding: 9px 12px;
  border-radius: 13px;
  background: rgba(10, 18, 36, 0.84);
  border: 1.5px solid #ef4444;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.36);
}
.bk-persona-card.pop { animation: bk-pop-in 240ms cubic-bezier(0.22, 1, 0.36, 1); }
.bk-persona-head { display: flex; align-items: center; gap: 9px; margin-bottom: 5px; }
.bk-persona-ico {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 19px;
  background: rgba(15, 23, 42, 0.92);
  border: 1.5px solid #ef4444;
  flex-shrink: 0;
}
.bk-persona-top { display: flex; align-items: baseline; gap: 7px; flex-wrap: wrap; }
.bk-persona-name { font-size: 14px; font-weight: 900; color: #f8fafc; }
.bk-persona-style { font-size: 10px; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; }
.bk-persona-epithet { font-size: 11px; color: #cbd5e1; font-weight: 600; }
.bk-persona-quote { font-size: 12px; line-height: 1.38; color: #f1f5f9; font-style: italic; }

@keyframes bk-pop-in {
  0% { opacity: 0.45; transform: translateY(5px) scale(0.97); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

.bk-bark {
  position: absolute;
  bottom: 58px;
  left: 16px;
  max-width: min(350px, 56vw);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 13px 8px 9px;
  border-radius: 14px;
  background: rgba(10, 18, 36, 0.90);
  border: 2px solid #ef4444;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.42);
  opacity: 0;
  transform: translateX(-18px) scale(0.95);
  transition: opacity 160ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}
.bk-bark.show { opacity: 1; transform: translateX(0) scale(1); }
.bk-bark-avatar {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 21px;
  background: rgba(15, 23, 42, 0.95);
  border: 2px solid #ef4444;
  flex-shrink: 0;
}
.bk-bark-body { min-width: 0; }
.bk-bark-head { display: flex; align-items: center; gap: 6px; margin-bottom: 1px; }
.bk-bark-name { font-size: 11px; font-weight: 900; letter-spacing: 0.7px; text-transform: uppercase; }
.bk-bark-tag {
  font-size: 9px;
  font-weight: 900;
  padding: 1px 5px;
  border-radius: 99px;
  background: rgba(239, 68, 68, 0.25);
  border: 1px solid rgba(248, 113, 113, 0.6);
  color: #fecaca;
}
.bk-bark-text { font-size: 13px; font-weight: 800; color: #f8fafc; line-height: 1.25; }

.bk-res-quote {
  margin: 4px 0 10px;
  padding: 8px 12px;
  border-radius: 11px;
  background: rgba(30, 41, 59, 0.78);
  border-left: 3.5px solid #fbbf24;
  font-size: 13px;
  color: #f1f5f9;
  font-style: italic;
  text-align: left;
}
.bk-rq-who { font-style: normal; font-weight: 900; margin-right: 4px; }
.bk-record-pill {
  display: inline-block;
  background: rgba(15, 23, 42, 0.80);
  border: 1px solid rgba(251, 191, 36, 0.42);
  color: #fde68a;
  padding: 6px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 700;
}

.bk-menu-card {
  width: min(492px, 55vw);
  flex: 0 0 auto;
  max-height: calc(100vh - 76px);
  overflow-y: auto;
  background: rgba(11, 20, 38, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 18px;
  padding: 11px 13px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
}
@media (max-width: 760px) {
  .bk-menu-shell { flex-direction: column; align-items: stretch; gap: 10px; }
  .bk-menu-left { max-width: 100%; padding-bottom: 0; }
  .bk-persona-quote { display: none; }
  .bk-menu-card { width: 100%; max-height: calc(100vh - 150px); }
}
.bk-mode-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; margin-bottom: 8px; }
.bk-mode-btn {
  text-align: left;
  padding: 6px 10px;
  border-radius: 10px;
  background: rgba(30, 41, 59, 0.68);
  border: 2px solid rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  font-weight: 800;
  font-size: 12.5px;
  cursor: pointer;
}
.bk-mode-btn small { display: block; font-size: 10px; font-weight: 500; color: #94a3b8; margin-top: 1px; }
.bk-mode-btn.active { border-color: #fbbf24; background: rgba(251, 191, 36, 0.16); }

.bk-section-title { font-size: 10px; text-transform: uppercase; letter-spacing: 1.3px; color: #94a3b8; font-weight: 800; margin-bottom: 5px; }
.bk-track-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px; }
.bk-track-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 5px 3px;
  border-radius: 9px;
  background: rgba(30, 41, 59, 0.66);
  border: 2px solid rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  cursor: pointer;
}
.bk-track-btn:hover { background: rgba(51, 65, 85, 0.8); }
.bk-track-btn.active { border-color: #38bdf8; background: rgba(56, 189, 248, 0.18); color: #fff; }
.bk-track-ico { font-size: 16px; }
.bk-track-nm { font-size: 10px; font-weight: 800; text-align: center; line-height: 1.15; }

.bk-cup-info {
  background: rgba(251, 191, 36, 0.12);
  border: 1px solid rgba(251, 191, 36, 0.35);
  border-radius: 10px;
  padding: 7px 10px;
  font-size: 11.5px;
}
.bk-cup-info b { display: block; color: #fde047; margin-bottom: 2px; }
.bk-cup-info span { color: #e2e8f0; font-size: 10.5px; }

.bk-pick-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
#bk-veh-grid { grid-template-columns: repeat(3, 1fr); gap: 5px; }
.bk-pick-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 5px 4px;
  border-radius: 9px;
  background: rgba(30, 41, 59, 0.66);
  border: 2px solid rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  cursor: pointer;
  transition: border-color 120ms ease, background 120ms ease, box-shadow 120ms ease;
}
.bk-pick-card:hover { background: rgba(51, 65, 85, 0.80); }
.bk-char-card.active { border-color: #fbbf24; background: rgba(251, 191, 36, 0.16); }
.bk-veh-card.active { border-color: #38bdf8; background: rgba(56, 189, 248, 0.18); }
.bk-special-card {
  border-color: rgba(251, 191, 36, 0.42);
  background: linear-gradient(155deg, rgba(46, 36, 16, 0.72), rgba(15, 23, 42, 0.84));
}
.bk-special-card[data-veh="roket"] {
  border-color: rgba(34, 211, 238, 0.45);
  background: linear-gradient(155deg, rgba(12, 42, 64, 0.74), rgba(15, 23, 42, 0.84));
}
.bk-special-card.active {
  border-color: #fbbf24;
  background: linear-gradient(155deg, rgba(251, 191, 36, 0.28), rgba(30, 41, 59, 0.88));
  box-shadow: 0 0 14px rgba(251, 191, 36, 0.30);
}
.bk-special-card[data-veh="roket"].active {
  border-color: #22d3ee;
  background: linear-gradient(155deg, rgba(34, 211, 238, 0.28), rgba(15, 23, 42, 0.90));
  box-shadow: 0 0 14px rgba(34, 211, 238, 0.34);
}
.bk-sp-pill {
  position: absolute;
  top: 2px;
  right: 3px;
  font-size: 7.5px;
  font-weight: 900;
  letter-spacing: 0.4px;
  color: #fde047;
  background: rgba(10, 16, 30, 0.85);
  border: 1px solid rgba(251, 191, 36, 0.55);
  padding: 0.5px 4px;
  border-radius: 99px;
  line-height: 1.3;
}
.bk-special-card[data-veh="roket"] .bk-sp-pill {
  color: #67e8f9;
  border-color: rgba(34, 211, 238, 0.65);
}
.bk-pick-ico { font-size: 17px; line-height: 1.1; }
.bk-pick-nm { font-weight: 800; font-size: 10.5px; text-align: center; line-height: 1.15; }
.bk-pick-trait { font-size: 9px; color: #94a3b8; font-weight: 600; text-align: center; }
.bk-char-card.active .bk-pick-trait { color: #fde68a; }
.bk-veh-card.active .bk-pick-trait { color: #bae6fd; }

.bk-combo-summary {
  margin-top: 6px;
  padding: 6px 9px;
  border-radius: 9px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.10);
  display: grid;
  grid-template-columns: 1.25fr 1fr;
  align-items: center;
  gap: 8px;
}
.bk-combo-title { font-size: 11.5px; font-weight: 800; color: #f8fafc; }
.bk-combo-desc { font-size: 10px; color: #94a3b8; margin-top: 2px; }
.bk-combo-stats { gap: 3px; }
.bk-stats { display: flex; flex-direction: column; gap: 2.5px; }
.bk-stat-row { display: flex; align-items: center; gap: 5px; font-size: 9px; font-weight: 700; color: #94a3b8; }
.bk-stat-row span { width: 22px; }
.bk-bar-track { flex: 1; height: 5px; background: rgba(255, 255, 255, 0.12); border-radius: 99px; overflow: hidden; }
.bk-bar-fill { height: 100%; border-radius: 99px; transition: width 180ms ease; }
.bk-res-veh { font-size: 10.5px; color: #94a3b8; font-weight: 600; margin-left: 4px; }

.bk-row-2col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.bk-diff-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
.bk-2col-row { grid-template-columns: repeat(2, 1fr); }
.bk-mobile-cfg-row { gap: 8px; }
.bk-diff-btn, .bk-qual-btn, .bk-tsteer-btn, .bk-autogas-btn {
  padding: 7px 5px;
  border-radius: 9px;
  background: rgba(30, 41, 59, 0.7);
  border: 2px solid rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  font-weight: 800;
  font-size: 11.5px;
  cursor: pointer;
}
.bk-diff-btn.active, .bk-qual-btn.active, .bk-tsteer-btn.active, .bk-autogas-btn.active { border-color: #38bdf8; background: rgba(56, 189, 248, 0.2); color: #fff; }

.bk-vol-row { display: flex; gap: 12px; margin-top: 9px; font-size: 11.5px; color: #cbd5e1; }
.bk-vol-row label { flex: 1; display: flex; align-items: center; gap: 6px; font-weight: 600; }
.bk-vol-row input[type="range"] { flex: 1; accent-color: #fbbf24; cursor: pointer; }

.bk-btn-primary {
  width: 100%;
  margin-top: 10px;
  padding: 12px 16px;
  border: none;
  border-radius: 12px;
  background: linear-gradient(135deg, #f59e0b, #ef4444);
  color: #fff;
  font-size: 14.5px;
  font-weight: 900;
  letter-spacing: 0.5px;
  cursor: pointer;
  box-shadow: 0 8px 22px rgba(239, 68, 68, 0.36);
}
.bk-btn-primary:hover { filter: brightness(1.08); }
.bk-btn-primary span { font-size: 11.5px; opacity: 0.85; font-weight: 700; }
.bk-btn-ghost {
  width: 100%;
  margin-top: 7px;
  padding: 10px 14px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.72);
  color: #f8fafc;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
}
.bk-btn-ghost:hover { background: rgba(51, 65, 85, 0.85); }

/* HUD */
.bk-hud { position: absolute; inset: 0; pointer-events: none; }
.bk-hud-top {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  left: max(14px, env(safe-area-inset-left));
  display: flex;
  gap: 7px;
  flex-wrap: wrap;
  max-width: calc(100% - 190px);
}
.bk-pill {
  background: rgba(10, 18, 34, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.16);
  padding: 7px 12px;
  border-radius: 11px;
  font-weight: 800;
  font-size: 14px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28);
}
.bk-pill-track { color: #fde047; }
.bk-pill-lap { color: #38bdf8; }
.bk-pill-pos { color: #4ade80; }
.bk-pill-time { color: #f8fafc; font-variant-numeric: tabular-nums; }
.bk-pill-btn { pointer-events: auto; cursor: pointer; color: #e2e8f0; font-size: 13px; }

.bk-item-box {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  min-width: 118px;
  max-width: 158px;
  background: rgba(10, 18, 34, 0.90);
  border: 2px solid rgba(255, 255, 255, 0.22);
  border-radius: 16px;
  padding: 6px 10px;
  text-align: center;
  pointer-events: auto;
  cursor: pointer;
}
.bk-item-charges {
  position: absolute;
  top: -8px;
  right: -8px;
  background: linear-gradient(135deg, #f97316, #ef4444);
  color: #fff;
  font-size: 11px;
  font-weight: 900;
  padding: 2px 7px;
  border-radius: 999px;
  border: 2px solid #0b1426;
  box-shadow: 0 3px 10px rgba(249, 115, 22, 0.55);
}
.bk-boost-vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 180ms ease;
  background: radial-gradient(circle at 50% 50%, rgba(56, 189, 248, 0) 56%, rgba(14, 165, 233, 0.24) 100%);
}
.bk-boost-vignette.active { opacity: 1; }
.bk-lightning-flash {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  background: radial-gradient(circle at 50% 35%, rgba(240, 249, 255, 0.95), rgba(56, 189, 248, 0.55) 75%);
}
@media (max-width: 1180px) {
  .bk-item-box { top: 62px; }
}
.bk-item-box.rolling { border-color: #fbbf24; }
.bk-item-box.ready { border-color: #38bdf8; box-shadow: 0 0 18px rgba(56, 189, 248, 0.45); }
.bk-item-icon { font-size: 30px; line-height: 1.15; }
.bk-item-name { font-size: 10px; font-weight: 800; color: #cbd5e1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

#bk-minimap {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  right: max(14px, env(safe-area-inset-right));
  width: 156px;
  height: 156px;
  background: rgba(10, 18, 34, 0.82);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 16px;
}

.bk-speed-panel {
  position: absolute;
  bottom: 18px;
  right: 18px;
  min-width: 168px;
  background: rgba(10, 18, 34, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 16px;
  padding: 12px 16px;
  text-align: right;
}
.bk-spd-num { font-size: 36px; font-weight: 900; line-height: 0.95; font-variant-numeric: tabular-nums; }
.bk-spd-unit { font-size: 11px; letter-spacing: 1.4px; color: #94a3b8; font-weight: 800; margin-bottom: 8px; }
.bk-boost-bar { height: 9px; background: rgba(255, 255, 255, 0.14); border-radius: 99px; overflow: hidden; }
.bk-boost-fill { height: 100%; width: 0%; transition: width 40ms linear; border-radius: 99px; }
.bk-boost-label { margin-top: 5px; font-size: 11px; font-weight: 900; letter-spacing: 0.8px; }

.bk-controls-hint {
  position: absolute;
  bottom: 18px;
  left: 16px;
  background: rgba(11, 20, 38, 0.68);
  border: 1px solid rgba(255, 255, 255, 0.12);
  padding: 8px 13px;
  border-radius: 11px;
  font-size: 12px;
  color: #e2e8f0;
}

.bk-ice-badge {
  position: absolute;
  bottom: 64px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(14, 165, 233, 0.86);
  padding: 5px 14px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.8px;
}
.bk-water-badge {
  position: absolute;
  bottom: 64px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(8, 145, 178, 0.90);
  border: 1px solid rgba(103, 232, 249, 0.65);
  padding: 5px 15px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.8px;
  box-shadow: 0 4px 14px rgba(6, 182, 212, 0.35);
}
.bk-shock-badge {
  position: absolute;
  bottom: 98px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(202, 138, 4, 0.92);
  border: 1px solid rgba(254, 240, 138, 0.8);
  color: #fff;
  padding: 5px 15px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.8px;
  box-shadow: 0 4px 16px rgba(234, 179, 8, 0.45);
}
.bk-spore-badge {
  position: absolute;
  bottom: 98px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(77, 124, 15, 0.92);
  border: 1px solid rgba(190, 242, 100, 0.8);
  color: #fff;
  padding: 5px 15px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.8px;
  box-shadow: 0 4px 16px rgba(132, 204, 22, 0.45);
}
.bk-toast {
  position: absolute;
  top: 102px;
  left: 50%;
  transform: translateX(-50%);
  padding: 7px 18px;
  border-radius: 999px;
  font-weight: 900;
  font-size: 14px;
  letter-spacing: 0.8px;
  opacity: 0;
  transition: opacity 140ms ease;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.3);
  z-index: 55;
  pointer-events: none;
}
.bk-countdown {
  position: absolute;
  top: 42%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: clamp(64px, 11vw, 118px);
  font-weight: 900;
  text-shadow: 0 10px 30px rgba(0, 0, 0, 0.65);
}
.bk-lap-banner {
  position: absolute;
  top: 28%;
  left: 50%;
  transform: translateX(-50%);
  font-size: clamp(32px, 5vw, 52px);
  font-weight: 900;
  letter-spacing: 2px;
  text-shadow: 0 6px 24px rgba(0, 0, 0, 0.7);
}
.bk-wrongway {
  position: absolute;
  top: 34%;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(220, 38, 38, 0.92);
  padding: 10px 22px;
  border-radius: 14px;
  font-weight: 900;
  font-size: 22px;
  text-align: center;
}
.bk-wrongway small { display: block; font-size: 12px; letter-spacing: 1.5px; opacity: 0.92; }

/* MODALS */
.bk-modal {
  position: absolute;
  inset: 0;
  pointer-events: auto;
  background: rgba(8, 15, 30, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(14px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
  overflow: hidden;
}
.bk-modal-card {
  position: relative;
  z-index: 2;
  width: min(560px, 100%);
  max-height: min(90dvh, 92vh);
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  background: rgba(15, 23, 42, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 18px;
  padding: 20px 22px;
  text-align: center;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
}
.bk-modal-card h2 { margin: 0 0 8px; font-size: 24px; font-weight: 900; }
.bk-confirm-modal { z-index: 40; }
.bk-confirm-card { width: min(430px, 100%); border-color: rgba(251, 191, 36, 0.38); }
.bk-confirm-msg { margin: 4px 0 18px; font-size: 14px; line-height: 1.5; color: #cbd5e1; }
.bk-confirm-actions { display: grid; grid-template-columns: 1fr 1.25fr; gap: 10px; }
.bk-res-kicker { font-size: 11px; letter-spacing: 1.6px; color: #38bdf8; font-weight: 800; }
.bk-res-badge {
  display: inline-block;
  margin: 4px 0 10px;
  background: rgba(251, 191, 36, 0.2);
  border: 1px solid #fbbf24;
  color: #fde047;
  padding: 4px 12px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 800;
}
.bk-res-panels { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin: 12px 0 14px; text-align: left; }
.bk-sub-label { font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; color: #94a3b8; font-weight: 800; margin-bottom: 6px; }
.bk-res-rows { display: flex; flex-direction: column; gap: 6px; }
.bk-res-row {
  display: grid;
  grid-template-columns: 28px 1fr auto auto;
  align-items: center;
  gap: 6px;
  background: rgba(30, 41, 59, 0.72);
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 13px;
}
.bk-res-row.is-player { border: 1.5px solid #fbbf24; background: rgba(251, 191, 36, 0.16); font-weight: 800; }
.bk-res-best { font-size: 10.5px; color: #94a3b8; }
.bk-res-time { font-variant-numeric: tabular-nums; font-weight: 800; color: #38bdf8; }
.bk-help-card { text-align: left; max-height: 86vh; overflow-y: auto; }
.bk-help-card ul { padding-left: 18px; line-height: 1.55; font-size: 13.5px; color: #e2e8f0; margin: 10px 0 14px; }
.bk-help-card li { margin-bottom: 7px; }

/* CONFETTI */
.bk-confetti { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 1; }
.bk-confetti i {
  position: absolute;
  top: -16px;
  width: 9px;
  height: 15px;
  border-radius: 2px;
  animation: bk-fall linear infinite;
}
@keyframes bk-fall {
  0% { transform: translateY(-20px) rotate(0deg); opacity: 1; }
  100% { transform: translateY(110vh) rotate(680deg); opacity: 0.6; }
}

/* MOBILE LANDSCAPE ENFORCEMENT OVERLAY */
.bk-rotate-overlay {
  position: absolute;
  inset: 0;
  z-index: 80;
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(20px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) max(20px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
  background: radial-gradient(circle at 50% 35%, rgba(12, 74, 110, 0.96), rgba(8, 18, 36, 0.98) 72%);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.bk-rotate-card {
  width: min(360px, 100%);
  text-align: center;
  background: rgba(15, 23, 42, 0.90);
  border: 1.5px solid rgba(56, 189, 248, 0.42);
  border-radius: 22px;
  padding: 24px 20px;
  box-shadow: 0 22px 54px rgba(0, 0, 0, 0.55);
}
.bk-rotate-card h2 {
  margin: 12px 0 8px;
  font-size: 21px;
  font-weight: 900;
  color: #fde047;
}
.bk-rotate-card p {
  margin: 0 0 18px;
  font-size: 13.5px;
  line-height: 1.5;
  color: #cbd5e1;
}
.bk-rotate-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 76px;
}
.bk-phone-frame {
  width: 38px;
  height: 64px;
  border: 3px solid #38bdf8;
  border-radius: 9px;
  position: relative;
  background: rgba(56, 189, 248, 0.14);
  box-shadow: 0 0 20px rgba(56, 189, 248, 0.35);
  animation: bk-rotate-phone 2.2s ease-in-out infinite;
}
.bk-phone-frame span {
  position: absolute;
  bottom: 5px;
  left: 50%;
  transform: translateX(-50%);
  width: 12px;
  height: 3px;
  border-radius: 99px;
  background: #38bdf8;
}
@keyframes bk-rotate-phone {
  0%, 18% { transform: rotate(0deg); }
  48%, 72% { transform: rotate(-90deg); }
  100% { transform: rotate(0deg); }
}

/* PRO MULTI-TOUCH CONTROLS & MOBILE HUD REFLOW */
.bk-touch-wrap {
  position: absolute;
  inset: auto max(14px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  pointer-events: none;
  z-index: 15;
}
.bk-touch-left, .bk-touch-right {
  pointer-events: auto;
  touch-action: none;
}

/* Unified Slide-Friendly Steer Pad */
.bk-t-steer-pad {
  display: flex;
  align-items: center;
  width: 176px;
  height: 78px;
  border-radius: 22px;
  background: rgba(10, 18, 36, 0.68);
  border: 2px solid rgba(255, 255, 255, 0.24);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.40);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  overflow: hidden;
  touch-action: none;
}
.bk-t-dir {
  flex: 1;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  font-weight: 900;
  color: rgba(248, 250, 252, 0.88);
  transition: background 70ms ease, transform 70ms ease, color 70ms ease;
}
.bk-t-dir-sep {
  width: 2px;
  height: 52%;
  background: rgba(255, 255, 255, 0.16);
}
.bk-t-dir.pressed {
  background: rgba(56, 189, 248, 0.36);
  color: #ffffff;
  transform: scale(0.95);
}

/* Analog Virtual Thumbstick */
.bk-t-joy-base {
  position: relative;
  width: 132px;
  height: 132px;
  border-radius: 50%;
  background: rgba(10, 18, 36, 0.56);
  border: 2px solid rgba(255, 255, 255, 0.24);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.38);
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
}
.bk-t-joy-base.pressed { border-color: rgba(56, 189, 248, 0.72); }
.bk-t-joy-ring {
  position: absolute;
  inset: 16px;
  border-radius: 50%;
  border: 1.5px dashed rgba(255, 255, 255, 0.18);
  pointer-events: none;
}
.bk-t-joy-knob {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 32%, #7dd3fc, #0284c7 75%);
  border: 2.5px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 6px 18px rgba(2, 132, 199, 0.55);
  pointer-events: none;
  will-change: transform;
}

/* Right-Hand Ergonomic Action Cluster */
.bk-touch-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
}
.bk-touch-right-top, .bk-touch-right-bot {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}
.bk-t-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.28);
  background: rgba(10, 18, 36, 0.72);
  color: #f8fafc;
  font-weight: 900;
  font-size: 13px;
  line-height: 1.05;
  touch-action: none;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
  transition: transform 65ms ease, border-color 110ms ease, background 110ms ease, box-shadow 110ms ease;
}
.bk-t-btn small { font-size: 9px; letter-spacing: 0.5px; opacity: 0.82; margin-top: 2px; }
.bk-t-btn.pressed { transform: scale(0.91); filter: brightness(1.18); }

.bk-t-drift {
  width: 78px;
  height: 78px;
  font-size: 14px;
  background: rgba(14, 116, 144, 0.62);
  border-color: rgba(56, 189, 248, 0.65);
}
.bk-t-drift.pressed { background: rgba(14, 165, 233, 0.82); }
.bk-t-drift.tier-1 { border-color: #38bdf8; box-shadow: 0 0 22px rgba(56, 189, 248, 0.72); }
.bk-t-drift.tier-2 { border-color: #fb923c; background: rgba(194, 65, 12, 0.74); box-shadow: 0 0 24px rgba(251, 146, 60, 0.78); }
.bk-t-drift.tier-3 { border-color: #e879f9; background: rgba(126, 34, 206, 0.78); box-shadow: 0 0 26px rgba(232, 121, 249, 0.86); }
.bk-t-drift.air-trick { border-color: #fde047; background: rgba(202, 138, 4, 0.82); box-shadow: 0 0 24px rgba(250, 204, 21, 0.82); }

.bk-t-brake {
  width: 62px;
  height: 62px;
  font-size: 12px;
  background: rgba(153, 27, 27, 0.62);
  border-color: rgba(248, 113, 113, 0.58);
}
.bk-t-brake.pressed { background: rgba(220, 38, 38, 0.84); }

.bk-t-gas {
  width: 66px;
  height: 66px;
  font-size: 13px;
  background: rgba(21, 128, 61, 0.70);
  border-color: rgba(74, 222, 128, 0.72);
}
.bk-t-gas.pressed { background: rgba(34, 197, 94, 0.90); }
.bk-t-gas.bk-t-startboost {
  width: 74px;
  height: 74px;
  background: linear-gradient(135deg, #f59e0b, #ef4444);
  border-color: #fef08a;
  box-shadow: 0 0 24px rgba(251, 191, 36, 0.75);
  animation: bk-pulse-boost 0.75s ease-in-out infinite alternate;
}
.bk-t-gas.bk-t-startboost span { font-size: 10px; font-weight: 900; margin-top: 1px; }
@keyframes bk-pulse-boost {
  from { transform: scale(1); }
  to { transform: scale(1.07); }
}

.bk-t-item {
  width: 64px;
  height: 64px;
  background: rgba(30, 41, 59, 0.74);
  border-color: rgba(255, 255, 255, 0.30);
}
.bk-t-item .bk-ti-ico { font-size: 22px; line-height: 1; }
.bk-t-item.rolling { border-color: #fbbf24; background: rgba(161, 98, 7, 0.70); }
.bk-t-item.ready {
  border-color: #38bdf8;
  background: rgba(3, 105, 161, 0.80);
  box-shadow: 0 0 20px rgba(56, 189, 248, 0.72);
}

.bk-t-rear {
  width: 50px;
  height: 50px;
  font-size: 16px;
  background: rgba(15, 23, 42, 0.66);
  border-color: rgba(255, 255, 255, 0.22);
}
.bk-t-rear small { font-size: 8px; }
.bk-t-rear.pressed { border-color: #fde047; background: rgba(202, 138, 4, 0.75); }

/* Touch Mode HUD Reflow: ZERO overlap with left/right thumb controls! */
#bk-ui-root.bk-touch-mode .bk-speed-panel {
  right: auto;
  left: 50%;
  transform: translateX(-50%);
  bottom: max(14px, env(safe-area-inset-bottom));
  min-width: 118px;
  padding: 6px 12px;
  border-radius: 13px;
  text-align: center;
  background: rgba(10, 18, 34, 0.78);
}
#bk-ui-root.bk-touch-mode .bk-spd-num { font-size: 24px; display: inline; }
#bk-ui-root.bk-touch-mode .bk-spd-unit { font-size: 9px; display: inline; margin-left: 4px; margin-bottom: 0; }
#bk-ui-root.bk-touch-mode .bk-boost-bar { height: 7px; margin-top: 4px; }
#bk-ui-root.bk-touch-mode .bk-boost-label { font-size: 9.5px; margin-top: 3px; }
#bk-ui-root.bk-touch-mode .bk-bark {
  bottom: auto;
  top: calc(max(12px, env(safe-area-inset-top)) + 44px);
  left: max(12px, env(safe-area-inset-left));
  max-width: min(260px, 56vw);
  padding: 6px 10px 6px 7px;
}
#bk-ui-root.bk-touch-mode .bk-bark-avatar { width: 30px; height: 30px; font-size: 16px; }
#bk-ui-root.bk-touch-mode .bk-bark-text { font-size: 11.5px; }
#bk-ui-root.bk-touch-mode .bk-ice-badge,
#bk-ui-root.bk-touch-mode .bk-water-badge { bottom: calc(max(14px, env(safe-area-inset-bottom)) + 74px); font-size: 10.5px; padding: 4px 11px; }
#bk-ui-root.bk-touch-mode .bk-shock-badge,
#bk-ui-root.bk-touch-mode .bk-spore-badge { bottom: calc(max(14px, env(safe-area-inset-bottom)) + 104px); font-size: 10.5px; padding: 4px 11px; }

/* MOBILE PORTRAIT & NARROW SCREENS (<= 640px) */
@media (max-width: 640px) {
  .bk-overlay {
    padding: max(10px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  }
  .bk-badge-track { font-size: 12px; padding: 6px 10px; max-width: 48vw; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bk-badge-track small { display: none; }
  .bk-pill-lbl { display: none; }
  .bk-icon-pill { padding: 7px 10px; font-size: 12.5px; }
  .bk-top-actions { gap: 5px; }
  .bk-step-crumbs { padding: 4px 6px; gap: 3px; }
  .bk-crumb { font-size: 0; padding: 2px 4px; gap: 0; }
  .bk-crumb.active { font-size: 10.5px; padding: 2px 7px; gap: 4px; }
  .bk-crumb span { width: 16px; height: 16px; font-size: 9.5px; }
  .bk-home-brand { padding-bottom: 0; }
  .bk-home-sub { font-size: 12px; margin: 6px 0 8px; }
  .bk-home-card { padding: 12px; gap: 8px; border-radius: 16px; }
  .bk-hero-mode-btn { padding: 11px 12px; }
  .bk-hm-ico { font-size: 24px; }
  .bk-hm-text b { font-size: 14.5px; }
  .bk-stage-kicker { font-size: 9.5px; letter-spacing: 1px; padding: 4px 10px; }
  .bk-dock-card { padding: 9px 10px; }
  .bk-dock-right { padding: 8px 9px; }
  .bk-persona-quote { font-size: 11px; }
  .bk-track-grid { gap: 4px; }
  .bk-track-nm { font-size: 9px; }
  .bk-nav-back { padding: 9px 10px !important; font-size: 11.5px !important; }
  .bk-nav-next { padding: 9px 11px !important; font-size: 12.5px !important; }

  /* HUD Portrait */
  .bk-hud-top { gap: 5px; max-width: calc(100% - 112px); }
  .bk-pill { padding: 5px 8px; font-size: 11.5px; border-radius: 9px; }
  .bk-pill-track { display: none; }
  #bk-minimap { width: 92px; height: 92px; border-radius: 12px; }
  .bk-item-box { top: calc(max(12px, env(safe-area-inset-top)) + 36px); min-width: 92px; max-width: 126px; padding: 4px 7px; border-radius: 12px; }
  .bk-item-icon { font-size: 22px; }
  .bk-item-name { font-size: 9px; }
  .bk-toast { top: calc(max(12px, env(safe-area-inset-top)) + 106px); font-size: 12px; padding: 5px 13px; max-width: 88vw; text-align: center; }

  /* Portrait Touch Controls Sizing */
  .bk-t-steer-pad { width: 134px; height: 64px; border-radius: 18px; }
  .bk-t-dir { font-size: 22px; }
  .bk-t-joy-base { width: 112px; height: 112px; }
  .bk-t-joy-knob { width: 46px; height: 46px; }
  .bk-t-drift { width: 66px; height: 66px; font-size: 12px; }
  .bk-t-brake { width: 50px; height: 50px; font-size: 10.5px; }
  .bk-t-gas { width: 56px; height: 56px; font-size: 11px; }
  .bk-t-gas.bk-t-startboost { width: 62px; height: 62px; }
  .bk-t-item { width: 54px; height: 54px; }
  .bk-t-item .bk-ti-ico { font-size: 18px; }
  .bk-t-rear { width: 44px; height: 44px; font-size: 14px; }
  .bk-touch-right { gap: 6px; }
  .bk-touch-right-top, .bk-touch-right-bot { gap: 6px; }
  #bk-ui-root.bk-touch-mode .bk-speed-panel {
    bottom: calc(max(14px, env(safe-area-inset-bottom)) + 132px);
    min-width: 108px;
    padding: 5px 10px;
  }
  #bk-ui-root.bk-touch-mode .bk-ice-badge,
  #bk-ui-root.bk-touch-mode .bk-water-badge { bottom: calc(max(14px, env(safe-area-inset-bottom)) + 196px); }
  #bk-ui-root.bk-touch-mode .bk-shock-badge,
  #bk-ui-root.bk-touch-mode .bk-spore-badge { bottom: calc(max(14px, env(safe-area-inset-bottom)) + 224px); }

  .bk-modal-card { padding: 15px 14px; border-radius: 15px; }
  .bk-modal-card h2 { font-size: 19px; }
  .bk-res-row { font-size: 11.5px; padding: 6px 8px; }
  .bk-mobile-cfg-row { grid-template-columns: 1fr; }
}

/* MOBILE LANDSCAPE COMPACT HEIGHT (e.g. iPhone / Android 844x390, 800x360) */
@media (max-height: 520px) {
  .bk-overlay {
    padding: max(8px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
  }
  .bk-badge-track { font-size: 11.5px; padding: 5px 10px; }
  .bk-badge-track small { display: none; }
  .bk-icon-pill { padding: 5px 10px; font-size: 11.5px; }
  .bk-step-crumbs { padding: 3px 8px; }
  .bk-crumb { font-size: 11px; padding: 2px 6px; }
  .bk-logo-kicker { font-size: 9px; margin-bottom: 2px; }
  .bk-logo { font-size: clamp(24px, 5vw, 34px); }
  .bk-home-sub { font-size: 11.5px; margin: 4px 0 6px; line-height: 1.32; }
  .bk-home-loadout { padding: 4px 10px; font-size: 11px; }
  .bk-home-card { width: min(320px, 46vw); padding: 10px; gap: 6px; border-radius: 14px; }
  .bk-hero-mode-btn { padding: 9px 11px; gap: 9px; border-radius: 11px; }
  .bk-hm-ico { font-size: 22px; }
  .bk-hm-text b { font-size: 13.5px; }
  .bk-hm-text small { font-size: 10px; }
  .bk-home-sub-actions .bk-btn-ghost { padding: 6px 8px; font-size: 11px; }

  .bk-stage-banner { margin-top: 0; }
  .bk-stage-kicker { font-size: 9.5px; padding: 3px 10px; }
  .bk-arrow-btn { width: 40px; height: 40px; font-size: 17px; top: 38%; }
  .bk-dock { gap: 8px; grid-template-columns: minmax(210px, 0.95fr) minmax(260px, 1.15fr); }
  .bk-dock-card { padding: 7px 9px; border-radius: 12px; }
  .bk-dock-right { padding: 7px 9px; border-radius: 12px; }
  .bk-persona-head { gap: 7px; margin-bottom: 3px; }
  .bk-persona-ico { width: 28px; height: 28px; font-size: 15px; }
  .bk-persona-name { font-size: 12.5px; }
  .bk-persona-epithet { font-size: 10px; }
  .bk-persona-quote { font-size: 10.5px; line-height: 1.25; }
  .bk-inline-stats { margin-top: 4px; gap: 6px; }
  .bk-pick-card { padding: 3px 3px; }
  .bk-pick-ico { font-size: 14px; }
  .bk-pick-nm { font-size: 9.5px; }
  .bk-pick-trait { display: none; }
  .bk-step-nav { margin-top: 5px; gap: 6px; }
  .bk-nav-back { padding: 7px 10px !important; font-size: 11px !important; }
  .bk-nav-next { padding: 7px 11px !important; font-size: 12px !important; }
  .bk-record-pill { padding: 4px 9px; font-size: 10.5px; margin-top: 4px !important; }
  .bk-track-sub { font-size: 10px; margin-top: 3px; }
  .bk-track-btn { padding: 4px 2px; }
  .bk-track-ico { font-size: 14px; }
  .bk-track-nm { font-size: 9px; }

  /* Landscape HUD */
  .bk-hud-top { top: max(8px, env(safe-area-inset-top)); gap: 5px; max-width: calc(100% - 210px); }
  .bk-pill { padding: 4px 8px; font-size: 11.5px; border-radius: 8px; }
  .bk-pill-track { display: none; }
  #bk-minimap { width: 84px; height: 84px; top: max(8px, env(safe-area-inset-top)); border-radius: 12px; }
  .bk-item-box { top: max(8px, env(safe-area-inset-top)); min-width: 88px; max-width: 122px; padding: 3px 7px; border-radius: 11px; }
  .bk-item-icon { font-size: 20px; }
  .bk-item-name { font-size: 8.5px; }
  .bk-toast { top: calc(max(8px, env(safe-area-inset-top)) + 56px); font-size: 12px; padding: 5px 14px; }
  .bk-countdown { font-size: clamp(50px, 12vh, 84px); }

  /* Landscape Touch Controls */
  .bk-touch-wrap {
    inset: auto max(12px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  }
  .bk-t-steer-pad { width: 158px; height: 68px; border-radius: 18px; }
  .bk-t-joy-base { width: 110px; height: 110px; }
  .bk-t-joy-knob { width: 46px; height: 46px; }
  .bk-t-drift { width: 70px; height: 70px; font-size: 13px; }
  .bk-t-brake { width: 54px; height: 54px; font-size: 11px; }
  .bk-t-gas { width: 58px; height: 58px; font-size: 12px; }
  .bk-t-gas.bk-t-startboost { width: 66px; height: 66px; }
  .bk-t-item { width: 56px; height: 56px; }
  .bk-t-item .bk-ti-ico { font-size: 19px; }
  .bk-t-rear { width: 44px; height: 44px; font-size: 14px; }
  .bk-touch-right { gap: 7px; }
  .bk-touch-right-top, .bk-touch-right-bot { gap: 8px; }

  #bk-ui-root.bk-touch-mode .bk-speed-panel {
    bottom: max(10px, env(safe-area-inset-bottom));
    min-width: 112px;
    padding: 4px 10px;
  }
  #bk-ui-root.bk-touch-mode .bk-spd-num { font-size: 20px; }
  #bk-ui-root.bk-touch-mode .bk-boost-bar { height: 6px; margin-top: 3px; }
  #bk-ui-root.bk-touch-mode .bk-boost-label { font-size: 8.5px; }
  #bk-ui-root.bk-touch-mode .bk-bark { top: calc(max(8px, env(safe-area-inset-top)) + 34px); }

  .bk-modal-card { padding: 13px 16px; border-radius: 14px; }
  .bk-modal-card h2 { font-size: 18px; margin-bottom: 4px; }
  .bk-btn-primary { padding: 9px 12px; font-size: 13px; margin-top: 7px; }
  .bk-btn-ghost { padding: 7px 10px; font-size: 12px; margin-top: 5px; }
}
`;
