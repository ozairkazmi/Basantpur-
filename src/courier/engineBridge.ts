/* eslint-disable @typescript-eslint/no-explicit-any */
import { CityMeta } from './types';

export interface CourierEngine {
  // Core Three.js classes & helpers from Basantpur's bundled Three r186 runtime
  THREE: any;
  WebGLRenderer: any;
  PerspectiveCamera: any;
  Scene: any;
  Group: any;
  Mesh: any;
  InstancedMesh: any;
  BufferGeometry: any;
  Float32BufferAttribute: any;
  BoxGeometry: any;
  CylinderGeometry: any;
  ConeGeometry: any;
  SphereGeometry: any;
  CircleGeometry: any;
  PlaneGeometry: any;
  ShaderMaterial: any;
  MeshBasicMaterial: any;
  MeshToonMaterial: any;
  MeshStandardMaterial: any;
  DirectionalLight: any;
  HemisphereLight: any;
  AmbientLight: any;
  Fog: any;
  Color: any;
  Vector3: any;
  Vector2: any;
  Matrix4: any;
  Quaternion: any;
  Raycaster: any;
  CanvasTexture: any;
  DataTexture: any;
  PMREMGenerator: any;
  MathUtils: any;
  UniformsLib: any;
  BackSide: number;
  DoubleSide: number;
  RepeatWrapping: number;
  LinearFilter: number;
  LinearMipmapLinearFilter: number;
  RGBAFormat: number;
  PCFShadowMap: number;
  PCFSoftShadowMap: number;
  SRGBColorSpace: string;
  NoColorSpace: string;
  NoToneMapping: number;
  ACESFilmicToneMapping: number;

  // Basantpur spherical world & shader engine
  PLANET_RADIUS: number;
  CIRCUMFERENCE: number;
  PLANET_CENTER: any;
  wrapX: (x: number) => number;
  toWorld: (x: number, y: number, z: number, out?: any) => any;
  surfaceFrame: (x: number, z: number, up?: any, east?: any, north?: any) => { up: any; east: any; north: any };
  buildSurfaceMatrix: (x: number, y: number, z: number, yaw?: number, out?: any) => any;
  placeOnPlanet: (obj: any, x: number, y: number, z: number, yaw?: number, rx?: number, rz?: number) => void;
  subdivideGeo: (geo: any, maxEdge?: number) => any;
  sharedUniforms: {
    uNight: { value: number };
    uTime: { value: number };
    uShadowTint: { value: any };
    uGlowGain: { value: number };
    uRain: { value: number };
  };
  gradientMap: (mode?: number | string) => any;
  patchToonMaterial: (shader: any) => void;
  makeToonMaterial: (opts?: Record<string, any>) => any;
  registerCity: (city: any) => any;
  initCitySigns: (cityId: string) => Promise<void>;
  CityBuilder: new () => any;
  finalizeCity: () => void;
  getCityStats: () => any;
  activeCity: any;
}

let cachedEngine: CourierEngine | null = null;

function nativeImport(url: string): Promise<any> {
  // Use indirect Function so Vite dev does not rewrite `/assets/*.js` into `?import`,
  // ensuring static ES imports inside courier-assets share the exact same module instance.
  const importer = new Function('u', 'return import(u);') as (u: string) => Promise<any>;
  return importer(url);
}

/**
 * Loads Basantpur's bundled Three.js + spherical world runtime
 * directly from `/assets/preload-helper-CCnR14CO.js` so every city chunk shares
 * the exact same module instance with zero version conflicts.
 */
export async function loadCourierEngine(): Promise<CourierEngine> {
  if (cachedEngine) return cachedEngine;
  const runtimeUrl = '/assets/preload-helper-CCnR14CO.js';
  const mod: any = await nativeImport(runtimeUrl);
  const THREE = mod.aA;
  cachedEngine = {
    THREE,
    WebGLRenderer: mod.n,
    PerspectiveCamera: mod.a6,
    Scene: mod.q,
    Group: mod.G,
    Mesh: mod.c,
    InstancedMesh: mod.I,
    BufferGeometry: mod.B,
    Float32BufferAttribute: mod.F,
    BoxGeometry: mod.x,
    CylinderGeometry: mod.X,
    ConeGeometry: mod.Q,
    SphereGeometry: mod.i,
    CircleGeometry: mod.X,
    PlaneGeometry: mod.x,
    ShaderMaterial: mod.S,
    MeshBasicMaterial: mod.u,
    MeshToonMaterial: mod.z,
    MeshStandardMaterial: THREE.MeshStandardMaterial,
    DirectionalLight: mod.r,
    HemisphereLight: mod.s,
    AmbientLight: THREE.AmbientLight,
    Fog: mod.a5,
    Color: mod.f,
    Vector3: mod.V,
    Vector2: mod.g,
    Matrix4: mod.m,
    Quaternion: THREE.Quaternion,
    Raycaster: THREE.Raycaster,
    CanvasTexture: mod.ct || THREE.CanvasTexture,
    DataTexture: THREE.DataTexture,
    PMREMGenerator: THREE.PMREMGenerator,
    MathUtils: mod.M,
    UniformsLib: mod.j,
    BackSide: mod.h,
    DoubleSide: THREE.DoubleSide,
    RepeatWrapping: THREE.RepeatWrapping,
    LinearFilter: THREE.LinearFilter,
    LinearMipmapLinearFilter: THREE.LinearMipmapLinearFilter,
    RGBAFormat: THREE.RGBAFormat,
    PCFShadowMap: mod.a2,
    PCFSoftShadowMap: THREE.PCFSoftShadowMap,
    SRGBColorSpace: mod.o,
    NoColorSpace: THREE.NoColorSpace,
    NoToneMapping: mod.a4,
    ACESFilmicToneMapping: THREE.ACESFilmicToneMapping,

    PLANET_RADIUS: mod.R,
    CIRCUMFERENCE: mod.C,
    PLANET_CENTER: mod.a,
    wrapX: mod.w,
    toWorld: mod.p,
    surfaceFrame: mod.b,
    buildSurfaceMatrix: mod.E,
    placeOnPlanet: mod.a1,
    subdivideGeo: mod.l,
    sharedUniforms: mod.e,
    gradientMap: mod.A,
    patchToonMaterial: mod.K,
    makeToonMaterial: mod.av,
    registerCity: mod.a8,
    initCitySigns: mod.a9,
    CityBuilder: mod.aa,
    finalizeCity: mod.ac,
    getCityStats: mod.ad,
    get activeCity() {
      return mod.k;
    },
  };
  return cachedEngine;
}

export async function loadCityDescriptor(meta: CityMeta): Promise<any> {
  const mod: any = await nativeImport(meta.modulePath);
  if (meta.exportKey && mod[meta.exportKey]) return mod[meta.exportKey];
  if (mod.default) return mod.default;
  for (const key of Object.keys(mod)) {
    const val = mod[key];
    if (val && typeof val === 'object' && Array.isArray(val.districts)) return val;
  }
  throw new Error(`Could not locate city descriptor in ${meta.modulePath}`);
}

// Balanced, photorealistic outdoor Time-of-Day presets calibrated for ACES Filmic + PBR
export const TOD_PRESETS = [
  {
    t: 0,
    elev: 29,
    az: 0.44,
    sun: 0xfff1da,
    sunI: 2.85,
    sky: 0x9ec0e6,
    gnd: 0x7e6b5a,
    ambI: 0.88,
    zenith: 0x4376b0,
    horizon: 0xdce4ed,
    glow: 0xffc68c,
    cLit: 0xfff9f0,
    cMid: 0xd8dce3,
    cShade: 0x8f9aa8,
    cover: 0.28,
    fog: 0xd8dfe6,
    fogNear: 120,
    fogFar: 760,
    tint: 0x7a6c66,
    night: 0,
    shallow: 0x3b9b96,
    mid: 0x1d6878,
    deep: 0x113f52,
  },
  {
    t: 0.5,
    elev: 8,
    az: 0.36,
    sun: 0xffaa74,
    sunI: 1.55,
    sky: 0x7e8ab4,
    gnd: 0x5c4740,
    ambI: 0.78,
    zenith: 0x2a3b72,
    horizon: 0xe69878,
    glow: 0xff7e4f,
    cLit: 0xffb898,
    cMid: 0xa67c86,
    cShade: 0x524860,
    cover: 0.34,
    fog: 0x9e7d82,
    fogNear: 95,
    fogFar: 640,
    tint: 0x584b68,
    night: 0.62,
    shallow: 0x3b6d7c,
    mid: 0x22466a,
    deep: 0x142947,
  },
  {
    t: 1,
    elev: 38,
    az: -2.2,
    sun: 0x90aaf4,
    sunI: 0.68,
    sky: 0x38467a,
    gnd: 0x201e2e,
    ambI: 0.62,
    zenith: 0x09102b,
    horizon: 0x25284c,
    glow: 0x2a2952,
    cLit: 0x454973,
    cMid: 0x262948,
    cShade: 0x151830,
    cover: 0.28,
    fog: 0x1a1e38,
    fogNear: 80,
    fogFar: 580,
    tint: 0x323556,
    night: 1,
    shallow: 0x1c3a54,
    mid: 0x11253d,
    deep: 0x0a1528,
  },
];

export const RAIN_TINT = {
  sky: 0x8692a4,
  horizon: 0x9ea5af,
  zenith: 0x6f7b8e,
  fog: 0x969da7,
  cLit: 0x8a92a0,
  cMid: 0x6d7584,
  cShade: 0x515968,
};

// Realistic atmospheric sky dome with natural soft clouds & ACES + sRGB output
export const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = normalize( ( modelMatrix * vec4( position, 0.0 ) ).xyz );
    vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    gl_Position = p.xyww;
  }
`;

export const SKY_FRAG = `
  uniform vec3 uUp, uSun, uZenith, uHorizon, uGlow, uCloudLit, uCloudMid, uCloudShade, uMoonDir;
  uniform float uNight, uTime, uCloudCover, uOrbit;
  uniform vec3 uCamDir;
  varying vec3 vDir;
  float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float noise( vec2 p ) {
    vec2 i = floor( p ), f = fract( p );
    vec2 u = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), u.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), u.x ), u.y );
  }
  float fbm( vec2 p ) {
    float v = 0.0, a = 0.5;
    for ( int i = 0; i < 5; i++ ) { v += a * noise( p ); p = p * 2.03 + 11.7; a *= 0.5; }
    return v;
  }
  void main() {
    vec3 d = normalize( vDir );
    float h = dot( d, uUp );
    vec3 ax = normalize( cross( uUp, vec3( 0.0, 0.0, 1.0 ) + vec3( 0.001 ) ) );
    vec3 az = cross( ax, uUp );
    float hk = clamp( h, 0.0, 1.0 );
    vec3 col = mix( uHorizon, uZenith, pow( hk, 0.52 ) );
    col = mix( col, uHorizon * 0.88, smoothstep( 0.0, -0.25, h ) );
    float sd = max( dot( d, uSun ), 0.0 );
    col += uGlow * ( pow( sd, 5.0 ) * 0.36 + pow( sd, 48.0 ) * 0.52 ) * ( 1.0 - uNight * 0.9 );
    float disc = smoothstep( 0.99935, 0.99965, sd );
    col = mix( col, vec3( 1.0, 0.95, 0.84 ) * 2.4, disc * ( 1.0 - uNight ) );
    if ( h > 0.012 ) {
      vec2 uv = vec2( dot( d, ax ), dot( d, az ) ) / ( h + 0.12 );
      vec2 p = uv * 0.52 + vec2( uTime * 0.0026, uTime * 0.0009 );
      vec2 q = p * vec2( 1.0, 1.6 );
      q += 0.35 * vec2( fbm( q * 0.7 + 1.3 ), fbm( q * 0.7 + 7.1 ) );
      float n = fbm( q ) * 0.78 + 0.25 * fbm( q * 0.32 + 4.0 );
      float th = 0.60 - uCloudCover * 0.3;
      float cover = smoothstep( th - 0.10, th + 0.12, n );
      vec2 sunUV = normalize( vec2( dot( uSun, ax ), dot( uSun, az ) ) + 1e-4 );
      vec2 qs = q + sunUV * 0.08;
      float nS = fbm( qs ) * 0.78 + 0.25 * fbm( qs * 0.32 + 4.0 );
      float lit = smoothstep( -0.08, 0.10, n - nS + 0.01 );
      float core = smoothstep( th + 0.05, th + 0.24, n );
      vec3 cc = mix( uCloudMid, uCloudShade, core * ( 1.0 - lit ) );
      cc = mix( cc, uCloudLit, lit * 0.92 );
      float rim = ( 1.0 - smoothstep( th, th + 0.08, n ) ) * pow( max( dot( d, uSun ), 0.0 ), 4.0 );
      cc += uGlow * rim * 0.55 * ( 1.0 - uNight );
      float fade = smoothstep( 0.012, 0.14, h );
      col = mix( col, cc, cover * fade * 0.88 );
    }
    if ( uNight > 0.01 && h > 0.0 ) {
      vec2 sp = vec2( atan( d.x, d.z ) * 160.0, asin( clamp( d.y, -1.0, 1.0 ) ) * 160.0 );
      vec2 cell = floor( sp );
      float r = hash( cell );
      float star = step( 0.992, r ) * smoothstep( 0.35, 0.0, length( fract( sp ) - 0.5 ) );
      col += vec3( 0.85, 0.9, 1.0 ) * star * uNight * smoothstep( 0.05, 0.4, h ) * ( 0.6 + 0.4 * sin( uTime * 2.0 + r * 50.0 ) );
      float md = dot( d, uMoonDir );
      col = mix( col, vec3( 1.0, 0.97, 0.90 ) * 1.6, smoothstep( 0.99955, 0.99975, md ) * uNight );
      col += vec3( 0.45, 0.55, 0.78 ) * pow( max( md, 0.0 ), 280.0 ) * 0.22 * uNight;
    }
    gl_FragColor = vec4( col, 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Realistic PBR-inspired water shader with Fresnel sky reflection, smooth depth gradient, ripples & ACES output
export const WATER_VERT = `
  attribute float depth;
  attribute vec2 flat2;
  varying float vDepth;
  varying vec2 vFlat;
  varying vec3 vWorld;
  #include <fog_pars_vertex>
  void main() {
    vDepth = depth;
    vFlat = flat2;
    vec4 wp = modelMatrix * vec4( position, 1.0 );
    vWorld = wp.xyz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

export const WATER_FRAG = `
  uniform float uTime, uNight, uRain;
  uniform vec3 uSun, uShallow, uMid, uDeep, uFoam, uGlint, uLampGlow, uCenter;
  uniform vec3 uSkyReflect, uCamPos;
  varying float vDepth;
  varying vec2 vFlat;
  varying vec3 vWorld;
  #include <fog_pars_fragment>
  float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float noise( vec2 p ) {
    vec2 i = floor( p ), f = fract( p );
    vec2 u = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), u.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), u.x ), u.y );
  }
  void main() {
    float d = max( vDepth, 0.0 );
    // Smooth natural Beer-Lambert depth absorption instead of cartoon bands
    float t1 = smoothstep( 0.15, 1.6, d );
    float t2 = smoothstep( 1.2, 4.8, d );
    vec3 baseWater = mix( uShallow, uMid, t1 );
    baseWater = mix( baseWater, uDeep, t2 );

    vec2 p = vFlat;
    float camD = length( uCamPos - vWorld );
    float detailFade = 1.0 - smoothstep( 65.0, 220.0, camD );

    // Dual-layer animated capillary ripple gradient for normal perturbation
    vec2 uvA = vec2( p.x * 0.38 + uTime * 0.18, p.y * 0.85 - uTime * 0.32 );
    vec2 uvB = vec2( p.x * 0.72 - uTime * 0.14, p.y * 1.45 - uTime * 0.45 );
    float h0 = noise( uvA ) * 0.6 + noise( uvB ) * 0.4;
    float hx = noise( uvA + vec2( 0.18, 0.0 ) ) * 0.6 + noise( uvB + vec2( 0.18, 0.0 ) ) * 0.4;
    float hz = noise( uvA + vec2( 0.0, 0.18 ) ) * 0.6 + noise( uvB + vec2( 0.0, 0.18 ) ) * 0.4;

    vec3 Nbase = normalize( vWorld - uCenter );
    vec3 tangX = normalize( cross( vec3( 0.0, 0.0, 1.0 ), Nbase ) );
    vec3 tangZ = cross( Nbase, tangX );
    float rippleAmp = ( 0.24 + uRain * 0.22 ) * detailFade;
    vec3 N = normalize( Nbase + tangX * ( h0 - hx ) * rippleAmp + tangZ * ( h0 - hz ) * rippleAmp );

    vec3 V = normalize( uCamPos - vWorld );
    float NdotV = max( dot( N, V ), 0.0 );
    // Schlick Fresnel sky/horizon reflection
    float fresnel = 0.03 + 0.92 * pow( 1.0 - NdotV, 4.2 );
    vec3 col = mix( baseWater, uSkyReflect, fresnel * 0.78 );

    // Soft organic shoreline foam
    float swell = 0.5 + 0.5 * sin( uTime * 0.85 + p.x * 0.08 + noise( p * 0.2 ) * 2.5 );
    float shoreEdge = 0.16 + 0.14 * swell + ( noise( p * 1.6 + uTime * 0.25 ) - 0.5 ) * 0.12;
    float foam = ( 1.0 - smoothstep( 0.0, max( 0.06, shoreEdge ), d ) ) * 0.75;
    foam *= 0.65 + 0.35 * noise( p * 3.5 );
    col = mix( col, uFoam, clamp( foam, 0.0, 0.82 ) );

    // Crisp sun specular & soft water shimmer
    vec3 H = normalize( uSun + V );
    float specTight = pow( max( dot( N, H ), 0.0 ), 320.0 );
    float specBroad = pow( max( dot( N, H ), 0.0 ), 36.0 );
    col += uGlint * ( specTight * 1.85 + specBroad * 0.14 ) * ( 1.0 - uNight * 0.85 );

    // Night waterside lamp reflections
    float off = p.y - ( WALLZ );
    float lampCol = 1.0 - smoothstep( 0.0, 1.3 + off * 0.035, abs( fract( p.x / 15.0 + 0.5 ) - 0.5 ) * 15.0 );
    float breakUp = smoothstep( 0.32, 0.78, noise( vec2( p.x * 1.2, p.y * 2.0 - uTime * 0.85 ) ) );
    float reach = smoothstep( 0.0, 1.0, off ) * ( 1.0 - smoothstep( 3.0, 26.0, off ) );
    col += uLampGlow * lampCol * breakUp * reach * uNight * 0.85;

    // Rain droplet concentric ring shimmer
    float rainPock = smoothstep( 0.88, 0.98, noise( p * 2.8 + floor( uTime * 9.0 ) * 1.7 ) );
    col = mix( col, col * 0.82 + vec3( 0.16, 0.19, 0.22 ), uRain * 0.45 );
    col += vec3( 0.32, 0.36, 0.42 ) * rainPock * uRain * detailFade * 0.35;

    gl_FragColor = vec4( col, 1.0 );
    #include <fog_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
