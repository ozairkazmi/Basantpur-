/* eslint-disable @typescript-eslint/no-explicit-any */
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { CourierEngine } from './engineBridge';
import { GraphicsQuality } from './types';

export const PBR_LAYER = {
  ROAD_ASPHALT: 0,
  FOOTPATH_PAVERS: 1,
  BLDG_PLASTER: 2,
  BLDG_CONCRETE: 3,
  BLDG_BRICK: 4,
  WALL_STONE: 5,
  ROOF_SLATE: 6,
  METAL_CORRUGATED: 7,
  METAL_PAINTED: 8,
  GROUND_GRASS: 9,
  GROUND_SOIL: 10,
  GROUND_GRAVEL: 11,
  PUBLIC_TILES: 12,
  PUBLIC_STONE: 13,
} as const;

export const PBR_LAYER_COUNT = 14;

interface LayerAssetSpec {
  id: number;
  name: string;
  color: string;
  normal: string;
  roughness: string;
  ao?: string;
  metalness?: string;
}

const LAYER_SPECS: LayerAssetSpec[] = [
  {
    id: PBR_LAYER.ROAD_ASPHALT,
    name: 'roads_asphalt',
    color: '/textures/roads/Asphalt007_Color.jpg',
    normal: '/textures/roads/Asphalt007_NormalGL.jpg',
    roughness: '/textures/roads/Asphalt007_Roughness.jpg',
    ao: '/textures/roads/Asphalt007_AmbientOcclusion.jpg',
  },
  {
    id: PBR_LAYER.FOOTPATH_PAVERS,
    name: 'footpaths_pavers',
    color: '/textures/footpaths/stone_pavers_diff_2k.jpg',
    normal: '/textures/footpaths/stone_pavers_nor_gl_2k.jpg',
    roughness: '/textures/footpaths/stone_pavers_rough_2k.jpg',
    ao: '/textures/footpaths/stone_pavers_ao_2k.jpg',
  },
  {
    id: PBR_LAYER.BLDG_PLASTER,
    name: 'buildings_plaster',
    color: '/textures/buildings/PaintedPlaster017_Color.ktx2',
    normal: '/textures/buildings/PaintedPlaster017_NormalGL.ktx2',
    roughness: '/textures/buildings/PaintedPlaster017_Roughness.ktx2',
  },
  {
    id: PBR_LAYER.BLDG_CONCRETE,
    name: 'buildings_concrete',
    color: '/textures/buildings/Concrete033_Color.ktx2',
    normal: '/textures/buildings/Concrete033_NormalGL.ktx2',
    roughness: '/textures/buildings/Concrete033_Roughness.ktx2',
    ao: '/textures/buildings/Concrete033_AmbientOcclusion.ktx2',
  },
  {
    id: PBR_LAYER.BLDG_BRICK,
    name: 'buildings_brick',
    color: '/textures/buildings/Bricks004_Color.ktx2',
    normal: '/textures/buildings/Bricks004_NormalGL.ktx2',
    roughness: '/textures/buildings/Bricks004_Roughness.ktx2',
    ao: '/textures/buildings/Bricks004_AmbientOcclusion.ktx2',
  },
  {
    id: PBR_LAYER.WALL_STONE,
    name: 'walls_stone',
    color: '/textures/walls/rustic_stone_wall_diff_2k.jpg',
    normal: '/textures/walls/rustic_stone_wall_nor_gl_2k.jpg',
    roughness: '/textures/walls/rustic_stone_wall_rough_2k.jpg',
    ao: '/textures/walls/rustic_stone_wall_ao_2k.jpg',
  },
  {
    id: PBR_LAYER.ROOF_SLATE,
    name: 'rooftops_slate',
    color: '/textures/rooftops/roof_slates_02_diff_2k.jpg',
    normal: '/textures/rooftops/roof_slates_02_nor_gl_2k.jpg',
    roughness: '/textures/rooftops/roof_slates_02_rough_2k.jpg',
    ao: '/textures/rooftops/roof_slates_02_ao_2k.jpg',
  },
  {
    id: PBR_LAYER.METAL_CORRUGATED,
    name: 'metal_corrugated',
    color: '/textures/metal/CorrugatedSteel003_Color.ktx2',
    normal: '/textures/metal/CorrugatedSteel003_NormalGL.ktx2',
    roughness: '/textures/metal/CorrugatedSteel003_Roughness.ktx2',
    ao: '/textures/metal/CorrugatedSteel003_AmbientOcclusion.ktx2',
    metalness: '/textures/metal/CorrugatedSteel003_Metalness.ktx2',
  },
  {
    id: PBR_LAYER.METAL_PAINTED,
    name: 'metal_painted',
    color: '/textures/metal/Metal003_Color.ktx2',
    normal: '/textures/metal/Metal003_NormalGL.ktx2',
    roughness: '/textures/metal/Metal003_Roughness.ktx2',
    metalness: '/textures/metal/Metal003_Metalness.ktx2',
  },
  {
    id: PBR_LAYER.GROUND_GRASS,
    name: 'ground_grass',
    color: '/textures/ground/Grass004_Color.ktx2',
    normal: '/textures/ground/Grass004_NormalGL.ktx2',
    roughness: '/textures/ground/Grass004_Roughness.ktx2',
    ao: '/textures/ground/Grass004_AmbientOcclusion.ktx2',
  },
  {
    id: PBR_LAYER.GROUND_SOIL,
    name: 'ground_soil',
    color: '/textures/ground/Ground029_Color.ktx2',
    normal: '/textures/ground/Ground029_NormalGL.ktx2',
    roughness: '/textures/ground/Ground029_Roughness.ktx2',
    ao: '/textures/ground/Ground029_AmbientOcclusion.ktx2',
  },
  {
    id: PBR_LAYER.GROUND_GRAVEL,
    name: 'ground_gravel',
    color: '/textures/ground/Gravel015_Color.ktx2',
    normal: '/textures/ground/Gravel015_NormalGL.ktx2',
    roughness: '/textures/ground/Gravel015_Roughness.ktx2',
    ao: '/textures/ground/Gravel015_AmbientOcclusion.ktx2',
  },
  {
    id: PBR_LAYER.PUBLIC_TILES,
    name: 'public_tiles',
    color: '/textures/tiles/Tiles009_Color.jpg',
    normal: '/textures/tiles/Tiles009_NormalGL.jpg',
    roughness: '/textures/tiles/Tiles009_Roughness.jpg',
  },
  {
    id: PBR_LAYER.PUBLIC_STONE,
    name: 'public_stone',
    color: '/textures/tiles/stone_tiles_02_diff_2k.jpg',
    normal: '/textures/tiles/stone_tiles_02_nor_gl_2k.jpg',
    roughness: '/textures/tiles/stone_tiles_02_rough_2k.jpg',
    ao: '/textures/tiles/stone_tiles_02_ao_2k.jpg',
  },
];

export interface CityPbrTexturePack {
  albedoArr: any;
  normalArr: any;
  ormArr: any;
  sliceSize: number;
  isRealTextures: boolean;
  dispose: () => void;
}

export function resolveTextureSliceSize(
  quality: GraphicsQuality,
  isMobile: boolean,
  isSoftwareGl: boolean,
): number {
  if (isSoftwareGl || quality === 'low') return 256;
  if (isMobile || quality === 'medium') return 384;
  return 512;
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    promise.then(
      (val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(fallback);
        }
      },
    );
  });
}

function makeSolidDataTex(
  engine: CourierEngine,
  r: number,
  g: number,
  b: number,
  a = 255,
): any {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new engine.DataTexture(data, 1, 1, engine.RGBAFormat);
  tex.colorSpace = engine.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function configureDataArrayTex(
  engine: CourierEngine,
  data: Uint8Array,
  size: number,
  depth: number,
  colorSpace: string,
  maxAniso: number,
): any {
  const tex = new engine.THREE.DataArrayTexture(data, size, size, depth);
  tex.format = engine.RGBAFormat;
  tex.type = engine.THREE.UnsignedByteType;
  tex.wrapS = engine.RepeatWrapping;
  tex.wrapT = engine.RepeatWrapping;
  tex.minFilter = engine.LinearMipmapLinearFilter;
  tex.magFilter = engine.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.colorSpace = colorSpace;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lightweight neutral fallback DataArrayTexture set created synchronously so
 * Basantpur materials compile cleanly even before or if texture loading completes.
 */
export function createFallbackPbrTexturePack(
  engine: CourierEngine,
  maxAniso: number,
): CityPbrTexturePack {
  const size = 4;
  const totalPixels = size * size * PBR_LAYER_COUNT;
  const albedoData = new Uint8Array(totalPixels * 4);
  const normalData = new Uint8Array(totalPixels * 4);
  const ormData = new Uint8Array(totalPixels * 4);

  for (let i = 0; i < totalPixels; i++) {
    const o = i * 4;
    albedoData[o] = 200;
    albedoData[o + 1] = 200;
    albedoData[o + 2] = 200;
    albedoData[o + 3] = 255;

    normalData[o] = 128;
    normalData[o + 1] = 128;
    normalData[o + 2] = 255;
    normalData[o + 3] = 255;

    ormData[o] = 255;
    ormData[o + 1] = 204;
    ormData[o + 2] = 0;
    ormData[o + 3] = 255;
  }

  const albedoArr = configureDataArrayTex(engine, albedoData, size, PBR_LAYER_COUNT, engine.SRGBColorSpace, maxAniso);
  const normalArr = configureDataArrayTex(engine, normalData, size, PBR_LAYER_COUNT, engine.NoColorSpace, maxAniso);
  const ormArr = configureDataArrayTex(engine, ormData, size, PBR_LAYER_COUNT, engine.NoColorSpace, maxAniso);

  return {
    albedoArr,
    normalArr,
    ormArr,
    sliceSize: size,
    isRealTextures: false,
    dispose: () => {
      albedoArr.dispose?.();
      normalArr.dispose?.();
      ormArr.dispose?.();
    },
  };
}

/**
 * Loads all 55 CC0 PBR maps (2K JPG + KTX2) from `/public/textures/...`,
 * transcodes Basis/UASTC KTX2 textures locally via `/basis/`, normalizes
 * sRGB vs linear NormalGL orientation on GPU, and packs them into three
 * mipmapped hardware `sampler2DArray` textures (`uAlbedoArr`, `uNormalArr`, `uOrmArr`)
 * sized cleanly for desktop or mobile VRAM budgets.
 */
export async function loadCityPbrTexturePack(
  engine: CourierEngine,
  renderer: any,
  opts: {
    quality: GraphicsQuality;
    isMobile: boolean;
    isSoftwareGl: boolean;
    onProgress?: (fraction: number, label: string) => void;
    shouldAbort?: () => boolean;
  },
): Promise<CityPbrTexturePack> {
  const sliceSize = resolveTextureSliceSize(opts.quality, opts.isMobile, opts.isSoftwareGl);
  const maxAniso = renderer?.capabilities?.getMaxAnisotropy?.() || 4;

  const texLoader = new engine.THREE.TextureLoader();
  const ktx2Loader = new KTX2Loader();
  ktx2Loader.setTranscoderPath('/basis/');
  ktx2Loader.detectSupport(renderer);

  const loadedTextures: any[] = [];
  const loadJpgAsBitmapTexture = async (url: string, isColor: boolean): Promise<any> => {
    if (typeof createImageBitmap === 'function') {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob, {
        resizeWidth: sliceSize,
        resizeHeight: sliceSize,
        resizeQuality: 'high',
      });
      const tex = new engine.THREE.Texture(bitmap);
      tex.flipY = true;
      tex.generateMipmaps = false;
      tex.minFilter = engine.LinearFilter;
      tex.magFilter = engine.LinearFilter;
      tex.colorSpace = isColor ? engine.SRGBColorSpace : engine.NoColorSpace;
      tex.wrapS = engine.RepeatWrapping;
      tex.wrapT = engine.RepeatWrapping;
      tex.needsUpdate = true;
      const origDispose = tex.dispose.bind(tex);
      tex.dispose = () => {
        bitmap.close?.();
        origDispose();
      };
      loadedTextures.push(tex);
      return tex;
    }
    const tex = await texLoader.loadAsync(url);
    tex.generateMipmaps = false;
    tex.minFilter = engine.LinearFilter;
    tex.colorSpace = isColor ? engine.SRGBColorSpace : engine.NoColorSpace;
    tex.wrapS = engine.RepeatWrapping;
    tex.wrapT = engine.RepeatWrapping;
    loadedTextures.push(tex);
    return tex;
  };

  const loadSingleTexture = async (url: string, isColor: boolean): Promise<any> => {
    if (url.endsWith('.ktx2')) {
      const tex = await ktx2Loader.loadAsync(url);
      tex.generateMipmaps = false;
      tex.minFilter = engine.LinearFilter;
      tex.colorSpace = isColor ? engine.SRGBColorSpace : engine.NoColorSpace;
      tex.wrapS = engine.RepeatWrapping;
      tex.wrapT = engine.RepeatWrapping;
      loadedTextures.push(tex);
      return tex;
    }
    return loadJpgAsBitmapTexture(url, isColor);
  };

  // Offscreen GPU blit pipeline to unify JPG (flipY=true) and KTX2 (flipY=false),
  // resize to target sliceSize, preserve linear/sRGB accuracy, and pack [AO, Roughness, Metalness]
  const rt = new engine.THREE.WebGLRenderTarget(sliceSize, sliceSize, {
    minFilter: engine.LinearFilter,
    magFilter: engine.LinearFilter,
    format: engine.RGBAFormat,
    type: engine.THREE.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
    colorSpace: engine.NoColorSpace,
  });

  const whiteTex = makeSolidDataTex(engine, 255, 255, 255, 255);
  const blackTex = makeSolidDataTex(engine, 0, 0, 0, 255);
  const flatNormalTex = makeSolidDataTex(engine, 128, 128, 255, 255);

  const blitScene = new engine.Scene();
  const blitCam = new engine.THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const albedoBlitMat = new engine.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uMap: { value: whiteTex },
      uFlipY: { value: 0.0 },
      uEncodeSRGB: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uFlipY;
      uniform float uEncodeSRGB;
      varying vec2 vUv;
      vec3 toSRGB(vec3 lin) {
        vec3 lo = lin * 12.92;
        vec3 hi = 1.055 * pow(max(lin, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
        return mix(lo, hi, step(vec3(0.0031308), lin));
      }
      void main() {
        vec2 uv = vec2(vUv.x, uFlipY > 0.5 ? 1.0 - vUv.y : vUv.y);
        vec3 rgb = texture2D(uMap, uv).rgb;
        if (uEncodeSRGB > 0.5) rgb = toSRGB(rgb);
        gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);
      }
    `,
  });

  const normalBlitMat = new engine.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uMap: { value: flatNormalTex },
      uFlipY: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uFlipY;
      varying vec2 vUv;
      void main() {
        vec2 uv = vec2(vUv.x, uFlipY > 0.5 ? 1.0 - vUv.y : vUv.y);
        vec3 n = texture2D(uMap, uv).rgb;
        gl_FragColor = vec4(clamp(n, 0.0, 1.0), 1.0);
      }
    `,
  });

  const ormBlitMat = new engine.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uAo: { value: whiteTex },
      uRough: { value: whiteTex },
      uMetal: { value: blackTex },
      uFlipAo: { value: 0.0 },
      uFlipRough: { value: 0.0 },
      uFlipMetal: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uAo;
      uniform sampler2D uRough;
      uniform sampler2D uMetal;
      uniform float uFlipAo;
      uniform float uFlipRough;
      uniform float uFlipMetal;
      varying vec2 vUv;
      void main() {
        float ao = texture2D(uAo, vec2(vUv.x, uFlipAo > 0.5 ? 1.0 - vUv.y : vUv.y)).r;
        float rough = texture2D(uRough, vec2(vUv.x, uFlipRough > 0.5 ? 1.0 - vUv.y : vUv.y)).r;
        float metal = texture2D(uMetal, vec2(vUv.x, uFlipMetal > 0.5 ? 1.0 - vUv.y : vUv.y)).r;
        gl_FragColor = vec4(clamp(ao, 0.0, 1.0), clamp(rough, 0.0, 1.0), clamp(metal, 0.0, 1.0), 1.0);
      }
    `,
  });

  const quadGeo = new engine.PlaneGeometry(2, 2);
  const quadMesh = new engine.Mesh(quadGeo, albedoBlitMat);
  quadMesh.frustumCulled = false;
  blitScene.add(quadMesh);

  const sliceBytes = sliceSize * sliceSize * 4;
  const albedoBuffer = new Uint8Array(sliceBytes * PBR_LAYER_COUNT);
  const normalBuffer = new Uint8Array(sliceBytes * PBR_LAYER_COUNT);
  const ormBuffer = new Uint8Array(sliceBytes * PBR_LAYER_COUNT);
  const sliceScratch = new Uint8Array(sliceBytes);

  const loadLayerMaps = (spec: LayerAssetSpec) =>
    Promise.all([
      withTimeout(loadSingleTexture(spec.color, true), 15000, whiteTex),
      withTimeout(loadSingleTexture(spec.normal, false), 15000, flatNormalTex),
      withTimeout(loadSingleTexture(spec.roughness, false), 15000, whiteTex),
      spec.ao ? withTimeout(loadSingleTexture(spec.ao, false), 15000, whiteTex) : Promise.resolve(whiteTex),
      spec.metalness ? withTimeout(loadSingleTexture(spec.metalness, false), 15000, blackTex) : Promise.resolve(blackTex),
    ]);

  try {
    // Load texture layers in parallel batches of 4 so network & Basis transcoding overlap cleanly
    const batchSize = 4;
    for (let b = 0; b < LAYER_SPECS.length; b += batchSize) {
      if (opts.shouldAbort?.()) break;
      const batch = LAYER_SPECS.slice(b, b + batchSize);
      const batchResults = await Promise.all(batch.map((spec) => loadLayerMaps(spec)));

      for (let j = 0; j < batch.length; j++) {
        if (opts.shouldAbort?.()) break;
        const spec = batch[j];
        const [colorTex, normalTex, roughTex, aoTex, metalTex] = batchResults[j];
        opts.onProgress?.((b + j) / LAYER_SPECS.length, `Loading ${spec.name.replace('_', ' ')} PBR maps...`);

        const prevTarget = renderer.getRenderTarget();
        const prevAutoClear = renderer.autoClear;
        const offset = spec.id * sliceBytes;
        try {
          renderer.autoClear = false;
          renderer.setRenderTarget(rt);

          // 1. Albedo slice (sRGB bytes)
          quadMesh.material = albedoBlitMat;
          albedoBlitMat.uniforms.uMap.value = colorTex;
          albedoBlitMat.uniforms.uFlipY.value = colorTex.flipY === false ? 1.0 : 0.0;
          albedoBlitMat.uniforms.uEncodeSRGB.value = colorTex.colorSpace === engine.SRGBColorSpace ? 1.0 : 0.0;
          renderer.render(blitScene, blitCam);
          renderer.readRenderTargetPixels(rt, 0, 0, sliceSize, sliceSize, sliceScratch);
          albedoBuffer.set(sliceScratch, offset);

          // 2. NormalGL slice (linear tangent-space normal)
          quadMesh.material = normalBlitMat;
          normalBlitMat.uniforms.uMap.value = normalTex;
          normalBlitMat.uniforms.uFlipY.value = normalTex.flipY === false ? 1.0 : 0.0;
          renderer.render(blitScene, blitCam);
          renderer.readRenderTargetPixels(rt, 0, 0, sliceSize, sliceSize, sliceScratch);
          normalBuffer.set(sliceScratch, offset);

          // 3. ORM slice ([AO, Roughness, Metalness, 255])
          quadMesh.material = ormBlitMat;
          ormBlitMat.uniforms.uAo.value = aoTex;
          ormBlitMat.uniforms.uRough.value = roughTex;
          ormBlitMat.uniforms.uMetal.value = metalTex;
          ormBlitMat.uniforms.uFlipAo.value = aoTex.flipY === false ? 1.0 : 0.0;
          ormBlitMat.uniforms.uFlipRough.value = roughTex.flipY === false ? 1.0 : 0.0;
          ormBlitMat.uniforms.uFlipMetal.value = metalTex.flipY === false ? 1.0 : 0.0;
          renderer.render(blitScene, blitCam);
          renderer.readRenderTargetPixels(rt, 0, 0, sliceSize, sliceSize, sliceScratch);
          ormBuffer.set(sliceScratch, offset);
        } finally {
          renderer.setRenderTarget(prevTarget);
          renderer.autoClear = prevAutoClear;
        }

        // Release decoded source textures immediately after packing into array buffer
        for (const t of [colorTex, normalTex, roughTex, aoTex, metalTex]) {
          if (t !== whiteTex && t !== blackTex && t !== flatNormalTex) {
            t.dispose?.();
          }
        }

        // Yield between GPU slice bakes so active rendering & input remain fluid
        await new Promise<void>((r) => setTimeout(r, 0));
      }
    }
  } finally {
    for (const t of loadedTextures) t?.dispose?.();
    whiteTex.dispose?.();
    blackTex.dispose?.();
    flatNormalTex.dispose?.();
    quadGeo.dispose?.();
    albedoBlitMat.dispose?.();
    normalBlitMat.dispose?.();
    ormBlitMat.dispose?.();
    rt.dispose?.();
    ktx2Loader.dispose?.();
  }

  const albedoArr = configureDataArrayTex(
    engine,
    albedoBuffer,
    sliceSize,
    PBR_LAYER_COUNT,
    engine.SRGBColorSpace,
    maxAniso,
  );
  const normalArr = configureDataArrayTex(
    engine,
    normalBuffer,
    sliceSize,
    PBR_LAYER_COUNT,
    engine.NoColorSpace,
    maxAniso,
  );
  const ormArr = configureDataArrayTex(
    engine,
    ormBuffer,
    sliceSize,
    PBR_LAYER_COUNT,
    engine.NoColorSpace,
    maxAniso,
  );

  return {
    albedoArr,
    normalArr,
    ormArr,
    sliceSize,
    isRealTextures: true,
    dispose: () => {
      albedoArr.dispose?.();
      normalArr.dispose?.();
      ormArr.dispose?.();
    },
  };
}
