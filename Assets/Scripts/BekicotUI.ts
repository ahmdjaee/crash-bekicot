// Production-ready Crash Bekicot UI: Loading Overlay, Mode Tabs (Balap Cepat / Kejuaraan 5-Trek),
// 5-Track Selector, 4 Blender Kart Selector, Quality & Audio Settings, Live Minimap HUD, Cup Standings & Podium!

import {
  ALL_ITEMS,
  BEKICOT_CHARACTERS,
  CharacterId,
  DIFFICULTIES,
  DifficultyId,
  formatRaceTime,
  GameModeId,
  getTrackById,
  ITEM_META,
  QualityId,
  SaveData,
  TRACK_LIST,
  TrackId,
} from "./BekicotConfig";
import { KartState } from "./BekicotKartPhysics";
import { TrackSplineData } from "./TrackSpline";

export interface TouchInputState {
  left: boolean;
  right: boolean;
  drift: boolean;
  brake: boolean;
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

export interface UIActions {
  onSelectMode: (mode: GameModeId) => void;
  onSelectTrack: (trackId: TrackId) => void;
  onSelectCharacter: (charId: CharacterId) => void;
  onSelectDifficulty: (diff: DifficultyId) => void;
  onSelectQuality: (q: QualityId) => void;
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
  public touch: TouchInputState = { left: false, right: false, drift: false, brake: false, itemQueued: false };

  // Cached DOM refs
  private loadingEl!: HTMLDivElement;
  private loadBarEl!: HTMLElement;
  private loadTextEl!: HTMLElement;
  private menuEl!: HTMLDivElement;
  private hudEl!: HTMLDivElement;
  private pauseEl!: HTMLDivElement;
  private resultEl!: HTMLDivElement;
  private helpEl!: HTMLDivElement;
  private confirmRestartEl!: HTMLDivElement;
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
  private menuTrackBadgeEl!: HTMLElement;
  private menuBestEl!: HTMLElement;
  private trackGridWrapEl!: HTMLElement;
  private cupInfoEl!: HTMLElement;
  private startBtnEl!: HTMLButtonElement;
  private confettiEl!: HTMLDivElement;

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
  private lapBannerTimer = 0;
  private lightningFlashTimer = 0;
  private lastScreen = "";

  constructor(container: HTMLElement, track: TrackSplineData, save: SaveData, actions: UIActions) {
    this.actions = actions;
    container.querySelector("#bk-ui-root")?.remove();
    document.querySelector("#bk-ui-style")?.remove();

    this.styleEl = document.createElement("style");
    this.styleEl.id = "bk-ui-style";
    this.styleEl.textContent = UI_CSS;
    document.head.appendChild(this.styleEl);

    this.root = document.createElement("div");
    this.root.id = "bk-ui-root";
    this.root.innerHTML = this.buildHTML(save);
    container.appendChild(this.root);

    this.bindRefs();
    this.setMinimapTrack(track);
    this.wireEvents();
    this.syncMenuSelection(save);
  }

  private buildHTML(save: SaveData): string {
    const isCoarse = typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

    const trackCards = TRACK_LIST.map(
      (t) => `
      <button class="bk-track-btn" data-track="${t.id}" type="button">
        <span class="bk-track-ico">${t.icon}</span>
        <span class="bk-track-nm">${t.name}</span>
      </button>`
    ).join("");

    const charCards = BEKICOT_CHARACTERS.map((c) => {
      const bar = (v: number, col: string) =>
        `<div class="bk-bar-track"><div class="bk-bar-fill" style="width:${(v / 5) * 100}%;background:${col};"></div></div>`;
      return `
        <button class="bk-char-card" data-char="${c.id}" type="button">
          <div class="bk-char-head">
            <span class="bk-char-icon">${c.icon}</span>
            <div class="bk-char-meta">
              <div class="bk-char-name">${c.name}</div>
              <div class="bk-char-tag">${c.tagline}</div>
            </div>
          </div>
          <div class="bk-stats">
            <div class="bk-stat-row"><span>SPD</span>${bar(c.bars.SPD, "#38bdf8")}</div>
            <div class="bk-stat-row"><span>ACC</span>${bar(c.bars.ACC, "#fb923c")}</div>
            <div class="bk-stat-row"><span>DRF</span>${bar(c.bars.DRF, "#c084fc")}</div>
          </div>
        </button>`;
    }).join("");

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
          <div id="bk-load-text" class="bk-load-text">Memuat karakter Bekicot #7 &amp; kart PBR...</div>
        </div>
      </div>

      <!-- MAIN MENU OVERLAY -->
      <div id="bk-menu" class="bk-overlay bk-hidden">
        <div class="bk-menu-top-bar">
          <div class="bk-badge-track" id="bk-menu-track-badge">🏖️ Pantai Bekicot</div>
          <div class="bk-top-actions">
            <button id="bk-btn-help" class="bk-icon-pill" type="button">❓ Cara Main</button>
            <button id="bk-btn-mute" class="bk-icon-pill" type="button">${save.muted ? "🔇 Bisu" : "🔊 Audio"}</button>
          </div>
        </div>

        <div class="bk-menu-shell">
          <div class="bk-menu-left">
            <div class="bk-logo-kicker">ROGUE ENGINE · BLENDER PBR · SEMI-REALISTIC</div>
            <h1 class="bk-logo">Crash <em>Bekicot</em></h1>
            <p class="bk-lead">${TRACK_LIST.length} trek bioma penuh (termasuk Ngarai Tirta dgn jembatan, terowongan &amp; sungai!), karakter Bekicot #7 PBR, drift 3-tier, dan Kejuaraan Pulau Bekicot.</p>
            <div class="bk-record-pill" id="bk-menu-best">🏆 Rekor Terbaik: --:--.-</div>
          </div>

          <div class="bk-menu-card">
            <div class="bk-mode-tabs">
              <button class="bk-mode-btn" data-mode="arcade" type="button">🏁 Balap Cepat<small>Pilih 1 dari ${TRACK_LIST.length} trek</small></button>
              <button class="bk-mode-btn" data-mode="cup" type="button">🏆 Kejuaraan<small>Seri ${TRACK_LIST.length} trek · Piala</small></button>
            </div>

            <div id="bk-track-wrap">
              <div class="bk-section-title">Pilih Lintasan (Live 3D)</div>
              <div class="bk-track-grid">${trackCards}</div>
            </div>
            <div id="bk-cup-info" class="bk-cup-info bk-hidden">
              <b>🏆 Seri Kejuaraan ${TRACK_LIST.length} Ronde</b>
              <span>🏖️ Pantai → 🍄 Rimba → 🌋 Kawah → ❄️ Salju → 🌉 Ngarai · Poin 9 · 6 · 3 · 1</span>
            </div>

            <div class="bk-section-title" style="margin-top:10px;">Pilih Pembalap Bekicot (3D PBR)</div>
            <div class="bk-char-grid">${charCards}</div>

            <div class="bk-row-2col">
              <div>
                <div class="bk-section-title" style="margin-top:10px;">Kesulitan</div>
                <div class="bk-diff-row">${diffBtns}</div>
              </div>
              <div>
                <div class="bk-section-title" style="margin-top:10px;">Grafis</div>
                <div class="bk-diff-row">${qualHtml}</div>
              </div>
            </div>

            <div class="bk-vol-row">
              <label>🎵 Musik <input id="bk-vol-music" type="range" min="0" max="100" value="${Math.round(save.musicVol * 100)}"></label>
              <label>🔊 SFX <input id="bk-vol-sfx" type="range" min="0" max="100" value="${Math.round(save.sfxVol * 100)}"></label>
            </div>
            <button id="bk-btn-start" class="bk-btn-primary" type="button">🏁 MULAI BALAPAN <span>(ENTER)</span></button>
          </div>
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
        <div id="bk-toast" class="bk-toast"></div>
        <div id="bk-countdown" class="bk-countdown bk-hidden">3</div>
        <div id="bk-lap-banner" class="bk-lap-banner bk-hidden"></div>

        <div class="bk-speed-panel">
          <div class="bk-spd-num" id="bk-hud-spd">0</div>
          <div class="bk-spd-unit">KM/H</div>
          <div class="bk-boost-bar"><div id="bk-boost-fill" class="bk-boost-fill"></div></div>
          <div id="bk-boost-label" class="bk-boost-label">DRIFT (SPASI)</div>
        </div>

        <div class="bk-controls-hint ${isCoarse ? "bk-hidden" : ""}">
          <b>WASD / Panah</b> Stir · <b>Spasi</b> Drift &amp; Air Trick · <b>E</b> Item · <b>C</b> Spion · <b>R</b> Ulang · <b>M</b> Bisu
        </div>

        <div class="bk-touch-wrap ${isCoarse ? "" : "bk-hidden"}" id="bk-touch-wrap">
          <div class="bk-touch-left">
            <button id="bk-t-left" type="button">◀</button>
            <button id="bk-t-right" type="button">▶</button>
          </div>
          <div class="bk-touch-right">
            <button id="bk-t-item" type="button">ITEM</button>
            <button id="bk-t-brake" type="button">REM</button>
            <button id="bk-t-drift" type="button">DRIFT</button>
          </div>
        </div>
      </div>

      <!-- PAUSE MODAL -->
      <div id="bk-pause" class="bk-modal bk-hidden">
        <div class="bk-modal-card">
          <h2>⏸ JEDA BALAPAN</h2>
          <div class="bk-vol-row" style="margin:12px 0;">
            <label>🎵 Musik <input id="bk-p-music" type="range" min="0" max="100" value="${Math.round(save.musicVol * 100)}"></label>
            <label>🔊 SFX <input id="bk-p-sfx" type="range" min="0" max="100" value="${Math.round(save.sfxVol * 100)}"></label>
          </div>
          <button id="bk-p-resume" class="bk-btn-primary" type="button">▶ Lanjut Balapan</button>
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
          </ul>
          <button id="bk-help-close" class="bk-btn-primary" type="button">Siap Balapan!</button>
        </div>
      </div>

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
    this.confirmRestartEl = this.root.querySelector("#bk-confirm-restart")!;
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
    this.menuTrackBadgeEl = this.root.querySelector("#bk-menu-track-badge")!;
    this.menuBestEl = this.root.querySelector("#bk-menu-best")!;
    this.trackGridWrapEl = this.root.querySelector("#bk-track-wrap")!;
    this.cupInfoEl = this.root.querySelector("#bk-cup-info")!;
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
    this.root.querySelectorAll<HTMLButtonElement>(".bk-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mode as GameModeId;
        if (mode) this.actions.onSelectMode(mode);
      });
    });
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

    this.root.querySelector("#bk-btn-start")?.addEventListener("click", () => this.actions.onStartRace());
    this.root.querySelector("#bk-btn-mute")?.addEventListener("click", () => this.actions.onToggleMute());
    this.root.querySelector("#bk-btn-help")?.addEventListener("click", () => this.helpEl.classList.remove("bk-hidden"));
    this.root.querySelector("#bk-help-close")?.addEventListener("click", () => this.helpEl.classList.add("bk-hidden"));
    this.root.querySelector("#bk-hud-pause")?.addEventListener("click", () => this.actions.onPauseClick());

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

    const bindHold = (id: string, key: "left" | "right" | "drift" | "brake") => {
      const btn = this.root.querySelector<HTMLButtonElement>(id);
      if (!btn) return;
      const set = (v: boolean) => (e: Event) => {
        e.preventDefault();
        this.touch[key] = v;
      };
      btn.addEventListener("pointerdown", set(true));
      btn.addEventListener("pointerup", set(false));
      btn.addEventListener("pointercancel", set(false));
      btn.addEventListener("pointerleave", set(false));
    };
    bindHold("#bk-t-left", "left");
    bindHold("#bk-t-right", "right");
    bindHold("#bk-t-drift", "drift");
    bindHold("#bk-t-brake", "brake");
    this.root.querySelector("#bk-t-item")?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.touch.itemQueued = true;
    });
  }

  public syncMenuSelection(save: SaveData) {
    const tr = getTrackById(save.trackId);
    this.menuTrackBadgeEl.innerHTML = `${tr.icon} ${tr.name} <small>${tr.subtitle}</small>`;

    this.root.querySelectorAll<HTMLButtonElement>(".bk-mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === save.mode));
    this.root.querySelectorAll<HTMLButtonElement>(".bk-track-btn").forEach((b) => b.classList.toggle("active", b.dataset.track === save.trackId));
    this.root.querySelectorAll<HTMLButtonElement>(".bk-char-card").forEach((b) => b.classList.toggle("active", b.dataset.char === save.charId));
    this.root.querySelectorAll<HTMLButtonElement>(".bk-diff-btn").forEach((b) => b.classList.toggle("active", b.dataset.diff === save.diff));
    this.root.querySelectorAll<HTMLButtonElement>(".bk-qual-btn").forEach((b) => b.classList.toggle("active", b.dataset.qual === save.quality));

    this.trackGridWrapEl.classList.toggle("bk-hidden", save.mode === "cup");
    this.cupInfoEl.classList.toggle("bk-hidden", save.mode !== "cup");
    this.startBtnEl.innerHTML =
      save.mode === "cup"
        ? `🏆 MULAI KEJUARAAN ${TRACK_LIST.length}-TREK <span>(ENTER)</span>`
        : `🏁 MULAI BALAPAN <span>(ENTER)</span>`;

    this.muteBtnEl.textContent = save.muted ? "🔇 Bisu" : "🔊 Audio";

    const trophyCount = (["easy", "normal", "hard"] as DifficultyId[]).filter((d) => save.cupTrophies[d]).length;
    const best = save.bestRace[`${save.trackId}_${save.diff}`];
    const lap = save.bestLap[save.trackId];
    const cupStr = trophyCount > 0 ? ` · 🏆 ${trophyCount}/3 Piala` : "";
    const lapStr = lap ? ` · Best Lap ${formatRaceTime(lap)}` : "";
    this.menuBestEl.textContent = best
      ? `🏆 Rekor ${tr.name} (${DIFFICULTIES[save.diff].name}): ${formatRaceTime(best)}${lapStr}${cupStr}`
      : `🏆 ${tr.name} (${DIFFICULTIES[save.diff].name}): Belum ada rekor${lapStr}${cupStr}`;
  }

  public setScreen(screen: "menu" | "racing" | "paused" | "result") {
    if (this.lastScreen === screen) return;
    this.lastScreen = screen;
    this.menuEl.classList.toggle("bk-hidden", screen !== "menu");
    this.hudEl.classList.toggle("bk-hidden", screen === "menu");
    this.pauseEl.classList.toggle("bk-hidden", screen !== "paused");
    this.resultEl.classList.toggle("bk-hidden", screen !== "result");
    if (screen !== "menu") this.helpEl.classList.add("bk-hidden");
    if (screen !== "result") this.confettiEl.innerHTML = "";
  }

  public setRestartConfirm(open: boolean, message?: string) {
    if (message) this.confirmRestartMsgEl.textContent = message;
    this.confirmRestartEl.classList.toggle("bk-hidden", !open);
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

  public updateHUD(
    player: KartState,
    racers: KartState[],
    totalLaps: number,
    raceTime: number,
    chargeT3: number,
    dt: number
  ) {
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer <= 0) this.toastEl.style.opacity = "0";
    }
    if (this.lapBannerTimer > 0) {
      this.lapBannerTimer = Math.max(0, this.lapBannerTimer - dt);
      if (this.lapBannerTimer <= 0) this.lapBannerEl.classList.add("bk-hidden");
    }
    if (this.lightningFlashTimer > 0) {
      this.lightningFlashTimer = Math.max(0, this.lightningFlashTimer - dt);
      this.lightningFlashEl.style.opacity = String(Math.max(0, (this.lightningFlashTimer / 0.34) * 0.58));
    }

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

    let itemIcon = "—";
    let itemName = "ITEM KOSONG";
    let itemCharges = "";
    let itemClass = "";
    if (player.roulette > 0) {
      const pick = ALL_ITEMS[Math.floor(performance.now() / 75) % ALL_ITEMS.length];
      itemIcon = ITEM_META[pick].icon;
      itemName = player.roulette < 1.65 ? "E · STOP ACAK!" : "ACAK ITEM...";
      itemClass = "rolling";
    } else if (player.item) {
      const meta = ITEM_META[player.item];
      itemIcon = meta.icon;
      itemName = meta.hint ? meta.hint : `E · ${meta.name}`;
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

    let boostW = "0%";
    let boostBg = "";
    let boostLbl = "DRIFT (SPASI)";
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
      ctx.fillStyle = `#${r.char.chassisHex.toString(16).padStart(6, "0")}`;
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

    const medals = ["🥇", "🥈", "🥉", "4️⃣"];
    rowsEl.innerHTML = sorted
      .map((r, idx) => {
        const timeText = r.finishTime !== null ? formatRaceTime(r.finishTime) : "—";
        const bestText = r.bestLap !== null ? `Best ${formatRaceTime(r.bestLap)}` : "";
        return `
          <div class="bk-res-row ${r.isPlayer ? "is-player" : ""}">
            <span>${medals[idx] || idx + 1}</span>
            <span>${r.char.icon} ${r.name}${r.isPlayer ? " (Kamu)" : ""}</span>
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
      againBtn.textContent = "↻ Ulangi Kejuaraan (R)";
    } else {
      cupWrap.classList.add("bk-hidden");
      nextBtn.classList.add("bk-hidden");
      againBtn.classList.remove("bk-hidden");
      againBtn.textContent = "↻ Balapan Lagi (R)";
    }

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
  z-index: 40;
}
#bk-ui-root * { box-sizing: border-box; }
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

/* MENU */
.bk-overlay {
  position: absolute;
  inset: 0;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 18px 24px 22px;
  background: linear-gradient(108deg, rgba(6, 18, 36, 0.52) 0%, rgba(6, 18, 36, 0.06) 45%, rgba(6, 18, 36, 0.62) 100%);
}
.bk-menu-top-bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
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

.bk-menu-shell { display: flex; justify-content: space-between; align-items: flex-end; gap: 22px; flex-wrap: wrap; }
.bk-menu-left { max-width: 410px; padding-bottom: 8px; }
.bk-logo-kicker { font-size: 11px; letter-spacing: 2px; font-weight: 800; color: #38bdf8; margin-bottom: 5px; }
.bk-logo { margin: 0; font-size: clamp(36px, 4.8vw, 56px); line-height: 0.96; font-weight: 900; letter-spacing: -1px; text-shadow: 0 6px 24px rgba(0, 0, 0, 0.48); }
.bk-logo em { font-style: normal; color: #fbbf24; }
.bk-lead { margin: 10px 0 14px; font-size: 13.5px; line-height: 1.48; color: #e2e8f0; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.52); }
.bk-record-pill {
  display: inline-block;
  background: rgba(15, 23, 42, 0.80);
  border: 1px solid rgba(251, 191, 36, 0.42);
  color: #fde68a;
  padding: 7px 13px;
  border-radius: 12px;
  font-size: 12.5px;
  font-weight: 700;
}

.bk-menu-card {
  width: min(504px, 100%);
  background: rgba(11, 20, 38, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 18px;
  padding: 14px 15px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
}
.bk-mode-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
.bk-mode-btn {
  text-align: left;
  padding: 8px 11px;
  border-radius: 11px;
  background: rgba(30, 41, 59, 0.68);
  border: 2px solid rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  font-weight: 800;
  font-size: 13px;
  cursor: pointer;
}
.bk-mode-btn small { display: block; font-size: 10.5px; font-weight: 500; color: #94a3b8; margin-top: 1px; }
.bk-mode-btn.active { border-color: #fbbf24; background: rgba(251, 191, 36, 0.16); }

.bk-section-title { font-size: 10.5px; text-transform: uppercase; letter-spacing: 1.4px; color: #94a3b8; font-weight: 800; margin-bottom: 6px; }
.bk-track-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px; }
.bk-track-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 7px 4px;
  border-radius: 10px;
  background: rgba(30, 41, 59, 0.66);
  border: 2px solid rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  cursor: pointer;
}
.bk-track-btn:hover { background: rgba(51, 65, 85, 0.8); }
.bk-track-btn.active { border-color: #38bdf8; background: rgba(56, 189, 248, 0.18); color: #fff; }
.bk-track-ico { font-size: 18px; }
.bk-track-nm { font-size: 10.5px; font-weight: 800; text-align: center; line-height: 1.15; }

.bk-cup-info {
  background: rgba(251, 191, 36, 0.12);
  border: 1px solid rgba(251, 191, 36, 0.35);
  border-radius: 10px;
  padding: 8px 11px;
  font-size: 12px;
}
.bk-cup-info b { display: block; color: #fde047; margin-bottom: 2px; }
.bk-cup-info span { color: #e2e8f0; font-size: 11px; }

.bk-char-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 7px; }
.bk-char-card {
  text-align: left;
  background: rgba(30, 41, 59, 0.65);
  border: 2px solid rgba(255, 255, 255, 0.08);
  border-radius: 11px;
  padding: 8px 9px;
  color: #f8fafc;
  cursor: pointer;
}
.bk-char-card:hover { background: rgba(51, 65, 85, 0.78); }
.bk-char-card.active { border-color: #fbbf24; background: rgba(251, 191, 36, 0.15); }
.bk-char-head { display: flex; align-items: center; gap: 7px; margin-bottom: 5px; }
.bk-char-icon { font-size: 20px; }
.bk-char-name { font-weight: 800; font-size: 12.5px; }
.bk-char-tag { font-size: 10px; color: #cbd5e1; line-height: 1.2; }
.bk-stats { display: flex; flex-direction: column; gap: 2.5px; }
.bk-stat-row { display: flex; align-items: center; gap: 5px; font-size: 9px; font-weight: 700; color: #94a3b8; }
.bk-stat-row span { width: 22px; }
.bk-bar-track { flex: 1; height: 4.5px; background: rgba(255, 255, 255, 0.12); border-radius: 99px; overflow: hidden; }
.bk-bar-fill { height: 100%; border-radius: 99px; }

.bk-row-2col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.bk-diff-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
.bk-diff-btn, .bk-qual-btn {
  padding: 6px 4px;
  border-radius: 9px;
  background: rgba(30, 41, 59, 0.7);
  border: 2px solid rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  font-weight: 800;
  font-size: 11.5px;
  cursor: pointer;
}
.bk-diff-btn.active, .bk-qual-btn.active { border-color: #38bdf8; background: rgba(56, 189, 248, 0.2); color: #fff; }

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
.bk-hud-top { position: absolute; top: 14px; left: 16px; display: flex; gap: 7px; flex-wrap: wrap; }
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
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  min-width: 118px;
  max-width: 158px;
  background: rgba(10, 18, 34, 0.90);
  border: 2px solid rgba(255, 255, 255, 0.22);
  border-radius: 16px;
  padding: 6px 10px;
  text-align: center;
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
  top: 14px;
  right: 16px;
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
  padding: 18px;
  overflow: hidden;
}
.bk-modal-card {
  position: relative;
  z-index: 2;
  width: min(560px, 100%);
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
.bk-help-card { text-align: left; }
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

/* TOUCH CONTROLS */
.bk-touch-wrap { position: absolute; inset: auto 14px 16px 14px; display: flex; justify-content: space-between; pointer-events: none; }
.bk-touch-left, .bk-touch-right { display: flex; gap: 10px; pointer-events: auto; }
.bk-touch-wrap button {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.28);
  background: rgba(15, 23, 42, 0.72);
  color: #fff;
  font-weight: 900;
  font-size: 14px;
  touch-action: none;
}
`;
