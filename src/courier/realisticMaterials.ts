/* eslint-disable @typescript-eslint/no-explicit-any */
import { CityPbrTexturePack } from './cityTextures';
import { CourierEngine } from './engineBridge';

export interface OutdoorEnvMaps {
  day: any;
  dusk: any;
  night: any;
  dispose: () => void;
}

/**
 * Generates three procedural outdoor PMREM environment maps (day, dusk, night)
 * from a lightweight procedural sky/sun/ground sphere scene so glass windows,
 * vehicle paint, wet streets, and metallic trims show realistic reflections.
 */
export function createOutdoorEnvMaps(engine: CourierEngine, renderer: any): OutdoorEnvMaps {
  const pmrem = new engine.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader?.();

  const buildFromSpec = (spec: {
    zenith: number;
    horizon: number;
    ground: number;
    sunColor: number;
    sunPower: number;
    sunDir: [number, number, number];
  }) => {
    const envScene = new engine.Scene();
    const mat = new engine.ShaderMaterial({
      side: engine.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new engine.Color(spec.zenith) },
        uHorizon: { value: new engine.Color(spec.horizon) },
        uGround: { value: new engine.Color(spec.ground) },
        uSunCol: { value: new engine.Color(spec.sunColor) },
        uSunDir: { value: new engine.Vector3(...spec.sunDir).normalize() },
        uSunPow: { value: spec.sunPower },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith, uHorizon, uGround, uSunCol, uSunDir;
        uniform float uSunPow;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 sky = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55));
          vec3 col = h >= 0.0
            ? sky
            : mix(uHorizon * 0.82, uGround, smoothstep(0.0, -0.45, h));
          float sd = max(dot(d, uSunDir), 0.0);
          col += uSunCol * (pow(sd, 12.0) * 0.45 + pow(sd, 96.0) * 2.2) * uSunPow;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sphere = new engine.Mesh(new engine.SphereGeometry(10, 24, 14), mat);
    envScene.add(sphere);
    const rt = pmrem.fromScene(envScene, 0.04);
    sphere.geometry.dispose();
    mat.dispose();
    return rt;
  };

  const dayRt = buildFromSpec({
    zenith: 0x4578b4,
    horizon: 0xdce4ee,
    ground: 0x4f463e,
    sunColor: 0xfff1d6,
    sunPower: 1.35,
    sunDir: [0.42, 0.48, 0.77],
  });
  const duskRt = buildFromSpec({
    zenith: 0x263569,
    horizon: 0xe29274,
    ground: 0x3b2f2d,
    sunColor: 0xffa06a,
    sunPower: 1.15,
    sunDir: [0.35, 0.16, 0.92],
  });
  const nightRt = buildFromSpec({
    zenith: 0x0c1434,
    horizon: 0x293056,
    ground: 0x151520,
    sunColor: 0x90a8ec,
    sunPower: 0.45,
    sunDir: [-0.65, 0.62, -0.44],
  });

  pmrem.dispose();

  return {
    day: dayRt.texture,
    dusk: duskRt.texture,
    night: nightRt.texture,
    dispose: () => {
      dayRt.dispose();
      duskRt.dispose();
      nightRt.dispose();
    },
  };
}

/**
 * Builds a PBR MeshStandardMaterial extended via `onBeforeCompile` for Basantpur's
 * packed chunk geometry (`color` & `glow` vertex attributes + spherical planet coordinates).
 *
 * Samples real downloaded CC0 PBR texture maps (Base Color, NormalGL, Roughness, AO, Metalness)
 * packed into 3 WebGL2 `sampler2DArray` textures (`uAlbedoArr`, `uNormalArr`, `uOrmArr`) across:
 *   0: Roads (Asphalt007)
 *   1: Footpaths (stone_pavers)
 *   2: Buildings - Painted Plaster (PaintedPlaster003)
 *   3: Buildings / Rooftops - Concrete (Concrete033)
 *   4: Buildings / Walls - Brick (Bricks004)
 *   5: Walls - Stone Masonry (rustic_stone_wall)
 *   6: Rooftops - Slate/Tile (roof_slates_02)
 *   7: Metal - Corrugated Shutters & Tin (CorrugatedSteel003)
 *   8: Metal - Gates & Railings (PaintedMetal009)
 *   9: Ground - Grass (Grass004)
 *  10: Ground - Soil/Earth (Ground037)
 *  11: Ground - Gravel/Ballast (Gravel015)
 *  12: Public Surfaces - Tiles (Tiles031)
 *  13: Public Surfaces - Stone Plazas (stone_tiles_02)
 */
export function createRealisticCityMaterial(
  engine: CourierEngine,
  opts: {
    bucket: string;
    map?: any;
    pbrPack: CityPbrTexturePack;
    isMobile: boolean;
    signGlow?: boolean;
  },
): any {
  const isSign = opts.bucket.startsWith('sign') || Boolean(opts.signGlow);
  const isNoshadow = opts.bucket === 'noshadow';
  const isSoftTerrain = opts.bucket === 'soft';

  const mat = new engine.MeshStandardMaterial({
    color: new engine.Color(0xffffff),
    map: opts.map || null,
    vertexColors: true,
    roughness: isSign ? 0.38 : isNoshadow ? 0.56 : 0.78,
    metalness: isSign ? 0.08 : isNoshadow ? 0.25 : 0.04,
    envMapIntensity: isSign ? 0.9 : 0.85,
  });

  mat.userData.pbrUniforms = {
    uAlbedoArr: { value: opts.pbrPack.albedoArr },
    uNormalArr: { value: opts.pbrPack.normalArr },
    uOrmArr: { value: opts.pbrPack.ormArr },
  };

  const planetR = engine.PLANET_RADIUS.toFixed(1);
  const cacheKey = `cc-realpbr-${isSign ? 'sign' : opts.bucket}-${opts.isMobile ? 'm' : 'd'}`;
  mat.customProgramCacheKey = () => cacheKey;

  mat.onBeforeCompile = (shader: any) => {
    Object.assign(shader.uniforms, engine.sharedUniforms, mat.userData.pbrUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 glow;
        varying vec3 vGlow;
        varying float vUpness;
        varying vec3 vCityCoord;
        varying vec3 vCityNormal;
        varying vec3 vPlanetEast;
        varying vec3 vPlanetNorth;
        varying vec3 vPlanetUp;`,
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        #ifdef USE_COLOR
          vColor.rgb *= vColor.rgb;
        #endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGlow = glow * glow;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        {
          vec4 ccWp = modelMatrix * vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            ccWp = modelMatrix * instanceMatrix * vec4( transformed, 1.0 );
          #endif
          vec3 radial = ccWp.xyz - vec3( 0.0, -${planetR}, 0.0 );
          float radialLen = length( radial );
          vec3 upDir = radial / max( radialLen, 0.001 );
          vec3 eastDir = normalize( cross( upDir, vec3( 0.0, 0.0, 1.0 ) ) );
          vec3 northDir = normalize( cross( eastDir, upDir ) );
          vec3 wNorm = normalize( mat3( modelMatrix ) * objectNormal );
          vUpness = dot( wNorm, upDir );
          vCityNormal = vec3( dot( wNorm, eastDir ), dot( wNorm, upDir ), dot( wNorm, northDir ) );
          vPlanetEast = eastDir;
          vPlanetUp = upDir;
          vPlanetNorth = northDir;
          float latAngle = atan( ccWp.z, max( 1.0, ccWp.y + ${planetR} ) );
          float lonAngle = atan( ccWp.x, max( 1.0, length( ccWp.xy + vec2( 0.0, ${planetR} ) ) ) );
          vCityCoord = vec3( lonAngle * ${planetR}, radialLen - ${planetR}, latAngle * ${planetR} );
        }`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNight, uGlowGain, uRain;
        uniform sampler2DArray uAlbedoArr;
        uniform sampler2DArray uNormalArr;
        uniform sampler2DArray uOrmArr;
        varying vec3 vGlow;
        varying float vUpness;
        varying vec3 vCityCoord;
        varying vec3 vCityNormal;
        varying vec3 vPlanetEast;
        varying vec3 vPlanetNorth;
        varying vec3 vPlanetUp;

        vec4 samplePbrTriplanar( sampler2DArray arr, vec2 uv, float layer ) {
          return texture( arr, vec3( uv, layer ) );
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Calibrate color saturation slightly so bright base hues sit naturally under sunlight
        float baseLuma = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
        diffuseColor.rgb = mix( vec3( baseLuma ), diffuseColor.rgb, 0.90 );

        float viewDist = length( vViewPosition );
        float nearDetail = 1.0 - smoothstep( 42.0, ${opts.isMobile ? '95.0' : '155.0'}, viewDist );
        float macroBlend = 1.0 - smoothstep( 65.0, ${opts.isMobile ? '130.0' : '220.0'}, viewDist );

        vec3 nLocal = normalize( vCityNormal );
        vec3 absN = abs( nLocal );

        // Right-handed oriented triplanar UVs in Basantpur metric surface space (1 unit = 1 meter)
        vec2 metricUV;
        vec3 tWorld;
        vec3 bWorld;
        if ( absN.y > 0.6 ) {
          metricUV = vec2( vCityCoord.x, -vCityCoord.z );
          tWorld = vPlanetEast;
          bWorld = -vPlanetNorth;
        } else if ( absN.x > absN.z ) {
          float s = nLocal.x >= 0.0 ? -1.0 : 1.0;
          metricUV = vec2( s * vCityCoord.z, vCityCoord.y );
          tWorld = s * vPlanetNorth;
          bWorld = vPlanetUp;
        } else {
          float s = nLocal.z >= 0.0 ? 1.0 : -1.0;
          metricUV = vec2( s * vCityCoord.x, vCityCoord.y );
          tWorld = s * vPlanetEast;
          bWorld = vPlanetUp;
        }

        // Color & geometry cues for Basantpur surface classification
        float maxC = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
        float minC = min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) );
        float chroma = maxC - minC;
        float glowSum = dot( vGlow, vec3( 1.0 ) );
        float heightY = vCityCoord.y;

        float isUpward = smoothstep( 0.68, 0.88, vUpness );
        float isWall = 1.0 - smoothstep( 0.35, 0.65, abs( vUpness ) );
        float isElevated = smoothstep( 1.9, 3.0, heightY );
        float isGroundZone = 1.0 - smoothstep( 0.8, 2.2, heightY );
        float isGlass = ${isSign ? '0.0' : 'smoothstep( 0.04, 0.22, glowSum ) * ( 1.0 - isUpward )'};

        // Botanical foliage & grass (strict chlorophyll signature: excludes mint/seaGreen/pistachio/rail paint)
        float greenExcess = diffuseColor.g - max( diffuseColor.r, diffuseColor.b );
        float isFoliage = smoothstep( 0.10, 0.16, greenExcess )
          * smoothstep( 1.75, 2.55, diffuseColor.g / max( 0.012, diffuseColor.b ) )
          * ( 1.0 - smoothstep( 0.72, 0.90, diffuseColor.r / max( 0.015, diffuseColor.g ) ) )
          * smoothstep( 0.05, 0.13, diffuseColor.g );

        // Road & lane markings (cool/neutral dark tarmac + road white/yellow lines near ground)
        float warmRB = max( 0.0, diffuseColor.r - diffuseColor.b );
        float isAsphalt = isUpward * isGroundZone
          * ( 1.0 - smoothstep( 0.18, 0.27, baseLuma ) )
          * ( 1.0 - smoothstep( 0.035, 0.085, warmRB ) )
          * ( 1.0 - smoothstep( 0.06, 0.12, chroma ) )
          * ( 1.0 - isFoliage );
        float isRoadStripe = isUpward * isGroundZone * smoothstep( 0.65, 0.85, baseLuma ) * ( 1.0 - isFoliage );

        // Warm brick / terracotta (strong red over green & blue)
        float warmRed = diffuseColor.r - max( diffuseColor.g * 1.15, diffuseColor.b * 1.35 );
        float isBrick = smoothstep( 0.04, 0.15, warmRed ) * ( 1.0 - isFoliage ) * ( 1.0 - isGlass );

        // Metal detection (corrugated shutters/tin roofs vs railings/grills)
        float coolTint = ( diffuseColor.b + diffuseColor.g ) * 0.5 - diffuseColor.r;
        float isShutterHint = smoothstep( 0.22, 0.36, baseLuma ) * ( 1.0 - smoothstep( 0.44, 0.58, baseLuma ) ) * ( 1.0 - smoothstep( 0.015, 0.055, chroma ) );
        float isDarkGrill = ( 1.0 - smoothstep( 0.03, 0.085, baseLuma ) ) * ( 1.0 - isUpward );
        float isCorrugatedMetal = isShutterHint * isWall * ( 1.0 - isBrick ) * 0.85
          + smoothstep( 0.01, 0.045, coolTint ) * isElevated * isUpward * 0.75;
        isCorrugatedMetal = clamp( isCorrugatedMetal * ( 1.0 - isFoliage ) * ( 1.0 - isGlass ) * ( 1.0 - isAsphalt ), 0.0, 1.0 );
        float isPaintedMetal = clamp( ( isDarkGrill + ${isNoshadow ? '( 1.0 - isUpward ) * 0.45' : '0.0'} ) * ( 1.0 - isFoliage ) * ( 1.0 - isGlass ) * ( 1.0 - isAsphalt ) * ( 1.0 - isCorrugatedMetal ), 0.0, 1.0 );

        // Ground (soil, earth, sand, gravel) — deeper warm ratio b/r < 0.54 (excludes sandstone footpaths b/r >= 0.58)
        float bOverR = diffuseColor.b / max( 0.02, diffuseColor.r );
        float isFootpathElev = step( 0.14, heightY ) * ( 1.0 - step( 0.42, heightY ) ) * smoothstep( 0.94, 0.99, vUpness );
        float isSoilOrGravel = ${isSoftTerrain ? '1.0' : 'isUpward * isGroundZone * ( 1.0 - isFootpathElev * smoothstep( 0.52, 0.60, bOverR ) )'}
          * ( 1.0 - isAsphalt ) * ( 1.0 - isRoadStripe ) * ( 1.0 - isFoliage )
          * smoothstep( 0.12, 0.24, warmRB )
          * ( 1.0 - smoothstep( 0.50, 0.60, bOverR ) )
          * smoothstep( 0.12, 0.32, baseLuma )
          * ( 1.0 - smoothstep( 0.64, 0.78, baseLuma ) );

        // Decide discrete primary PBR layer + metric scale (meters per repeat)
        float pbrLayer = 2.0; // Default: BLDG_PLASTER (PaintedPlaster003)
        float tileMeters = 4.8;
        float albedoMixWeight = 0.22; // How strongly texture natural color overrides vertex color vs modulates it
        float normWeight = 0.65;

        if ( isGlass > 0.5 ) {
          pbrLayer = 3.0;
          tileMeters = 5.0;
          albedoMixWeight = 0.0;
          normWeight = 0.05;
        } else if ( isFoliage > 0.45 ) {
          pbrLayer = 9.0; // GROUND_GRASS (Grass004)
          tileMeters = 3.8;
          albedoMixWeight = 0.42;
          normWeight = 0.75;
        } else if ( isAsphalt > 0.45 || isRoadStripe > 0.55 ) {
          pbrLayer = 0.0; // ROAD_ASPHALT (Asphalt007)
          tileMeters = 4.6;
          albedoMixWeight = isRoadStripe > 0.55 ? 0.10 : 0.78;
          normWeight = 0.92;
        } else if ( isPaintedMetal > 0.48 ) {
          pbrLayer = 8.0; // METAL_PAINTED (PaintedMetal009)
          tileMeters = 2.6;
          albedoMixWeight = 0.28;
          normWeight = 0.75;
        } else if ( isCorrugatedMetal > 0.48 ) {
          pbrLayer = 7.0; // METAL_CORRUGATED (CorrugatedSteel003)
          tileMeters = 1.8;
          albedoMixWeight = 0.50;
          normWeight = 0.95;
        } else if ( isUpward > 0.5 ) {
          if ( isElevated > 0.5 ) {
            // Rooftops: slate/terracotta pitched roofs vs flat concrete terraces
            if ( isBrick > 0.4 || warmRed > 0.025 ) {
              pbrLayer = 6.0; // ROOF_SLATE (roof_slates_02)
              tileMeters = 3.2;
              albedoMixWeight = 0.52;
              normWeight = 0.90;
            } else {
              pbrLayer = 3.0; // BLDG_CONCRETE (Concrete033)
              tileMeters = 4.8;
              albedoMixWeight = 0.46;
              normWeight = 0.80;
            }
          } else if ( isSoilOrGravel > 0.48 ) {
            // Soil vs Gravel by chroma/grain
            if ( chroma < 0.11 || baseLuma < 0.25 ) {
              pbrLayer = 11.0; // GROUND_GRAVEL (Gravel015)
              tileMeters = 3.6;
              albedoMixWeight = 0.55;
              normWeight = 0.90;
            } else {
              pbrLayer = 10.0; // GROUND_SOIL (Ground037)
              tileMeters = 4.0;
              albedoMixWeight = 0.52;
              normWeight = 0.85;
            }
          } else if ( baseLuma > 0.56 && chroma < 0.11 ) {
            pbrLayer = 12.0; // PUBLIC_TILES (Tiles031)
            tileMeters = 2.2;
            albedoMixWeight = 0.44;
            normWeight = 0.85;
          } else if ( chroma < 0.12 && baseLuma >= 0.26 && baseLuma <= 0.56 ) {
            pbrLayer = 13.0; // PUBLIC_STONE (stone_tiles_02)
            tileMeters = 3.0;
            albedoMixWeight = 0.48;
            normWeight = 0.90;
          } else {
            pbrLayer = 1.0; // FOOTPATH_PAVERS (stone_pavers)
            tileMeters = 2.6;
            albedoMixWeight = 0.42;
            normWeight = 0.92;
          }
        } else {
          // Walls & vertical facades: Brick vs Stone Masonry vs Concrete vs Painted Plaster
          if ( isBrick > 0.45 ) {
            pbrLayer = 4.0; // BLDG_BRICK (Bricks004)
            tileMeters = 2.6;
            albedoMixWeight = 0.52;
            normWeight = 0.95;
          } else if ( chroma < 0.065 && baseLuma > 0.20 && baseLuma < 0.56 ) {
            // Stone masonry compound/heritage walls vs raw concrete columns
            pbrLayer = baseLuma > 0.36 ? 5.0 : 3.0; // WALL_STONE or BLDG_CONCRETE
            tileMeters = pbrLayer > 4.5 ? 3.2 : 4.6;
            albedoMixWeight = 0.46;
            normWeight = 0.88;
          } else {
            pbrLayer = 2.0; // BLDG_PLASTER (PaintedPlaster017)
            tileMeters = 3.8;
            albedoMixWeight = 0.16; // Keep authentic vibrant Indian facade colors with crisp plaster relief
            normWeight = 0.42;
          }
        }

        vec2 pbrUV = metricUV / tileMeters;
        vec4 texAlbedo4 = samplePbrTriplanar( uAlbedoArr, pbrUV, pbrLayer );
        vec4 texOrm4 = samplePbrTriplanar( uOrmArr, pbrUV, pbrLayer );
        vec3 texAlbedo = texAlbedo4.rgb;

        // Low-frequency macro pass breaks tiling repetition over long roads & large plazas
        float macroFactor = 1.0;
        if ( macroBlend > 0.02 ) {
          vec2 macroUV = pbrUV * 0.23 + vec2( 0.37, 0.71 );
          vec3 macroCol = samplePbrTriplanar( uAlbedoArr, macroUV, pbrLayer ).rgb;
          float macroLuma = dot( macroCol, vec3( 0.2126, 0.7152, 0.0722 ) );
          macroFactor = mix( 1.0, clamp( 0.88 + macroLuma * 0.24, 0.86, 1.10 ), macroBlend * 0.65 );
        }

        // Detail-normalized albedo modulation + calibrated reflectance matching
        float texLuma = dot( texAlbedo, vec3( 0.2126, 0.7152, 0.0722 ) );
        vec3 texDetail = clamp( texAlbedo / max( 0.14, texLuma ), vec3( 0.54 ), vec3( 1.54 ) );
        vec3 modulatedColor = diffuseColor.rgb * mix( vec3( 1.0 ), texDetail, 0.88 );
        float targetScale = clamp( baseLuma / max( 0.12, texLuma ), 0.70, 2.25 );
        vec3 matchedPbr = texAlbedo * mix( vec3( targetScale ), diffuseColor.rgb / max( 0.12, texLuma ), 0.45 );
        if ( pbrLayer < 0.5 && isRoadStripe < 0.55 ) {
          // Authentic dark Indian asphalt reflectance (~0.09 - 0.13 linear)
          matchedPbr = texAlbedo * 0.54;
        }
        vec3 finalSurfaceCol = mix( modulatedColor, matchedPbr, albedoMixWeight ) * macroFactor;

        // Subtle weathering near ground contact on building facades
        float baseWeather = smoothstep( 0.0, 1.35, max( 0.0, heightY ) );
        finalSurfaceCol *= mix( vec3( 1.0 ), vec3( mix( 0.86, 1.0, baseWeather ) ), isWall * ( 1.0 - isFoliage ) * ( 1.0 - isGlass ) );

        diffuseColor.rgb = mix( diffuseColor.rgb, finalSurfaceCol, ${isSign ? '0.18' : '0.94'} );

        // Architectural glass tint (reflects sky by day, glows warmly at night)
        vec3 tintedGlass = mix( diffuseColor.rgb * 0.36, vec3( 0.07, 0.11, 0.16 ), 0.68 );
        diffuseColor.rgb = mix( diffuseColor.rgb, tintedGlass, isGlass * ( 1.0 - uNight * 0.65 ) );

        // Rain wets horizontal tarmac, footpaths, tiles & rooftops
        float wetK = uRain * smoothstep( 0.55, 0.92, vUpness );
        float puddleMask = smoothstep( 0.48, 0.78, 1.0 - texOrm4.r ) * wetK;
        diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.58, 0.62, 0.70 ), wetK * 0.72 + puddleMask * 0.22 );`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          // Use real calibrated PBR roughness from uOrmArr.g
          float realRough = clamp( texOrm4.g, 0.18, 0.98 );
          float targetRough = mix( roughnessFactor, realRough, ${isSign ? '0.25' : '0.88'} );
          targetRough = mix( targetRough, 0.08, isGlass );
          float puddleRough = mix( 0.26, 0.09, puddleMask );
          targetRough = mix( targetRough, puddleRough, wetK * ( 1.0 - isFoliage ) );
          roughnessFactor = clamp( targetRough, 0.06, 0.96 );
        }`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        {
          float realMetal = clamp( texOrm4.b, 0.0, 1.0 );
          float metalWeight = clamp( max( isCorrugatedMetal, isPaintedMetal ), 0.0, 1.0 );
          metalnessFactor = mix( metalnessFactor, max( 0.22, realMetal ), metalWeight );
          metalnessFactor = mix( metalnessFactor, 0.22, isGlass );
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if ( nearDetail > 0.02 && normWeight > 0.01 ) {
          vec3 mapN = samplePbrTriplanar( uNormalArr, pbrUV, pbrLayer ).xyz * 2.0 - 1.0;
          float effectiveStrength = normWeight * nearDetail * ( 1.0 - wetK * 0.65 );
          vec3 tView = normalize( mat3( viewMatrix ) * tWorld );
          vec3 bView = normalize( mat3( viewMatrix ) * bWorld );
          normal = normalize( normal + ( tView * mapN.x + bView * mapN.y ) * effectiveStrength );
        }`,
      )
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        {
          float skyVisAO = 0.75 + 0.25 * smoothstep( -0.85, 0.85, vUpness );
          float contactAO = 1.0 - 0.16 * ( 1.0 - smoothstep( 0.0, 0.85, max( 0.0, vCityCoord.y ) ) ) * isWall;
          float texAO = mix( 0.52, 1.0, clamp( texOrm4.r, 0.0, 1.0 ) );
          float cityAO = skyVisAO * contactAO * mix( 1.0, texAO, nearDetail * 0.85 );
          reflectedLight.indirectDiffuse *= cityAO;
          #ifdef USE_ENVMAP
            reflectedLight.indirectSpecular *= mix( 0.65, 1.0, cityAO );
          #endif
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        ${
          isSign
            ? 'totalEmissiveRadiance += vGlow * diffuseColor.rgb * uNight * uGlowGain * 1.45;'
            : 'totalEmissiveRadiance += vGlow * uNight * uGlowGain * 1.25;'
        }`,
      );
  };

  return mat;
}

/**
 * Updates PBR texture uniforms across all city materials when real textures finish loading
 * or when graphics quality changes.
 */
export function bindCityPbrPack(
  cityChunks: any,
  cityGroup: any,
  pbrPack: CityPbrTexturePack,
): void {
  const applyToMat = (mat: any) => {
    const u = mat?.userData?.pbrUniforms;
    if (!u) return;
    u.uAlbedoArr.value = pbrPack.albedoArr;
    u.uNormalArr.value = pbrPack.normalArr;
    u.uOrmArr.value = pbrPack.ormArr;
  };

  if (cityChunks?.list) {
    for (const entry of cityChunks.list) {
      if (entry?.mesh?.material) applyToMat(entry.mesh.material);
    }
  } else if (cityGroup) {
    cityGroup.traverse?.((node: any) => {
      if (node?.isMesh && node.material) applyToMat(node.material);
    });
  }
}

/**
 * Upgrades all city chunk meshes (buildings, roads, sidewalks, walls, rooftops, metal, ground, tiles)
 * and extra animated city objects from flat cel-shading to realistic calibrated PBR materials
 * without changing any geometry, positions, UV mappings, or layout.
 */
export function upgradeCityMaterials(
  engine: CourierEngine,
  cityChunks: any,
  cityGroup: any,
  extraObjects: any[],
  pbrPack: CityPbrTexturePack,
  isMobile: boolean,
): void {
  const matCache = new Map<string, any>();

  const getPbrForBucket = (bucket: string, origMat: any): any => {
    const mapId = origMat?.map?.uuid || 'nomap';
    const key = `${bucket}|${mapId}`;
    if (matCache.has(key)) return matCache.get(key);
    const pbr = createRealisticCityMaterial(engine, {
      bucket,
      map: origMat?.map || null,
      pbrPack,
      isMobile,
      signGlow: bucket.startsWith('sign'),
    });
    if (origMat?.map) {
      origMat.map.colorSpace = engine.SRGBColorSpace;
      origMat.map.needsUpdate = true;
    }
    matCache.set(key, pbr);
    return pbr;
  };

  if (cityChunks?.list) {
    for (const entry of cityChunks.list) {
      const mesh = entry.mesh;
      const bucket: string = entry.bucket || 'cel';
      if (!mesh || bucket === 'pool') continue;

      mesh.material = getPbrForBucket(bucket, mesh.material);
      if (bucket === 'soft') {
        mesh.receiveShadow = true;
      }
      if (isMobile && entry.lod > 0) {
        entry.lod *= 0.85;
      }
    }
  } else if (cityGroup) {
    cityGroup.traverse?.((node: any) => {
      if (!node?.isMesh) return;
      const name: string = node.name || '';
      if (name.includes('-pool-')) return;
      const bucket = name.includes('-sign')
        ? 'sign'
        : name.includes('-soft-')
        ? 'soft'
        : name.includes('-noshadow-')
        ? 'noshadow'
        : 'cel';
      node.material = getPbrForBucket(bucket, node.material);
    });
  }

  // Upgrade standalone extra objects (boats, trains, dynamic landmarks)
  const extraCache = new Map<any, any>();
  const upgradeStandaloneMat = (orig: any): any => {
    if (!orig) return orig;
    if (orig.isMeshStandardMaterial || orig.isMeshPhysicalMaterial) return orig;
    if (!orig.isMeshToonMaterial && !orig.isMeshLambertMaterial) return orig;
    if (extraCache.has(orig)) return extraCache.get(orig);

    const std = new engine.MeshStandardMaterial({
      color: orig.color ? orig.color.clone() : new engine.Color(0xffffff),
      map: orig.map || null,
      vertexColors: Boolean(orig.vertexColors),
      transparent: Boolean(orig.transparent),
      opacity: typeof orig.opacity === 'number' ? orig.opacity : 1,
      alphaTest: orig.alphaTest || 0,
      side: orig.side ?? 0,
      emissive: orig.emissive ? orig.emissive.clone() : new engine.Color(0x000000),
      emissiveIntensity: orig.emissiveIntensity ?? 1,
      roughness: 0.56,
      metalness: 0.14,
      envMapIntensity: 0.9,
    });
    if (orig.map) {
      orig.map.colorSpace = engine.SRGBColorSpace;
      orig.map.needsUpdate = true;
    }
    extraCache.set(orig, std);
    return std;
  };

  for (const obj of extraObjects) {
    obj?.traverse?.((node: any) => {
      if (!node?.isMesh) return;
      if (Array.isArray(node.material)) {
        node.material = node.material.map(upgradeStandaloneMat);
      } else {
        node.material = upgradeStandaloneMat(node.material);
      }
      node.castShadow = true;
      node.receiveShadow = true;
    });
  }
}

/**
 * Tight per-frame shadow-caster LOD: only chunks close to the shadow frustum center
 * cast directional shadows, drastically reducing shadow-pass vertex work on mobile & desktop.
 */
export function updateCityShadowLOD(
  cityChunks: any,
  targetDirFromCenter: any,
  planetRadius: number,
  maxShadowArcMeters = 68,
): void {
  if (!cityChunks?.list) return;
  const maxAngle = maxShadowArcMeters / planetRadius;
  const list = cityChunks.list;
  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    const bucket = entry.bucket;
    if (bucket === 'noshadow' || bucket === 'pool' || bucket.startsWith('sign')) {
      continue;
    }
    const mesh = entry.mesh;
    if (!mesh.visible) {
      mesh.castShadow = false;
      continue;
    }
    const dot = Math.max(-1, Math.min(1, entry.dir.dot(targetDirFromCenter)));
    const angle = Math.acos(dot);
    mesh.castShadow = angle - entry.alpha < maxAngle;
  }
}
