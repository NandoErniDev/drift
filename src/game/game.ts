import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

import { Input } from "./input";
import { Player, animateExplorer, createExplorer, type ExplorerRig } from "./player";
import { Boat, type BoatType } from "./boats";
import { Ocean } from "./water";
import { Sky, SKY_PRESETS, sunlightFromSky } from "./sky";
import {
  DISCOVERIES,
  COLLECTIBLES,
  STONE_ORDER,
  STONE_POSITIONS,
  rankFor,
  totalPoints,
  type Discovery,
  type Collectible,
} from "./discoveries";
import { buildLandmarks, animateLandmarks, type Landmarks } from "./structures";
import { Vegetation } from "./vegetation";
import {
  buildHeightTexture,
  buildTerrain,
  findSpawn,
  findWaterNear,
  terrainHeight,
  slopeAt,
} from "./world";
import { waveHeightAt } from "./water";
import { clamp, smoothstep } from "./noise";
import {
  DEFAULT_SETTINGS,
  type SaveData,
  type Settings,
  writeSave,
} from "./save";

export type Screen = "journal" | "map" | "settings" | "help" | "pause" | null;

export type GameEvent =
  | { type: "discovery"; name: string; category: string; lore: string; isNew: boolean }
  | { type: "collect"; name: string; lore: string; kind: "relic" | "oil" }
  | { type: "puzzle"; title: string; message: string; tone: "good" | "bad" }
  | { type: "unlock"; title: string; message: string };

export type GameState = {
  phase: "title" | "playing";
  paused: boolean;
  screen: Screen;
  discoveries: string[];
  relics: string[];
  oils: string[];
  points: number;
  rank: string;
  prompt: { key: string; text: string } | null;
  mode: "foot" | "swim" | "boat";
  boatName: string | null;
  boatType: BoatType | null;
  depth: number;
  breath: number;
  stonesSolved: boolean;
  beaconLit: boolean;
  stoneProgress: number;
  compass: number;
  fps: number;
  timeLabel: string;
  playtime: number;
  sailboatUnlocked: boolean;
  speed: number;
  viewpoint: "third" | "first";
  locked: boolean;
  playerPos: { x: number; z: number };
  settings: Settings;
};

type Hooks = {
  onState: (state: GameState) => void;
  onEvent: (event: GameEvent) => void;
  onPointerLockChange?: (locked: boolean) => void;
};

const UNDERWATER_FOG = new THREE.Color(0x083f48);
const SURFACE_FOG = new THREE.Color(0x9dc0c3);
const SURFACE_FOG_DENSITY = 0.0016;

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uUnderwater: { value: 0 },
    uFade: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uUnderwater;
    uniform float uFade;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      vec2 center = uv - 0.5;
      float dist = length(center);

      if (uUnderwater > 0.01) {
        uv += vec2(
          sin(uv.y * 17.0 + uTime * 1.5),
          cos(uv.x * 13.0 + uTime * 1.2)
        ) * 0.0018 * uUnderwater;
      }

      float ca = 0.0014 * dist * (1.0 + uUnderwater);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + center * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - center * ca).b;

      col = mix(col, col * vec3(0.34, 0.84, 0.86) + vec3(0.02, 0.07, 0.07), uUnderwater * 0.7);

      // Gentle cinematic grade: deeper mid-tones, richer colour.
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 1.22);
      col *= 0.98;
      col += vec3(0.004, 0.003, 0.0);

      float vignette = 1.0 - smoothstep(0.28, 0.95, dist);
      col *= mix(0.74, 1.0, vignette);

      float grain = fract(sin(dot(uv * vec2(1024.0, 768.0) + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      col += (grain - 0.5) * 0.02;

      col *= uFade;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class DriftGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly hooks: Hooks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly gradePass: ShaderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly sky: Sky;
  private readonly ocean: Ocean;
  private readonly terrain: THREE.Mesh;
  private readonly vegetation: Vegetation;
  private readonly landmarks: Landmarks;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly input: Input;
  private readonly rig: ExplorerRig;
  private readonly player: Player;
  private readonly boats: Boat[] = [];
  private readonly clock = new THREE.Clock();
  private readonly plainsGroup = new THREE.Group();
  private composerReady = false;

  private settings: Settings = { ...DEFAULT_SETTINGS };
  private save: SaveData;
  private phase: "title" | "playing" = "title";
  private screen: Screen = null;
  private paused = true;
  private spawned = false;

  private cameraYaw = 0;
  private cameraPitch = -0.2;
  private cameraDistance = 6.8;
  private boatOrbit = 0;
  private boatPitch = 0.2;
  private firstPerson = false;
  private titleAngle = 0;
  private uwBlend = 0;
  private elapsed = 0;
  private playtimeAccum = 0;
  private stateTimer = 0;
  private saveTimer = 0;
  private envTimer = 0;
  private lastEnvTime = -1;
  private currentBoat: Boat | null = null;
  private prompt: { key: string; text: string } | null = null;
  private stonePulse = -1;
  private fpsSmoothed = 60;
  private disposed = false;
  private discoveryThrottle = 0;
  private pointerWasLocked = false;
  private eventQueue: GameEvent[] = [];
  private itemMeshes = new Map<string, THREE.Object3D>();
  private discoveryGlows: THREE.Mesh[] = [];
  private keyHandler: (event: KeyboardEvent) => void;
  private resizeHandler: () => void;
  private visibilityHandler: () => void;
  private landmarkBaseY = 0;

  constructor(canvas: HTMLCanvasElement, hooks: Hooks) {
    this.canvas = canvas;
    this.hooks = hooks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.82;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(68, 1, 0.1, 8000);
    this.camera.position.set(0, 30, 150);
    this.scene.fog = new THREE.FogExp2(SURFACE_FOG, SURFACE_FOG_DENSITY);

    this.sky = new Sky();
    this.scene.add(this.sky.mesh);
    this.sunLight = new THREE.DirectionalLight(0xfff2dd, 3.2);
    this.sunLight.position.set(120, 200, 80);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const shadowSize = 80;
    this.sunLight.shadow.camera.left = -shadowSize;
    this.sunLight.shadow.camera.right = shadowSize;
    this.sunLight.shadow.camera.top = shadowSize;
    this.sunLight.shadow.camera.bottom = -shadowSize;
    this.sunLight.shadow.bias = -0.0007;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.shadow.radius = 2.5;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.hemiLight = new THREE.HemisphereLight(0x9dc4cd, 0x2e3a2a, 0.42);
    this.scene.add(this.hemiLight);
    this.scene.add(new THREE.AmbientLight(0x87aeb2, 0.08));

    this.terrain = buildTerrain(336);
    this.scene.add(this.terrain);

    const heightTexture = buildHeightTexture(320);
    this.ocean = new Ocean({
      heightTexture,
      sunDir: this.sky.sunDirection,
      sunColor: this.sky.sunColor,
      zenith: this.sky.zenithColor,
      horizon: this.sky.horizonColor,
      fogColor: this.scene.fog.color,
      fogDensity: SURFACE_FOG_DENSITY,
    });
    this.scene.add(this.ocean.group);

    this.vegetation = new Vegetation();
    this.scene.add(this.vegetation.group);

    this.landmarks = buildLandmarks();
    this.scene.add(this.landmarks.group);
    this.landmarkBaseY = 0;

    this.scene.add(this.plainsGroup);

    this.rig = createExplorer();
    this.rig.group.visible = false;
    this.scene.add(this.rig.group);

    const spawn = findSpawn();
    this.player = new Player(spawn.x, spawn.y, spawn.z, 0);
    this.spawned = true;

    // Boats, moored off the landing at a safe depth.
    const skiffSpot = findWaterNear(-15, 114, 2.4, 20);
    const sailSpot = findWaterNear(9, 127, 2.8, 26);
    this.boats.push(new Boat("skiff", skiffSpot.x, skiffSpot.z, Math.PI * 0.92));
    this.boats.push(new Boat("sailboat", sailSpot.x, sailSpot.z, Math.PI * 1.05));
    for (const boat of this.boats) {
      this.scene.add(boat.group);
      boat.group.position.set(boat.position.x, 0, boat.position.z);
    }

    this.save = this.emptySave();
    this.input = new Input(canvas, this.handlePointerLockChange);

    const size = this.getSize();
    this.renderer.setSize(size.width, size.height, false);
    this.camera.aspect = size.width / Math.max(1, size.height);
    this.camera.updateProjectionMatrix();

    this.composer = new EffectComposer(this.renderer);
    this.composer.setSize(size.width, size.height);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 0.42, 0.75, 0.82);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.gradePass = new ShaderPass(GradeShader);
    this.gradePass.renderToScreen = true;
    this.composer.addPass(this.gradePass);

    this.buildItemMeshes();
    this.buildDiscoveryGlows();

    this.keyHandler = (event) => {
      if (event.code === "Escape") {
        if (this.screen) {
          this.setScreen(null);
        } else if (this.phase === "playing" && !this.paused) {
          this.setScreen("pause");
        }
      }
    };
    window.addEventListener("keydown", this.keyHandler);
    this.resizeHandler = () => this.handleResize();
    window.addEventListener("resize", this.resizeHandler);
    this.visibilityHandler = () => {
      if (document.visibilityState === "hidden") this.persist();
    };
    document.addEventListener("visibilitychange", this.visibilityHandler);

    this.applySettings(this.settings);
    this.sky.setTime(0.3);
    this.refreshSun();
    this.bakeEnvironment();
    this.placeTitleCamera();
    this.composerReady = true;

    this.renderer.setAnimationLoop(this.tick);
    (window as unknown as { __drift?: DriftGame }).__drift = this;
  }

  private emptySave(): SaveData {
    return {
      version: 2,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      discoveries: [],
      relics: [],
      oils: [],
      stonesSolved: false,
      beaconLit: false,
      stoneProgress: [],
      player: { x: this.player.position.x, y: this.player.position.y, z: this.player.position.z, yaw: 0 },
      boat: null,
      timeOfDay: 0.345,
      settings: { ...DEFAULT_SETTINGS },
      playtime: 0,
    };
  }

  private getSize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    return {
      width: Math.max(320, Math.floor(rect?.width ?? window.innerWidth)),
      height: Math.max(240, Math.floor(rect?.height ?? window.innerHeight)),
    };
  }

  private handleResize() {
    const size = this.getSize();
    this.renderer.setPixelRatio(this.pixelRatioFor(this.settings.quality));
    this.renderer.setSize(size.width, size.height, false);
    this.composer.setSize(size.width, size.height);
    this.camera.aspect = size.width / Math.max(1, size.height);
    this.camera.updateProjectionMatrix();
    this.bloomPass.setSize(size.width, size.height);
  }

  private pixelRatioFor(quality: Settings["quality"]): number {
    const dpr = window.devicePixelRatio || 1;
    if (quality === "low") return Math.min(dpr, 1);
    if (quality === "medium") return Math.min(dpr, 1.35);
    return Math.min(dpr, 2);
  }

  private applySettings(settings: Settings) {
    this.settings = settings;
    this.sky.autoDrift = settings.dayCycle;
    this.camera.fov = settings.fov;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatioFor(settings.quality));
    this.renderer.shadowMap.enabled = settings.quality !== "low";
    this.sunLight.castShadow = settings.quality !== "low";
    const shadowRes = settings.quality === "high" ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== shadowRes) {
      this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.bloomPass.enabled = settings.bloom;
    this.hemiLight.intensity = settings.quality === "low" ? 0.55 : 0.42;
  }

  setSettings(settings: Settings) {
    this.applySettings(settings);
    this.save.settings = { ...settings };
    this.handleResize();
    this.emitState(true);
  }

  requestPointerLock() {
    this.input.requestLock();
  }

  releasePointerLock() {
    this.input.releaseLock();
  }

  begin(save: SaveData | null) {
    this.phase = "playing";
    this.paused = false;
    this.screen = null;
    this.elapsed = this.elapsed;
    this.save = save ? { ...save, settings: { ...DEFAULT_SETTINGS, ...save.settings } } : this.emptySave();
    if (!save) this.save.settings = { ...this.settings };
    this.settings = { ...this.save.settings };
    this.applySettings(this.settings);
    this.sky.setTime(this.save.timeOfDay);
    this.refreshSun();
    this.bakeEnvironment();

    const spawn = findSpawn();
    const px = save?.player.x ?? spawn.x;
    const py = save?.player.y ?? spawn.y;
    const pz = save?.player.z ?? spawn.z;
    this.player.teleport(px, py, pz);
    this.player.yaw = save?.player.yaw ?? 0;
    this.cameraYaw = this.player.yaw;
    this.cameraPitch = -0.16;

    const skiffSpot = findWaterNear(-15, 114, 2.4, 20);
    const sailSpot = findWaterNear(9, 127, 2.8, 26);
    this.boats[0].resetTo(save?.boat?.x ?? skiffSpot.x, save?.boat?.z ?? skiffSpot.z, save?.boat?.heading ?? Math.PI * 0.92);
    this.boats[1].resetTo(sailSpot.x, sailSpot.z, Math.PI * 1.05);
    this.currentBoat = null;
    for (const boat of this.boats) boat.occupied = false;

    this.rig.group.visible = true;
    this.rig.group.position.copy(this.player.position);
    this.firstPerson = false;
    this.syncSaveFromWorld();
    this.restoreWorldState();
    // Snap the camera to the player instead of easing in from the title orbit.
    this.updateCamera(1);
    this.updateSun();
    this.emitState(true);
    this.input.setEnabled(true);
    this.input.requestLock();
  }

  setScreen(screen: Screen) {
    this.screen = screen;
    this.paused = screen !== null || this.phase !== "playing";
    if (screen) {
      this.input.setEnabled(false);
      this.input.releaseLock();
    } else if (this.phase === "playing") {
      this.paused = false;
      this.input.setEnabled(true);
      this.input.requestLock();
    }
    this.emitState(true);
  }

  toggleFirstPerson() {
    this.firstPerson = !this.firstPerson;
    this.emitState(true);
  }

  resize() {
    this.handleResize();
  }

  private handlePointerLockChange = () => {
    const locked = this.input.isPointerLocked;
    this.hooks.onPointerLockChange?.(locked);
    if (this.pointerWasLocked && !locked && this.phase === "playing" && !this.screen && !this.paused) {
      // Esc releases the pointer; treat that as a pause.
      setTimeout(() => {
        if (!this.input.isPointerLocked && this.phase === "playing" && !this.screen) {
          this.setScreen("pause");
        }
      }, 30);
    }
    this.pointerWasLocked = locked;
    this.emitState(true);
  };

  private refreshSun() {
    const sunlight = sunlightFromSky(this.sky);
    this.sunLight.color.copy(sunlight.color);
    this.sunLight.intensity = sunlight.intensity;
    this.scene.environmentIntensity = 0.5 + sunlight.intensity * 0.05;
    this.renderer.toneMappingExposure = 0.74 + smoothstep(-0.1, 0.45, this.sky.sunDirection.y) * 0.14;
  }

  private bakeEnvironment() {
    const texture = this.sky.buildEnvironment(this.renderer);
    const previous = this.scene.environment;
    if (previous && previous !== texture) previous.dispose();
    this.scene.environment = texture;
    this.lastEnvTime = this.sky.time;
    this.envTimer = 0;
  }

  private placeTitleCamera() {
    this.titleAngle = 2.1;
    this.camera.position.set(Math.cos(this.titleAngle) * 250, 78, Math.sin(this.titleAngle) * 250);
    this.camera.lookAt(0, 18, 0);
  }

  private tick = () => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;
    this.fpsSmoothed += (1 / Math.max(0.0001, dt) - this.fpsSmoothed) * 0.05;

    this.sky.update(dt, this.camera);
    this.vegetation.update(this.elapsed);
    if (this.phase === "title") {
      this.titleAngle += dt * 0.035;
      const r = 250;
      this.camera.position.set(Math.cos(this.titleAngle) * r, 72 + Math.sin(this.elapsed * 0.1) * 5, Math.sin(this.titleAngle) * r);
      this.camera.lookAt(0, 18, 0);
      this.sunLight.position.copy(this.sky.sunDirection).multiplyScalar(260).add(new THREE.Vector3(0, 0, 0));
      this.ocean.update(dt, this.elapsed, this.camera, this.sky);
      this.animateBoats(dt);
      this.updateOceanFog(0);
      this.gradePass.uniforms.uFade.value = 1;
      this.render();
      return;
    }

    if (!this.paused) {
      this.update(dt);
      this.animateBoats(dt);
    } else {
      this.input.setEnabled(false);
      this.animateBoats(dt);
    }

    this.sky.update(0, this.camera);
    this.ocean.update(dt, this.elapsed, this.camera, this.sky);
    this.updateOceanFog(this.uwBlend);
    animateLandmarks(this.landmarks, this.elapsed, {
      beaconLit: this.save.beaconLit,
      stonesSolved: this.save.stonesSolved,
      stonePulse: this.stonePulse,
    });
    this.stonePulse = Math.max(-1, this.stonePulse - dt * 0.5);
    this.updateItemVisibility();
    this.pulseDiscoveryGlows();
    this.gradePass.uniforms.uTime.value = this.elapsed;
    this.gradePass.uniforms.uUnderwater.value = this.uwBlend;
    this.gradePass.uniforms.uFade.value = 1;

    this.envTimer += dt;
    if (this.envTimer > 4 && Math.abs(this.sky.time - this.lastEnvTime) > 0.004) {
      this.bakeEnvironment();
      this.refreshSun();
    }

    this.stateTimer += dt;
    if (this.stateTimer > 0.12) {
      this.stateTimer = 0;
      this.emitState(false);
    }

    this.saveTimer += dt;
    this.playtimeAccum += dt;
    if (this.saveTimer > 10) {
      this.saveTimer = 0;
      this.persist();
    }

    this.render();
  };

  private render() {
    if (!this.composerReady) return;
    this.composer.render();
  }

  private update(dt: number) {
    const snapshot = this.input.sample();
    if (snapshot.toggleView) this.toggleFirstPerson();

    if (this.screen) {
      this.input.setEnabled(false);
      return;
    }

    this.updateCameraInput(snapshot);
    if (snapshot.zoom !== 0) {
      if (this.currentBoat) {
        this.cameraDistance = clamp(this.cameraDistance + snapshot.zoom * 0.9, 7, 22);
      } else {
        this.cameraDistance = clamp(this.cameraDistance + snapshot.zoom * 0.7, 2.2, 13);
      }
    }

    if (this.currentBoat) {
      this.updateBoat(snapshot, dt);
    } else {
      this.updateOnFoot(snapshot, dt);
    }

    this.checkInteractions(snapshot);
    this.checkDiscoveries(dt);
    this.updateCamera(dt);
    this.updateSun();
    this.save.player = {
      x: this.player.position.x,
      y: this.player.position.y,
      z: this.player.position.z,
      yaw: this.player.yaw,
    };
    this.save.timeOfDay = this.sky.time;
  }

  private updateCameraInput(snapshot: { mouseX: number; mouseY: number }) {
    const sens = 0.0022 * this.settings.mouseSensitivity;
    const invert = this.settings.invertY ? -1 : 1;
    if (this.firstPerson || !this.currentBoat) {
      this.cameraYaw -= snapshot.mouseX * sens;
      this.cameraPitch -= snapshot.mouseY * sens * invert;
      this.cameraPitch = clamp(this.cameraPitch, this.firstPerson ? -1.3 : -1.1, this.firstPerson ? 1.2 : 0.6);
    } else {
      this.boatOrbit -= snapshot.mouseX * sens;
      this.boatPitch = clamp(this.boatPitch + snapshot.mouseY * sens * invert, -0.15, 0.9);
    }
  }

  private groundAt = (x: number, z: number): number => {
    let ground = terrainHeight(x, z);
    const y = this.player.position.y;
    for (const p of this.landmarks.platforms) {
      if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) {
        if (p.y > ground && y > p.y - 1.4) ground = p.y;
      }
    }
    return ground;
  };

  private updateOnFoot(snapshot: ReturnType<Input["sample"]>, dt: number) {
    if (!this.canWalk(this.player.position.x, this.player.position.z)) {
      // Nudge anyone who ended up embedded in steep rock.
      this.player.teleport(this.player.position.x, Math.max(terrainHeight(this.player.position.x, this.player.position.z), 0.4), this.player.position.z);
    }
    this.player.update(dt, snapshot, this.cameraYaw, this.groundAt, this.elapsed);
    this.rig.group.position.copy(this.player.position);
    this.rig.group.rotation.y = this.player.yaw;
    animateExplorer(this.rig, dt, this.player.speed, this.player.swimming, this.elapsed, this.player.underwater);
    this.rig.group.visible = !this.firstPerson;
  }

  private canWalk(x: number, z: number): boolean {
    return terrainHeight(x, z) > -1.5 || slopeAt(x, z) < 0.7;
  }

  private updateBoat(snapshot: ReturnType<Input["sample"]>, dt: number) {
    const boat = this.currentBoat!;
    boat.update(dt, this.elapsed, snapshot.forward, snapshot.strafe);
    this.player.position.set(boat.position.x, boat.group.position.y + 0.9, boat.position.z);
    this.rig.group.visible = false;
    this.save.boat = { type: boat.type, x: boat.position.x, z: boat.position.z, heading: boat.heading };
  }

  private animateBoats(dt: number) {
    for (const boat of this.boats) {
      if (boat === this.currentBoat) continue;
      boat.update(dt, this.elapsed, 0, 0);
    }
  }

  private updateCamera(dt: number) {
    const eye = this.player.eyePosition();
    if (this.currentBoat) {
      const boat = this.currentBoat;
      const heading = boat.heading + this.boatOrbit;
      const distance = this.cameraDistance + 4.5;
      const target = boat.group.position.clone().add(new THREE.Vector3(0, 1.6, 0));
      const desired = new THREE.Vector3(
        target.x - Math.sin(heading) * distance,
        target.y + 3.2 + Math.sin(this.boatPitch) * distance,
        target.z - Math.cos(heading) * distance,
      );
      const cameraGround = terrainHeight(desired.x, desired.z) + 1.4;
      if (desired.y < cameraGround) desired.y = cameraGround;
      this.camera.position.lerp(desired, Math.min(1, dt * 4.5));
      this.camera.lookAt(target);
      this.uwBlend += ((this.camera.position.y < waveHeightAt(this.camera.position.x, this.camera.position.z, this.elapsed) ? 1 : 0) - this.uwBlend) * Math.min(1, dt * 6);
      return;
    }

    if (this.firstPerson && !this.player.swimming) {
      this.camera.position.lerp(eye, Math.min(1, dt * 18));
      const lookDir = new THREE.Vector3(
        Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
        Math.sin(this.cameraPitch),
        Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch),
      );
      this.camera.lookAt(eye.clone().add(lookDir));
    } else {
      const distance = this.cameraDistance * (this.player.swimming ? 0.85 : 1);
      const target = new THREE.Vector3(
        eye.x,
        eye.y - 0.12,
        eye.z,
      );
      const desired = new THREE.Vector3(
        target.x - Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * distance,
        target.y - Math.sin(this.cameraPitch) * distance + 0.7,
        target.z - Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * distance,
      );
      const ground = this.groundAt(desired.x, desired.z);
      if (desired.y < ground + 0.9) desired.y = ground + 0.9;
      if (this.player.swimming) {
        const surface = waveHeightAt(desired.x, desired.z, this.elapsed);
        if (desired.y > surface + 2.2) desired.y = surface + 2.2;
      }
      this.camera.position.lerp(desired, Math.min(1, dt * 8));
      const look = target.clone();
      look.y -= Math.sin(this.cameraPitch) * 1.4;
      this.camera.lookAt(look);
      this.rig.group.visible = !this.firstPerson && (this.cameraDistance > 3.2 || this.camera.position.distanceTo(eye) > 3.2);
    }

    const camWater = waveHeightAt(this.camera.position.x, this.camera.position.z, this.elapsed);
    this.uwBlend += ((this.camera.position.y < camWater - 0.05 ? 1 : 0) - this.uwBlend) * Math.min(1, dt * 5);
    const sprintFov = this.player.sprinting ? 4 : 0;
    const targetFov = this.settings.fov + sprintFov + this.uwBlend * 4;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();

    // Keep the active view from sitting inside geometry.
    const ground = terrainHeight(this.camera.position.x, this.camera.position.z);
    if (this.camera.position.y < ground + 0.45) this.camera.position.y = ground + 0.45;
  }

  private updateSun() {
    const focus = this.currentBoat ? this.currentBoat.position : this.player.position;
    this.sunLight.target.position.set(focus.x, terrainHeight(focus.x, focus.z), focus.z);
    this.sunLight.position.copy(this.sky.sunDirection).multiplyScalar(230).add(this.sunLight.target.position);
    this.sunLight.target.updateMatrixWorld();
    this.hemiLight.position.copy(this.camera.position);
    this.refreshSun();
    this.sky.mesh.position.copy(this.camera.position);
  }

  private updateOceanFog(uw: number) {
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(SURFACE_FOG).lerp(UNDERWATER_FOG, uw);
    fog.density = SURFACE_FOG_DENSITY + uw * 0.06;
    this.ocean.setFog(fog.color, fog.density);
    this.ocean.material.uniforms.uDeepFloor.value = new THREE.Vector3(0.02, 0.09, 0.11);
    this.renderer.toneMappingExposure = 0.74 + smoothstep(-0.1, 0.45, this.sky.sunDirection.y) * 0.14 - uw * 0.12;
  }

  private checkInteractions(snapshot: ReturnType<Input["sample"]>) {
    const pos = this.currentBoat ? this.currentBoat.position : this.player.position;
    let best: Interactable | null = null;
    let bestDistance = Infinity;

    if (this.currentBoat) {
      // Disembark anywhere within reach of the hull.
      this.prompt = { key: "E", text: "Leave the boat" };
      if (snapshot.interact) this.leaveBoat();
      return;
    }

    for (const boat of this.boats) {
      const dist = Math.hypot(boat.position.x - pos.x, boat.position.z - pos.z);
      if (dist < 7.5) {
        const unlocked = boat.type !== "sailboat" || this.save.discoveries.length >= 3;
        const label = unlocked
          ? `Board the ${boat.spec.name}`
          : `Locked · ${boat.spec.name} needs 3 discoveries`;
        if (dist < bestDistance) {
          bestDistance = dist;
          best = {
            id: `boat-${boat.type}`,
            position: boat.position.clone(),
            radius: 8,
            prompt: label,
            action: () => {
              if (unlocked) this.boardBoat(boat);
              else this.queueEvent({ type: "unlock", title: "Not yet", message: "The Gull's sails are stowed. Discover three places and she will be ready." });
            },
          };
        }
      }
    }

    for (const item of this.interactables) {
      if (item.condition && !item.condition()) continue;
      const dist = Math.hypot(item.position.x - pos.x, item.position.z - pos.z);
      const vertical = Math.abs(item.position.y - pos.y);
      if (dist < item.radius && vertical < 7 && dist < bestDistance) {
        bestDistance = dist;
        best = item;
      }
    }

    this.prompt = best ? { key: "E", text: best.prompt } : null;
    if (best && snapshot.interact) best.action();
  }

  private interactables: Interactable[] = [];

  private buildInteractables() {
    const list: Interactable[] = [];

    for (const item of COLLECTIBLES) {
      const mesh = this.itemMeshes.get(item.id);
      if (!mesh) continue;
      list.push({
        id: `item-${item.id}`,
        position: mesh.position.clone(),
        radius: 4.4,
        prompt: `Take ${item.name}`,
        condition: () => !this.isCollected(item.id) && (!item.id.startsWith("relic-vault") || this.save.stonesSolved),
        action: () => this.collect(item),
      });
    }

    STONE_POSITIONS.forEach((stone, index) => {
      const base = terrainHeight(stone.x, stone.z);
      list.push({
        id: `stone-${stone.glyph}`,
        position: new THREE.Vector3(stone.x, base + 1.4, stone.z),
        radius: 5.2,
        prompt: this.save.stonesSolved ? "The stone is silent now" : `Strike the stone · glyph ${stone.glyph}`,
        condition: () => !this.save.stonesSolved,
        action: () => this.strikeStone(index),
      });
    });

    const lightBase = terrainHeight(118, 44);
    list.push({
      id: "lighthouse-lamp",
      position: new THREE.Vector3(116, lightBase + 1.6, 40),
      radius: 7,
      prompt: this.save.beaconLit
        ? "The Long Light is burning"
        : `Fill the lamp · oil ${this.save.oils.length}/3`,
      condition: () => !this.save.beaconLit,
      action: () => this.lightBeacon(),
    });

    this.interactables = list;
  }

  private strikeStone(index: number) {
    if (this.save.stonesSolved) return;
    const glyph = STONE_POSITIONS[index].glyph;
    const expected = STONE_ORDER[this.save.stoneProgress.length] ?? 0;
    this.stonePulse = index;
    if (glyph === expected) {
      this.save.stoneProgress.push(glyph);
      this.queueEvent({
        type: "puzzle",
        tone: "good",
        title: "A note holds",
        message: this.save.stoneProgress.length === 4 ? "The four notes resolve into one long, low chord." : `The stone answers: ${this.save.stoneProgress.length} of 4.`,
      });
      if (this.save.stoneProgress.length === STONE_ORDER.length) {
        this.save.stonesSolved = true;
        this.landmarks.vaultInner.visible = true;
        this.queueEvent({
          type: "puzzle",
          tone: "good",
          title: "The Singing Stones",
          message: "A slab behind the ring sinks into the earth. Stairs lead down.",
        });
        this.persist();
      }
    } else {
      this.save.stoneProgress = [];
      this.queueEvent({
        type: "puzzle",
        tone: "bad",
        title: "Discord",
        message: "The note breaks. The ring resets itself.",
      });
    }
    this.persist();
  }

  private lightBeacon() {
    if (this.save.oils.length < 3) {
      this.queueEvent({
        type: "puzzle",
        tone: "bad",
        title: "The lamp is dry",
        message: `${this.save.oils.length} of 3 oil flasks found.`,
      });
      return;
    }
    this.save.beaconLit = true;
    this.landmarks.cacheChest.visible = true;
    this.queueEvent({
      type: "puzzle",
      tone: "good",
      title: "The Long Light burns",
      message: "The beam swings out over the water. Something has shifted in the lighthouse floor.",
    });
    this.persist();
  }

  private boardBoat(boat: Boat) {
    this.currentBoat = boat;
    boat.occupied = true;
    this.cameraDistance = 11;
    this.boatOrbit = 0;
    this.boatPitch = 0.22;
    this.rig.group.visible = false;
    this.queueEvent({ type: "unlock", title: `Aboard the ${boat.spec.name}`, message: "W / S throttle · A / D steer · E to leave" });
    this.emitState(true);
  }

  private leaveBoat() {
    const boat = this.currentBoat;
    if (!boat) return;
    const exit = boat.boardingPoint;
    const ground = terrainHeight(exit.x, exit.z);
    const surface = waveHeightAt(exit.x, exit.z, this.elapsed);
    const y = ground > surface - 0.4 ? Math.max(ground, surface) : surface - 0.2;
    this.player.teleport(exit.x, y, exit.z);
    this.player.yaw = boat.heading;
    this.cameraYaw = boat.heading;
    boat.occupied = false;
    this.currentBoat = null;
    this.rig.group.visible = true;
    this.emitState(true);
  }

  private collect(item: Collectible) {
    if (this.isCollected(item.id)) return;
    if (item.kind === "oil") this.save.oils.push(item.id);
    else this.save.relics.push(item.id);
    const mesh = this.itemMeshes.get(item.id);
    if (mesh) mesh.visible = false;
    this.queueEvent({ type: "collect", name: item.name, lore: item.lore, kind: item.kind });
    if (item.id === "relic-vault") {
      // The bell is the reward for the stones; nothing further.
    }
    this.persist();
    this.emitState(true);
  }

  private isCollected(id: string): boolean {
    return this.save.relics.includes(id) || this.save.oils.includes(id);
  }

  private buildItemMeshes() {
    for (const item of COLLECTIBLES) {
      const group = new THREE.Group();
      const y = terrainHeight(item.x, item.z) + item.yOffset;
      group.position.set(item.x, y, item.z);

      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.55, 0.3, 10),
        new THREE.MeshStandardMaterial({ color: 0x5c564b, roughness: 0.95 }),
      );
      ped.position.y = -0.25;
      group.add(ped);

      if (item.kind === "oil") {
        const jar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.18, 0.4, 10),
          new THREE.MeshStandardMaterial({ color: 0xbf9455, emissive: 0xffb45f, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.2 }),
        );
        jar.position.y = 0.24;
        group.add(jar);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0x5b4630, roughness: 0.8 }));
        cap.position.y = 0.48;
        group.add(cap);
      } else {
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.24, 0),
          new THREE.MeshStandardMaterial({ color: 0xffe1a8, emissive: 0xffb85f, emissiveIntensity: 1.8, roughness: 0.2, metalness: 0.3 }),
        );
        gem.position.y = 0.34;
        gem.name = "gem";
        group.add(gem);
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.32, 0.44, 20),
          new THREE.MeshBasicMaterial({ color: 0xffd7a0, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.06;
        halo.name = "halo";
        group.add(halo);
      }

      const light = new THREE.PointLight(0xffc46b, 2.2, 7, 2);
      light.position.y = 0.7;
      group.add(light);

      group.visible = !this.isCollected(item.id);
      this.scene.add(group);
      this.itemMeshes.set(item.id, group);
    }
  }

  private buildDiscoveryGlows() {
    for (const discovery of DISCOVERIES) {
      if (discovery.id === "landing") continue;
      const y = terrainHeight(discovery.x, discovery.z);
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.5, 28),
        new THREE.MeshBasicMaterial({ color: 0x8fe8d6, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(discovery.x, Math.max(y, 0.3) + 0.25, discovery.z);
      this.scene.add(mesh);
      this.discoveryGlows.push(mesh);
    }
  }

  private updateItemVisibility() {
    const pos = this.currentBoat ? this.currentBoat.position : this.player.position;
    for (const item of COLLECTIBLES) {
      const mesh = this.itemMeshes.get(item.id);
      if (!mesh) continue;
      const visible = !this.isCollected(item.id) && (!item.id.startsWith("relic-vault") || this.save.stonesSolved);
      mesh.visible = visible;
      if (!visible) continue;
      const d = Math.hypot(mesh.position.x - pos.x, mesh.position.z - pos.z);
      const gem = mesh.getObjectByName("gem");
      const halo = mesh.getObjectByName("halo");
      if (gem) {
        gem.rotation.y = this.elapsed * 0.9;
        gem.position.y = 0.34 + Math.sin(this.elapsed * 1.6 + mesh.position.x) * 0.06;
        gem.visible = d < 90;
      }
      if (halo) {
        halo.rotation.z = this.elapsed * 0.5;
        halo.scale.setScalar(1 + Math.sin(this.elapsed * 2 + mesh.position.z) * 0.08);
        halo.visible = d < 90;
      }
    }
  }

  private pulseDiscoveryGlows() {
    const pos = this.currentBoat ? this.currentBoat.position : this.player.position;
    let index = 0;
    for (const discovery of DISCOVERIES) {
      if (discovery.id === "landing") continue;
      const mesh = this.discoveryGlows[index++];
      if (!mesh) continue;
      const found = this.save.discoveries.includes(discovery.id);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const d = Math.hypot(mesh.position.x - pos.x, mesh.position.z - pos.z);
      const target = found ? 0 : d < 24 ? 0.3 : 0;
      mat.opacity += (target - mat.opacity) * 0.08;
      mesh.scale.setScalar(1 + Math.sin(this.elapsed * 1.4 + index) * 0.06);
    }
  }

  private checkDiscoveries(dt: number) {
    this.discoveryThrottle -= dt;
    if (this.discoveryThrottle > 0) return;
    this.discoveryThrottle = 0.35;
    const pos = this.currentBoat ? this.currentBoat.position : this.player.position;
    for (const discovery of DISCOVERIES) {
      if (this.save.discoveries.includes(discovery.id)) continue;
      if (discovery.secretOf === "stones" && !this.save.stonesSolved) continue;
      if (discovery.secretOf === "beacon" && !this.save.beaconLit) continue;
      const dist = Math.hypot(discovery.x - pos.x, discovery.z - pos.z);
      const vertical = Math.abs(terrainHeight(discovery.x, discovery.z) - pos.y);
      if (dist < discovery.radius && vertical < 26) {
        this.discover(discovery);
      }
    }
  }

  private discover(discovery: Discovery) {
    if (this.save.discoveries.includes(discovery.id)) return;
    this.save.discoveries.push(discovery.id);
    const before = rankFor(totalPoints(this.save.discoveries, this.save.relics));
    this.queueEvent({
      type: "discovery",
      name: discovery.name,
      category: discovery.category,
      lore: discovery.lore,
      isNew: true,
    });
    if (this.save.discoveries.length === 3) {
      this.queueEvent({
        type: "unlock",
        title: "The Wandering Gull is ready",
        message: "A sloop is moored at the landing. Her sails can be untied now.",
      });
    }
    const after = rankFor(totalPoints(this.save.discoveries, this.save.relics));
    if (before !== after) {
      this.queueEvent({ type: "unlock", title: `Rank: ${after}`, message: "Your journal grows heavier." });
    }
    if (discovery.id === "keepers-cache") this.landmarks.cacheChest.visible = true;
    this.persist();
    this.emitState(true);
  }

  private restoreWorldState() {
    for (const item of COLLECTIBLES) {
      const mesh = this.itemMeshes.get(item.id);
      if (mesh) mesh.visible = !this.isCollected(item.id);
    }
    this.landmarks.cacheChest.visible = this.save.beaconLit;
    this.landmarks.vaultInner.visible = this.save.stonesSolved;
    this.landmarks.vaultDoor.position.y = this.save.stonesSolved ? 0.35 : 1.6;
    this.buildInteractables();
    this.syncLighthousePrompt();
  }

  private syncLighthousePrompt() {
    const lamp = this.interactables.find((i) => i.id === "lighthouse-lamp");
    if (lamp) {
      lamp.prompt = this.save.beaconLit ? "The Long Light is burning" : `Fill the lamp · oil ${this.save.oils.length}/3`;
    }
  }

  private syncSaveFromWorld() {
    this.save.player = {
      x: this.player.position.x,
      y: this.player.position.y,
      z: this.player.position.z,
      yaw: this.player.yaw,
    };
    this.save.settings = { ...this.settings };
    this.save.timeOfDay = this.sky.time;
  }

  private persist() {
    this.syncSaveFromWorld();
    this.save.playtime = this.save.playtime + this.playtimeAccum;
    this.playtimeAccum = 0;
    writeSave(this.save);
  }

  saveNow() {
    this.persist();
  }

  getSave(): SaveData {
    return this.save;
  }

  private queueEvent(event: GameEvent) {
    this.eventQueue.push(event);
    this.flushEvents();
  }

  private flushEvents() {
    while (this.eventQueue.length) {
      const event = this.eventQueue.shift()!;
      this.hooks.onEvent(event);
    }
  }

  private emitState(force: boolean) {
    if (!force && this.phase !== "playing") return;
    const pos = this.currentBoat
      ? this.currentBoat.position
      : this.player.position;
    const camWater = waveHeightAt(this.camera.position.x, this.camera.position.z, this.elapsed);
    const depth = Math.max(0, camWater - this.camera.position.y);
    const compass = ((-this.cameraYaw * 180) / Math.PI + 180) % 360;
    const time = this.sky.time;
    const hours = (time * 24) % 24;
    const timeLabel = `${String(Math.floor(hours)).padStart(2, "0")}:${String(Math.floor((hours % 1) * 60)).padStart(2, "0")}`;
    this.syncLighthousePrompt();
    const state: GameState = {
      phase: this.phase,
      paused: this.paused,
      screen: this.screen,
      discoveries: [...this.save.discoveries],
      relics: [...this.save.relics],
      oils: [...this.save.oils],
      points: totalPoints(this.save.discoveries, this.save.relics),
      rank: rankFor(totalPoints(this.save.discoveries, this.save.relics)),
      prompt: this.prompt,
      mode: this.currentBoat ? "boat" : this.player.swimming ? "swim" : "foot",
      boatName: this.currentBoat?.spec.name ?? null,
      boatType: this.currentBoat?.type ?? null,
      depth: this.uwBlend > 0.35 ? depth : 0,
      breath: this.player.breath,
      stonesSolved: this.save.stonesSolved,
      beaconLit: this.save.beaconLit,
      stoneProgress: this.save.stoneProgress.length,
      compass: (compass + 360) % 360,
      fps: this.fpsSmoothed,
      timeLabel,
      playtime: this.save.playtime + this.playtimeAccum,
      sailboatUnlocked: this.save.discoveries.length >= 3,
      speed: this.currentBoat ? Math.abs(this.currentBoat.speed) : this.player.speed,
      viewpoint: this.firstPerson ? "first" : "third",
      locked: this.input.isPointerLocked,
      playerPos: { x: pos.x, z: pos.z },
      settings: { ...this.settings },
    };
    this.hooks.onState(state);
  }

  getSettings(): Settings {
    return { ...this.settings };
  }

  returnToTitle() {
    this.persist();
    if (this.currentBoat) this.currentBoat.occupied = false;
    this.currentBoat = null;
    this.phase = "title";
    this.paused = true;
    this.screen = null;
    this.prompt = null;
    this.input.setEnabled(false);
    this.input.releaseLock();
    this.rig.group.visible = false;
    this.sky.autoDrift = true;
    this.placeTitleCamera();
    this.emitState(true);
  }

  setTimePreset(preset: keyof typeof SKY_PRESETS) {
    this.sky.setTime(SKY_PRESETS[preset].time);
    this.applySettings({ ...this.settings, dayCycle: false });
    this.refreshSun();
    this.bakeEnvironment();
    this.save.timeOfDay = this.sky.time;
    this.save.settings = { ...this.settings };
    this.emitState(true);
  }

  setDayCycle(enabled: boolean) {
    this.sky.autoDrift = enabled;
    this.settings.dayCycle = enabled;
    this.emitState(true);
  }

  /** Map preview data for the journal map. */
  getMapSeed() {
    return 0;
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.persist();
    window.removeEventListener("keydown", this.keyHandler);
    window.removeEventListener("resize", this.resizeHandler);
    document.removeEventListener("visibilitychange", this.visibilityHandler);
    this.input.dispose();
    this.sky.dispose();
    this.ocean.dispose();
    this.vegetation.dispose();
    this.terrain.geometry.dispose();
    (this.terrain.material as THREE.Material).dispose();
    this.landmarks.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const m = obj.material;
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else m.dispose();
      }
    });
    for (const boat of this.boats) {
      boat.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
    }
    this.composer.dispose();
    this.renderer.dispose();
    void this.landmarkBaseY;
    void this.spawned;
  }
}

type Interactable = {
  id: string;
  position: THREE.Vector3;
  radius: number;
  prompt: string;
  action: () => void;
  condition?: () => boolean;
};
