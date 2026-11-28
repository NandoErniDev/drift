export type InputSnapshot = {
  forward: number;
  strafe: number;
  sprint: boolean;
  jump: boolean;
  descend: boolean;
  interact: boolean;
  toggleView: boolean;
  mouseX: number;
  mouseY: number;
  zoom: number;
};

export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  private mouseX = 0;
  private mouseY = 0;
  private zoom = 0;
  private interactEdge = false;
  private viewEdge = false;
  private jumpEdge = false;
  private pointerLocked = false;
  private enabled = true;
  private readonly canvas: HTMLCanvasElement;
  private readonly onLockChange: () => void;

  constructor(canvas: HTMLCanvasElement, onLockChange: () => void) {
    this.canvas = canvas;
    this.onLockChange = onLockChange;
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);
    document.addEventListener("mousemove", this.handleMouseMove);
    document.addEventListener("pointerlockchange", this.handlePointerLockChange);
    canvas.addEventListener("wheel", this.handleWheel, { passive: false });
    canvas.addEventListener("click", this.requestLock);
  }

  get isPointerLocked() {
    return this.pointerLocked;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) this.keys.clear();
  }

  requestLock = () => {
    if (!this.enabled) return;
    if (document.pointerLockElement !== this.canvas) {
      const promise = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (promise && typeof promise.catch === "function") promise.catch(() => undefined);
    }
  };

  releaseLock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.onLockChange();
  };

  private handleKeyDown = (event: KeyboardEvent) => {
    if (!this.enabled) return;
    if (event.repeat) return;
    const code = event.code;
    if (
      ["KeyW", "KeyA", "KeyS", "KeyD", "Space", "ShiftLeft", "KeyE", "KeyF", "KeyV", "ControlLeft", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(
        code,
      )
    ) {
      event.preventDefault();
    }
    this.keys.add(code);
    this.pressed.add(code);
    if (code === "KeyE") this.interactEdge = true;
    if (code === "KeyV") this.viewEdge = true;
    if (code === "Space") this.jumpEdge = true;
  };

  private handleKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.mouseX = 0;
    this.mouseY = 0;
  };

  private handleMouseMove = (event: MouseEvent) => {
    if (!this.pointerLocked || !this.enabled) return;
    this.mouseX += event.movementX;
    this.mouseY += event.movementY;
  };

  private handleWheel = (event: WheelEvent) => {
    if (!this.enabled) return;
    event.preventDefault();
    this.zoom += Math.sign(event.deltaY) * 0.5;
  };

  sample(): InputSnapshot {
    const forward =
      (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) -
      (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0);
    const strafe =
      (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) -
      (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    const snapshot: InputSnapshot = {
      forward,
      strafe,
      sprint: this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"),
      jump: this.jumpEdge || this.keys.has("Space"),
      descend: this.keys.has("ControlLeft") || this.keys.has("KeyC"),
      interact: this.interactEdge,
      toggleView: this.viewEdge,
      mouseX: this.mouseX,
      mouseY: this.mouseY,
      zoom: this.zoom,
    };
    this.mouseX = 0;
    this.mouseY = 0;
    this.zoom = 0;
    this.interactEdge = false;
    this.viewEdge = false;
    this.jumpEdge = false;
    return snapshot;
  }

  isPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  clearFrame() {
    this.pressed.clear();
  }

  dispose() {
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("blur", this.handleBlur);
    document.removeEventListener("mousemove", this.handleMouseMove);
    document.removeEventListener("pointerlockchange", this.handlePointerLockChange);
    this.canvas.removeEventListener("wheel", this.handleWheel);
    this.canvas.removeEventListener("click", this.requestLock);
  }
}
