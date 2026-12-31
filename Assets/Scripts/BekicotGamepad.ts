// Cross-browser Gamepad / Controller Manager for Crash Bekicot
// Supports Xbox 360/One/Series (including ShanWan X-Input on Linux), PlayStation DualShock/DualSense,
// Nintendo Switch Pro, and generic USB/Bluetooth controllers with standard + Linux raw-axis fallback,
// deadzone-curved analog steering, analog triggers, directional menu repeat, and dual-rumble haptics!

export type GamepadFamily = "xbox" | "playstation" | "nintendo" | "generic";

export interface GamepadButtonLabels {
  confirm: string;
  back: string;
  item: string;
  rear: string;
  gas: string;
  brake: string;
  drift: string;
  start: string;
  select: string;
  tntDrop: string;
}

export interface GamepadSnapshot {
  connected: boolean;
  index: number;
  id: string;
  displayName: string;
  family: GamepadFamily;
  labels: GamepadButtonLabels;
  hasActiveInput: boolean;

  // Driving controls
  steer: number;
  analogSteer: boolean;
  throttle: number;
  brakeAmt: number;
  gas: boolean;
  brake: boolean;
  drift: boolean;
  useItemDown: boolean;
  rearView: boolean;

  // Edge-triggered actions
  confirmDown: boolean;
  cancelDown: boolean;
  itemDown: boolean;
  helpDown: boolean;
  pauseDown: boolean;
  restartDown: boolean;
  muteDown: boolean;
  lbDown: boolean;
  rbDown: boolean;

  // Menu directional navigation (edge + hold-repeat)
  navUp: boolean;
  navDown: boolean;
  navLeft: boolean;
  navRight: boolean;
  scrollY: number;
}

export interface GamepadConnectionEvent {
  connected: boolean;
  displayName: string;
  family: GamepadFamily;
  id: string;
}

const FAMILY_LABELS: Record<GamepadFamily, GamepadButtonLabels> = {
  xbox: {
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
  },
  playstation: {
    confirm: "✕",
    back: "○",
    item: "□",
    rear: "△",
    gas: "R2 / ✕",
    brake: "L2 / ○",
    drift: "L1 / R1",
    start: "Options",
    select: "Share",
    tntDrop: "L2+□",
  },
  nintendo: {
    confirm: "B",
    back: "A",
    item: "Y",
    rear: "X",
    gas: "ZR / B",
    brake: "ZL / A",
    drift: "L / R",
    start: "+",
    select: "-",
    tntDrop: "ZL+Y",
  },
  generic: {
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
  },
};

export function detectGamepadFamily(id: string): GamepadFamily {
  const s = (id || "").toLowerCase();
  if (
    s.includes("054c") ||
    s.includes("playstation") ||
    s.includes("dualshock") ||
    s.includes("dualsense") ||
    s.includes("ps4") ||
    s.includes("ps5") ||
    s.includes("wireless controller")
  ) {
    return "playstation";
  }
  if (
    s.includes("057e") ||
    s.includes("nintendo") ||
    s.includes("switch") ||
    s.includes("joy-con") ||
    s.includes("pro controller")
  ) {
    return "nintendo";
  }
  if (
    s.includes("045e") ||
    s.includes("xbox") ||
    s.includes("x-box") ||
    s.includes("xinput") ||
    s.includes("shanwan") ||
    s.includes("360")
  ) {
    return "xbox";
  }
  return "generic";
}

export function formatGamepadName(id: string, family: GamepadFamily): string {
  const raw = (id || "").trim();
  if (!raw) {
    return family === "playstation"
      ? "PlayStation Controller"
      : family === "nintendo"
      ? "Nintendo Controller"
      : family === "xbox"
      ? "Xbox Controller"
      : "Gamepad";
  }
  const low = raw.toLowerCase();
  if (low.includes("x-box 360") || low.includes("xbox 360")) return "Xbox 360 Controller";
  if (low.includes("xbox one")) return "Xbox One Controller";
  if (low.includes("xbox series") || low.includes("xbox wireless")) return "Xbox Controller";
  if (low.includes("dualsense")) return "DualSense Controller";
  if (low.includes("dualshock")) return "DualShock Controller";
  if (low.includes("pro controller")) return "Switch Pro Controller";

  // Strip browser "(STANDARD GAMEPAD Vendor: xxxx Product: xxxx)" suffix for clean display
  const cleaned = raw.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length > 26) return `${cleaned.slice(0, 24).trim()}…`;
  return cleaned || "Gamepad";
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function applyStickCurve(raw: number, deadzone: number): number {
  const mag = Math.abs(raw);
  if (mag <= deadzone) return 0;
  const norm = Math.min(1, (mag - deadzone) / (1 - deadzone));
  // Smooth hybrid linear + quadratic curve: fine precision near center, full snappy lock at edge
  const curved = norm * (0.65 + 0.35 * norm);
  return raw < 0 ? -curved : curved;
}

interface RawGamepadButtons {
  a: boolean;
  b: boolean;
  x: boolean;
  y: boolean;
  lb: boolean;
  rb: boolean;
  lt: number;
  rt: number;
  back: boolean;
  start: boolean;
  l3: boolean;
  r3: boolean;
  dUp: boolean;
  dDown: boolean;
  dLeft: boolean;
  dRight: boolean;
  lx: number;
  ly: number;
  rx: number;
  ry: number;
}

const NAV_INITIAL_DELAY = 0.34;
const NAV_REPEAT_RATE = 0.11;
const STICK_DEADZONE = 0.14;
const NAV_STICK_THRESH = 0.52;

type NavDir = "up" | "down" | "left" | "right";

export class BekicotGamepadManager {
  public rumbleEnabled = true;

  private activeIndex = -1;
  private wasConnected = false;
  private lastConnectedId = "";
  private lastDisplayName = "";
  private lastFamily: GamepadFamily = "xbox";

  // Tracks Linux raw trigger axes (-1..+1) that have been observed below -0.45
  private rawTriggerCalibrated = new Set<string>();

  // Previous frame button states for crisp edge detection
  private prev = {
    a: false,
    b: false,
    x: false,
    y: false,
    start: false,
    back: false,
    l3: false,
    lb: false,
    rb: false,
  };

  // Directional hold-repeat timers
  private navHeld: Record<NavDir, boolean> = { up: false, down: false, left: false, right: false };
  private navTimer: Record<NavDir, number> = { up: 0, down: 0, left: 0, right: 0 };

  // Rumble priority tracking so minor ticks never cancel major explosions
  private rumbleUntilMs = 0;
  private rumblePriority = 0;

  private onConnectedBound: ((e: GamepadEvent) => void) | null = null;
  private onDisconnectedBound: ((e: GamepadEvent) => void) | null = null;
  private connectionCb: ((ev: GamepadConnectionEvent) => void) | null = null;

  public readonly state: GamepadSnapshot = {
    connected: false,
    index: -1,
    id: "",
    displayName: "",
    family: "xbox",
    labels: FAMILY_LABELS.xbox,
    hasActiveInput: false,
    steer: 0,
    analogSteer: false,
    throttle: 0,
    brakeAmt: 0,
    gas: false,
    brake: false,
    drift: false,
    useItemDown: false,
    rearView: false,
    confirmDown: false,
    cancelDown: false,
    itemDown: false,
    helpDown: false,
    pauseDown: false,
    restartDown: false,
    muteDown: false,
    lbDown: false,
    rbDown: false,
    navUp: false,
    navDown: false,
    navLeft: false,
    navRight: false,
    scrollY: 0,
  };

  constructor(onConnectionChange?: (ev: GamepadConnectionEvent) => void) {
    this.connectionCb = onConnectionChange || null;
    if (typeof window !== "undefined") {
      this.onConnectedBound = (e: GamepadEvent) => {
        if (e.gamepad) {
          this.activeIndex = e.gamepad.index;
          this.syncConnectionState(e.gamepad);
        }
      };
      this.onDisconnectedBound = (e: GamepadEvent) => {
        if (e.gamepad && e.gamepad.index === this.activeIndex) {
          this.activeIndex = -1;
        }
        // Check if another gamepad remains connected
        const fallback = this.findAnyConnectedGamepad();
        if (fallback) {
          this.activeIndex = fallback.index;
          this.syncConnectionState(fallback);
        } else {
          this.syncConnectionState(null);
        }
      };
      window.addEventListener("gamepadconnected", this.onConnectedBound);
      window.addEventListener("gamepaddisconnected", this.onDisconnectedBound);
    }
  }

  public setConnectionCallback(cb: ((ev: GamepadConnectionEvent) => void) | null) {
    this.connectionCb = cb;
  }

  private getGamepadList(): (Gamepad | null)[] {
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") {
      return [];
    }
    try {
      const list = navigator.getGamepads();
      if (!list) return [];
      const out: (Gamepad | null)[] = [];
      for (let i = 0; i < list.length; i++) out.push(list[i] || null);
      return out;
    } catch {
      return [];
    }
  }

  private findAnyConnectedGamepad(): Gamepad | null {
    const list = this.getGamepadList();
    for (const gp of list) {
      if (gp && gp.connected) return gp;
    }
    return null;
  }

  private isGamepadActivelyTouched(gp: Gamepad): boolean {
    for (let i = 0; i < gp.buttons.length; i++) {
      const b = gp.buttons[i];
      if (b && (b.pressed || b.value > 0.35)) return true;
    }
    const maxAxes = Math.min(gp.axes.length, 2);
    for (let i = 0; i < maxAxes; i++) {
      if (Math.abs(gp.axes[i] || 0) > 0.35) return true;
    }
    return false;
  }

  private resolveActiveGamepad(): Gamepad | null {
    const list = this.getGamepadList();
    let active: Gamepad | null = null;

    if (this.activeIndex >= 0 && this.activeIndex < list.length) {
      const candidate = list[this.activeIndex];
      if (candidate && candidate.connected) active = candidate;
    }

    // If user starts pressing buttons on another connected pad, switch to it seamlessly
    for (const gp of list) {
      if (!gp || !gp.connected) continue;
      if (!active) {
        active = gp;
        this.activeIndex = gp.index;
      } else if (gp.index !== active.index && this.isGamepadActivelyTouched(gp)) {
        active = gp;
        this.activeIndex = gp.index;
        break;
      }
    }

    return active;
  }

  private syncConnectionState(gp: Gamepad | null) {
    if (gp && gp.connected) {
      const family = detectGamepadFamily(gp.id);
      const displayName = formatGamepadName(gp.id, family);
      const changed = !this.wasConnected || gp.id !== this.lastConnectedId;
      this.wasConnected = true;
      this.lastConnectedId = gp.id;
      this.lastDisplayName = displayName;
      this.lastFamily = family;
      this.state.connected = true;
      this.state.index = gp.index;
      this.state.id = gp.id;
      this.state.displayName = displayName;
      this.state.family = family;
      this.state.labels = FAMILY_LABELS[family];
      if (changed) {
        this.clearNavTimers();
        this.connectionCb?.({ connected: true, displayName, family, id: gp.id });
      }
    } else {
      if (this.wasConnected) {
        const prevName = this.lastDisplayName || "Gamepad";
        const prevFamily = this.lastFamily;
        const prevId = this.lastConnectedId;
        this.wasConnected = false;
        this.lastConnectedId = "";
        this.activeIndex = -1;
        this.resetSnapshot();
        this.clearEdgeState();
        this.clearNavTimers();
        this.connectionCb?.({ connected: false, displayName: prevName, family: prevFamily, id: prevId });
      } else {
        this.resetSnapshot();
      }
    }
  }

  private resetSnapshot() {
    const s = this.state;
    s.connected = false;
    s.index = -1;
    s.id = "";
    s.displayName = "";
    s.hasActiveInput = false;
    s.steer = 0;
    s.analogSteer = false;
    s.throttle = 0;
    s.brakeAmt = 0;
    s.gas = false;
    s.brake = false;
    s.drift = false;
    s.useItemDown = false;
    s.rearView = false;
    s.confirmDown = false;
    s.cancelDown = false;
    s.itemDown = false;
    s.helpDown = false;
    s.pauseDown = false;
    s.restartDown = false;
    s.muteDown = false;
    s.lbDown = false;
    s.rbDown = false;
    s.navUp = false;
    s.navDown = false;
    s.navLeft = false;
    s.navRight = false;
    s.scrollY = 0;
  }

  private clearEdgeState() {
    this.prev.a = false;
    this.prev.b = false;
    this.prev.x = false;
    this.prev.y = false;
    this.prev.start = false;
    this.prev.back = false;
    this.prev.l3 = false;
    this.prev.lb = false;
    this.prev.rb = false;
  }

  private clearNavTimers() {
    this.navHeld.up = this.navHeld.down = this.navHeld.left = this.navHeld.right = false;
    this.navTimer.up = this.navTimer.down = this.navTimer.left = this.navTimer.right = 0;
  }

  private readLinuxRawTrigger(gpIndex: number, axisIdx: number, val: number): number {
    const key = `${gpIndex}:${axisIdx}`;
    if (val < -0.45) {
      this.rawTriggerCalibrated.add(key);
    }
    if (this.rawTriggerCalibrated.has(key)) {
      const n = (val + 1) * 0.5;
      return n <= 0.06 ? 0 : clamp01((n - 0.06) / 0.94);
    }
    // Untouched Linux xpad triggers report 0.0 until first pull; guard against false acceleration/brake!
    if (val <= 0.25) return 0;
    return clamp01((val - 0.25) / 0.75);
  }

  public readNormalized(gp: Gamepad): RawGamepadButtons {
    const btn = (idx: number): boolean => {
      const b = gp.buttons[idx];
      return !!(b && (b.pressed || b.value > 0.5));
    };
    const btnVal = (idx: number): number => {
      const b = gp.buttons[idx];
      if (!b) return 0;
      if (typeof b.value === "number" && !Number.isNaN(b.value)) return clamp01(b.value);
      return b.pressed ? 1 : 0;
    };
    const ax = (idx: number): number => {
      const v = gp.axes[idx];
      return typeof v === "number" && !Number.isNaN(v) ? v : 0;
    };

    if (gp.mapping === "standard") {
      return {
        a: btn(0),
        b: btn(1),
        x: btn(2),
        y: btn(3),
        lb: btn(4),
        rb: btn(5),
        lt: btnVal(6),
        rt: btnVal(7),
        back: btn(8),
        start: btn(9),
        l3: btn(10),
        r3: btn(11),
        dUp: btn(12),
        dDown: btn(13),
        dLeft: btn(14),
        dRight: btn(15),
        lx: ax(0),
        ly: ax(1),
        rx: ax(2),
        ry: ax(3),
      };
    }

    // Non-standard fallback (e.g. Linux raw xpad / ShanWan Xbox 360: 8 axes, 11 buttons)
    const hasLinuxXboxAxes = gp.axes.length >= 6 && gp.buttons.length <= 13;
    let lt = 0;
    let rt = 0;
    let rx = 0;
    let ry = 0;
    let back = false;
    let start = false;
    let l3 = false;
    let r3 = false;

    if (hasLinuxXboxAxes) {
      lt = this.readLinuxRawTrigger(gp.index, 2, ax(2));
      rt = this.readLinuxRawTrigger(gp.index, 5, ax(5));
      rx = ax(3);
      ry = ax(4);
      back = btn(6);
      start = btn(7);
      l3 = btn(9);
      r3 = btn(10);
    } else {
      lt = btnVal(6);
      rt = btnVal(7);
      rx = ax(2);
      ry = ax(3);
      back = btn(8);
      start = btn(9);
      l3 = btn(10);
      r3 = btn(11);
    }

    let dLeft = false;
    let dRight = false;
    let dUp = false;
    let dDown = false;
    if (gp.axes.length >= 8) {
      const hx = ax(6);
      const hy = ax(7);
      dLeft = hx < -0.5;
      dRight = hx > 0.5;
      dUp = hy < -0.5;
      dDown = hy > 0.5;
    } else if (gp.buttons.length >= 16) {
      dUp = btn(12);
      dDown = btn(13);
      dLeft = btn(14);
      dRight = btn(15);
    }

    return {
      a: btn(0),
      b: btn(1),
      x: btn(2),
      y: btn(3),
      lb: btn(4),
      rb: btn(5),
      lt,
      rt,
      back,
      start,
      l3,
      r3,
      dUp,
      dDown,
      dLeft,
      dRight,
      lx: ax(0),
      ly: ax(1),
      rx,
      ry,
    };
  }

  private stepNavDir(dir: NavDir, held: boolean, dt: number): boolean {
    if (!held) {
      this.navHeld[dir] = false;
      this.navTimer[dir] = 0;
      return false;
    }
    if (!this.navHeld[dir]) {
      this.navHeld[dir] = true;
      this.navTimer[dir] = NAV_INITIAL_DELAY;
      return true;
    }
    this.navTimer[dir] -= dt;
    if (this.navTimer[dir] <= 0) {
      this.navTimer[dir] = NAV_REPEAT_RATE;
      return true;
    }
    return false;
  }

  public update(dt: number, injectedGamepad?: Gamepad | null): GamepadSnapshot {
    const safeDt = Math.max(0.001, Math.min(dt || 0.016, 0.1));
    const gp = injectedGamepad !== undefined ? injectedGamepad : this.resolveActiveGamepad();
    this.syncConnectionState(gp);

    if (!gp || !gp.connected) {
      return this.state;
    }

    const r = this.readNormalized(gp);
    const s = this.state;

    // Steering: D-Pad digital takes priority when held, else smooth deadzone-curved Left Stick
    const dpadSteer = (r.dRight ? 1 : 0) - (r.dLeft ? 1 : 0);
    const stickSteer = applyStickCurve(r.lx, STICK_DEADZONE);
    if (dpadSteer !== 0) {
      s.steer = dpadSteer;
      s.analogSteer = false;
    } else {
      s.steer = stickSteer;
      s.analogSteer = Math.abs(stickSteer) > 0;
    }

    // Throttle & Brake: analog triggers OR classic kart face buttons (A = Gas, B = Brake)
    const rtAmt = r.rt > 0.08 ? clamp01((r.rt - 0.08) / 0.92) : 0;
    const ltAmt = r.lt > 0.08 ? clamp01((r.lt - 0.08) / 0.92) : 0;
    s.throttle = r.a ? 1 : rtAmt;
    s.brakeAmt = r.b ? 1 : ltAmt;
    s.gas = s.throttle > 0.12;
    s.brake = s.brakeAmt > 0.14;

    // Drift / Hop / Air Trick: LB or RB (comfortable with both RT-trigger and A-button grips!)
    s.drift = r.rb || r.lb;

    // Rear-View Mirror: Y button OR Right Stick pulled down
    s.rearView = r.y || r.ry > 0.55;

    // Edge-triggered actions
    s.confirmDown = r.a && !this.prev.a;
    s.cancelDown = r.b && !this.prev.b;
    s.itemDown = r.x && !this.prev.x;
    s.useItemDown = s.itemDown;
    s.helpDown = r.y && !this.prev.y;
    s.pauseDown = r.start && !this.prev.start;
    s.restartDown = r.back && !this.prev.back;
    s.muteDown = r.l3 && !this.prev.l3;
    s.lbDown = r.lb && !this.prev.lb;
    s.rbDown = r.rb && !this.prev.rb;

    this.prev.a = r.a;
    this.prev.b = r.b;
    this.prev.x = r.x;
    this.prev.y = r.y;
    this.prev.start = r.start;
    this.prev.back = r.back;
    this.prev.l3 = r.l3;
    this.prev.lb = r.lb;
    this.prev.rb = r.rb;

    // Menu directional navigation (D-Pad OR Left Stick)
    const upHeld = r.dUp || r.ly < -NAV_STICK_THRESH;
    const downHeld = r.dDown || r.ly > NAV_STICK_THRESH;
    const leftHeld = r.dLeft || r.lx < -NAV_STICK_THRESH;
    const rightHeld = r.dRight || r.lx > NAV_STICK_THRESH;
    s.navUp = this.stepNavDir("up", upHeld, safeDt);
    s.navDown = this.stepNavDir("down", downHeld, safeDt);
    s.navLeft = this.stepNavDir("left", leftHeld, safeDt);
    s.navRight = this.stepNavDir("right", rightHeld, safeDt);

    s.scrollY = Math.abs(r.ry) > 0.22 ? r.ry : 0;

    s.hasActiveInput =
      Math.abs(s.steer) > 0.08 ||
      Math.abs(r.ly) > 0.25 ||
      Math.abs(r.ry) > 0.25 ||
      s.gas ||
      s.brake ||
      s.drift ||
      r.x ||
      r.y ||
      r.start ||
      r.back ||
      r.l3 ||
      r.dUp ||
      r.dDown ||
      r.dLeft ||
      r.dRight;

    return s;
  }

  /**
   * Triggers controller dual-rumble haptic feedback (if supported by browser + controller).
   * Higher priority effects override lower priority effects; lower priority effects won't interrupt active stronger hits.
   */
  public rumble(strong: number, weak: number, durationMs: number, priority = 1) {
    if (!this.rumbleEnabled || !this.state.connected || this.activeIndex < 0) return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now < this.rumbleUntilMs && priority < this.rumblePriority) return;

    const list = this.getGamepadList();
    const gp = list[this.activeIndex];
    if (!gp || !gp.connected) return;

    const dur = Math.max(25, Math.min(900, Math.round(durationMs)));
    const sMag = clamp01(strong);
    const wMag = clamp01(weak);
    if (sMag <= 0.01 && wMag <= 0.01) return;

    this.rumbleUntilMs = now + dur;
    this.rumblePriority = priority;

    try {
      const anyGp = gp as Gamepad & {
        vibrationActuator?: {
          type?: string;
          playEffect?: (
            type: string,
            params: { startDelay?: number; duration: number; strongMagnitude: number; weakMagnitude: number }
          ) => Promise<string> | void;
          reset?: () => Promise<string> | void;
        };
        hapticActuators?: Array<{ pulse?: (value: number, duration: number) => Promise<boolean> | void }>;
      };
      if (anyGp.vibrationActuator && typeof anyGp.vibrationActuator.playEffect === "function") {
        const res = anyGp.vibrationActuator.playEffect("dual-rumble", {
          startDelay: 0,
          duration: dur,
          strongMagnitude: sMag,
          weakMagnitude: wMag,
        });
        if (res && typeof (res as Promise<string>).catch === "function") {
          (res as Promise<string>).catch(() => {});
        }
      } else if (anyGp.hapticActuators && anyGp.hapticActuators[0] && typeof anyGp.hapticActuators[0].pulse === "function") {
        const res = anyGp.hapticActuators[0].pulse(Math.max(sMag, wMag * 0.8), dur);
        if (res && typeof (res as Promise<boolean>).catch === "function") {
          (res as Promise<boolean>).catch(() => {});
        }
      }
    } catch {
      // Ignore unsupported browser rumble implementations
    }
  }

  public stopRumble() {
    this.rumbleUntilMs = 0;
    this.rumblePriority = 0;
    if (this.activeIndex < 0) return;
    try {
      const gp = this.getGamepadList()[this.activeIndex] as (Gamepad & {
        vibrationActuator?: { reset?: () => Promise<string> | void };
      }) | null;
      const res = gp?.vibrationActuator?.reset?.();
      if (res && typeof (res as Promise<string>).catch === "function") {
        (res as Promise<string>).catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  public dispose() {
    this.stopRumble();
    if (typeof window !== "undefined") {
      if (this.onConnectedBound) window.removeEventListener("gamepadconnected", this.onConnectedBound);
      if (this.onDisconnectedBound) window.removeEventListener("gamepaddisconnected", this.onDisconnectedBound);
    }
    this.onConnectedBound = null;
    this.onDisconnectedBound = null;
    this.connectionCb = null;
  }
}
