// Player Kart Controller Component (Inspector-tunable arcade physics + input adapter)
import * as RE from "rogue-engine";
import { DEFAULT_PHYSICS_TUNING, isMobileTouchDevice, PhysicsTuning } from "../Scripts/BekicotConfig";
import { GamepadSnapshot } from "../Scripts/BekicotGamepad";
import { KartInput, KartState } from "../Scripts/BekicotKartPhysics";
import { TouchInputState } from "../Scripts/BekicotUI";

@RE.registerComponent
export default class BekicotKartController extends RE.Component {
  @RE.props.group("Fisika Arcade Kart")
  @RE.props.num(20, 60, 1) maxSpeed = 36;
  @RE.props.num(12, 55, 1) acceleration = 30;
  @RE.props.num(20, 70, 1) brakeForce = 42;
  @RE.props.num(1.2, 4.0, 0.1) turnSpeed = 2.5;
  @RE.props.num(1.1, 2.4, 0.05) driftTurnMul = 1.75;
  @RE.props.num(8, 26, 1) boostPower = 14;

  @RE.props.group("Kamera Kejar (Anti-Pusing)")
  @RE.props.num(5.5, 14, 0.2) cameraDistance = 8.4;
  @RE.props.num(2.0, 7.5, 0.2) cameraHeight = 3.55;
  @RE.props.num(3.0, 12.0, 0.5) cameraLookAhead = 6.0;

  public kartState: KartState | null = null;
  private isCoarse = false;
  private heldKeys = new Set<string>();
  private queuedItemKey = false;
  private onKeyDownBound: ((e: KeyboardEvent) => void) | null = null;
  private onKeyUpBound: ((e: KeyboardEvent) => void) | null = null;
  private onBlurBound: (() => void) | null = null;

  start() {
    this.isCoarse = isMobileTouchDevice();
    if (typeof window !== "undefined") {
      this.onKeyDownBound = (e: KeyboardEvent) => {
        if (e.code) this.heldKeys.add(e.code);
        if ((e.code === "KeyE" || e.code === "KeyX") && !e.repeat) {
          this.queuedItemKey = true;
        }
      };
      this.onKeyUpBound = (e: KeyboardEvent) => {
        if (e.code) this.heldKeys.delete(e.code);
      };
      this.onBlurBound = () => this.heldKeys.clear();
      window.addEventListener("keydown", this.onKeyDownBound);
      window.addEventListener("keyup", this.onKeyUpBound);
      window.addEventListener("blur", this.onBlurBound);
    }
  }

  onRemoved() {
    if (typeof window !== "undefined") {
      if (this.onKeyDownBound) window.removeEventListener("keydown", this.onKeyDownBound);
      if (this.onKeyUpBound) window.removeEventListener("keyup", this.onKeyUpBound);
      if (this.onBlurBound) window.removeEventListener("blur", this.onBlurBound);
    }
    this.heldKeys.clear();
  }

  public getPhysicsTuning(smoke: number, effects: number): PhysicsTuning {
    return {
      ...DEFAULT_PHYSICS_TUNING,
      topSpeed: this.maxSpeed,
      accel: this.acceleration,
      brake: this.brakeForce,
      turn: this.turnSpeed,
      driftTurnMul: this.driftTurnMul,
      boostPower: this.boostPower,
      smoke,
      effects,
    };
  }

  private keyHeld(code: string): boolean {
    return RE.Input.keyboard.getKeyPressed(code) || this.heldKeys.has(code);
  }

  public readPlayerInput(
    touch?: TouchInputState,
    gamepad?: GamepadSnapshot | null,
    isCountdown = false
  ): { input: KartInput; useItem: boolean; rearView: boolean } {
    const kb = RE.Input.keyboard;
    const kbLeft = this.keyHeld("KeyA") || this.keyHeld("ArrowLeft");
    const kbRight = this.keyHeld("KeyD") || this.keyHeld("ArrowRight");
    const kbBrake = this.keyHeld("KeyS") || this.keyHeld("ArrowDown");
    const kbGas = this.keyHeld("KeyW") || this.keyHeld("ArrowUp");
    const kbDrift = this.keyHeld("Space") || this.keyHeld("ShiftLeft");
    const kbRearView = this.keyHeld("KeyC") || this.keyHeld("KeyQ");

    const touchBrake = !!touch?.brake;
    const touchDrift = !!touch?.drift;
    const touchRearView = !!touch?.rearView;
    const touchManualGas = !!touch?.gas;
    const touchSteer =
      typeof touch?.steer === "number" && Math.abs(touch.steer) > 0.01
        ? Math.max(-1, Math.min(1, touch.steer))
        : (touch?.right ? 1 : 0) - (touch?.left ? 1 : 0);
    const touchModeOn = !!(touch ? touch.active : this.isCoarse);
    const touchAutoGasOn = touch ? touch.autoGas !== false : true;
    // IMPORTANT: Never auto-gas during 3-2-1 countdown (otherwise mobile players always flood their engine!).
    // During countdown, tapping the Start Boost / Gas touch button triggers clean timed Start Boost!
    const touchGas = isCountdown
      ? touchManualGas
      : touchManualGas || (touchModeOn && touchAutoGasOn && !touchBrake && !kbBrake);

    const gpOn = !!(gamepad && gamepad.connected);
    const gpSteer = gpOn ? gamepad!.steer : 0;
    const gpThrottle = gpOn ? gamepad!.throttle : 0;
    const gpBrakeAmt = gpOn ? gamepad!.brakeAmt : 0;
    const gpDrift = gpOn && gamepad!.drift;
    const gpRearView = gpOn && gamepad!.rearView;
    const gpUseItem = gpOn && gamepad!.useItemDown;

    let useItem = kb.getKeyDown("KeyE") || kb.getKeyDown("KeyX") || this.queuedItemKey || gpUseItem;
    this.queuedItemKey = false;
    if (touch && touch.itemQueued) {
      useItem = true;
      touch.itemQueued = false;
    }

    // Crash Bekicot convention: steer +1 = RIGHT, -1 = LEFT
    const kbSteer = (kbRight ? 1 : 0) - (kbLeft ? 1 : 0);
    let steer = 0;
    let analogSteer = false;
    if (kbSteer !== 0) {
      steer = kbSteer;
    } else if (Math.abs(touchSteer) > 0.01) {
      steer = touchSteer;
      analogSteer = !!touch?.analogSteer;
    } else if (Math.abs(gpSteer) > 0) {
      steer = gpSteer;
      analogSteer = gpOn && gamepad!.analogSteer;
    }

    const throttle = kbGas || touchGas ? 1 : gpThrottle;
    const brakeAmt = kbBrake || touchBrake ? 1 : gpBrakeAmt;
    const gas = throttle > 0.12;
    const brake = brakeAmt > 0.14;
    const drift = kbDrift || touchDrift || gpDrift;
    const rearView = kbRearView || touchRearView || gpRearView;

    return {
      input: { steer, gas, brake, drift, throttle, brakeAmt, analogSteer },
      useItem,
      rearView,
    };
  }
}
