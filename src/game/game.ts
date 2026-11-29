import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

import { SpaceVista } from "./space";
import { Station, type DoorRuntime, type InteractPoint } from "./station";
import { Player } from "./player";
import { AudioEngine } from "./audio";
import { DOORS, HATCHES, ROOM_BY_ID, roomAt } from "./layout";
import { ANNOUNCEMENTS, LOGS, SCANS, TERMINALS, TEXT_DOCS } from "./story";
import { ITEM_INFO, clearSave, emptySave, loadSave, objectiveState, writeSave, type SaveData } from "./state";
import {
  DEFAULT_SETTINGS,
  type GameState,
  type ItemId,
  type Panel,
  type Screen,
  type Settings,
  type Toast,
} from "./types";

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uFade: { value: 1 },
    uAlert: { value: 0 },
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
    uniform float uFade;
    uniform float uAlert;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      vec2 center = uv - 0.5;
      float dist = length(center);
      float ca = 0.0012 * dist;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + center * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - center * ca).b;

      col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 1.14);
      col *= 0.99;
      col += vec3(0.004, 0.005, 0.008);

      float vignette = 1.0 - smoothstep(0.32, 0.95, dist);
      col *= mix(0.62, 1.0, vignette);

      float grain = fract(sin(dot(uv * vec2(1280.0, 720.0) + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      col += (grain - 0.5) * 0.022;

      col = mix(col, vec3(0.42, 0.06, 0.04), uAlert * 0.12);

      col *= uFade;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

type Hooks = {
  onState: (state: GameState) => void;
  onToast: (toast: Toast) => void;
};

type Interaction = { label: string; locked: boolean; run: () => void };

const KEYCARD_LEVEL: Record<string, number> = { keycard1: 1, keycard2: 2, keycard3: 3 };

function buildExterior(): { group: THREE.Group; dish: THREE.Group } {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xb2bec6, roughness: 0.42, metalness: 0.62 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x39424c, roughness: 0.55, metalness: 0.6 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x2d4a6a, roughness: 0.3, metalness: 0.9 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, toneMapped: false });
  const warm = new THREE.MeshBasicMaterial({ color: 0xffc46b, toneMapped: false });
  const red = new THREE.MeshBasicMaterial({ color: 0xff4a3a, toneMapped: false });

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 48, 16), metal);
  spine.rotation.z = Math.PI / 2;
  group.add(spine);
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.16, 6, 24), dark);
    rib.rotation.y = Math.PI / 2;
    rib.position.x = -14 + i * 7;
    group.add(rib);
  }

  // Habitat ring.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 2.2, 14, 48), metal);
  ring.rotation.y = Math.PI / 2;
  ring.position.x = -8;
  group.add(ring);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9.2, 0.5), dark);
    spoke.rotation.x = (i / 4) * Math.PI;
    spoke.position.x = -8;
    group.add(spoke);
  }
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.56), i % 4 === 0 ? warm : glow);
    win.position.set(-8, Math.sin(a) * 8.26, Math.cos(a) * 8.26);
    win.rotation.x = a;
    group.add(win);
  }

  // Modules.
  const moduleSpecs: [number, number, number, number][] = [
    [4, 2.6, 8, 0],
    [14, 2.2, 5, 0],
    [-19, 2.0, 6, 0],
  ];
  for (const [x, r, len] of moduleSpecs) {
    const mod = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 18), metal);
    mod.rotation.z = Math.PI / 2;
    mod.position.x = x;
    group.add(mod);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), dark);
    cap.position.x = x + len / 2;
    cap.scale.x = 0.4;
    group.add(cap);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.4), glow);
      win.position.set(x, Math.sin(a) * r, Math.cos(a) * r);
      win.rotation.x = a;
      group.add(win);
    }
  }

  // Solar arrays.
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(9, 0.14, 4), panel);
    wing.position.set(-24, side * 5.2, 0);
    group.add(wing);
    for (let i = 0; i < 5; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(9, 0.03, 0.04), dark);
      line.position.set(-24, side * 5.28, -1.8 + i * 0.9);
      group.add(line);
    }
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 5.2, 8), dark);
    arm.position.set(-24, side * 2.6, 0);
    group.add(arm);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.14), dark);
    brace.position.set(-24, side * 2.6, 0);
    brace.rotation.z = Math.PI / 2;
    group.add(brace);
  }

  // Dish.
  const dish = new THREE.Group();
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 6, 8), metal);
  mast.position.set(0, 3, 0);
  dish.add(mast);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(6, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2.4), metal);
  bowl.rotation.x = Math.PI * 0.86;
  bowl.position.set(0, 6.2, 0);
  bowl.material = new THREE.MeshStandardMaterial({ color: 0xb8c2c8, roughness: 0.35, metalness: 0.9, side: THREE.DoubleSide });
  dish.add(bowl);
  const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5, 6), dark);
  feed.position.set(0, 8.4, 0);
  dish.add(feed);
  const feedTip = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), glow);
  feedTip.position.set(0, 10.6, 0);
  dish.add(feedTip);
  dish.position.set(25, 0, 0);
  group.add(dish);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 9.5, 10), dark);
  boom.rotation.z = Math.PI / 2;
  boom.position.x = 20.8;
  group.add(boom);
  for (let i = 0; i < 3; i++) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.09, 6, 16), metal);
    collar.rotation.y = Math.PI / 2;
    collar.position.x = 17 + i * 2.6;
    group.add(collar);
  }

  const floodA = new THREE.PointLight(0x9fd8ff, 900, 120, 2);
  floodA.position.set(4, 15, 16);
  group.add(floodA);
  const floodB = new THREE.PointLight(0xffc46b, 600, 110, 2);
  floodB.position.set(-20, -10, -8);
  group.add(floodB);

  // Blinking beacons.
  for (const [x, y, z] of [
    [30, 0, 0],
    [-27, 0, 0],
    [-8, 8.2, 0],
    [-8, -8.2, 0],
  ]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), red);
    lamp.position.set(x, y, z);
    lamp.userData.beacon = true;
    group.add(lamp);
  }

  const namePlate = new THREE.Mesh(new THREE.BoxGeometry(6, 0.4, 2.2), dark);
  namePlate.position.set(4, 2.9, 0);
  group.add(namePlate);

  return { group, dish };
}

export class EchoGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly hooks: Hooks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly grade: ShaderPass;
  private readonly space = new SpaceVista();
  private readonly station = new Station();
  private readonly player = new Player();
  private readonly audio = new AudioEngine();
  private readonly clock = new THREE.Clock();
  private readonly exterior: { group: THREE.Group; dish: THREE.Group };
  private readonly flashlight: THREE.SpotLight;
  private readonly flashlightTarget = new THREE.Object3D();
  private readonly titleLights = new THREE.Group();

  private save: SaveData = emptySave();
  private settings: Settings = { ...DEFAULT_SETTINGS };
  private phase: "title" | "playing" | "ending" = "title";
  private screen: Screen = null;
  private panel: Panel | null = null;
  private paused = true;
  private prompt: Interaction | null = null;
  private subtitle: { speaker: string; text: string } | null = null;
  private subtitleUntil = 0;
  private transition = 0;
  private elapsed = 0;
  private titleAngle = 1.4;
  private keys = new Set<string>();
  private mouseDX = 0;
  private mouseDY = 0;
  private interactQueued = false;
  private lastRoomId = "";
  private emitTimer = 0;
  private saveTimer = 0;
  private playAccum = 0;
  private toastId = 0;
  private transitionTimer: number | null = null;
  private logPlayback: { id: string; start: number; durations: number[]; total: number } | null = null;
  private ending: null | "answer" | "silence" = null;
  private suppressPause = false;
  private disposed = false;
  private pointerLocked = false;
  private wakeTimer: number | null = null;
  private airlockPressure = 0;
  private airlockCycling = false;
  private perfScale = 1;
  private perfFrames = 0;
  private perfStart = 0;
  private perfNotified = false;

  constructor(canvas: HTMLCanvasElement, hooks: Hooks) {
    this.canvas = canvas;
    this.hooks = hooks;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", stencil: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.camera = new THREE.PerspectiveCamera(this.settings.fov, 1, 0.05, 6000);
    this.renderer.toneMappingExposure = 1.08;
    this.camera.rotation.order = "YXZ";

    this.scene.fog = new THREE.FogExp2(0x050a10, 0.012);
    this.scene.add(new THREE.AmbientLight(0x8fa8bc, 1.05));
    this.scene.add(new THREE.HemisphereLight(0x9fc4dc, 0x1a2228, 0.7));
    const titleKey = new THREE.DirectionalLight(0xeaf4ff, 2.6);
    titleKey.position.set(-38, 30, 42);
    this.titleLights.add(titleKey);
    const titleFill = new THREE.PointLight(0x7fb6ff, 900, 260, 2);
    titleFill.position.set(46, -14, 30);
    this.titleLights.add(titleFill);
    const titleRim = new THREE.PointLight(0xffc46b, 400, 200, 2);
    titleRim.position.set(-40, 20, -30);
    this.titleLights.add(titleRim);
    this.scene.add(this.titleLights);

    this.scene.add(this.space.group);
    this.scene.add(this.station.group);
    this.station.group.visible = false;

    this.exterior = buildExterior();
    this.exterior.group.rotation.y = 0.3;
    this.scene.add(this.exterior.group);

    this.flashlight = new THREE.SpotLight(0xd6ecff, 0, 22, Math.PI / 6.5, 0.45, 1.2);
    this.flashlight.castShadow = false;
    this.flashlight.target = this.flashlightTarget;
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);

    const size = this.getSize();
    this.renderer.setSize(size.width, size.height, false);
    this.camera.aspect = size.width / Math.max(1, size.height);
    this.camera.updateProjectionMatrix();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 0.55, 0.72, 0.62);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.grade.renderToScreen = true;
    this.composer.addPass(this.grade);

    const saved = loadSave();
    if (saved) this.settings = { ...DEFAULT_SETTINGS, ...saved.settings };
    this.applySettings(this.settings);

    this.player.setPosition(-28.6, 0, 6.4);
    this.player.yaw = 1.92;
    this.placeTitleCamera(0);

    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    document.addEventListener("mousemove", this.onMouseMove);
    document.addEventListener("pointerlockchange", this.onPointerLock);
    canvas.addEventListener("click", this.onCanvasClick);
    document.addEventListener("visibilitychange", this.onVisibility);

    this.station.update(0, 0, { powered: false, ending: false });
    this.renderer.setAnimationLoop(this.tick);
    this.emit(true);
    (window as unknown as { __echo?: EchoGame }).__echo = this;
  }

  /* --------------------------------------------------------------- setup */

  private getSize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    return {
      width: Math.max(320, Math.floor(rect?.width ?? window.innerWidth)),
      height: Math.max(240, Math.floor(rect?.height ?? window.innerHeight)),
    };
  }

  private pixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    if (this.settings.quality === "low") return Math.min(dpr, 1);
    if (this.settings.quality === "medium") return Math.min(dpr, 1.25);
    return Math.min(dpr, 1.5);
  }

  private applySettings(settings: Settings) {
    this.settings = settings;
    this.camera.fov = settings.fov;
    this.camera.updateProjectionMatrix();
    this.perfScale = 1;
    this.perfFrames = 0;
    this.perfStart = 0;
    this.perfNotified = false;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.bloom.enabled = settings.bloom && settings.quality !== "low";
    this.audio.setVolumes(settings.volume, settings.musicVolume);
    this.onResize();
  }

  /** Drop resolution (and finally bloom) when the machine cannot hold a playable frame rate. */
  private trackPerformance() {
    if (this.phase === "title" || document.visibilityState !== "visible") {
      this.perfFrames = 0;
      this.perfStart = 0;
      return;
    }
    const now = performance.now();
    if (!this.perfStart) this.perfStart = now;
    this.perfFrames += 1;
    const span = now - this.perfStart;
    if (span < 1200) return;
    const fps = (this.perfFrames * 1000) / span;
    this.perfFrames = 0;
    this.perfStart = now;
    if (fps >= 45 || this.perfScale <= 0.63) return;
    this.perfScale = Math.max(0.62, this.perfScale - 0.16);
    if (fps < 26) this.perfScale = 0.62;
    this.bloom.enabled = this.settings.bloom && this.settings.quality !== "low" && this.perfScale > 0.74;
    this.applyRenderScale();
    if (!this.perfNotified) {
      this.perfNotified = true;
      this.toast("system", "Performance mode", "Resolution and bloom reduced to keep the station smooth.");
    }
  }

  private applyRenderScale() {
    const size = this.getSize();
    this.renderer.setPixelRatio(this.pixelRatio() * this.perfScale);
    this.renderer.setSize(size.width, size.height, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(size.width, size.height);
    this.camera.aspect = size.width / Math.max(1, size.height);
    this.camera.updateProjectionMatrix();
  }

  setSettings(settings: Settings) {
    this.applySettings(settings);
    this.save.settings = { ...settings };
    if (this.phase !== "title") writeSave(this.save);
    this.emit(true);
  }

  private onResize = () => {
    const size = this.getSize();
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(size.width, size.height, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(size.width, size.height);
    this.camera.aspect = size.width / Math.max(1, size.height);
    this.camera.updateProjectionMatrix();
    this.bloom.setSize(size.width, size.height);
  };

  private onVisibility = () => {
    if (document.visibilityState === "hidden") this.persist();
  };

  /* ------------------------------------------------------------- lifecycle */

  hasSave() {
    return loadSave() !== null;
  }

  newGame() {
    clearSave();
    this.save = emptySave();
    this.save.settings = { ...this.settings };
    this.begin(true);
  }

  continueGame() {
    const save = loadSave();
    if (!save) {
      this.newGame();
      return;
    }
    this.save = save;
    this.settings = { ...DEFAULT_SETTINGS, ...save.settings };
    this.begin(false);
  }

  private begin(fresh: boolean) {
    this.audio.init();
    this.phase = "playing";
    this.paused = false;
    this.screen = null;
    this.panel = null;
    this.ending = null;
    this.transition = 1;
    this.station.group.visible = true;
    this.exterior.group.visible = false;
    this.titleLights.visible = false;
    this.player.setPosition(this.save.player.x, this.save.player.y, this.save.player.z);
    this.player.yaw = this.save.player.yaw;
    this.player.pitch = this.save.player.pitch;
    this.station.doors.forEach((door) => {
      door.open = 1;
      door.target = 1;
      door.collider.enabled = false;
    });
    this.restoreDoors();
    this.restoreHatches();
    this.airlockPressure = this.save.flags["airlockOpen"] ? 1 : 0;
    this.refreshScreens();
    this.applySettings(this.settings);
    // Warm the gameplay shader variants behind the fade so the first seconds
    // of play do not stutter while the driver compiles programs.
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      /* compiling is best-effort */
    }
    this.audio.setPowered(Boolean(this.save.flags.power));
    this.audio.setEnding(false);
    this.space.setEnding(false);
    this.lastRoomId = "";
    this.interactQueued = false;
    this.prompt = null;
    // Write the spawn (or restored checkpoint) immediately so Continue is never
    // empty for a session that has only just begun.
    this.persist();
    this.emit(true);
    this.requestLock();
    this.saveTimer = 0;
    this.playAccum = 0;

    if (fresh) {
      this.toast("system", "STATION ECHO · HIGH ORBIT", "Four years since the last transmission.");
      this.wakeTimer = window.setTimeout(() => {
        if (this.phase === "playing") this.announce(ANNOUNCEMENTS.wake, true);
      }, 1400);
    } else {
      this.toast("system", "STATION ECHO", "Checkpoint restored. ORPHEUS is still here.");
      this.announce("Welcome back, Echo Seven. The station has been waiting.", true);
    }
  }

  returnToTitle() {
    this.persist();
    this.audio.stopSpeech();
    this.phase = "title";
    this.paused = true;
    this.screen = null;
    this.panel = null;
    this.ending = null;
    this.prompt = null;
    this.station.group.visible = false;
    this.exterior.group.visible = true;
    this.titleLights.visible = true;
    this.flashlight.intensity = 0;
    this.releaseLock();
    this.emit(true);
  }

  /* ------------------------------------------------------------- controls */

  private onCanvasClick = () => {
    if (this.phase !== "playing" || this.screen || this.panel || this.paused) return;
    this.requestLock();
  };

  private requestLock() {
    if (document.pointerLockElement === this.canvas) return;
    try {
      const promise = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (promise && typeof promise.catch === "function") promise.catch(() => undefined);
    } catch {
      /* pointer lock can be refused */
    }
  }

  private releaseLock() {
    this.suppressPause = true;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    window.setTimeout(() => {
      this.suppressPause = false;
    }, 120);
  }

  private onPointerLock = () => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (!this.pointerLocked && this.phase === "playing" && !this.screen && !this.panel && !this.paused && !this.suppressPause) {
      window.setTimeout(() => {
        if (
          document.pointerLockElement !== this.canvas &&
          this.phase === "playing" &&
          !this.screen &&
          !this.panel &&
          !this.suppressPause
        ) {
          this.setScreen("pause");
        }
      }, 60);
    }
    this.emit(true);
  };

  private onMouseMove = (event: MouseEvent) => {
    if (!this.pointerLocked || this.paused || this.screen || this.panel) return;
    this.mouseDX += event.movementX;
    this.mouseDY += event.movementY;
  };

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.code === "Escape") {
      if (this.panel) {
        this.closePanel();
        event.preventDefault();
        return;
      }
      if (this.screen && this.screen !== "ending") {
        this.setScreen(null);
        event.preventDefault();
        return;
      }
      if (this.phase === "playing") {
        this.setScreen(this.screen === null ? "pause" : null);
        event.preventDefault();
      }
      return;
    }
    if (this.phase !== "playing") return;
    if (this.panel) return;
    if (event.code === "Tab" || event.code === "KeyI") {
      event.preventDefault();
      this.setScreen(this.screen === "inventory" ? null : "inventory");
      return;
    }
    if (event.code === "KeyJ") {
      event.preventDefault();
      this.setScreen(this.screen === "objectives" ? null : "objectives");
      return;
    }
    if (event.code === "KeyF" && !this.screen) {
      this.player.flashOn = !this.player.flashOn;
      this.audio.click();
      this.toast("system", this.player.flashOn ? "Lamp on" : "Lamp off", "Hand lamp · unlimited");
      this.emit(true);
      return;
    }
    if (event.code === "KeyE") {
      this.interactQueued = true;
      event.preventDefault();
      return;
    }
    if (
      [
        "KeyW",
        "KeyA",
        "KeyS",
        "KeyD",
        "ShiftLeft",
        "ShiftRight",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Space",
      ].includes(event.code)
    ) {
      event.preventDefault();
      this.keys.add(event.code);
    }
  };

  private onKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
  };

  setScreen(screen: Screen) {
    this.screen = screen;
    if (screen) {
      this.paused = true;
      this.releaseLock();
      this.audio.ui();
    } else {
      this.paused = false;
      if (this.phase === "playing") this.requestLock();
    }
    this.emit(true);
  }

  closePanel() {
    if (this.panel?.kind === "log") this.audio.stopSpeech();
    this.panel = null;
    this.logPlayback = null;
    this.subtitle = null;
    if (this.phase === "playing" && !this.screen) {
      this.paused = false;
      this.requestLock();
    }
    this.emit(true);
  }

  /* ------------------------------------------------------------- game loop */

  private tick = () => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;
    this.trackPerformance();

    if (this.phase === "title") {
      this.titleAngle += dt * 0.045;
      this.placeTitleCamera(this.titleAngle);
      this.exterior.dish.rotation.y = Math.sin(this.elapsed * 0.08) * 0.35;
      this.exterior.group.rotation.y = 0.3 + Math.sin(this.elapsed * 0.03) * 0.05;
      this.exterior.group.traverse((obj) => {
        if (obj.userData.beacon) {
          const m = obj as THREE.Mesh;
          (m.material as THREE.MeshBasicMaterial).color.setScalar(Math.sin(this.elapsed * 2.2) > 0.4 ? 1 : 0.12);
        }
      });
      this.space.update(dt, this.elapsed);
      this.grade.uniforms.uFade.value = 1;
      this.grade.uniforms.uTime.value = this.elapsed;
      this.grade.uniforms.uAlert.value = 0;
      this.composer.render();
      return;
    }

    const powered = Boolean(this.save.flags.power);
    this.station.update(dt, this.elapsed, { powered, ending: this.ending !== null });
    this.space.update(dt, this.elapsed);

    if (this.phase === "playing" && !this.paused && !this.screen && !this.panel) {
      this.updateGameplay(dt);
    }

    this.updateFlashlight();
    this.updateSubtitle();
    this.updateLogPlayback();
    this.updateAirlock(dt);

    this.transition = Math.max(0, this.transition - dt * 1.6);
    this.grade.uniforms.uFade.value = THREE.MathUtils.smoothstep(1 - this.transition, 0, 1);
    this.grade.uniforms.uTime.value = this.elapsed;
    this.grade.uniforms.uAlert.value = this.ending === "silence" ? 0.6 : 0;
    this.composer.render();

    this.emitTimer += dt;
    if (this.emitTimer > 0.12) {
      this.emitTimer = 0;
      this.emit(false);
    }
    this.saveTimer += dt;
    this.playAccum += dt;
    if (this.saveTimer > 10 && !this.panel && !this.screen) {
      this.saveTimer = 0;
      this.persist();
    }
  };

  private placeTitleCamera(angle: number) {
    const radius = 56;
    this.camera.position.set(Math.cos(angle) * radius, 12 + Math.sin(this.elapsed * 0.15) * 2.5, Math.sin(angle) * radius);
    this.camera.lookAt(-9, 2, 0);
    this.camera.fov = 55;
    this.camera.updateProjectionMatrix();
  }

  private updateGameplay(dt: number) {
    const sensitivity = this.settings.mouseSensitivity;
    this.player.addLook(this.mouseDX, this.mouseDY, sensitivity, this.settings.invertY);
    this.mouseDX = 0;
    this.mouseDY = 0;

    const forward = (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) - (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0);
    const strafe = (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    const sprint = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const room = roomAt(this.player.position.x, this.player.position.z, this.player.position.y);
    const floorY = room?.floor ?? this.player.position.y;
    const step = this.player.update(dt, { forward, strafe, sprint, mouseX: 0, mouseY: 0 }, this.station.colliders, floorY);
    if (step !== "none") this.audio.step(room?.kind === "tunnel" ? "grate" : "metal");

    this.updateCamera();
    this.updateInteraction();
    this.updateDoors();
    this.updateRoomTransitions();

    if (room) {
      this.save.player.x = this.player.position.x;
      this.save.player.y = this.player.position.y;
      this.save.player.z = this.player.position.z;
      this.save.player.yaw = this.player.yaw;
      this.save.player.pitch = this.player.pitch;
    }
  }

  private updateCamera() {
    const eye = this.player.eyePosition();
    this.camera.position.copy(eye);
    this.camera.rotation.set(this.player.pitch, this.player.yaw, 0, "YXZ");
    const targetFov = this.settings.fov + (this.player.speed > 4.6 ? 3 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * 0.08;
    this.camera.updateProjectionMatrix();
  }

  private updateFlashlight() {
    const eye = this.player.eyePosition();
    const dir = this.player.forward();
    this.flashlight.position.copy(eye).addScaledVector(dir, 0.2);
    this.flashlightTarget.position.copy(eye).addScaledVector(dir, 12);
    this.flashlight.intensity = this.player.flashOn && this.phase === "playing" ? 26 : 0;
  }

  private updateDoors() {
    const powered = Boolean(this.save.flags.power);
    for (const door of this.station.doors) {
      const unlocked = Boolean(this.save.flags[`unlock:${door.spec.id}`]);
      const dist = Math.hypot(door.spec.x - this.player.position.x, door.spec.z - this.player.position.z);
      if (door.spec.airlock) {
        if (this.save.flags["airlockOpen"] && unlocked) door.target = 1;
        continue;
      }
      if (door.auto || unlocked) {
        const shouldOpen = !powered ? true : dist < 4.2;
        if (shouldOpen && door.target !== 1) {
          door.target = 1;
          this.audio.door();
        } else if (!shouldOpen && door.target !== 0) {
          door.target = 0;
        }
      }
    }
  }

  private updateRoomTransitions() {
    const room = roomAt(this.player.position.x, this.player.position.z, this.player.position.y);
    if (!room) return;
    if (room.id === this.lastRoomId) return;
    this.lastRoomId = room.id;
    if (room.id === "reactor" && !this.save.flags["reactorSeen"]) {
      this.save.flags["reactorSeen"] = true;
      this.announce(ANNOUNCEMENTS.array, true);
      this.checkpoint("Array deck reached");
    }
    if (room.id === "signal" && !this.save.flags["signalSeen"]) {
      this.save.flags["signalSeen"] = true;
      this.announce("Welcome to the place where we listened. Do not touch the sphere. It is warmer than it looks.", true);
    }
    if (room.id === "observation" && !this.save.flags["obsSeen"]) {
      this.save.flags["obsSeen"] = true;
      this.announce("Thalassa, Echo Seven. The Sorrow Basin is on the night side. You cannot see the Choir from here. You can see where it lives.", true);
    }
  }

  /* --------------------------------------------------------- interactions */

  private updateInteraction() {
    const eye = this.player.eyePosition();
    const fwd = this.player.forward();
    let best: Interaction | null = null;
    let bestScore = -Infinity;

    for (const point of this.station.interactables) {
      if (Math.abs(point.floor - this.player.position.y) > 1.8) continue;
      const dx = point.x - eye.x;
      const dy = point.y - eye.y;
      const dz = point.z - eye.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > point.radius + 0.9) continue;
      const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / Math.max(0.001, dist);
      if (dot < 0.1 && dist > 1.5) continue;
      if (point.kind === "hatch" && dot < 0.62) continue;
      const interaction = this.interactionFor(point);
      if (!interaction) continue;
      const score = dot * 2 - dist * 0.35;
      if (score > bestScore) {
        bestScore = score;
        best = interaction;
      }
    }

    // Doors.
    for (const door of this.station.doors) {
      const floor = door.spec.id === "door-reactor" ? -6.2 : 0;
      if (Math.abs(floor - this.player.position.y) > 1.8) continue;
      const dx = door.spec.x - eye.x;
      const dy = floor + 1.3 - eye.y;
      const dz = door.spec.z - eye.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 3.1) continue;
      const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / Math.max(0.001, dist);
      if (dot < 0.25) continue;
      const unlocked = Boolean(this.save.flags[`unlock:${door.spec.id}`]);
      const label = door.spec.airlock
        ? this.save.flags["airlockOpen"]
          ? "Airlock open"
          : "Airlock control"
        : unlocked || door.spec.access === 0
          ? door.open > 0.5
            ? `${door.spec.name} · open`
            : `Open ${door.spec.name.toLowerCase()}`
          : `Level ${door.spec.access} access required`;
      const score = dot * 2 - dist * 0.35 + 0.4;
      if (score > bestScore) {
        bestScore = score;
        best = {
          label,
          locked: !unlocked && door.spec.access > 0,
          run: () => this.useDoor(door, unlocked),
        };
      }
    }

    this.prompt = best;
    if (best && this.interactQueued) {
      this.interactQueued = false;
      best.run();
    } else if (this.interactQueued) {
      this.interactQueued = false;
    }
  }

  private interactionFor(point: InteractPoint): Interaction | null {
    switch (point.kind) {
      case "terminal": {
        const def = TERMINALS[point.data ?? ""];
        if (!def) return null;
        return { label: `Use · ${def.title.toLowerCase()}`, locked: false, run: () => this.openTerminal(point.data!) };
      }
      case "log": {
        const def = LOGS.find((l) => l.id === point.data);
        if (!def) return null;
        const played = this.save.logs.includes(def.id);
        return { label: `${played ? "Replay" : "Play"} · ${def.title}`, locked: false, run: () => this.openLog(def.id) };
      }
      case "textlog": {
        const def = TEXT_DOCS[point.data ?? ""];
        if (!def) return null;
        return { label: `Read · ${def.title.toLowerCase()}`, locked: false, run: () => this.openDoc(def.id) };
      }
      case "scan": {
        const def = SCANS.find((s) => s.id === point.data);
        if (!def) return null;
        const known = this.save.scans.includes(def.id);
        return { label: `${known ? "Re-scan" : "Scan"} · ${def.name}`, locked: false, run: () => this.scan(def.id) };
      }
      case "pickup": {
        const id = point.data as ItemId;
        if (!id || this.save.items.includes(id)) return null;
        const info = ITEM_INFO[id];
        if (!info) return null;
        return { label: `Take · ${info.name.toLowerCase()}`, locked: false, run: () => this.pickup(id) };
      }
      case "breaker":
        return { label: "Use · breaker panel", locked: false, run: () => this.openBreakers() };
      case "keypad":
        return { label: "Use · locker keypad", locked: false, run: () => this.openKeypad() };
      case "crate": {
        const opened = Boolean(this.save.flags["crate14"]);
        return { label: opened ? "Crate 14-B · empty" : "Open · crate 14-B", locked: false, run: () => this.openCrate() };
      }
      case "safe": {
        const opened = this.save.items.includes("keycard3");
        return {
          label: opened ? "Safe · empty" : this.save.flags.tuned ? "Open · secured safe" : "Safe · sealed",
          locked: !this.save.flags.tuned,
          run: () => this.openSafe(),
        };
      }
      case "airlock":
        return { label: "Use · airlock control", locked: false, run: () => this.openAirlock() };
      case "hatch": {
        const [id, dir] = (point.data ?? "").split(":");
        const spec = HATCHES.find((h) => h.id === id);
        if (!spec) return null;
        return {
          label: dir === "down" ? "Descend · maintenance tunnel" : "Climb · back to deck one",
          locked: false,
          run: () => this.useHatch(spec.id, dir === "down"),
        };
      }
      case "valves":
        return { label: "Use · coolant console", locked: false, run: () => this.openValves() };
      case "tuner":
        return { label: "Use · signal tuner", locked: false, run: () => this.openTuner() };
      case "array-control":
        return { label: "Use · array alignment", locked: false, run: () => this.openArray() };
      case "array-final":
      case "ending":
        return {
          label: this.save.flags.aligned ? "Open · Orpheus uplink" : "Uplink · array not aligned",
          locked: !this.save.flags.aligned,
          run: () => this.openEndingConsole(),
        };
      default:
        return null;
    }
  }

  private useDoor(door: DoorRuntime, unlocked: boolean) {
    if (door.spec.airlock) {
      this.openAirlock();
      return;
    }
    if (door.spec.access > 0 && !unlocked) {
      const level = door.spec.access;
      const has = this.save.items.some((i) => KEYCARD_LEVEL[i] >= level);
      if (!has) {
        this.audio.error();
        this.toast("error", `Level ${level} access required`, "Find the matching keycard.");
        return;
      }
      this.save.flags[`unlock:${door.spec.id}`] = true;
      door.target = 1;
      this.audio.success();
      this.toast("system", "Access granted", `${door.spec.name} · Level ${level}`);
      this.checkpoint("Access granted");
      return;
    }
    this.audio.door();
    door.target = door.open > 0.5 ? 0 : 1;
  }

  /* ---------------------------------------------------------------- panels */

  private openTerminal(id: string) {
    const def = TERMINALS[id];
    if (!def) return;
    if (!this.save.terminals.includes(id)) this.save.terminals.push(id);
    this.audio.beep(640);
    this.panel = {
      kind: "terminal",
      id,
      title: def.title,
      subtitle: def.subtitle,
      entries: def.entries,
      active: 0,
    };
    this.paused = true;
    this.releaseLock();
    this.emit(true);
  }

  private openLog(id: string) {
    const def = LOGS.find((l) => l.id === id);
    if (!def) return;
    if (!this.save.logs.includes(id)) {
      this.save.logs.push(id);
      this.toast("log", "Audio log recovered", `${def.title} · ${def.author.split("·")[0].trim()}`);
    }
    const durations = def.lines.map((line) => Math.max(1.4, line.split(/\s+/).length / 2.6));
    const total = durations.reduce((a, b) => a + b, 0);
    this.logPlayback = { id, start: performance.now(), durations, total };
    this.panel = {
      kind: "log",
      id,
      title: def.title,
      author: def.author,
      date: def.date,
      lines: def.lines,
      playing: true,
      progress: 0,
    };
    this.paused = true;
    this.releaseLock();
    if (this.settings.voice) {
      this.audio.speak(def.lines.join(" "), {
        rate: def.id === "e6" ? 0.86 : 0.92,
        pitch: def.id === "e6" ? 1.02 : 0.95,
        onEnd: () => {
          if (this.panel?.kind === "log" && this.panel.id === id) {
            this.panel.playing = false;
            this.emit(true);
          }
        },
      });
    }
    this.checkpoint("Log recovered");
    this.emit(true);
  }

  private openDoc(id: string) {
    const def = TEXT_DOCS[id];
    if (!def) return;
    if (id === "protocol") this.save.flags.protocol = true;
    if (!this.save.docs.includes(id)) this.save.docs.push(id);
    this.audio.beep(520);
    this.panel = { kind: "textlog", id, title: def.title, subtitle: def.subtitle, lines: def.lines };
    this.paused = true;
    this.releaseLock();
    this.emit(true);
  }

  private scan(id: string) {
    const def = SCANS.find((s) => s.id === id);
    if (!def) return;
    const isNew = !this.save.scans.includes(id);
    if (isNew) {
      this.save.scans.push(id);
      this.toast("scan", "Scan archived", `${def.name} · ${def.category}`);
    }
    this.save.flags[`scan:${id}`] = true;
    this.audio.scan();
    this.panel = {
      kind: "textlog",
      id: `scan:${id}`,
      title: def.name.toUpperCase(),
      subtitle: `${def.category.toUpperCase()} · SCAN ARCHIVED`,
      lines: def.lines,
    };
    this.paused = true;
    this.releaseLock();
    this.emit(true);
  }

  private pickup(id: ItemId) {
    if (this.save.items.includes(id)) return;
    this.save.items.push(id);
    const info = ITEM_INFO[id];
    this.audio.success();
    this.toast("system", info.name, info.note);
    if (id === "keycard1") this.save.flags.keycard1 = true;
    this.checkpoint(`${info.name} acquired`);
    this.refreshScreens();
    this.emit(true);
  }

  private openCrate() {
    if (!this.save.flags["crate14"]) {
      this.save.flags["crate14"] = true;
      if (!this.save.items.includes("fuse")) this.save.items.push("fuse");
      this.audio.success();
      this.toast("system", "400 A bus fuse", "Still in its foam, like a small silver bone. For the lights, not the array.");
      if (!this.save.scans.includes("cargo14")) this.save.scans.push("cargo14");
      this.checkpoint("Fuse recovered");
      this.emit(true);
      return;
    }
    this.openCrateDoc();
  }

  private openCrateDoc() {
    const def = SCANS.find((s) => s.id === "cargo14");
    if (!def) return;
    this.panel = { kind: "textlog", id: "scan:cargo14", title: "CRATE 14-B", subtitle: "LOGISTICS · OPEN", lines: def.lines };
    this.paused = true;
    this.releaseLock();
    this.emit(true);
  }

  private openKeypad() {
    this.panel = {
      kind: "keypad",
      id: "sorel",
      title: "CMDR. SOREL · PERSONAL LOCKER",
      hint: "Four digits. She sealed the last of it at four seventeen.",
      value: "",
      error: null,
      solved: Boolean(this.save.flags.sorelLocker),
    };
    this.paused = true;
    this.releaseLock();
    this.emit(true);
  }

  private openSafe() {
    if (!this.save.flags.tuned) {
      this.audio.error();
      this.toast("error", "Safe sealed", "The lock is keyed to the listening array. Tune it first.");
      return;
    }
    if (this.save.items.includes("keycard3")) {
      this.openDoc("protocol");
      return;
    }
    this.save.items.push("keycard3");
    this.save.flags.keycard3 = true;
    this.audio.success();
    this.toast("system", "Level 3 keycard", "Restricted access · array deck.");
    this.announce(ANNOUNCEMENTS.protocol, true);
    this.openDoc("protocol");
    this.checkpoint("Level 3 access");
    this.refreshScreens();
  }

  private openAirlock() {
    const powered = Boolean(this.save.flags.power);
    const hasLevel = this.save.items.some((i) => KEYCARD_LEVEL[i] >= 2);
    const open = Boolean(this.save.flags["airlockOpen"]);
    if (open) {
      this.station.closeDoor("door-signal");
      this.save.flags["airlockOpen"] = false;
      this.audio.door();
      this.toast("system", "Airlock sealed", "Pressure vented.");
      this.emit(true);
      return;
    }
    this.panel = {
      kind: "airlock",
      state: this.airlockPressure >= 1 ? "equalized" : "closed",
      pressure: this.airlockPressure,
      powered,
      access: hasLevel,
    };
    this.paused = true;
    this.releaseLock();
    this.emit(true);
  }

  private openBreakers() {
    this.panel = {
      kind: "breakers",
      switches: [...this.save.breakers],
      required: [1, 1, 1, 0],
      installed: Boolean(this.save.flags.fuseInstalled),
      attempts: 0,
      message: null,
      solved: Boolean(this.save.flags.power),
    };
    this.paused = true;
    this.releaseLock();
    this.audio.click();
    this.emit(true);
  }

  private openValves() {
    this.panel = {
      kind: "valves",
      valves: [...this.save.valves],
      pressure: this.pressureFor(this.save.valves),
      solved: Boolean(this.save.flags.coolant),
      message: null,
    };
    this.paused = true;
    this.releaseLock();
    this.audio.click();
    this.emit(true);
  }

  private openTuner() {
    this.panel = {
      kind: "tuner",
      freq: this.save.tuner.f,
      phase: this.save.tuner.p,
      gain: this.save.tuner.g,
      solved: Boolean(this.save.flags.tuned),
      message: null,
    };
    this.paused = true;
    this.releaseLock();
    this.audio.click();
    this.emit(true);
  }

  private openArray() {
    this.panel = {
      kind: "array",
      rings: [...this.save.array],
      target: [135, 210, 255],
      solved: Boolean(this.save.flags.aligned),
      calibrating: false,
      message: this.save.flags.coolant ? null : "Coolant pressure low · array safeties engaged.",
    };
    this.paused = true;
    this.releaseLock();
    this.audio.click();
    this.emit(true);
  }

  private openEndingConsole() {
    if (!this.save.flags.aligned) {
      this.audio.error();
      this.toast("error", "Uplink offline", "The rings are not aligned to the Thalassa relay.");
      return;
    }
    this.panel = { kind: "ending", choice: null, step: 0 };
    this.paused = true;
    this.releaseLock();
    this.emit(true);
  }

  private pressureFor(valves: number[]) {
    const weighted = valves[0] * 0.4 + valves[1] * 0.3 + valves[2] * 0.3;
    return list_rpv(weighted);
  }

  /* ---------------------------------------------------------- panel actions */

  panelAction(action: string, value?: number | string) {
    const panel = this.panel;
    if (!panel) return;
    switch (panel.kind) {
      case "terminal": {
        if (action === "select" && typeof value === "number") {
          panel.active = Math.max(0, Math.min(panel.entries.length - 1, value));
          this.audio.click();
          this.emit(true);
        }
        break;
      }
      case "log": {
        if (action === "stop") {
          this.audio.stopSpeech();
          panel.playing = false;
          this.emit(true);
        }
        break;
      }
      case "keypad": {
        if (panel.solved) return;
        if (action === "digit" && typeof value === "string") {
          if (panel.value.length < 4) panel.value += value;
          panel.error = null;
          this.audio.beep(700);
        } else if (action === "clear") {
          panel.value = "";
          panel.error = null;
          this.audio.click();
        } else if (action === "submit") {
          if (panel.value === "0417") {
            panel.solved = true;
            this.save.flags.sorelLocker = true;
            if (!this.save.items.includes("keycard2")) this.save.items.push("keycard2");
            this.save.flags.keycard2 = true;
            this.audio.success();
            this.toast("system", "Locker open", "Level 2 keycard · Commander Sorel.");
            this.checkpoint("Level 2 access");
            this.refreshScreens();
          } else {
            panel.error = "CODE REJECTED";
            panel.value = "";
            this.audio.error();
          }
        }
        this.emit(true);
        break;
      }
      case "breakers": {
        if (action === "install") {
          if (this.save.items.includes("fuse")) {
            this.save.items = this.save.items.filter((i) => i !== "fuse");
            this.save.flags.fuseInstalled = true;
            panel.installed = true;
            this.audio.success();
            panel.message = "Bus fuse seated. Relays are yours.";
          } else {
            panel.message = "No fuse in inventory. Crate 14-B is in cargo.";
            this.audio.error();
          }
        } else if (action === "toggle" && typeof value === "number") {
          if (panel.solved) break;
          panel.switches[value] = panel.switches[value] ? 0 : 1;
          this.save.breakers = [...panel.switches];
          this.audio.click();
        } else if (action === "engage") {
          if (panel.solved) break;
          if (!panel.installed) {
            panel.message = "The bus holder is empty. Seat a 400 A fuse first.";
            this.audio.error();
          } else if (panel.switches.every((v, i) => v === panel.required[i])) {
            panel.solved = true;
            panel.message = "MAIN BUS ONLINE.";
            this.powerOn();
          } else {
            panel.attempts += 1;
            panel.message =
              panel.attempts >= 2
                ? "Relay chatter. Keep the array cold — A, B and C only."
                : "Relay chatter. The deck lights dip and recover.";
            this.audio.error();
          }
        }
        this.emit(true);
        break;
      }
      case "valves": {
        if (action === "set" && typeof value === "number") {
          if (panel.solved) break;
          const target = Math.round(value);
          panel.valves = panel.valves.map((v, i) => (i === target ? (v >= 100 ? 0 : v + 10) : v));
          this.save.valves = [...panel.valves];
          panel.pressure = this.pressureFor(panel.valves);
          this.audio.click();
        } else if (action === "setval" && typeof value === "string") {
          if (panel.solved) break;
          const [rawIndex, rawValue] = value.split(":").map(Number);
          panel.valves = panel.valves.map((v, i) => (i === rawIndex ? Math.max(0, Math.min(100, rawValue)) : v));
          this.save.valves = [...panel.valves];
          panel.pressure = this.pressureFor(panel.valves);
          this.audio.click();
        } else if (action === "engage") {
          if (panel.solved) break;
          panel.pressure = this.pressureFor(panel.valves);
          if (panel.pressure >= 4.6 && panel.pressure <= 5.4) {
            panel.solved = true;
            panel.message = "Coolant loop stable.";
            this.save.flags.coolant = true;
            this.audio.success();
            this.announce(ANNOUNCEMENTS.coolant, true);
            this.checkpoint("Coolant loop restored");
            this.refreshScreens();
          } else {
            panel.message =
              panel.pressure < 4.6 ? "Pressure low. The pumps are cavitating." : "Pressure high. A seal is screaming somewhere below.";
            this.audio.error();
          }
        }
        this.emit(true);
        break;
      }
      case "tuner": {
        if (action === "set" && (typeof value === "string" || typeof value === "number")) {
          if (panel.solved) break;
          const [part, raw] = String(value).split(":");
          const amount = Number(raw);
          if (part === "f") panel.freq = Math.max(1, Math.min(9, panel.freq + amount));
          if (part === "p") panel.phase = Math.max(0, Math.min(9, panel.phase + amount));
          if (part === "g") panel.gain = Math.max(1, Math.min(9, panel.gain + amount));
          this.save.tuner = { f: panel.freq, p: panel.phase, g: panel.gain };
          this.audio.beep(320 + panel.freq * 90);
        } else if (action === "lock") {
          if (panel.solved) break;
          if (panel.freq === 7 && panel.phase === 3 && panel.gain === 5) {
            panel.solved = true;
            panel.message = "CARRIER LOCKED · THE CHOIR IS LISTENING.";
            this.save.flags.tuned = true;
            this.audio.success();
            this.toast("objective", "Signal locked", "The Choir has been hearing you for four years. Now you can hear it.");
            this.announce(ANNOUNCEMENTS.lab, true);
            this.checkpoint("Signal locked");
            this.refreshScreens();
          } else {
            panel.message = "No lock. The choir slips out of phase.";
            this.audio.error();
          }
        }
        this.emit(true);
        break;
      }
      case "array": {
        if (action === "rotate" && (typeof value === "string" || typeof value === "number")) {
          if (panel.solved) break;
          const [index, delta] = String(value).split(":").map(Number);
          panel.rings = panel.rings.map((r, i) => (i === index ? (((r + delta) % 360) + 360) % 360 : r));
          this.save.array = [...panel.rings];
          this.audio.click();
        } else if (action === "confirm") {
          if (!this.save.flags.coolant) {
            panel.message = "Coolant pressure low · safeties engaged.";
            this.audio.error();
            break;
          }
          if (panel.rings.every((r, i) => r === panel.target[i])) {
            panel.solved = true;
            panel.message = "ALIGNMENT CONFIRMED · THE WINDOW IS OPEN.";
            this.save.flags.aligned = true;
            this.audio.powerUp();
            this.announce(ANNOUNCEMENTS.aligned, true);
            this.checkpoint("Array aligned");
            this.refreshScreens();
          } else {
            panel.message = "The rings hold, but the beacon is not in the window.";
            this.audio.error();
          }
        }
        this.emit(true);
        break;
      }
      case "airlock": {
        if (!panel.powered) {
          panel.pressure = 0;
          this.audio.error();
          this.emit(true);
          break;
        }
        if (!panel.access) {
          this.audio.error();
          this.emit(true);
          break;
        }
        if (action === "cycle" && panel.state === "closed") {
          panel.state = "cycling";
          this.airlockCycling = true;
          this.airlockPressure = 0;
          this.audio.powerUp();
        } else if (action === "open" && panel.state === "equalized") {
          this.save.flags["airlockOpen"] = true;
          this.save.flags["unlock:door-signal"] = true;
          this.station.openDoor("door-signal");
          this.audio.door();
          this.toast("system", "Airlock equalised", "Signal lab open.");
          this.checkpoint("Signal lab open");
          this.closePanel();
          return;
        }
        this.emit(true);
        break;
      }
      case "ending": {
        if (action === "choose" && value === "answer") {
          this.beginEnding("answer");
        } else if (action === "choose" && value === "silence") {
          this.beginEnding("silence");
        } else if (action === "next") {
          if (panel.step < 3) panel.step += 1;
          this.emit(true);
        }
        break;
      }
    }
  }

  /* --------------------------------------------------------------- puzzles */

  private powerOn() {
    this.save.flags.power = true;
    this.save.breakers = [1, 1, 1, 0];
    this.audio.powerUp();
    this.audio.setPowered(true);
    this.toast("objective", "MAIN POWER RESTORED", "The station is waking up. Bulkheads now operate normally.");
    this.announce(ANNOUNCEMENTS.power, true);
    this.refreshScreens();
    this.checkpoint("Main power restored");
    this.emit(true);
  }

  private useHatch(id: string, down: boolean) {
    const spec = HATCHES.find((h) => h.id === id);
    if (!spec) return;
    this.station.setHatchOpen(id, true);
    this.audio.hatch();
    this.transition = 1;
    if (this.transitionTimer) window.clearTimeout(this.transitionTimer);
    this.transitionTimer = window.setTimeout(() => {
      if (down) {
        this.player.setPosition(spec.x, spec.bottomY, spec.z);
        this.player.yaw = spec.yaw;
      } else {
        this.player.setPosition(spec.x, spec.topY, spec.z);
        this.player.yaw = spec.yaw;
      }
      this.player.pitch = 0;
      this.station.setHatchOpen(id, false);
      this.lastRoomId = "";
      this.emit(true);
    }, 320);
  }

  private updateAirlock(dt: number) {
    if (this.airlockCycling) {
      this.airlockPressure = Math.min(1, this.airlockPressure + dt * 0.45);
      if (this.panel?.kind === "airlock") {
        this.panel.pressure = this.airlockPressure;
        this.panel.state = this.airlockPressure >= 1 ? "equalized" : "cycling";
        this.emit(false);
      }
      if (this.airlockPressure >= 1) {
        this.airlockCycling = false;
        this.audio.chime();
      }
    }
  }

  private refreshScreens() {
    const p = this.save.flags.power;
    const accent = "#6cb6ff";
    this.station.setScreen("medsys", {
      title: "MEDSYS",
      subtitle: "BAY 08",
      accent: "#74e6d2",
      lines: ["CRYO ARRAY ..... 1 / 8", `SUBJECT ........ E-7`, "NEURAL MAP ..... COHERENT", p ? "MAIN BUS ....... ONLINE" : "MAIN BUS ....... 12%"],
    });
    this.station.setScreen("ops", {
      title: "STATION OPS",
      subtitle: "ORPHEUS",
      accent,
      lines: [
        p ? "MAIN BUS ....... 100%" : "MAIN BUS ....... 12%",
        "LIFE SUPPORT ... ONLINE",
        "CREW ........... 0",
        `LOGS ........... ${this.save.logs.length}`,
        p ? "> GOOD MORNING, ECHO SEVEN." : "> AUXILIARY POWER ONLY.",
      ],
    });
    this.station.setScreen("main", {
      title: "ECHO STATION",
      subtitle: "ORBITAL RESEARCH",
      accent,
      lines: [
        `MAIN BUS ....... ${p ? "100%" : "12%"}`,
        p ? "LIGHTS ......... RESTORED" : "LIGHTS ......... EMERGENCY",
        `SCANS .......... ${this.save.scans.length}`,
        `LOGS ........... ${this.save.logs.length}`,
        "",
        this.save.flags.aligned ? "> THE ARRAY IS OPEN." : "> AWAITING CREW INPUT",
      ],
    });
    this.station.setScreen("lab", {
      title: "XENOLOGY",
      subtitle: "SIGNAL",
      accent: "#5fe0b4",
      lines: [
        "SOURCE ......... SORROW BASIN",
        "DEPTH .......... 9,104 m",
        `CARRIER ........ ${this.save.flags.tuned ? "LOCKED" : "UNLOCKED"}`,
        this.save.flags.tuned ? "> THE CHOIR IS LISTENING." : "> TUNING REQUIRED.",
      ],
    });
    this.station.setScreen("engineering", {
      title: "POWER GRID",
      subtitle: "ENGINEERING",
      accent: "#ffb04a",
      lines: [
        `MAIN BUS ....... ${p ? "100%" : "12% (AUX)"}`,
        `FUSE ........... ${this.save.flags.fuseInstalled ? "SEATED" : "MISSING"}`,
        `COOLANT ........ ${this.save.flags.coolant ? "STABLE" : "STANDBY"}`,
        p ? "> GRID NOMINAL." : "> RELAYS IN LOCKOUT.",
      ],
    });
    this.station.setScreen("signal", {
      title: "SIGNAL LAB",
      subtitle: "RESTRICTED",
      accent: "#b48cff",
      lines: [
        `ARRAY .......... ${this.save.flags.tuned ? "LOCKED" : "IDLE"}`,
        "CHOIR .......... LISTENING",
        `SAFE ........... ${this.save.items.includes("keycard3") ? "OPEN" : this.save.flags.tuned ? "UNLOCKED" : "SEALED"}`,
        "ACCESS ......... L2",
      ],
    });
    this.station.setScreen("reactor", {
      title: "ORPHEUS ARRAY",
      subtitle: "RESTRICTED",
      accent: "#ffc46b",
      lines: [
        `COOLANT ........ ${this.save.flags.coolant ? "STABLE" : "OFFLINE"}`,
        `ALIGNMENT ...... ${this.save.flags.aligned ? "3 / 3" : "0 / 3"}`,
        "UPLINK ......... READY",
      ],
    });
    this.station.setScreen("coolant", {
      title: "COOLANT LOOP",
      subtitle: "PRESSURE",
      accent: "#ffb04a",
      lines: [
        `PRESSURE ....... ${this.pressureFor(this.save.valves).toFixed(1)} bar`,
        `TARGET ......... 4.6 - 5.4`,
        this.save.flags.coolant ? "> LOOP STABLE." : "> ADJUST VALVES.",
      ],
    });
    this.station.setScreen("array", {
      title: "ALIGNMENT",
      subtitle: "THALASSA RELAY",
      accent: "#ffc46b",
      lines: [
        `RING 1 ......... ${this.save.array[0]}°`,
        `RING 2 ......... ${this.save.array[1]}°`,
        `RING 3 ......... ${this.save.array[2]}°`,
        this.save.flags.aligned ? "> WINDOW OPEN." : "> ADJUST RINGS.",
      ],
    });
    this.station.setScreen("transmit", {
      title: "UPLINK",
      subtitle: "ORPHEUS",
      accent: "#ffc46b",
      lines: [
        `ALIGNMENT ...... ${this.save.flags.aligned ? "CONFIRMED" : "PENDING"}`,
        "PAYLOAD ........ 4.1 PB",
        "DESTINATION .... SORROW BASIN",
        this.save.flags.aligned ? "> READY TO SPEAK." : "> ARRAY NOT READY.",
      ],
    });
  }

  private beginEnding(choice: "answer" | "silence") {
    this.ending = choice;
    this.save.flags.ending = true;
    this.phase = "ending";
    this.panel = { kind: "ending", choice, step: 1 };
    this.screen = "ending";
    this.paused = true;
    this.audio.stopSpeech();
    this.audio.setEnding(true);
    this.space.setEnding(choice === "answer");
    if (choice === "answer") {
      this.audio.powerUp();
      this.announce(ANNOUNCEMENTS.endingAnswer, true);
      this.save.flags.answered = true;
    } else {
      this.audio.chime();
      this.announce(ANNOUNCEMENTS.endingSilence, true);
      this.save.flags.silenced = true;
    }
    try {
      const key = "echo.endings";
      const seen = JSON.parse(localStorage.getItem(key) ?? "[]") as string[];
      if (!seen.includes(choice)) seen.push(choice);
      localStorage.setItem(key, JSON.stringify(seen));
    } catch {
      /* ignore */
    }
    this.save.ending = choice;
    this.save.playtime += this.playAccum;
    this.playAccum = 0;
    writeSave(this.save);
    this.emit(true);
  }

  /* -------------------------------------------------------------- narration */

  private announce(text: string, voice: boolean) {
    this.subtitle = { speaker: "ORPHEUS", text };
    this.subtitleUntil = performance.now() + Math.max(5200, text.length * 62);
    if (voice && this.settings.voice) {
      this.audio.speak(text, { rate: 0.94, pitch: 0.62 });
    }
    this.emit(true);
  }

  private updateSubtitle() {
    if (this.subtitle && performance.now() > this.subtitleUntil) {
      this.subtitle = null;
      this.emit(true);
    }
  }

  private updateLogPlayback() {
    if (!this.logPlayback || this.panel?.kind !== "log") return;
    const def = LOGS.find((l) => l.id === this.logPlayback!.id);
    if (!def) return;
    const elapsed = (performance.now() - this.logPlayback.start) / 1000;
    const progress = Math.min(1, elapsed / this.logPlayback.total);
    let acc = 0;
    let index = 0;
    for (let i = 0; i < this.logPlayback.durations.length; i++) {
      acc += this.logPlayback.durations[i];
      if (elapsed <= acc) {
        index = i;
        break;
      }
      index = this.logPlayback.durations.length - 1;
    }
    this.panel.progress = progress;
    const line = def.lines[Math.min(index, def.lines.length - 1)];
    this.subtitle = { speaker: def.author.split("·")[0].trim().toUpperCase(), text: line };
    this.subtitleUntil = performance.now() + 4200;
    if (progress >= 1 && this.panel.playing) {
      this.panel.playing = false;
      this.logPlayback = null;
      this.emit(true);
    }
  }

  private toast(kind: Toast["kind"], title: string, message: string) {
    this.toastId += 1;
    this.hooks.onToast({ id: this.toastId, kind, title, message, at: Date.now() });
  }

  private checkpoint(message: string) {
    this.save.player.x = this.player.position.x;
    this.save.player.y = this.player.position.y;
    this.save.player.z = this.player.position.z;
    this.save.player.yaw = this.player.yaw;
    this.save.player.pitch = this.player.pitch;
    this.save.settings = { ...this.settings };
    writeSave(this.save);
    this.toast("system", "Checkpoint", message);
    this.emit(true);
  }

  private persist() {
    if (this.phase === "title") return;
    this.save.player.x = this.player.position.x;
    this.save.player.y = this.player.position.y;
    this.save.player.z = this.player.position.z;
    this.save.player.yaw = this.player.yaw;
    this.save.player.pitch = this.player.pitch;
    this.save.settings = { ...this.settings };
    this.save.playtime += this.playAccum;
    this.playAccum = 0;
    writeSave(this.save);
  }

  private restoreDoors() {
    for (const door of this.station.doors) {
      const unlocked = Boolean(this.save.flags[`unlock:${door.spec.id}`]);
      // Every bulkhead starts sealed; only explicit state opens it.
      door.open = 0;
      door.target = 0;
      door.collider.enabled = true;
      if (door.spec.airlock) {
        door.open = this.save.flags["airlockOpen"] ? 1 : 0;
        door.target = door.open;
        door.collider.enabled = door.open < 0.55;
      } else if (unlocked) {
        door.open = 1;
        door.target = 1;
        door.collider.enabled = false;
      }
    }
    // Reset leaves to match the restored open amount.
    for (const door of this.station.doors) {
      const horizontal = door.spec.axis === "z";
      const w = door.spec.width;
      door.leaves.forEach((leaf, i) => {
        const sign = i === 0 ? -1 : 1;
        if (horizontal) leaf.position.x = sign * (w / 4 + (door.open * w) / 2);
        else leaf.position.z = sign * (w / 4 + (door.open * w) / 2);
      });
    }
    if (!this.save.flags.power) {
      for (const door of this.station.doors) {
        if (door.spec.access === 0) {
          door.open = 1;
          door.target = 1;
          door.collider.enabled = false;
        }
      }
    }
    this.station.openDoor("door-med");
  }

  private restoreHatches() {
    for (const hatch of this.station.hatches) {
      hatch.open = 0;
      hatch.target = 0;
    }
  }

  /* ----------------------------------------------------------------- state */

  private emit(force: boolean) {
    if (this.phase === "title") {
      this.hooks.onState(this.stateObject());
      return;
    }
    if (!force) {
      // Still emit regularly; the UI is cheap.
    }
    this.hooks.onState(this.stateObject());
  }

  getState() {
    return this.stateObject();
  }

  private stateObject(): GameState {
    const room = roomAt(this.player.position.x, this.player.position.z, this.player.position.y);
    const objectives = objectiveState(this.save.flags, this.save.items);
    const power = Boolean(this.save.flags.power);
    return {
      phase: this.phase,
      room: room?.name ?? "ECHO STATION",
      roomSub: room?.subtitle ?? "deep orbit",
      deck: room?.deck ?? "Deck 1 · Habitation",
      prompt: this.prompt ? { key: "E", text: this.prompt.label, locked: this.prompt.locked } : null,
      objectives: objectives.list,
      objectiveTitle: objectives.title,
      inventory: this.save.items.map((id) => ({ id, ...ITEM_INFO[id] })),
      logs: LOGS.map((l) => ({ id: l.id, title: l.title, author: l.author, played: this.save.logs.includes(l.id) })),
      docs: this.save.docs.map((id) => ({ id, title: TEXT_DOCS[id]?.title ?? id })),
      scans: this.save.scans.map((id) => {
        const def = SCANS.find((s) => s.id === id);
        return { id, name: def?.name ?? id };
      }),
      powerOnline: power,
      power: power ? 100 : 12,
      panel: this.panel,
      screen: this.screen,
      settings: { ...this.settings },
      subtitle: this.subtitle,
      transition: this.transition,
      playtime: this.save.playtime + this.playAccum,
      ending: this.ending,
      locked: this.pointerLocked,
      hint: null,
      voiceSupported: this.audio.speechSupported,
      flags: { ...this.save.flags },
    };
  }

  getSettings() {
    return { ...this.settings };
  }

  getSave() {
    return this.save;
  }

  openScan(id: string) {
    this.scan(id);
  }

  openLogById(id: string) {
    this.openLog(id);
  }

  openDocById(id: string) {
    this.openDoc(id);
  }

  closePanelPublic() {
    this.closePanel();
  }

  goToTitle() {
    this.returnToTitle();
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.persist();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    document.removeEventListener("mousemove", this.onMouseMove);
    document.removeEventListener("pointerlockchange", this.onPointerLock);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.canvas.removeEventListener("click", this.onCanvasClick);
    if (this.wakeTimer) window.clearTimeout(this.wakeTimer);
    if (this.transitionTimer) window.clearTimeout(this.transitionTimer);
    this.audio.dispose();
    this.station.dispose();
    this.space.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    void DOORS;
    void ROOM_BY_ID;
  }
}

/** Maps the weighted coolant flow to a bar reading (60 -> 5.0 bar). */
function list_rpv(weighted: number) {
  return weighted / 12;
}
