/* eslint-disable @typescript-eslint/no-explicit-any */
import { CourierEngine } from './engineBridge';

export interface GuideRig {
  root: any;
  bodyPivot: any;
  torso: any;
  head: any;
  leftArm: any;
  leftForearm: any;
  rightArm: any;
  rightForearm: any;
  leftLeg: any;
  leftShin: any;
  rightLeg: any;
  rightShin: any;
  satchel: any;
  shadowDisc: any;
  ringMarker: any;
  dispose: () => void;
}

/**
 * Builds the single living animated 3D human exploration guide matching
 * Basantpur's warm Indian aesthetic and 1.72m real-world scale.
 * Assembled from 20+ articulated sub-parts pivoted cleanly at bottom-center (feet = y=0).
 */
export function createGuideCharacter(
  engine: CourierEngine,
  opts?: { kurtaHex?: number | string },
): GuideRig {
  const {
    Group,
    Mesh,
    BoxGeometry,
    CylinderGeometry,
    SphereGeometry,
    PlaneGeometry,
    MeshStandardMaterial,
    MeshBasicMaterial,
    CanvasTexture,
    Color,
  } = engine;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Subtle woven cotton micro-texture for realistic fabric appearance on kurta & trousers
  const weaveCanvas = document.createElement('canvas');
  weaveCanvas.width = 64;
  weaveCanvas.height = 64;
  const wctx = weaveCanvas.getContext('2d');
  if (wctx) {
    wctx.fillStyle = '#d4d4d4';
    wctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 2) {
      for (let x = 0; x < 64; x += 2) {
        const v = (x + y) % 4 === 0 ? 232 : 196;
        wctx.fillStyle = `rgb(${v},${v},${v})`;
        wctx.fillRect(x, y, 2, 2);
      }
    }
  }
  const weaveTex = track(new CanvasTexture(weaveCanvas));
  weaveTex.wrapS = engine.RepeatWrapping;
  weaveTex.wrapT = engine.RepeatWrapping;
  weaveTex.repeat.set(6, 6);

  const makePbr = (
    hex: number | string,
    roughness: number,
    metalness = 0.0,
    matOpts?: { map?: any; emissiveHex?: number; emissiveIntensity?: number },
  ) =>
    track(
      new MeshStandardMaterial({
        color: new Color(hex),
        roughness,
        metalness,
        roughnessMap: matOpts?.map || null,
        envMapIntensity: 0.85,
        emissive: matOpts?.emissiveHex !== undefined ? new Color(matOpts.emissiveHex) : new Color(0x000000),
        emissiveIntensity: matOpts?.emissiveIntensity ?? 0,
      }),
    );

  // Calibrated natural PBR materials (cotton, skin, matte hair, leather, brushed brass)
  const skinMat = makePbr(0xc28660, 0.64, 0.0);
  const hairMat = makePbr(0x21191a, 0.78, 0.02);
  const kurtaMat = makePbr(opts?.kurtaHex ?? 0xc64f2f, 0.88, 0.0, { map: weaveTex });
  const collarMat = makePbr(0xe8dac2, 0.86, 0.0, { map: weaveTex });
  const trouserMat = makePbr(0x2b313e, 0.84, 0.0, { map: weaveTex });
  const shoeMat = makePbr(0x36271f, 0.52, 0.05);
  const soleMat = makePbr(0xcbc0aa, 0.82, 0.0);
  const satchelMat = makePbr(0x633c22, 0.48, 0.04);
  const brassMat = makePbr(0xd8ad45, 0.26, 0.88, { emissiveHex: 0x422c08, emissiveIntensity: 0.08 });
  const eyeMat = track(new MeshStandardMaterial({ color: new Color(0x161112), roughness: 0.22, metalness: 0.0 }));

  const addBox = (
    parent: any,
    w: number,
    h: number,
    d: number,
    mat: any,
    px: number,
    py: number,
    pz: number,
    castShadow = true,
  ) => {
    const geo = track(new BoxGeometry(w, h, d));
    const mesh = new Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addCyl = (
    parent: any,
    rt: number,
    rb: number,
    h: number,
    seg: number,
    mat: any,
    px: number,
    py: number,
    pz: number,
  ) => {
    const geo = track(new CylinderGeometry(rt, rb, h, seg));
    const mesh = new Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addSphere = (
    parent: any,
    r: number,
    ws: number,
    hs: number,
    mat: any,
    px: number,
    py: number,
    pz: number,
    sx = 1,
    sy = 1,
    sz = 1,
  ) => {
    const geo = track(new SphereGeometry(r, ws, hs));
    const mesh = new Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Root sits flush on ground surface via matrix (Wo/Op)
  const root = new Group();
  root.matrixAutoUpdate = false;

  // Soft radial contact shadow plane directly beneath feet for realistic grounding
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sctx = shadowCanvas.getContext('2d');
  if (sctx) {
    const g = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(14, 10, 14, 0.56)');
    g.addColorStop(0.55, 'rgba(14, 10, 14, 0.24)');
    g.addColorStop(1, 'rgba(14, 10, 14, 0.0)');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 64, 64);
  }
  const shadowTex = track(new CanvasTexture(shadowCanvas));
  shadowTex.colorSpace = engine.SRGBColorSpace;
  const shadowGeo = track(new PlaneGeometry(1.05, 1.05));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const shadowDisc = new Mesh(shadowGeo, shadowMat);
  shadowDisc.position.set(0, 0.025, 0);
  shadowDisc.scale.set(0.95, 1, 0.85);
  shadowDisc.renderOrder = 3;
  root.add(shadowDisc);

  // Subtle ground halo ring (hidden in third-person so character stands naturally on contact shadow)
  const ringGeo = track(new CylinderGeometry(0.68, 0.72, 0.02, 24, 1, true));
  const ringMat = track(
    new MeshBasicMaterial({
      color: new Color(0xffe29c),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }),
  );
  const ringMarker = new Mesh(ringGeo, ringMat);
  ringMarker.position.set(0, 0.05, 0);
  ringMarker.visible = false;
  ringMarker.renderOrder = 4;
  root.add(ringMarker);

  // Body pivot for walk bob & tilt (bottom-center aligned, total height ≈ 1.72m)
  const bodyPivot = new Group();
  root.add(bodyPivot);

  // --- LEGS (hip height = 0.82m) ---
  const buildLeg = (side: -1 | 1) => {
    const hip = new Group();
    hip.position.set(side * 0.115, 0.82, 0);
    bodyPivot.add(hip);

    // Thigh
    addCyl(hip, 0.088, 0.072, 0.4, 8, trouserMat, 0, -0.2, 0);

    // Knee / shin pivot
    const knee = new Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    // Shin
    addCyl(knee, 0.068, 0.058, 0.35, 8, trouserMat, 0, -0.175, 0);

    // Rounded shoe + ivory sole
    addBox(knee, 0.118, 0.058, 0.225, shoeMat, 0, -0.375, 0.036);
    addBox(knee, 0.122, 0.022, 0.232, soleMat, 0, -0.409, 0.036, false);

    return { hip, knee };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // --- TORSO (waist / hip joint at y = 0.84m) ---
  const torso = new Group();
  torso.position.set(0, 0.84, 0);
  bodyPivot.add(torso);

  // Pelvis / lower kurta hem (flared slightly for authentic Indian kurta silhouette)
  addCyl(torso, 0.195, 0.225, 0.24, 10, kurtaMat, 0, 0.02, 0);
  // Subtle ivory trim line along kurta hem
  addCyl(torso, 0.226, 0.228, 0.03, 10, collarMat, 0, -0.095, 0);

  // Upper chest / torso
  addBox(torso, 0.39, 0.42, 0.23, kurtaMat, 0, 0.31, 0);
  // Collar & placket accent
  addBox(torso, 0.11, 0.24, 0.025, collarMat, 0, 0.38, 0.112);
  addCyl(torso, 0.098, 0.112, 0.055, 10, collarMat, 0, 0.535, 0);
  // Small brass kurta buttons
  addBox(torso, 0.025, 0.025, 0.025, brassMat, 0, 0.43, 0.125, false);
  addBox(torso, 0.025, 0.025, 0.025, brassMat, 0, 0.35, 0.125, false);

  // Crossbody leather strap (right shoulder to left hip)
  const strap = addBox(torso, 0.052, 0.62, 0.258, satchelMat, 0, 0.24, 0);
  strap.rotation.z = 0.62;
  // Brass buckle on front strap
  addBox(torso, 0.068, 0.055, 0.03, brassMat, -0.09, 0.32, 0.132, false);

  // Postal messenger satchel hanging on left hip
  const satchel = new Group();
  satchel.position.set(-0.235, 0.05, -0.02);
  torso.add(satchel);
  addBox(satchel, 0.11, 0.24, 0.27, satchelMat, 0, -0.08, 0);
  addBox(satchel, 0.125, 0.1, 0.285, collarMat, 0, -0.01, 0); // cream flap accent
  addBox(satchel, 0.03, 0.05, 0.04, brassMat, -0.065, -0.06, 0.05, false);
  addBox(satchel, 0.03, 0.05, 0.04, brassMat, -0.065, -0.06, -0.05, false);

  // --- NECK & HEAD ---
  addCyl(torso, 0.062, 0.072, 0.11, 8, skinMat, 0, 0.585, 0);

  const head = new Group();
  head.position.set(0, 0.635, 0);
  torso.add(head);

  // Sculpted head sphere
  addSphere(head, 0.155, 12, 10, skinMat, 0, 0.135, 0, 0.94, 1.06, 0.98);
  // Subtle ears
  addSphere(head, 0.036, 6, 6, skinMat, -0.145, 0.13, -0.01, 0.55, 0.95, 0.8);
  addSphere(head, 0.036, 6, 6, skinMat, 0.145, 0.13, -0.01, 0.55, 0.95, 0.8);
  // Stylish hair cap + subtle front quiff
  addSphere(head, 0.16, 12, 9, hairMat, 0, 0.175, -0.018, 0.98, 0.82, 1.04);
  addBox(head, 0.19, 0.075, 0.11, hairMat, 0, 0.245, 0.07);
  // Crisp minimalist nose & eyes
  addBox(head, 0.032, 0.055, 0.045, skinMat, 0, 0.125, 0.148, false);
  addBox(head, 0.026, 0.028, 0.02, eyeMat, -0.052, 0.148, 0.142, false);
  addBox(head, 0.026, 0.028, 0.02, eyeMat, 0.052, 0.148, 0.142, false);

  // --- ARMS (shoulder height = 0.47m relative to torso) ---
  const buildArm = (side: -1 | 1) => {
    const shoulder = new Group();
    shoulder.position.set(side * 0.242, 0.475, 0);
    torso.add(shoulder);

    // Rounded kurta sleeve cap + upper arm
    addSphere(shoulder, 0.068, 8, 6, kurtaMat, 0, 0, 0);
    addCyl(shoulder, 0.058, 0.048, 0.27, 8, kurtaMat, 0, -0.145, 0);

    // Elbow / forearm pivot
    const elbow = new Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    // Rolled cuff + forearm
    addCyl(elbow, 0.049, 0.044, 0.06, 8, collarMat, 0, -0.02, 0);
    addCyl(elbow, 0.042, 0.036, 0.23, 8, skinMat, 0, -0.15, 0);
    // Hand
    addSphere(elbow, 0.042, 7, 6, skinMat, 0, -0.275, 0.008, 0.85, 1.0, 1.0);

    return { shoulder, elbow };
  };

  const armL = buildArm(-1);
  const armR = buildArm(1);

  return {
    root,
    bodyPivot,
    torso,
    head,
    leftArm: armL.shoulder,
    leftForearm: armL.elbow,
    rightArm: armR.shoulder,
    rightForearm: armR.elbow,
    leftLeg: legL.hip,
    leftShin: legL.knee,
    rightLeg: legR.hip,
    rightShin: legR.knee,
    satchel,
    shadowDisc,
    ringMarker,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Creates a crisp floating overhead nameplate sprite for connected Basantpur players.
 */
export function createPlayerNameplate(
  engine: CourierEngine,
  name: string,
): { sprite: any; dispose: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const label = (name || 'Explorer').slice(0, 18);
    ctx.font = '700 28px "Baloo 2", "Mukta", system-ui, sans-serif';
    const textW = Math.min(268, ctx.measureText(label).width);
    const boxW = Math.max(108, textW + 44);
    const x0 = (canvas.width - boxW) * 0.5;
    const y0 = 14;
    const boxH = 48;
    const r = 10;

    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.lineTo(x0 + boxW - r, y0);
    ctx.quadraticCurveTo(x0 + boxW, y0, x0 + boxW, y0 + r);
    ctx.lineTo(x0 + boxW, y0 + boxH - r);
    ctx.quadraticCurveTo(x0 + boxW, y0 + boxH, x0 + boxW - r, y0 + boxH);
    ctx.lineTo(x0 + r, y0 + boxH);
    ctx.quadraticCurveTo(x0, y0 + boxH, x0, y0 + boxH - r);
    ctx.lineTo(x0, y0 + r);
    ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
    ctx.closePath();

    ctx.fillStyle = 'rgba(36, 27, 36, 0.86)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#f4ecde';
    ctx.stroke();

    ctx.fillStyle = '#fffaf2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, canvas.width * 0.5, y0 + boxH * 0.52);
  }

  const tex = new engine.CanvasTexture(canvas);
  tex.colorSpace = engine.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new engine.THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const sprite = new engine.THREE.Sprite(mat);
  sprite.position.set(0, 2.08, 0);
  sprite.scale.set(1.65, 0.39, 1);
  sprite.renderOrder = 10;
  return {
    sprite,
    dispose: () => {
      mat.dispose();
      tex.dispose();
    },
  };
}

/**
 * Updates the character's skeletal articulation cleanly for idle breathing,
 * natural walking, brisk running, or seated driving/riding inside vehicles.
 */
export function animateGuideRig(
  rig: GuideRig,
  walkBlend: number,
  stridePhase: number,
  idleTime: number,
  running: boolean,
  seated = false,
): void {
  if (seated) {
    rig.shadowDisc.visible = false;
    rig.bodyPivot.position.y = -0.34;
    rig.torso.rotation.set(0.08, 0, Math.sin(idleTime * 1.4) * 0.015);
    rig.head.rotation.set(-0.04, Math.sin(idleTime * 0.55) * 0.12, 0);
    // Seated hips & knees
    rig.leftLeg.rotation.x = -1.32;
    rig.rightLeg.rotation.x = -1.32;
    rig.leftShin.rotation.x = 1.32;
    rig.rightShin.rotation.x = 1.32;
    // Arms reaching forward to wheel / handlebars
    rig.leftArm.rotation.x = -0.78;
    rig.rightArm.rotation.x = -0.78;
    rig.leftArm.rotation.z = 0.12;
    rig.rightArm.rotation.z = -0.12;
    rig.leftForearm.rotation.x = -0.48;
    rig.rightForearm.rotation.x = -0.48;
    rig.satchel.rotation.set(0, 0, 0.08);
    return;
  }

  rig.shadowDisc.visible = true;
  const b = Math.max(0, Math.min(1, walkBlend));
  const amp = running ? 1.25 : 1.0;

  // Walk stride wave
  const swing = Math.sin(stridePhase);
  const liftL = Math.max(0, Math.sin(stridePhase));
  const liftR = Math.max(0, Math.sin(stridePhase + Math.PI));
  const bob = Math.abs(Math.sin(stridePhase)) * (running ? 0.085 : 0.052) * b;
  const breath = Math.sin(idleTime * 2.1) * 0.014 * (1 - b * 0.6);

  rig.bodyPivot.position.y = bob + breath;

  // Forward lean when moving briskly
  const lean = (running ? 0.16 : 0.065) * b;
  rig.torso.rotation.x = lean + Math.sin(idleTime * 1.1) * 0.012 * (1 - b);
  // Subtle counter-twist during walk
  rig.torso.rotation.y = -swing * 0.11 * b;
  rig.torso.rotation.z = Math.sin(stridePhase) * 0.028 * b + Math.sin(idleTime * 0.85) * 0.014 * (1 - b);

  // Curious gentle head look during idle, steady forward gaze during walk
  const idleLookYaw = Math.sin(idleTime * 0.65) * 0.24 * (1 - b);
  const idleLookPitch = Math.sin(idleTime * 0.9 + 1.2) * 0.05 * (1 - b);
  rig.head.rotation.y = idleLookYaw + swing * 0.07 * b;
  rig.head.rotation.x = -lean * 0.55 + idleLookPitch;

  // Legs: hip swing + knee bend when lifting
  const legAngle = 0.62 * amp * b;
  rig.leftLeg.rotation.x = -swing * legAngle;
  rig.rightLeg.rotation.x = swing * legAngle;
  rig.leftShin.rotation.x = (0.04 + liftL * (running ? 0.92 : 0.58)) * b;
  rig.rightShin.rotation.x = (0.04 + liftR * (running ? 0.92 : 0.58)) * b;

  // Arms: natural opposite swing + relaxed elbow bend
  const armAngle = 0.55 * amp * b;
  const idleArmSway = Math.sin(idleTime * 1.6) * 0.03 * (1 - b);
  rig.leftArm.rotation.x = swing * armAngle + idleArmSway;
  rig.rightArm.rotation.x = -swing * armAngle - idleArmSway;
  rig.leftArm.rotation.z = 0.08 + 0.02 * (1 - b);
  rig.rightArm.rotation.z = -0.08 - 0.02 * (1 - b);
  rig.leftForearm.rotation.x = -0.18 - Math.max(0, -swing) * 0.35 * b - (running ? 0.45 * b : 0);
  rig.rightForearm.rotation.x = -0.18 - Math.max(0, swing) * 0.35 * b - (running ? 0.45 * b : 0);

  // Subtle postal satchel bounce
  rig.satchel.rotation.z = 0.06 + Math.abs(Math.cos(stridePhase)) * 0.09 * b;
  rig.satchel.rotation.x = swing * 0.1 * b;

  // Gentle shadow disc scale responding to vertical bob
  const s = 1 - bob * 1.4;
  rig.shadowDisc.scale.set(0.95 * s, 1, 0.85 * s);
}
