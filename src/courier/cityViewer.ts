/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  NetPlayerState,
  NetVehicleState,
  PublicRoomSummary,
  VehicleKind,
} from '../shared/multiplayerTypes';
import { SoundEffects } from './audio';
import {
  BASANTPUR_CITY,
  BASANTPUR_STATIONS,
  resolveBasantpurZone,
  withBasantpurSignSanitizer,
} from './basantpur';
import {
  CourierEngine,
  RAIN_TINT,
  SKY_FRAG,
  SKY_VERT,
  TOD_PRESETS,
  WATER_FRAG,
  WATER_VERT,
  loadCityDescriptor,
  loadCourierEngine,
} from './engineBridge';
import {
  GuideRig,
  animateGuideRig,
  createGuideCharacter,
  createPlayerNameplate,
} from './guideCharacter';
import { MultiplayerClient } from './multiplayerClient';
import { CityPhysics } from './physics';
import {
  CityPbrTexturePack,
  createFallbackPbrTexturePack,
  loadCityPbrTexturePack,
} from './cityTextures';
import {
  OutdoorEnvMaps,
  bindCityPbrPack,
  createOutdoorEnvMaps,
  updateCityShadowLOD,
  upgradeCityMaterials,
} from './realisticMaterials';
import {
  CameraDistancePreset,
  CityStation,
  ConnectionStatus,
  GraphicsQuality,
  NearbyVehiclePrompt,
  ShoulderSide,
  TimeOfDayMode,
  ViewerSnapshot,
  ZoneInfo,
} from './types';
import { VEHICLE_SPECS, createInitialVehicleStates } from './vehicleSpecs';
import {
  VehicleRig,
  createVehicleRig,
  getVehicleSeatLocalOffset,
  updateVehicleRigAnimation,
} from './vehicles';

const BASE_FOV = 54;
const SPRINT_FOV = 60;
const DRIVE_FOV = 61;
const MIN_FOLLOW_DIST = 2.4;
const MAX_FOLLOW_DIST = 14.0;
const MIN_PITCH = -0.22;
const MAX_PITCH = 0.98;

interface RemotePlayerEntity {
  state: NetPlayerState;
  rig: GuideRig;
  nameplate: { sprite: any; dispose: () => void };
  rx: number;
  ry: number;
  rz: number;
  ryaw: number;
  walkBlend: number;
  stridePhase: number;
  idleTime: number;
}

interface VehicleEntity {
  state: NetVehicleState;
  rig: VehicleRig;
  rx: number;
  ry: number;
  rz: number;
  ryaw: number;
  speed: number;
  steer: number;
  braking: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function disposeObjectTree(obj: any): void {
  if (!obj) return;
  const seenGeo = new Set<any>();
  const seenMat = new Set<any>();
  obj.traverse?.((node: any) => {
    if (node.geometry && !seenGeo.has(node.geometry)) {
      seenGeo.add(node.geometry);
      node.geometry.dispose?.();
    }
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const m of mats) {
      if (m && !seenMat.has(m)) {
        seenMat.add(m);
        m.dispose?.();
      }
    }
  });
}

function todTargetValue(mode: TimeOfDayMode): number {
  if (mode === 'blue') return 0.5;
  if (mode === 'night') return 1;
  return 0;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function presetFromDist(dist: number): CameraDistancePreset {
  if (dist <= 3.7) return 'close';
  if (dist <= 6.4) return 'standard';
  return 'wide';
}

/**
 * Unified 3D BASANTPUR — INDIA Multiplayer Open-World City Viewer.
 * Features third-person over-the-shoulder perspective camera, real WebSocket multiplayer,
 * 10 drivable/rideable Indian vehicle classes, and adaptive desktop/mobile PBR rendering.
 */
export class BasantpurCityViewer {
  private container: HTMLElement;
  private onSnapshot: (snap: ViewerSnapshot) => void;
  private audio = new SoundEffects();
  private engine: CourierEngine | null = null;
  private renderer: any = null;
  private scene: any = null;
  private camera: any = null;
  private sun: any = null;
  private fillLight: any = null;
  private hemi: any = null;
  private skyMesh: any = null;
  private skyUniforms: any = null;
  private waterMesh: any = null;
  private waterUniforms: any = null;
  private pbrPack: CityPbrTexturePack | null = null;
  private envMaps: OutdoorEnvMaps | null = null;
  private activeEnvBucket: 'day' | 'dusk' | 'night' = 'day';
  private cityGroup: any = null;
  private cityChunks: any = null;
  private extraCityObjects: any[] = [];
  private rainGroup: any = null;
  private rainDrops: Array<{ x: number; y: number; z: number; s: number }> = [];
  private destRing: any = null;
  private destActive = false;
  private destX = 0;
  private destZ = 0;
  private destFade = 0;

  private rawCity: any = null;
  private physics: CityPhysics | null = null;
  private stations: CityStation[] = BASANTPUR_STATIONS;
  private activeStationId: string | null = BASANTPUR_STATIONS[2]?.id ?? null;
  private currentZone: ZoneInfo | null = null;

  private guide: GuideRig | null = null;
  private guideX = -102;
  private guideZ = BASANTPUR_CITY.defaultSpawnZ;
  private guideY = 0;
  private guideYaw = Math.PI * 0.5;
  private guideSpeed = 0;
  private isSprinting = false;
  private walkBlend = 0;
  private stridePhase = 0;
  private lastFootstepCycle = 0;
  private idleTime = 0;

  // Multiplayer & Vehicles
  private mp: MultiplayerClient | null = null;
  private connectionStatus: ConnectionStatus = 'connecting';
  private networkError: string | null = null;
  private selfId = '';
  private roomId = 'basantpur-central';
  private roomName = 'Rajpath Market · Public #1';
  private roomCapacity = 20;
  private playerCount = 1;
  private rooms: PublicRoomSummary[] = [];
  private roomPlayers: NetPlayerState[] = [];
  private remotePlayers = new Map<string, RemotePlayerEntity>();
  private vehicles = new Map<string, VehicleEntity>();
  private currentVehicleId: string | null = null;
  private currentSeatIndex = -1;
  private nearbyVehicle: NearbyVehiclePrompt | null = null;

  // Virtual touch controls (mobile landscape joystick & driving pedals)
  private virtualJoyX = 0;
  private virtualJoyY = 0;
  private virtualJoySprint = false;
  private virtualThrottle = 0;
  private virtualBrake = 0;

  // Third-Person Over-the-Shoulder Camera state
  private camAnchorX = -102;
  private camAnchorY = 1.46;
  private camAnchorZ = BASANTPUR_CITY.defaultSpawnZ;
  private camYaw = Math.PI * 1.5;
  private camYawGoal = Math.PI * 1.5;
  private camPitch = 0.22;
  private camPitchGoal = 0.22;
  private camDist = 4.8;
  private camDistGoal = 4.8;
  private camSprintBoost = 0;
  private camFov = BASE_FOV;
  private camArmFrac = 1.0;
  private shoulderSide: ShoulderSide = 'right';
  private shoulderOffset = 0.66;
  private lastManualCamTs = -10;

  private timeOfDay: TimeOfDayMode = 'golden';
  private todT = 0;
  private rain = false;
  private rainK = 0;
  private autoStroll = false;
  private titleOrbit = true;
  private graphicsQuality: GraphicsQuality = 'high';
  private loading = true;
  private loadLabel = 'Preparing Basantpur...';
  private loadProgress = 0;
  private error: string | null = null;

  private keys = new Set<string>();
  private pointers = new Map<number, { x: number; y: number; btn: number }>();
  private dragMoved = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPinchDist = 0;

  private isSoftwareGl = false;
  private isMobile = false;
  private currentPixelRatio = 1;
  private slowFrameAccum = 0;
  private slowFrameSamples = 0;
  private disposed = false;
  private loadToken = 0;
  private rafId = 0;
  private timerId = 0;
  private lastFrameTs = 0;
  private simTime = 0;
  private lastSnapTs = 0;

  // Reusable scratch math objects (zero GC inside animation loop)
  private tmpUp: any = null;
  private tmpEast: any = null;
  private tmpNorth: any = null;
  private tmpWorld: any = null;
  private tmpCamWorld: any = null;
  private tmpCamTarget: any = null;
  private tmpSunDir: any = null;
  private tmpPlanetCenterDir: any = null;
  private tmpColorA: any = null;
  private tmpColorB: any = null;
  private tmpColorC: any = null;
  private tmpMat4: any = null;

  constructor(container: HTMLElement, onSnapshot: (snap: ViewerSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobile = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    this.graphicsQuality = this.isSoftwareGl ? 'low' : this.isMobile ? 'medium' : 'high';
  }

  async init(): Promise<void> {
    try {
      this.initMultiplayerClient();
      this.emitSnapshot(true);
      const engine = await loadCourierEngine();
      if (this.disposed) return;
      this.engine = engine;

      this.tmpUp = new engine.Vector3(0, 1, 0);
      this.tmpEast = new engine.Vector3(1, 0, 0);
      this.tmpNorth = new engine.Vector3(0, 0, 1);
      this.tmpWorld = new engine.Vector3();
      this.tmpCamWorld = new engine.Vector3();
      this.tmpCamTarget = new engine.Vector3();
      this.tmpSunDir = new engine.Vector3();
      this.tmpPlanetCenterDir = new engine.Vector3(0, 1, 0);
      this.tmpColorA = new engine.Color();
      this.tmpColorB = new engine.Color();
      this.tmpColorC = new engine.Color();
      this.tmpMat4 = new engine.Matrix4();

      const canvas = document.createElement('canvas');
      canvas.tabIndex = 0;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      canvas.style.outline = 'none';
      canvas.style.touchAction = 'none';
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (!this.disposed) {
          this.error = 'Graphics context was lost. Click Retry to reload Basantpur.';
          this.loading = false;
          this.emitSnapshot(true);
        }
      });
      this.container.innerHTML = '';
      this.container.appendChild(canvas);

      const renderer = new engine.WebGLRenderer({
        canvas,
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = engine.SRGBColorSpace;
      renderer.toneMapping = engine.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.02;
      renderer.shadowMap.type = engine.PCFSoftShadowMap;
      renderer.setSize(
        this.container.clientWidth || window.innerWidth,
        this.container.clientHeight || window.innerHeight,
        false,
      );
      this.renderer = renderer;

      const scene = new engine.Scene();
      scene.fog = new engine.Fog(0xd8dfe6, 120, 760);
      this.scene = scene;

      const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 4;
      this.pbrPack = createFallbackPbrTexturePack(engine, maxAniso);
      this.envMaps = createOutdoorEnvMaps(engine, renderer);
      scene.environment = this.envMaps.day;
      scene.environmentIntensity = 0.72;
      this.activeEnvBucket = 'day';

      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const camera = new engine.PerspectiveCamera(BASE_FOV, w / Math.max(1, h), 0.25, 3400);
      this.camera = camera;

      const hemi = new engine.HemisphereLight(0x9ec0e6, 0x7e6b5a, 0.88);
      scene.add(hemi);
      this.hemi = hemi;

      const sun = new engine.DirectionalLight(0xfff1da, 2.85);
      const shadowSize = this.isMobile ? 1024 : 2048;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      const sd = this.isMobile ? 38 : 46;
      sun.shadow.camera.left = -sd;
      sun.shadow.camera.right = sd;
      sun.shadow.camera.top = sd;
      sun.shadow.camera.bottom = -sd;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 360;
      sun.shadow.bias = -0.00045;
      sun.shadow.normalBias = 0.025;
      sun.shadow.radius = 2.4;
      scene.add(sun);
      scene.add(sun.target);
      this.sun = sun;

      const fillLight = new engine.DirectionalLight(0xa4c6ee, 0.44);
      fillLight.castShadow = false;
      scene.add(fillLight);
      scene.add(fillLight.target);
      this.fillLight = fillLight;

      this.applyGraphicsQualitySettings();

      // Atmospheric sky dome
      this.skyUniforms = {
        uUp: { value: new engine.Vector3(0, 1, 0) },
        uSun: { value: new engine.Vector3(0, 0.4, 1).normalize() },
        uMoonDir: { value: new engine.Vector3(-0.3, 0.6, -0.5).normalize() },
        uZenith: { value: new engine.Color(0x5c86b6) },
        uHorizon: { value: new engine.Color(0xffcb94) },
        uGlow: { value: new engine.Color(0xffaa60) },
        uCloudLit: { value: new engine.Color(0xfff2dc) },
        uCloudMid: { value: new engine.Color(0xf0be98) },
        uCloudShade: { value: new engine.Color(0xa293a0) },
        uCloudCover: { value: 0.32 },
        uOrbit: { value: 0 },
        uCamDir: { value: new engine.Vector3(0, 0, -1) },
        uNight: engine.sharedUniforms.uNight,
        uTime: engine.sharedUniforms.uTime,
      };
      const skyMat = new engine.ShaderMaterial({
        uniforms: this.skyUniforms,
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: engine.BackSide,
        depthWrite: false,
        fog: false,
      });
      const skyGeo = new engine.SphereGeometry(1, 36, 18);
      this.skyMesh = new engine.Mesh(skyGeo, skyMat);
      this.skyMesh.scale.setScalar(2600);
      this.skyMesh.frustumCulled = false;
      this.skyMesh.renderOrder = -10;
      scene.add(this.skyMesh);

      this.cityGroup = new engine.Group();
      scene.add(this.cityGroup);

      const dGeo = new engine.CylinderGeometry(0.75, 0.75, 0.04, 24, 1, true);
      const dMat = new engine.MeshBasicMaterial({
        color: new engine.Color(0xffc857),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.destRing = new engine.Mesh(dGeo, dMat);
      this.destRing.matrixAutoUpdate = false;
      this.destRing.visible = false;
      this.destRing.renderOrder = 5;
      scene.add(this.destRing);

      // Local player's animated avatar
      const localAccent = this.mp?.getAccent() || BASANTPUR_CITY.accent;
      this.guide = createGuideCharacter(engine, { kurtaHex: localAccent });
      scene.add(this.guide.root);

      // Seed local vehicle visuals so Basantpur streets are populated immediately even before initial snapshot
      this.syncVehiclesFromServer(createInitialVehicleStates(Date.now()));

      this.initRainSystem(engine, scene);
      this.bindEvents();

      await this.loadBasantpur();
      if (this.disposed) return;

      // Connect multiplayer room right after city physics & vehicles are ready
      this.mp?.connect(this.roomId);

      this.applyTimeOfDay(0);
      this.lastFrameTs = performance.now();
      this.scheduleNextFrame();
    } catch (err) {
      if (this.disposed) return;
      this.error = err instanceof Error ? err.message : 'Failed to initialize Basantpur 3D city.';
      this.loading = false;
      this.emitSnapshot(true);
    }
  }

  private initMultiplayerClient(): void {
    this.mp = new MultiplayerClient({
      onStatus: (status, errMsg) => {
        this.connectionStatus = status;
        if (errMsg) this.networkError = errMsg;
        else if (status === 'connected') this.networkError = null;
        this.emitSnapshot(true);
      },
      onInit: (msg) => {
        this.selfId = msg.selfId;
        this.roomId = msg.roomId;
        this.roomName = msg.roomName;
        this.roomCapacity = msg.capacity;
        this.rooms = msg.rooms;
        this.playerCount = msg.players.length;
        this.roomPlayers = msg.players;
        this.networkError = null;

        // Reconcile local player state with server record
        const me = msg.players.find((p) => p.id === msg.selfId);
        if (me) {
          this.currentVehicleId = me.vehicleId;
          this.currentSeatIndex = me.seatIndex;
        }
        this.syncVehiclesFromServer(msg.vehicles);
        this.syncRemotePlayersFromServer(msg.players);

        // Push current valid surface position to room immediately
        if (!this.loading && !this.currentVehicleId) {
          this.mp?.sendPlayerMove(
            this.guideX,
            this.guideY,
            this.guideZ,
            this.guideYaw,
            this.guideSpeed,
            this.isSprinting,
            true,
          );
        }
        this.emitSnapshot(true);
      },
      onRoomsList: (rooms) => {
        this.rooms = rooms;
        this.emitSnapshot(false);
      },
      onPlayerJoined: (player, playerCount) => {
        this.playerCount = playerCount;
        const idx = this.roomPlayers.findIndex((p) => p.id === player.id);
        if (idx >= 0) this.roomPlayers[idx] = player;
        else this.roomPlayers = [...this.roomPlayers, player];
        this.syncRemotePlayersFromServer(this.roomPlayers);
        this.emitSnapshot(true);
      },
      onPlayerLeft: (playerId, playerCount) => {
        this.playerCount = playerCount;
        this.roomPlayers = this.roomPlayers.filter((p) => p.id !== playerId);
        this.removeRemotePlayer(playerId);
        this.emitSnapshot(true);
      },
      onWorldSnapshot: (players, vehicles) => {
        this.playerCount = players.length;
        this.roomPlayers = players;
        this.syncVehiclesFromServer(vehicles);
        this.syncRemotePlayersFromServer(players);
      },
      onVehicleState: (vehicle) => {
        this.upsertVehicleState(vehicle);
        // Reconcile our own seat assignment authoritatively
        if (vehicle.driverId === this.selfId) {
          this.currentVehicleId = vehicle.id;
          this.currentSeatIndex = 0;
          this.camDistGoal = VEHICLE_SPECS[vehicle.kind].camDist;
        } else {
          const paxIdx = vehicle.passengerIds.indexOf(this.selfId);
          if (paxIdx !== -1) {
            this.currentVehicleId = vehicle.id;
            this.currentSeatIndex = paxIdx + 1;
            this.camDistGoal = VEHICLE_SPECS[vehicle.kind].camDist;
          } else if (this.currentVehicleId === vehicle.id) {
            this.currentVehicleId = null;
            this.currentSeatIndex = -1;
            this.camDistGoal = BASANTPUR_CITY.defaultFollowDist;
          }
        }
        this.emitSnapshot(true);
      },
      onVehicleHorn: (vehicleId, kind) => {
        const veh = this.vehicles.get(vehicleId);
        if (veh && this.engine) {
          const dist = Math.hypot(this.engine.wrapX(veh.rx - this.guideX), veh.rz - this.guideZ);
          if (dist < 110) {
            this.audio.playHorn(kind);
          }
        }
      },
      onError: (_code, message) => {
        this.networkError = message;
        this.emitSnapshot(true);
      },
    });
  }

  private initRainSystem(engine: CourierEngine, scene: any): void {
    const count = this.isMobile ? 160 : 280;
    const geo = new engine.BoxGeometry(0.035, 1.5, 0.035);
    const mat = new engine.MeshBasicMaterial({
      color: new engine.Color(0xd2e2f2),
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const inst = new engine.InstancedMesh(geo, mat, count);
    inst.frustumCulled = false;
    inst.visible = false;
    inst.renderOrder = 6;
    this.rainGroup = inst;
    this.rainDrops = [];
    for (let i = 0; i < count; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 68,
        y: Math.random() * 28,
        z: (Math.random() - 0.5) * 68,
        s: 20 + Math.random() * 14,
      });
    }
    scene.add(inst);
  }

  async loadBasantpur(): Promise<void> {
    if (!this.engine || this.disposed) return;
    const token = ++this.loadToken;
    const meta = BASANTPUR_CITY;
    this.loading = true;
    this.error = null;
    this.loadLabel = 'Loading Basantpur...';
    this.loadProgress = 0.04;
    this.destActive = false;
    this.emitSnapshot(true);

    try {
      const engine = this.engine;
      const descriptor = await loadCityDescriptor(meta);
      if (this.disposed || token !== this.loadToken) return;

      if (this.cityChunks) this.cityChunks = null;
      if (this.cityGroup) {
        while (this.cityGroup.children.length > 0) {
          const ch = this.cityGroup.children[0];
          this.cityGroup.remove(ch);
          disposeObjectTree(ch);
        }
      }
      if (this.waterMesh) {
        this.scene.remove(this.waterMesh);
        this.waterMesh.geometry?.dispose?.();
        this.waterMesh.material?.dispose?.();
        this.waterMesh = null;
        this.waterUniforms = null;
      }
      if (this.extraCityObjects.length > 0) {
        for (const obj of this.extraCityObjects) {
          this.scene.remove(obj);
          disposeObjectTree(obj);
        }
        this.extraCityObjects = [];
      }

      const preChildren = new Set<any>(this.scene.children);

      engine.registerCity(descriptor);
      this.rawCity = engine.activeCity;

      this.loadLabel = 'Painting Basantpur signboards...';
      this.loadProgress = 0.08;
      this.emitSnapshot(true);
      await withBasantpurSignSanitizer(() => engine.initCitySigns(this.rawCity.id));
      if (this.disposed || token !== this.loadToken) return;

      const builder = new engine.CityBuilder();
      const buildCtx = {
        scene: this.scene,
        B: builder,
        city: this.rawCity,
        npcSpots: [] as any[],
        interactables: [] as any[],
        time: engine.sharedUniforms.uTime,
        audio: { play: () => {}, playOne: () => {} },
        sound: { play: () => {}, start: () => {} },
        toast: () => {},
        say: () => {},
        talk: () => {},
        set: () => {},
      };
      this.rawCity.onBuilder?.(builder);

      this.buildWaterMesh(engine, this.rawCity);

      const districts: Array<[string, string, () => Promise<any>]> = Array.isArray(this.rawCity.districts)
        ? this.rawCity.districts
        : [];
      for (let i = 0; i < districts.length; i++) {
        if (this.disposed || token !== this.loadToken) return;
        const [dId, _dLabel, dLoader] = districts[i];
        const stationLabel = BASANTPUR_STATIONS[i]?.label || 'Basantpur District';
        this.loadLabel = `Building ${stationLabel}...`;
        this.loadProgress = 0.1 + 0.78 * (i / Math.max(1, districts.length));
        this.emitSnapshot(true);
        await new Promise<void>((r) => setTimeout(r, 0));
        if (this.disposed || token !== this.loadToken) return;

        try {
          const mod = await dLoader();
          if (mod && typeof mod.build === 'function') {
            await withBasantpurSignSanitizer(() => mod.build(builder, buildCtx));
          }
        } catch (districtErr) {
          console.warn(`[Basantpur] District "${dId}" warning:`, districtErr);
        }
        builder.flush();
      }

      for (const ch of this.scene.children) {
        if (!preChildren.has(ch) && ch !== this.waterMesh) {
          this.extraCityObjects.push(ch);
        }
      }

      if (this.disposed || token !== this.loadToken) return;
      this.loadLabel = 'Finalizing Basantpur open world...';
      this.loadProgress = 0.92;
      this.emitSnapshot(true);
      await new Promise<void>((r) => setTimeout(r, 0));

      engine.finalizeCity();
      this.cityChunks = builder.finalize(this.cityGroup);

      if (this.pbrPack) {
        upgradeCityMaterials(
          engine,
          this.cityChunks,
          this.cityGroup,
          this.extraCityObjects,
          this.pbrPack,
          this.isMobile,
        );
        bindCityPbrPack(this.cityChunks, this.cityGroup, this.pbrPack);
      }

      const waterLevel = typeof this.rawCity.water?.level === 'number' ? this.rawCity.water.level : null;
      this.physics = new CityPhysics(
        this.rawCity.terrainH || (() => 0),
        builder.solids || [],
        builder.floors || [],
        engine.CIRCUMFERENCE,
        engine.wrapX,
        waterLevel,
      );

      this.stations = BASANTPUR_STATIONS;

      const startX = typeof this.rawCity.start?.x === 'number' ? this.rawCity.start.x : -102;
      const startZ = typeof this.rawCity.start?.z === 'number' ? this.rawCity.start.z : meta.defaultSpawnZ;
      const safe = this.physics.findSafeSpawn(startX, startZ);
      this.guideX = safe.x;
      this.guideZ = safe.z;
      this.guideY = safe.y;
      this.guideYaw = typeof this.rawCity.start?.yaw === 'number' ? this.rawCity.start.yaw : Math.PI * 0.5;
      this.guideSpeed = 0;
      this.isSprinting = false;
      this.walkBlend = 0;

      // Ground all parked vehicles accurately onto road surface
      for (const veh of this.vehicles.values()) {
        const gY = this.physics.groundAt(veh.state.x, veh.state.z, 12, 1.0);
        veh.state.y = gY;
        veh.ry = gY;
        this.engine.buildSurfaceMatrix(veh.rx, veh.ry, veh.rz, veh.ryaw, veh.rig.root.matrix);
        veh.rig.root.matrixWorldNeedsUpdate = true;
      }

      // Position third-person over-the-shoulder camera behind player
      this.camAnchorX = this.guideX;
      this.camAnchorZ = this.guideZ;
      this.camAnchorY = this.guideY + 1.46;
      const behindYaw = this.guideYaw + Math.PI;
      this.camYaw = this.camYawGoal = this.titleOrbit ? behindYaw + 0.55 : behindYaw;
      this.camPitch = this.camPitchGoal = this.titleOrbit ? 0.16 : meta.defaultPitch;
      this.camDist = this.camDistGoal = this.titleOrbit ? 6.4 : meta.defaultFollowDist;
      this.camArmFrac = 1.0;
      this.shoulderOffset = (this.shoulderSide === 'right' ? 1 : -1) * 0.66;
      this.activeStationId = this.stations[2]?.id ?? this.stations[0]?.id ?? null;

      this.updateZone();
      this.updateGuideTransform();
      this.updateCamera(1);

      if (!this.isSoftwareGl && this.renderer?.compile) {
        this.loadLabel = 'Warming Basantpur shaders...';
        this.loadProgress = 0.96;
        this.emitSnapshot(true);
        await new Promise<void>((r) => setTimeout(r, 0));
        if (this.disposed || token !== this.loadToken) return;
        this.renderer.compile(this.scene, this.camera);
      }

      this.loading = false;
      this.loadProgress = 1;
      this.loadLabel = '';
      this.emitSnapshot(true);

      // Stream & pack high-res PBR texture arrays asynchronously so the player can enter immediately
      if (!this.pbrPack?.isRealTextures) {
        void this.upgradeRealPbrTexturesInBackground(token);
      }
    } catch (err) {
      if (this.disposed || token !== this.loadToken) return;
      this.error = err instanceof Error ? err.message : 'Failed to load Basantpur.';
      this.loading = false;
      this.emitSnapshot(true);
    }
  }

  private async upgradeRealPbrTexturesInBackground(token: number): Promise<void> {
    if (!this.engine || !this.renderer || this.disposed || token !== this.loadToken) return;
    try {
      const realPack = await loadCityPbrTexturePack(this.engine, this.renderer, {
        quality: this.graphicsQuality,
        isMobile: this.isMobile,
        isSoftwareGl: this.isSoftwareGl,
        shouldAbort: () => this.disposed || token !== this.loadToken,
      });
      if (this.disposed || token !== this.loadToken) {
        realPack.dispose();
        return;
      }
      this.pbrPack?.dispose();
      this.pbrPack = realPack;
      bindCityPbrPack(this.cityChunks, this.cityGroup, realPack);
    } catch (err) {
      console.warn('[Basantpur] Background PBR texture streaming warning:', err);
    }
  }

  private buildWaterMesh(engine: CourierEngine, city: any): void {
    const wSpec = city.water;
    if (!wSpec || typeof wSpec.level !== 'number') return;

    const terrainH = city.terrainH || (() => 0);
    const level = wSpec.level;
    const wallGLSL = wSpec.wallGLSL || '-1e5';

    const preset = TOD_PRESETS[0];
    this.waterUniforms = {
      uTime: engine.sharedUniforms.uTime,
      uNight: engine.sharedUniforms.uNight,
      uRain: engine.sharedUniforms.uRain,
      uSun: { value: new engine.Vector3(0, 0.3, 1).normalize() },
      uShallow: { value: new engine.Color(preset.shallow) },
      uMid: { value: new engine.Color(preset.mid) },
      uDeep: { value: new engine.Color(preset.deep) },
      uFoam: { value: new engine.Color(0xf4f4ec) },
      uGlint: { value: new engine.Color(0xffe8b0) },
      uLampGlow: { value: new engine.Color(0xffb450) },
      uSkyReflect: { value: new engine.Color(preset.horizon) },
      uCenter: { value: new engine.Vector3(0, -engine.PLANET_RADIUS, 0) },
      uCamPos: { value: new engine.Vector3() },
      ...engine.UniformsLib.fog,
    };

    const step = 3;
    const halfC = engine.CIRCUMFERENCE / 2;
    const cols = Math.round(engine.CIRCUMFERENCE / step);
    const maxZ = Math.floor((engine.PLANET_RADIUS * Math.PI * 0.45) / step) * step;
    const rows = Math.round((2 * maxZ) / step);

    const pos: number[] = [];
    const dep: number[] = [];
    const flat: number[] = [];
    let prevRow: Float32Array | null = null;

    for (let r = 0; r <= rows; r++) {
      const z = -maxZ + r * step;
      const curRow = new Float32Array(cols + 1);
      for (let c = 0; c <= cols; c++) {
        curRow[c] = level - terrainH(-halfC + c * step, z);
      }
      if (prevRow) {
        for (let c = 0; c < cols; c++) {
          const d00 = prevRow[c];
          const d10 = prevRow[c + 1];
          const d01 = curRow[c];
          const d11 = curRow[c + 1];
          if (Math.max(d00, d10, d01, d11) < -0.6) continue;
          const x0 = -halfC + c * step;
          const z0 = z - step;
          const x1 = x0 + step;
          const z1 = z;
          const verts: Array<[number, number, number]> = [
            [x0, z0, d00],
            [x0, z1, d01],
            [x1, z0, d10],
            [x1, z0, d10],
            [x0, z1, d01],
            [x1, z1, d11],
          ];
          for (const [vx, vz, vd] of verts) {
            pos.push(vx, level, vz);
            dep.push(vd);
            flat.push(vx, vz);
          }
        }
      }
      prevRow = curRow;
    }

    if (!pos.length) return;
    const geo = new engine.BufferGeometry();
    geo.setAttribute('position', new engine.Float32BufferAttribute(pos, 3));
    geo.setAttribute('depth', new engine.Float32BufferAttribute(dep, 1));
    geo.setAttribute('flat2', new engine.Float32BufferAttribute(flat, 2));
    const curved = engine.subdivideGeo(geo, 8);
    geo.dispose();

    const mat = new engine.ShaderMaterial({
      uniforms: this.waterUniforms,
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG.replaceAll('WALLZ', wallGLSL),
      fog: true,
    });
    const mesh = new engine.Mesh(curved, mat);
    mesh.renderOrder = -1;
    this.scene.add(mesh);
    this.waterMesh = mesh;
  }

  // --- Multiplayer Sync Helpers ---

  private syncRemotePlayersFromServer(players: NetPlayerState[]): void {
    if (!this.engine || !this.scene) return;
    const activeIds = new Set<string>();

    for (const p of players) {
      if (p.id === this.selfId) continue;
      activeIds.add(p.id);
      let ent = this.remotePlayers.get(p.id);
      if (!ent) {
        const rig = createGuideCharacter(this.engine, { kurtaHex: p.accent });
        const nameplate = createPlayerNameplate(this.engine, p.name);
        rig.root.add(nameplate.sprite);
        this.scene.add(rig.root);
        ent = {
          state: { ...p },
          rig,
          nameplate,
          rx: p.x,
          ry: p.y,
          rz: p.z,
          ryaw: p.yaw,
          walkBlend: 0,
          stridePhase: 0,
          idleTime: Math.random() * 5,
        };
        this.remotePlayers.set(p.id, ent);
      } else {
        if (ent.state.name !== p.name) {
          ent.rig.root.remove(ent.nameplate.sprite);
          ent.nameplate.dispose();
          ent.nameplate = createPlayerNameplate(this.engine, p.name);
          ent.rig.root.add(ent.nameplate.sprite);
        }
        ent.state = { ...p };
      }
    }

    for (const id of Array.from(this.remotePlayers.keys())) {
      if (!activeIds.has(id)) {
        this.removeRemotePlayer(id);
      }
    }
  }

  private removeRemotePlayer(playerId: string): void {
    const ent = this.remotePlayers.get(playerId);
    if (!ent) return;
    this.scene?.remove(ent.rig.root);
    ent.nameplate.dispose();
    ent.rig.dispose();
    this.remotePlayers.delete(playerId);
  }

  private syncVehiclesFromServer(list: NetVehicleState[]): void {
    if (!this.engine || !this.scene) return;
    const activeIds = new Set<string>();
    for (const v of list) {
      activeIds.add(v.id);
      this.upsertVehicleState(v);
    }
    for (const id of Array.from(this.vehicles.keys())) {
      if (!activeIds.has(id)) {
        const old = this.vehicles.get(id);
        if (old) {
          this.scene.remove(old.rig.root);
          old.rig.dispose();
        }
        this.vehicles.delete(id);
      }
    }
  }

  private upsertVehicleState(v: NetVehicleState): void {
    if (!this.engine || !this.scene) return;
    let ent = this.vehicles.get(v.id);
    if (!ent) {
      const rig = createVehicleRig(this.engine, v.kind, v.colorIndex);
      const groundY = this.physics ? this.physics.groundAt(v.x, v.z, 12, 1.0) : v.y;
      this.scene.add(rig.root);
      ent = {
        state: { ...v, y: groundY },
        rig,
        rx: v.x,
        ry: groundY,
        rz: v.z,
        ryaw: v.yaw,
        speed: v.speed,
        steer: v.steer,
        braking: v.braking,
      };
      this.vehicles.set(v.id, ent);
      this.engine.buildSurfaceMatrix(ent.rx, ent.ry, ent.rz, ent.ryaw, ent.rig.root.matrix);
      ent.rig.root.matrixWorldNeedsUpdate = true;
    } else {
      const prevDriver = ent.state.driverId;
      ent.state = { ...v };
      // If we are NOT driving this vehicle, keep server target state cleanly
      if (v.driverId === this.selfId && prevDriver === this.selfId) {
        // Keep smooth local simulated coordinates when driving
        ent.state.x = ent.rx;
        ent.state.y = ent.ry;
        ent.state.z = ent.rz;
        ent.state.yaw = ent.ryaw;
        ent.state.speed = ent.speed;
        ent.state.steer = ent.steer;
        ent.state.braking = ent.braking;
      }
    }
  }

  // --- Public Controls ---

  startExploring(): void {
    this.audio.unlock();
    this.audio.playChime();
    this.titleOrbit = false;
    this.camYawGoal = this.guideYaw + Math.PI;
    this.camPitchGoal = BASANTPUR_CITY.defaultPitch;
    this.camDistGoal = this.currentVehicleId
      ? VEHICLE_SPECS[this.vehicles.get(this.currentVehicleId)?.state.kind || 'auto_rickshaw'].camDist
      : BASANTPUR_CITY.defaultFollowDist;
    this.lastManualCamTs = this.simTime;
    this.renderer?.domElement?.focus?.({ preventScroll: true });
    this.emitSnapshot(true);
  }

  reloadCity(): void {
    this.audio.unlock();
    this.loadBasantpur();
  }

  switchRoom(roomId: string): void {
    this.audio.unlock();
    this.audio.playChime();
    if (!roomId || roomId === this.roomId) return;
    this.currentVehicleId = null;
    this.currentSeatIndex = -1;
    this.roomPlayers = [];
    for (const pid of Array.from(this.remotePlayers.keys())) {
      this.removeRemotePlayer(pid);
    }
    this.mp?.switchRoom(roomId);
    this.emitSnapshot(true);
  }

  setPlayerName(name: string): void {
    this.mp?.setPlayerName(name);
    this.emitSnapshot(true);
  }

  reconnectMultiplayer(): void {
    this.mp?.connect(this.roomId);
  }

  setGraphicsQuality(q: GraphicsQuality): void {
    if (this.graphicsQuality === q) return;
    this.graphicsQuality = q;
    this.applyGraphicsQualitySettings();
    this.emitSnapshot(true);
  }

  private applyGraphicsQualitySettings(): void {
    if (!this.renderer || !this.sun || !this.scene) return;
    const dpr = window.devicePixelRatio || 1;
    if (this.graphicsQuality === 'low') {
      this.currentPixelRatio = 1.0;
      this.renderer.shadowMap.enabled = false;
      this.sun.castShadow = false;
      this.scene.environmentIntensity = 0.45;
    } else if (this.graphicsQuality === 'medium') {
      this.currentPixelRatio = this.isSoftwareGl ? 1.0 : Math.min(dpr, 1.35);
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.sun.castShadow = !this.isSoftwareGl;
      this.scene.environmentIntensity = 0.62;
    } else {
      this.currentPixelRatio = this.isSoftwareGl ? 1.0 : Math.min(dpr, this.isMobile ? 1.55 : 2.0);
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.sun.castShadow = !this.isSoftwareGl;
      this.scene.environmentIntensity = 0.72;
    }
    this.renderer.setPixelRatio(this.currentPixelRatio);
  }

  setVirtualJoystick(x: number, y: number, sprint: boolean): void {
    this.virtualJoyX = Math.max(-1, Math.min(1, x));
    this.virtualJoyY = Math.max(-1, Math.min(1, y));
    this.virtualJoySprint = sprint;
    if (Math.hypot(x, y) > 0.08) {
      this.autoStroll = false;
      this.destActive = false;
    }
  }

  setDrivingPedals(throttle: number, brake: number): void {
    this.virtualThrottle = Math.max(0, Math.min(1, throttle));
    this.virtualBrake = Math.max(0, Math.min(1, brake));
  }

  enterOrExitNearestVehicle(): void {
    this.audio.unlock();
    if (this.currentVehicleId) {
      const veh = this.vehicles.get(this.currentVehicleId);
      this.mp?.sendVehicleExit();
      this.audio.playDoorLatch();
      if (veh && this.engine && this.physics) {
        const cos = Math.cos(veh.ryaw);
        const sin = Math.sin(veh.ryaw);
        const exitX = this.engine.wrapX(veh.rx + cos * 1.45);
        const exitZ = Math.max(-135, Math.min(135, veh.rz - sin * 1.45));
        const safe = this.physics.findSafeSpawn(exitX, exitZ, veh.ry + 1.0);
        this.guideX = safe.x;
        this.guideZ = safe.z;
        this.guideY = safe.y;
        veh.speed = 0;
        veh.steer = 0;
        veh.braking = false;
        if (veh.state.driverId === this.selfId) veh.state.driverId = null;
        veh.state.passengerIds = veh.state.passengerIds.filter((id) => id !== this.selfId);
      }
      this.currentVehicleId = null;
      this.currentSeatIndex = -1;
      this.camDistGoal = BASANTPUR_CITY.defaultFollowDist;
      this.emitSnapshot(true);
      return;
    }

    const near = this.findNearestVehicle();
    if (!near || near.isFull) return;
    this.audio.playDoorLatch();
    this.destActive = false;
    this.autoStroll = false;
    this.mp?.sendVehicleEnter(near.state.id);

    // Responsive optimistic entry; server vehicle:state reconciles if two players race
    this.currentVehicleId = near.state.id;
    if (!near.state.driverId) {
      near.state.driverId = this.selfId || 'local';
      this.currentSeatIndex = 0;
    } else {
      this.currentSeatIndex = near.state.passengerIds.length + 1;
    }
    this.camDistGoal = VEHICLE_SPECS[near.state.kind].camDist;
    this.emitSnapshot(true);
  }

  honkVehicle(): void {
    this.audio.unlock();
    if (!this.currentVehicleId) return;
    const veh = this.vehicles.get(this.currentVehicleId);
    if (!veh) return;
    this.audio.playHorn(veh.state.kind);
    this.mp?.sendVehicleHorn(veh.state.id);
  }

  jumpToStation(stationId: string): void {
    if (!this.physics || !this.engine) return;
    const st = this.stations.find((s) => s.id === stationId);
    if (!st) return;
    this.audio.unlock();
    this.audio.playChime();
    if (this.currentVehicleId) {
      this.enterOrExitNearestVehicle();
    }
    const safe = this.physics.findSafeSpawn(st.x, st.z ?? BASANTPUR_CITY.defaultSpawnZ);
    this.guideX = safe.x;
    this.guideZ = safe.z;
    this.guideY = safe.y;
    this.destActive = false;
    this.activeStationId = st.id;
    this.camAnchorX = safe.x;
    this.camAnchorZ = safe.z;
    this.camAnchorY = safe.y + 1.46;
    this.camYaw = this.camYawGoal = this.guideYaw + Math.PI;
    this.camPitch = this.camPitchGoal = BASANTPUR_CITY.defaultPitch;
    this.camDistGoal = Math.min(this.camDistGoal, 6.2);
    this.camArmFrac = 1.0;
    this.updateZone();
    this.updateGuideTransform();
    this.updateCamera(1);
    this.mp?.sendPlayerMove(this.guideX, this.guideY, this.guideZ, this.guideYaw, 0, false, true);
    this.emitSnapshot(true);
  }

  setDistancePreset(preset: CameraDistancePreset): void {
    if (preset === 'close') this.camDistGoal = 3.2;
    else if (preset === 'standard') this.camDistGoal = 4.8;
    else this.camDistGoal = 8.8;
    this.emitSnapshot(true);
  }

  toggleShoulder(): void {
    this.shoulderSide = this.shoulderSide === 'right' ? 'left' : 'right';
    this.emitSnapshot(true);
  }

  zoomBy(delta: number): void {
    this.camDistGoal = Math.max(MIN_FOLLOW_DIST, Math.min(MAX_FOLLOW_DIST, this.camDistGoal + delta));
    this.emitSnapshot(true);
  }

  resetCamera(): void {
    this.camYawGoal = this.guideYaw + Math.PI;
    this.camPitchGoal = BASANTPUR_CITY.defaultPitch;
    this.camDistGoal = this.currentVehicleId
      ? VEHICLE_SPECS[this.vehicles.get(this.currentVehicleId)?.state.kind || 'auto_rickshaw'].camDist
      : BASANTPUR_CITY.defaultFollowDist;
    this.lastManualCamTs = this.simTime;
    this.emitSnapshot(true);
  }

  setTimeOfDay(mode: TimeOfDayMode): void {
    this.audio.unlock();
    this.timeOfDay = mode;
    this.emitSnapshot(true);
  }

  cycleTimeOfDay(): void {
    const order: TimeOfDayMode[] = ['golden', 'blue', 'night'];
    const idx = order.indexOf(this.timeOfDay);
    this.setTimeOfDay(order[(idx + 1) % order.length]);
  }

  toggleRain(): void {
    this.audio.unlock();
    this.rain = !this.rain;
    this.emitSnapshot(true);
  }

  toggleAutoStroll(): void {
    this.audio.unlock();
    this.autoStroll = !this.autoStroll;
    if (this.autoStroll) this.destActive = false;
    this.emitSnapshot(true);
  }

  toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitSnapshot(true);
  }

  // --- Input Handling ---

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    this.keys.add(e.code);
    this.audio.unlock();

    if (e.code === 'KeyT') this.cycleTimeOfDay();
    else if (e.code === 'KeyK') this.toggleRain();
    else if (e.code === 'KeyM') this.toggleMute();
    else if (e.code === 'KeyR') this.resetCamera();
    else if (e.code === 'KeyX') this.toggleShoulder();
    else if (e.code === 'KeyL') this.toggleAutoStroll();
    else if (e.code === 'KeyF') this.enterOrExitNearestVehicle();
    else if (e.code === 'KeyG') this.honkVehicle();
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') this.zoomBy(-0.9);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.zoomBy(0.9);
    else if (
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
    ) {
      this.autoStroll = false;
      this.destActive = false;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
  };

  private onResize = () => {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.renderer.setSize(w, h, false);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.loading) return;
    this.audio.unlock();
    const el = this.renderer?.domElement;
    if (el) el.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, btn: e.button });
    if (this.pointers.size === 1) {
      this.dragMoved = false;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    } else if (this.pointers.size === 2) {
      const pts = Array.from(this.pointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (this.pointers.size === 2) {
      const pts = Array.from(this.pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.lastPinchDist > 0) {
        this.camDistGoal = Math.max(
          MIN_FOLLOW_DIST,
          Math.min(MAX_FOLLOW_DIST, this.camDistGoal - (dist - this.lastPinchDist) * 0.03),
        );
      }
      this.lastPinchDist = dist;
      this.dragMoved = true;
      this.lastManualCamTs = this.simTime;
      return;
    }

    const totalMove = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (totalMove > 5) this.dragMoved = true;

    if (this.dragMoved) {
      this.camYawGoal -= dx * 0.0065;
      this.camPitchGoal = Math.max(MIN_PITCH, Math.min(MAX_PITCH, this.camPitchGoal + dy * 0.0052));
      this.lastManualCamTs = this.simTime;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const el = this.renderer?.domElement;
    el?.releasePointerCapture?.(e.pointerId);
    const wasSingleTap =
      this.pointers.size === 1 && !this.dragMoved && e.button === 0 && !this.titleOrbit && !this.currentVehicleId;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.lastPinchDist = 0;

    if (wasSingleTap && !this.isMobile) {
      this.handleTapToWalk(e.clientX, e.clientY);
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.loading) return;
    e.preventDefault();
    const step = Math.sign(e.deltaY) * Math.min(1.6, Math.abs(e.deltaY) * 0.012 + 0.32);
    this.camDistGoal = Math.max(MIN_FOLLOW_DIST, Math.min(MAX_FOLLOW_DIST, this.camDistGoal + step));
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleTapToWalk(clientX: number, clientY: number): void {
    if (!this.engine || !this.camera || !this.physics) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

    const origin = this.camera.position;
    const farPt = new this.engine.Vector3(ndcX, ndcY, 0.5).unproject(this.camera);
    const dir = farPt.sub(origin).normalize();

    const R = this.engine.PLANET_RADIUS;
    const ocX = origin.x;
    const ocY = origin.y + R;
    const ocZ = origin.z;
    const rad = R + Math.max(0, this.guideY);
    const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
    const c = ocX * ocX + ocY * ocY + ocZ * ocZ - rad * rad;
    const disc = b * b - c;
    if (disc < 0) return;

    const t = -b - Math.sqrt(disc);
    if (t <= 0) return;

    const hx = ocX + dir.x * t;
    const hy = ocY + dir.y * t;
    const hz = ocZ + dir.z * t;
    const hLen = Math.hypot(hx, hy, hz) || R;
    const cityX = this.engine.wrapX(Math.atan2(hx, hy) * R);
    const cityZ = Math.max(-135, Math.min(135, Math.asin(Math.max(-0.98, Math.min(0.98, hz / hLen))) * R));

    const safe = this.physics.findSafeSpawn(cityX, cityZ);
    this.destX = safe.x;
    this.destZ = safe.z;
    this.destActive = true;
    this.destFade = 1;
    this.autoStroll = false;
    this.audio.playDestinationPing();
  }

  private bindEvents(): void {
    const el = this.renderer?.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    if (el) {
      el.addEventListener('pointerdown', this.onPointerDown);
      el.addEventListener('pointermove', this.onPointerMove);
      el.addEventListener('pointerup', this.onPointerUp);
      el.addEventListener('pointercancel', this.onPointerUp);
      el.addEventListener('wheel', this.onWheel, { passive: false });
      el.addEventListener('contextmenu', this.onContextMenu);
    }
  }

  private unbindEvents(): void {
    const el = this.renderer?.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    if (el) {
      el.removeEventListener('pointerdown', this.onPointerDown);
      el.removeEventListener('pointermove', this.onPointerMove);
      el.removeEventListener('pointerup', this.onPointerUp);
      el.removeEventListener('pointercancel', this.onPointerUp);
      el.removeEventListener('wheel', this.onWheel);
      el.removeEventListener('contextmenu', this.onContextMenu);
    }
  }

  // --- Simulation Loop ---

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl?.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) {
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            gl.deleteSync(sync);
            return;
          }
          const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            this.timerId = window.setTimeout(poll, 8);
          } else {
            gl.deleteSync(sync);
            this.timerId = window.setTimeout(() => this.tick(), 65);
          }
        };
        this.timerId = window.setTimeout(poll, 8);
      } else {
        this.timerId = window.setTimeout(() => this.tick(), 80);
      }
    } else {
      this.rafId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed || !this.renderer || !this.scene || !this.camera || !this.engine) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameTs) * 0.001;
    this.lastFrameTs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.simTime += dt;
    this.engine.sharedUniforms.uTime.value = this.simTime;

    if (this.titleOrbit && !this.loading) {
      this.camYawGoal += dt * 0.16;
    }

    if (this.keys.has('KeyQ')) {
      this.camYawGoal += dt * 1.9;
      this.lastManualCamTs = this.simTime;
    }
    if (this.keys.has('KeyE')) {
      this.camYawGoal -= dt * 1.9;
      this.lastManualCamTs = this.simTime;
    }

    const todGoal = todTargetValue(this.timeOfDay);
    this.todT = damp(this.todT, todGoal, 2.2, dt);
    this.rainK = damp(this.rainK, this.rain ? 1 : 0, 2.8, dt);
    this.applyTimeOfDay(this.todT);

    const nightAmt = this.engine.sharedUniforms.uNight.value;

    if (!this.loading && this.physics && this.guide) {
      if (this.currentVehicleId && this.vehicles.has(this.currentVehicleId)) {
        this.updateSeatedCharacter(dt);
      } else {
        this.updateGuide(dt);
      }
      this.updateVehicles(dt, nightAmt);
      this.updateRemotePlayers(dt);
      this.updateGuideTransform();
      this.updateDestRing(dt);
      this.refreshNearbyVehicle();
    }

    this.updateCamera(dt);
    this.updateRain(dt);

    if (this.cityChunks?.update) {
      this.cityChunks.update(this.camera, 0);
      this.tmpPlanetCenterDir.copy(this.tmpCamTarget).sub(this.engine.PLANET_CENTER).normalize();
      const lodDist =
        this.graphicsQuality === 'low' ? 36 : this.graphicsQuality === 'medium' ? 52 : this.isMobile ? 54 : 68;
      updateCityShadowLOD(this.cityChunks, this.tmpPlanetCenterDir, this.engine.PLANET_RADIUS, lodDist);
    }

    if (this.skyMesh && this.skyUniforms) {
      this.skyMesh.position.copy(this.camera.position);
      this.skyUniforms.uUp.value.copy(this.tmpUp);
      this.skyUniforms.uOrbit.value = 0;
      this.camera.getWorldDirection(this.skyUniforms.uCamDir.value);
    }

    if (this.waterUniforms) {
      this.waterUniforms.uCamPos.value.copy(this.camera.position);
    }

    if (!this.isSoftwareGl && !this.loading && this.currentPixelRatio > 1.0) {
      if (rawDt > 0.036 && rawDt < 0.25) {
        this.slowFrameAccum += rawDt;
        this.slowFrameSamples++;
        if (this.slowFrameSamples >= 45 && this.slowFrameAccum / this.slowFrameSamples > 0.038) {
          this.currentPixelRatio = Math.max(1.0, Number((this.currentPixelRatio - 0.15).toFixed(2)));
          this.renderer.setPixelRatio(this.currentPixelRatio);
          this.slowFrameAccum = 0;
          this.slowFrameSamples = 0;
        }
      } else if (rawDt < 0.022 && this.slowFrameSamples > 0) {
        this.slowFrameAccum = Math.max(0, this.slowFrameAccum - 0.02);
        this.slowFrameSamples = Math.max(0, this.slowFrameSamples - 1);
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastSnapTs > 180) {
      this.lastSnapTs = now;
      this.emitSnapshot(false);
    }

    this.scheduleNextFrame();
  }

  private placeOnVehicleSeat(
    vehX: number,
    vehY: number,
    vehZ: number,
    vehYaw: number,
    kind: VehicleKind,
    seatIndex: number,
  ): { x: number; y: number; z: number } {
    if (!this.engine) return { x: vehX, y: vehY, z: vehZ };
    const [lx, ly, lz] = getVehicleSeatLocalOffset(kind, Math.max(0, seatIndex));
    const sinY = Math.sin(vehYaw);
    const cosY = Math.cos(vehYaw);
    return {
      x: this.engine.wrapX(vehX + lx * cosY + lz * sinY),
      y: vehY + ly,
      z: vehZ - lx * sinY + lz * cosY,
    };
  }

  private updateSeatedCharacter(dt: number): void {
    if (!this.engine || !this.physics || !this.guide || !this.currentVehicleId) return;
    const veh = this.vehicles.get(this.currentVehicleId);
    if (!veh) {
      this.currentVehicleId = null;
      this.currentSeatIndex = -1;
      return;
    }

    const spec = VEHICLE_SPECS[veh.state.kind];
    const isDriver = veh.state.driverId === this.selfId || this.currentSeatIndex === 0;

    if (isDriver && !this.titleOrbit) {
      const keyThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
      const keyReverse = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
      const keySteerL = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
      const keySteerR = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
      const handbrake = this.keys.has('Space');
      const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

      const joyFwd = Math.max(0, this.virtualJoyY);
      const joyRev = Math.max(0, -this.virtualJoyY);
      const throttleIn = Math.max(keyThrottle, this.virtualThrottle, joyFwd);
      const brakeIn = Math.max(keyReverse, this.virtualBrake, joyRev);
      const steerIn = Math.max(-1, Math.min(1, keySteerL - keySteerR - this.virtualJoyX));

      veh.steer = damp(veh.steer, steerIn, 9.5, dt);
      const topSpeed = spec.maxSpeed * (boost ? 1.12 : 1.0);

      if (handbrake) {
        veh.braking = true;
        if (Math.abs(veh.speed) < 0.35) veh.speed = 0;
        else veh.speed -= Math.sign(veh.speed) * spec.brakeDecel * 1.4 * dt;
      } else if (throttleIn > 0.05) {
        veh.braking = veh.speed < -0.5;
        veh.speed = Math.min(topSpeed, veh.speed + spec.accel * throttleIn * dt);
      } else if (brakeIn > 0.05) {
        if (veh.speed > 0.6) {
          veh.braking = true;
          veh.speed = Math.max(0, veh.speed - spec.brakeDecel * brakeIn * dt);
        } else {
          veh.braking = false;
          veh.speed = Math.max(-spec.reverseSpeed, veh.speed - spec.accel * 0.65 * brakeIn * dt);
        }
      } else {
        veh.braking = false;
        const drag = Math.exp(-2.1 * dt);
        veh.speed *= drag;
        if (Math.abs(veh.speed) < 0.08) veh.speed = 0;
      }

      if (Math.abs(veh.speed) > 0.15) {
        const turnFactor = Math.min(1, Math.abs(veh.speed) / 4.2) * (veh.speed >= 0 ? 1 : -1);
        veh.ryaw += veh.steer * spec.turnRate * turnFactor * dt;
      }

      const fwdX = Math.sin(veh.ryaw);
      const fwdZ = Math.cos(veh.ryaw);
      const nextX = this.engine.wrapX(veh.rx + fwdX * veh.speed * dt);
      const nextZ = Math.max(-134, Math.min(134, veh.rz + fwdZ * veh.speed * dt));

      const colRad = Math.max(0.45, spec.width * 0.48);
      const [cx, cz] = this.physics.collide(nextX, nextZ, colRad, veh.ry, 1.85, 0.55);
      const hitWall = Math.hypot(this.engine.wrapX(cx - nextX), cz - nextZ) > 0.08;
      if (hitWall) {
        veh.speed *= 0.45;
      }

      const nextY = this.physics.groundAt(cx, cz, veh.ry + 1.1, 0.65);
      const isDry = this.physics.waterLevel === null || nextY > this.physics.waterLevel - 0.08;
      if (isDry) {
        veh.rx = cx;
        veh.rz = cz;
        veh.ry = damp(veh.ry, nextY, 18, dt);
      } else {
        veh.speed = -veh.speed * 0.25;
      }

      // Gentle camera auto-follow behind driving heading when not manually orbiting
      const isDragging = this.pointers.size > 0;
      if (!isDragging && this.simTime - this.lastManualCamTs > 1.1 && Math.abs(veh.speed) > 1.2) {
        const targetBehind = veh.speed >= 0 ? veh.ryaw + Math.PI : veh.ryaw;
        this.camYawGoal = dampAngle(this.camYawGoal, targetBehind, 1.65, dt);
      }

      this.mp?.sendVehicleControl(
        veh.state.id,
        veh.rx,
        veh.ry,
        veh.rz,
        veh.ryaw,
        veh.speed,
        veh.steer,
        veh.braking,
        false,
      );
    }

    const seatWorld = this.placeOnVehicleSeat(
      veh.rx,
      veh.ry,
      veh.rz,
      veh.ryaw,
      veh.state.kind,
      this.currentSeatIndex,
    );
    this.guideX = seatWorld.x;
    this.guideY = seatWorld.y;
    this.guideZ = seatWorld.z;
    this.guideYaw = veh.ryaw;
    this.guideSpeed = Math.abs(veh.speed);
    this.isSprinting = Math.abs(veh.speed) > 10;
    this.idleTime += dt;
    animateGuideRig(this.guide, 0, 0, this.idleTime, false, true);
    this.updateZone();
  }

  private updateVehicles(dt: number, nightAmount: number): void {
    if (!this.engine) return;
    for (const veh of this.vehicles.values()) {
      const isLocallyDriven =
        this.currentVehicleId === veh.state.id && (veh.state.driverId === this.selfId || this.currentSeatIndex === 0);

      if (!isLocallyDriven) {
        const dx = this.engine.wrapX(veh.state.x - veh.rx);
        veh.rx = this.engine.wrapX(veh.rx + dx * (1 - Math.exp(-12 * dt)));
        veh.rz = damp(veh.rz, veh.state.z, 12, dt);
        veh.ry = damp(veh.ry, veh.state.y, 12, dt);
        veh.ryaw = dampAngle(veh.ryaw, veh.state.yaw, 12, dt);
        veh.speed = damp(veh.speed, veh.state.speed, 12, dt);
        veh.steer = damp(veh.steer, veh.state.steer, 12, dt);
        veh.braking = veh.state.braking;
      }

      this.engine.buildSurfaceMatrix(veh.rx, veh.ry, veh.rz, veh.ryaw, veh.rig.root.matrix);
      veh.rig.root.matrixWorldNeedsUpdate = true;
      updateVehicleRigAnimation(veh.rig, veh.speed, veh.steer, veh.braking, nightAmount, dt);
    }
  }

  private updateRemotePlayers(dt: number): void {
    if (!this.engine) return;
    for (const ent of this.remotePlayers.values()) {
      const st = ent.state;
      if (st.vehicleId && this.vehicles.has(st.vehicleId)) {
        const veh = this.vehicles.get(st.vehicleId)!;
        const seatWorld = this.placeOnVehicleSeat(
          veh.rx,
          veh.ry,
          veh.rz,
          veh.ryaw,
          veh.state.kind,
          st.seatIndex,
        );
        ent.rx = seatWorld.x;
        ent.ry = seatWorld.y;
        ent.rz = seatWorld.z;
        ent.ryaw = veh.ryaw;
        ent.idleTime += dt;
        animateGuideRig(ent.rig, 0, 0, ent.idleTime, false, true);
      } else {
        const dx = this.engine.wrapX(st.x - ent.rx);
        ent.rx = this.engine.wrapX(ent.rx + dx * (1 - Math.exp(-12 * dt)));
        ent.rz = damp(ent.rz, st.z, 12, dt);
        ent.ry = damp(ent.ry, st.y, 14, dt);
        ent.ryaw = dampAngle(ent.ryaw, st.yaw, 12, dt);

        const speedNorm = Math.min(1, st.speed / 4.2);
        ent.walkBlend = damp(ent.walkBlend, speedNorm, 9, dt);
        if (ent.walkBlend > 0.06) {
          ent.stridePhase += dt * (st.sprinting ? 11.0 : 7.6) * (0.4 + 0.6 * speedNorm);
        } else {
          ent.idleTime += dt;
        }
        animateGuideRig(ent.rig, ent.walkBlend, ent.stridePhase, ent.idleTime, st.sprinting, false);
      }

      this.engine.buildSurfaceMatrix(ent.rx, ent.ry, ent.rz, ent.ryaw, ent.rig.root.matrix);
      ent.rig.root.matrixWorldNeedsUpdate = true;
    }
  }

  private findNearestVehicle(): { state: NetVehicleState; isFull: boolean } | null {
    if (!this.engine) return null;
    let best: { ent: VehicleEntity; dist: number; isFull: boolean } | null = null;
    for (const ent of this.vehicles.values()) {
      const dist = Math.hypot(this.engine.wrapX(ent.rx - this.guideX), ent.rz - this.guideZ);
      if (dist > 3.6 || Math.abs(ent.ry - this.guideY) > 2.4) continue;
      const spec = VEHICLE_SPECS[ent.state.kind];
      const occ = (ent.state.driverId ? 1 : 0) + ent.state.passengerIds.length;
      const isFull = occ >= spec.seats;
      if (!best || dist < best.dist) {
        best = { ent, dist, isFull };
      }
    }
    return best ? { state: best.ent.state, isFull: best.isFull } : null;
  }

  private refreshNearbyVehicle(): void {
    if (this.currentVehicleId) {
      this.nearbyVehicle = null;
      return;
    }
    const near = this.findNearestVehicle();
    if (!near) {
      this.nearbyVehicle = null;
      return;
    }
    const spec = VEHICLE_SPECS[near.state.kind];
    this.nearbyVehicle = {
      id: near.state.id,
      kind: near.state.kind,
      label: spec.label,
      hasDriver: Boolean(near.state.driverId),
      isFull: near.isFull,
    };
  }

  private updateGuide(dt: number): void {
    if (!this.engine || !this.physics || !this.guide) return;

    let moveX = 0;
    let moveZ = 0;
    let running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualJoySprint;
    let walkingBackward = false;

    if (!this.titleOrbit) {
      const keyFwd =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const keyRight =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

      const fwd = Math.abs(this.virtualJoyY) > 0.08 ? this.virtualJoyY : keyFwd;
      const right = Math.abs(this.virtualJoyX) > 0.08 ? this.virtualJoyX : keyRight;

      if (Math.hypot(fwd, right) > 0.08) {
        walkingBackward = fwd < -0.25 && Math.abs(right) < 0.2;
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        moveX = right * cosY - fwd * sinY;
        moveZ = -right * sinY - fwd * cosY;
      } else if (this.destActive) {
        const dx = this.engine.wrapX(this.destX - this.guideX);
        const dz = this.destZ - this.guideZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.75) {
          this.destActive = false;
        } else {
          moveX = dx / dist;
          moveZ = dz / dist;
          if (dist > 12) running = true;
        }
      } else if (this.autoStroll) {
        moveX = 1;
        moveZ = Math.sin(this.simTime * 0.25) * 0.08;
        running = false;
      }
    }

    const inputLen = Math.hypot(moveX, moveZ);
    this.isSprinting = inputLen > 0.01 && running;
    const targetSpeed = inputLen > 0.01 ? (running ? 7.8 : 4.2) * Math.min(1, inputLen) : 0;
    this.guideSpeed = damp(this.guideSpeed, targetSpeed, inputLen > 0.01 ? 10 : 12, dt);

    if (inputLen > 0.01) {
      const nx = moveX / inputLen;
      const nz = moveZ / inputLen;
      const nextX = this.engine.wrapX(this.guideX + nx * this.guideSpeed * dt);
      const nextZ = Math.max(-135, Math.min(135, this.guideZ + nz * this.guideSpeed * dt));

      const [cx, cz] = this.physics.collide(nextX, nextZ, 0.44, this.guideY, 1.72, 0.58);
      const movedX = this.engine.wrapX(cx - this.guideX);
      const movedZ = cz - this.guideZ;

      const nextY = this.physics.groundAt(cx, cz, this.guideY + 1.0, 0.65);
      const isDry = this.physics.waterLevel === null || nextY > this.physics.waterLevel - 0.12;
      if (isDry) {
        this.guideX = cx;
        this.guideZ = cz;
        this.guideY = damp(this.guideY, nextY, 18, dt);
      } else {
        this.destActive = false;
      }

      if (Math.hypot(movedX, movedZ) > 0.0005) {
        const desiredYaw = Math.atan2(movedX, movedZ);
        this.guideYaw = dampAngle(this.guideYaw, desiredYaw, 11, dt);
      }

      const isDragging = this.pointers.size > 0;
      const manualCooldown = this.simTime - this.lastManualCamTs;
      if (!isDragging && !walkingBackward && manualCooldown > 1.15 && this.guideSpeed > 0.8) {
        const alignLambda = this.autoStroll ? 1.45 : 0.72;
        this.camYawGoal = dampAngle(this.camYawGoal, this.guideYaw + Math.PI, alignLambda, dt);
      }
    } else {
      const restY = this.physics.groundAt(this.guideX, this.guideZ, this.guideY + 1.0, 0.65);
      this.guideY = damp(this.guideY, restY, 16, dt);
    }

    const speedNorm = Math.min(1, this.guideSpeed / 4.2);
    this.walkBlend = damp(this.walkBlend, speedNorm, 9, dt);
    if (this.walkBlend > 0.06) {
      this.stridePhase += dt * (running ? 11.0 : 7.6) * (0.4 + 0.6 * speedNorm);
      const cycle = Math.floor(this.stridePhase / Math.PI);
      if (cycle !== this.lastFootstepCycle && this.guideSpeed > 1.2) {
        this.lastFootstepCycle = cycle;
        this.audio.playStep(running);
      }
    } else {
      this.idleTime += dt;
    }

    animateGuideRig(this.guide, this.walkBlend, this.stridePhase, this.idleTime, running, false);
    this.updateZone();

    this.mp?.sendPlayerMove(
      this.guideX,
      this.guideY,
      this.guideZ,
      this.guideYaw,
      this.guideSpeed,
      this.isSprinting,
      false,
    );
  }

  private updateGuideTransform(): void {
    if (!this.engine || !this.guide) return;
    this.engine.buildSurfaceMatrix(
      this.guideX,
      this.guideY,
      this.guideZ,
      this.guideYaw,
      this.guide.root.matrix,
    );
    this.guide.root.matrixWorldNeedsUpdate = true;
  }

  private updateDestRing(dt: number): void {
    if (!this.destRing || !this.engine || !this.physics) return;
    if (this.destActive) {
      this.destFade = damp(this.destFade, 1, 10, dt);
      const y = this.physics.groundAt(this.destX, this.destZ, this.guideY + 3, 1.5);
      this.engine.buildSurfaceMatrix(this.destX, y + 0.04, this.destZ, 0, this.destRing.matrix);
      this.destRing.matrixWorldNeedsUpdate = true;
      this.destRing.visible = true;
      this.destRing.material.opacity = 0.72 * this.destFade;
    } else if (this.destFade > 0.02) {
      this.destFade = damp(this.destFade, 0, 8, dt);
      this.destRing.material.opacity = 0.72 * this.destFade;
    } else {
      this.destRing.visible = false;
    }
  }

  private updateCamera(dt: number): void {
    if (!this.engine || !this.camera || !this.physics) return;

    const veh = this.currentVehicleId ? this.vehicles.get(this.currentVehicleId) : null;
    const targetX = veh ? veh.rx : this.guideX;
    const targetZ = veh ? veh.rz : this.guideZ;
    const targetHeight = veh ? VEHICLE_SPECS[veh.state.kind].camHeight : 1.46;
    const targetY = (veh ? veh.ry : this.guideY) + targetHeight;

    const followLambda = veh ? 16.0 : this.isSprinting ? 13.5 : 11.0;
    const dxGuide = this.engine.wrapX(targetX - this.camAnchorX);
    this.camAnchorX = this.engine.wrapX(this.camAnchorX + dxGuide * (1 - Math.exp(-followLambda * dt)));
    this.camAnchorZ = damp(this.camAnchorZ, targetZ, followLambda, dt);
    this.camAnchorY = damp(this.camAnchorY, targetY, 12.0, dt);

    this.camYaw = dampAngle(this.camYaw, this.camYawGoal, 14, dt);
    this.camPitch = damp(this.camPitch, this.camPitchGoal, 14, dt);
    this.camDist = damp(this.camDist, this.camDistGoal, 9.5, dt);
    this.camSprintBoost = damp(this.camSprintBoost, this.isSprinting ? 0.55 : 0, 5.5, dt);

    const fovGoal = veh && Math.abs(veh.speed) > 8 ? DRIVE_FOV : this.isSprinting ? SPRINT_FOV : BASE_FOV;
    this.camFov = damp(this.camFov, fovGoal, 5.5, dt);
    if (Math.abs(this.camera.fov - this.camFov) > 0.03) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    const targetShoulder = this.titleOrbit
      ? 0.28
      : veh
      ? (this.shoulderSide === 'right' ? 1 : -1) * 0.35
      : (this.shoulderSide === 'right' ? 1 : -1) * 0.66;
    this.shoulderOffset = damp(this.shoulderOffset, targetShoulder, 10, dt);

    const wideBlend = Math.max(0, Math.min(1, (this.camDist - 4.0) / 8.0));
    const baseShoulder = this.shoulderOffset * (1 - 0.35 * wideBlend);

    this.engine.surfaceFrame(this.camAnchorX, this.camAnchorZ, this.tmpUp, this.tmpEast, this.tmpNorth);

    const sinYaw = Math.sin(this.camYaw);
    const cosYaw = Math.cos(this.camYaw);
    const rightX = cosYaw;
    const rightZ = -sinYaw;
    const fwdX = -sinYaw;
    const fwdZ = -cosYaw;

    const desiredDist = this.camDist + this.camSprintBoost;
    const horiz = Math.cos(this.camPitch) * desiredDist;
    const vert = Math.sin(this.camPitch) * desiredDist;

    const desiredCamX = this.engine.wrapX(this.camAnchorX + sinYaw * horiz + rightX * baseShoulder);
    const desiredCamZ = this.camAnchorZ + cosYaw * horiz + rightZ * baseShoulder;
    const desiredCamY = this.camAnchorY + vert;

    const occ = this.physics.resolveThirdPersonCamera(
      this.camAnchorX,
      this.camAnchorY,
      this.camAnchorZ,
      desiredCamX,
      desiredCamY,
      desiredCamZ,
      0.34,
      1.25,
    );

    const armLambda = occ.t < this.camArmFrac ? 24.0 : 6.5;
    this.camArmFrac = damp(this.camArmFrac, occ.t, armLambda, dt);

    const finalShoulder = baseShoulder * this.camArmFrac;
    const finalHoriz = horiz * this.camArmFrac;
    const finalVert = Math.max(vert * this.camArmFrac, occ.minGroundY - this.camAnchorY);

    const camCityX = this.engine.wrapX(this.camAnchorX + sinYaw * finalHoriz + rightX * finalShoulder);
    const camCityZ = this.camAnchorZ + cosYaw * finalHoriz + rightZ * finalShoulder;
    const camCityY = this.camAnchorY + finalVert;

    this.engine.toWorld(camCityX, camCityY, camCityZ, this.tmpCamWorld);

    const lookRight = finalShoulder * 0.72;
    const lookAhead = this.titleOrbit ? 0.35 : 1.35 * this.camArmFrac;
    const lookX = this.engine.wrapX(this.camAnchorX + rightX * lookRight + fwdX * lookAhead);
    const lookZ = this.camAnchorZ + rightZ * lookRight + fwdZ * lookAhead;
    const lookY = this.camAnchorY + 0.06;

    this.engine.toWorld(lookX, lookY, lookZ, this.tmpCamTarget);

    this.camera.up.copy(this.tmpUp);
    this.camera.position.copy(this.tmpCamWorld);
    this.camera.lookAt(this.tmpCamTarget);

    if (this.sun) {
      this.sun.target.position.copy(this.tmpCamTarget);
      this.sun.position
        .copy(this.tmpCamTarget)
        .addScaledVector(this.tmpEast, this.tmpSunDir.x * 140)
        .addScaledVector(this.tmpUp, Math.max(0.32, this.tmpSunDir.y) * 140)
        .addScaledVector(this.tmpNorth, this.tmpSunDir.z * 140);
    }
    if (this.fillLight) {
      this.fillLight.target.position.copy(this.tmpCamTarget);
      this.fillLight.position
        .copy(this.tmpCamTarget)
        .addScaledVector(this.tmpEast, -this.tmpSunDir.x * 90)
        .addScaledVector(this.tmpUp, 65)
        .addScaledVector(this.tmpNorth, -this.tmpSunDir.z * 90);
    }
  }

  private applyTimeOfDay(t: number): void {
    if (!this.engine || !this.sun || !this.hemi || !this.scene || !this.skyUniforms) return;
    const k0 = t <= 0.5 ? TOD_PRESETS[0] : TOD_PRESETS[1];
    const k1 = t <= 0.5 ? TOD_PRESETS[1] : TOD_PRESETS[2];
    const f = t <= 0.5 ? t / 0.5 : (t - 0.5) / 0.5;
    const r = this.rainK;

    const lerpNum = (a: number, b: number) => a + (b - a) * f;
    const lerpCol = (a: number, b: number, out: any) =>
      out.copy(this.tmpColorA.set(a)).lerp(this.tmpColorB.set(b), f);

    const elev = this.engine.MathUtils.degToRad(lerpNum(k0.elev, k1.elev));
    const az = lerpNum(k0.az, k1.az);
    this.tmpSunDir.set(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev)).normalize();

    const nightVal = lerpNum(k0.night, k1.night);
    this.engine.sharedUniforms.uNight.value = nightVal;
    this.engine.sharedUniforms.uRain.value = r;
    this.engine.sharedUniforms.uGlowGain.value = 1.65;
    lerpCol(k0.tint, k1.tint, this.engine.sharedUniforms.uShadowTint.value);

    lerpCol(k0.sun, k1.sun, this.sun.color).lerp(this.tmpColorC.set(0xc0c8d8), r * 0.55);
    this.sun.intensity = lerpNum(k0.sunI, k1.sunI) * (1 - r * 0.65);

    lerpCol(k0.sky, k1.sky, this.hemi.color).lerp(this.tmpColorC.set(RAIN_TINT.sky), r * 0.45);
    lerpCol(k0.gnd, k1.gnd, this.hemi.groundColor);
    this.hemi.intensity = lerpNum(k0.ambI, k1.ambI) * (1 + r * 0.22);

    if (this.fillLight) {
      lerpCol(k0.sky, k1.sky, this.fillLight.color).lerp(this.tmpColorC.set(RAIN_TINT.sky), r * 0.4);
      this.fillLight.intensity = 0.44 * (1 - nightVal * 0.65) * (1 + r * 0.2);
    }

    if (this.envMaps) {
      const nextBucket: 'day' | 'dusk' | 'night' = t < 0.25 ? 'day' : t < 0.75 ? 'dusk' : 'night';
      if (nextBucket !== this.activeEnvBucket) {
        this.activeEnvBucket = nextBucket;
        this.scene.environment = this.envMaps[nextBucket];
      }
      const baseEnvI =
        this.graphicsQuality === 'low' ? 0.45 : this.graphicsQuality === 'medium' ? 0.62 : 0.72;
      this.scene.environmentIntensity = (baseEnvI - nightVal * 0.2) * (1 - r * 0.15);
    }

    this.skyUniforms.uSun.value.copy(this.tmpSunDir);
    lerpCol(k0.zenith, k1.zenith, this.skyUniforms.uZenith.value).lerp(
      this.tmpColorC.set(RAIN_TINT.zenith),
      r * (1 - nightVal * 0.6),
    );
    lerpCol(k0.horizon, k1.horizon, this.skyUniforms.uHorizon.value).lerp(
      this.tmpColorC.set(RAIN_TINT.horizon),
      r * (1 - nightVal * 0.6),
    );
    lerpCol(k0.glow, k1.glow, this.skyUniforms.uGlow.value).multiplyScalar(1 - r * 0.78);
    lerpCol(k0.cLit, k1.cLit, this.skyUniforms.uCloudLit.value).lerp(
      this.tmpColorC.set(RAIN_TINT.cLit),
      r * (1 - nightVal * 0.6),
    );
    lerpCol(k0.cMid, k1.cMid, this.skyUniforms.uCloudMid.value).lerp(
      this.tmpColorC.set(RAIN_TINT.cMid),
      r * (1 - nightVal * 0.6),
    );
    lerpCol(k0.cShade, k1.cShade, this.skyUniforms.uCloudShade.value).lerp(
      this.tmpColorC.set(RAIN_TINT.cShade),
      r * (1 - nightVal * 0.6),
    );
    this.skyUniforms.uCloudCover.value = lerpNum(k0.cover, k1.cover) + r * 0.8;

    const fog = this.scene.fog;
    lerpCol(k0.fog, k1.fog, fog.color).lerp(this.tmpColorC.set(RAIN_TINT.fog), r * 0.55 * (1 - nightVal * 0.65));
    fog.near = lerpNum(k0.fogNear, k1.fogNear) * (1 - r * 0.35);
    fog.far = lerpNum(k0.fogFar, k1.fogFar) * (1 - r * 0.25);

    if (this.waterUniforms) {
      this.waterUniforms.uSun.value.copy(this.tmpSunDir);
      lerpCol(k0.shallow, k1.shallow, this.waterUniforms.uShallow.value);
      lerpCol(k0.mid, k1.mid, this.waterUniforms.uMid.value);
      lerpCol(k0.deep, k1.deep, this.waterUniforms.uDeep.value);
      if (this.waterUniforms.uSkyReflect) {
        this.waterUniforms.uSkyReflect.value
          .copy(this.skyUniforms.uHorizon.value)
          .lerp(this.skyUniforms.uZenith.value, 0.32);
      }
    }
  }

  private updateRain(dt: number): void {
    if (!this.rainGroup || !this.engine) return;
    if (this.rainK < 0.03) {
      this.rainGroup.visible = false;
      return;
    }
    this.rainGroup.visible = true;
    this.rainGroup.material.opacity = 0.45 * this.rainK;

    for (let i = 0; i < this.rainDrops.length; i++) {
      const d = this.rainDrops[i];
      d.y -= d.s * dt;
      if (d.y < 0) {
        d.y = 26 + Math.random() * 8;
        d.x = (Math.random() - 0.5) * 68;
        d.z = (Math.random() - 0.5) * 68;
      }
      this.engine.toWorld(this.camAnchorX + d.x, this.camAnchorY + d.y, this.camAnchorZ + d.z, this.tmpWorld);
      this.tmpMat4.makeTranslation(this.tmpWorld.x, this.tmpWorld.y, this.tmpWorld.z);
      this.rainGroup.setMatrixAt(i, this.tmpMat4);
    }
    this.rainGroup.instanceMatrix.needsUpdate = true;
  }

  private updateZone(): void {
    if (!this.engine) return;
    try {
      const rawZ = this.rawCity?.zoneAt ? this.rawCity.zoneAt(this.guideX, this.guideZ) : null;
      this.currentZone = resolveBasantpurZone(rawZ, this.guideX, this.guideZ, this.engine.wrapX);
    } catch {
      this.currentZone = { native: 'बसंतपुर', latin: 'BASANTPUR' };
    }
  }

  private emitSnapshot(force: boolean): void {
    if (this.disposed && !force) return;
    const veh = this.currentVehicleId ? this.vehicles.get(this.currentVehicleId) : null;
    const vehKind = veh ? veh.state.kind : null;
    const vehLabel = vehKind ? VEHICLE_SPECS[vehKind].label : null;
    const speedKmh = veh ? Math.round(Math.abs(veh.speed) * 3.6) : 0;

    this.onSnapshot({
      cityId: 'basantpur',
      cityName: BASANTPUR_CITY.name,
      fullTitle: BASANTPUR_CITY.fullTitle,
      cityScript: BASANTPUR_CITY.script,
      cityLang: BASANTPUR_CITY.lang,
      cityAccent: BASANTPUR_CITY.accent,
      cityLine: BASANTPUR_CITY.line,
      loading: this.loading,
      loadLabel: this.loadLabel,
      loadProgress: this.loadProgress,
      error: this.error,
      stations: this.stations,
      activeStationId: this.activeStationId,
      zone: this.currentZone,
      timeOfDay: this.timeOfDay,
      rain: this.rain,
      graphicsQuality: this.graphicsQuality,
      distancePreset: presetFromDist(this.camDistGoal),
      shoulderSide: this.shoulderSide,
      autoStroll: this.autoStroll,
      muted: this.audio.isMuted(),
      isMoving: this.guideSpeed > 0.3,
      guideX: Math.round(this.guideX),
      guideZ: Math.round(this.guideZ),
      followDist: Number(this.camDist.toFixed(1)),
      connectionStatus: this.connectionStatus,
      networkError: this.networkError,
      selfId: this.selfId,
      playerName: this.mp?.getPlayerName() || 'Explorer',
      roomId: this.roomId,
      roomName: this.roomName,
      roomCapacity: this.roomCapacity,
      playerCount: this.playerCount,
      rooms: this.rooms,
      players: this.roomPlayers,
      currentVehicleId: this.currentVehicleId,
      currentVehicleKind: vehKind,
      currentVehicleLabel: vehLabel,
      isDriver: Boolean(veh && (veh.state.driverId === this.selfId || this.currentSeatIndex === 0)),
      vehicleSpeedKmh: speedKmh,
      nearbyVehicle: this.nearbyVehicle,
    });
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId) window.cancelAnimationFrame(this.rafId);
    if (this.timerId) window.clearTimeout(this.timerId);
    this.unbindEvents();
    this.mp?.dispose();
    this.mp = null;
    this.audio.dispose();
    if (this.guide) {
      this.guide.dispose();
      this.guide = null;
    }
    for (const id of Array.from(this.remotePlayers.keys())) {
      this.removeRemotePlayer(id);
    }
    for (const v of this.vehicles.values()) {
      this.scene?.remove(v.rig.root);
      v.rig.dispose();
    }
    this.vehicles.clear();
    if (this.cityGroup) disposeObjectTree(this.cityGroup);
    for (const obj of this.extraCityObjects) disposeObjectTree(obj);
    this.extraCityObjects = [];
    if (this.waterMesh) {
      this.waterMesh.geometry?.dispose?.();
      this.waterMesh.material?.dispose?.();
    }
    if (this.skyMesh) {
      this.skyMesh.geometry?.dispose?.();
      this.skyMesh.material?.dispose?.();
    }
    if (this.destRing) {
      this.destRing.geometry?.dispose?.();
      this.destRing.material?.dispose?.();
    }
    if (this.rainGroup) {
      this.rainGroup.geometry?.dispose?.();
      this.rainGroup.material?.dispose?.();
    }
    this.pbrPack?.dispose?.();
    this.pbrPack = null;
    this.envMaps?.dispose?.();
    this.envMaps = null;
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
