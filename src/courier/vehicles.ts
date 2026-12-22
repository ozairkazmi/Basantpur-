/* eslint-disable @typescript-eslint/no-explicit-any */
import { VehicleKind } from '../shared/multiplayerTypes';
import { CourierEngine } from './engineBridge';
import { VEHICLE_SPECS } from './vehicleSpecs';

export interface VehicleRig {
  root: any;
  bodyPivot: any;
  frontSteerPivots: any[];
  spinWheels: any[];
  headlightMat: any;
  taillightMat: any;
  kind: VehicleKind;
  wheelRadius: number;
  spinAngle: number;
  dispose: () => void;
}

const PAINT_PALETTES: Record<VehicleKind, number[]> = {
  auto_rickshaw: [0x1c693d, 0x1a5f46, 0x1f7337],
  passenger_tempo: [0x265d8c, 0xc26c24, 0x2f6d52],
  cargo_three_wheeler: [0x284f78, 0x3b593c, 0x6b452e],
  hatchback: [0xc44835, 0x3c6b94, 0xd8dce2],
  sedan: [0x394b63, 0x6d737d, 0x7e2d32],
  suv: [0x2c323a, 0xd9d4c9, 0x37493f],
  indian_taxi: [0x1d2026, 0x22252b, 0x1a1c22],
  delivery_van: [0xe6dfd2, 0xd9e1e6, 0xe8d9be],
  scooter: [0x387287, 0x9b3939, 0x4b5663],
  motorcycle: [0x9a2b28, 0x26344a, 0x282b30],
};

/**
 * Returns local (x, y, z) seat coordinates relative to the vehicle root
 * so both driver and passengers sit naturally inside/on each Indian vehicle.
 */
export function getVehicleSeatLocalOffset(kind: VehicleKind, seatIndex: number): [number, number, number] {
  if (kind === 'auto_rickshaw') {
    if (seatIndex === 0) return [0, 0.42, 0.28];
    if (seatIndex === 1) return [-0.28, 0.42, -0.46];
    return [0.28, 0.42, -0.46];
  }
  if (kind === 'passenger_tempo') {
    if (seatIndex === 0) return [-0.34, 0.56, 0.96];
    if (seatIndex === 1) return [0.34, 0.56, 0.96];
    const row = Math.floor((seatIndex - 2) / 2);
    const side = seatIndex % 2 === 0 ? -0.42 : 0.42;
    return [side, 0.52, -0.05 - row * 0.72];
  }
  if (kind === 'cargo_three_wheeler') {
    return [seatIndex === 0 ? -0.22 : 0.22, 0.44, 0.55];
  }
  if (kind === 'scooter' || kind === 'motorcycle') {
    return seatIndex === 0 ? [0, 0.56, -0.04] : [0, 0.60, -0.48];
  }
  if (kind === 'delivery_van') {
    return [seatIndex === 0 ? -0.42 : 0.42, 0.58, 1.05];
  }
  // Hatchback, Sedan, SUV, Indian Taxi
  const isRightHandDrive = 1; // India RHD driver on right side (+X when facing +Z? wait: local +Z is forward, right side is -X!)
  void isRightHandDrive;
  if (seatIndex === 0) return [-0.38, 0.44, 0.12];
  if (seatIndex === 1) return [0.38, 0.44, 0.12];
  if (seatIndex === 2) return [-0.38, 0.44, -0.68];
  return [0.38, 0.44, -0.68];
}

/**
 * Builds composite PBR multi-part Indian vehicle 3D models (`THREE.Group`)
 * with metallic/painted body panels, tinted glass, spinning rubber tires,
 * steerable front wheels/forks, headlights, and reactive brake lights.
 */
export function createVehicleRig(engine: CourierEngine, kind: VehicleKind, colorIndex = 0): VehicleRig {
  const { Group, Mesh, BoxGeometry, CylinderGeometry, MeshStandardMaterial, Color } = engine;
  const spec = VEHICLE_SPECS[kind];
  const palette = PAINT_PALETTES[kind];
  const primaryHex = palette[Math.abs(colorIndex) % palette.length] ?? spec.primaryColor;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  const paintMat = track(
    new MeshStandardMaterial({
      color: new Color(primaryHex),
      roughness: kind === 'cargo_three_wheeler' || kind === 'delivery_van' ? 0.52 : 0.34,
      metalness: kind === 'sedan' || kind === 'suv' || kind === 'hatchback' ? 0.36 : 0.18,
      envMapIntensity: 0.95,
    }),
  );
  const accentMat = track(
    new MeshStandardMaterial({
      color: new Color(spec.secondaryColor),
      roughness: 0.38,
      metalness: 0.16,
      envMapIntensity: 0.9,
    }),
  );
  const canopyMat = track(
    new MeshStandardMaterial({
      color: new Color(0x1f2024),
      roughness: 0.85,
      metalness: 0.04,
      envMapIntensity: 0.55,
    }),
  );
  const glassMat = track(
    new MeshStandardMaterial({
      color: new Color(0x1a2733),
      roughness: 0.08,
      metalness: 0.25,
      envMapIntensity: 1.15,
    }),
  );
  const chromeMat = track(
    new MeshStandardMaterial({
      color: new Color(0xd0d4da),
      roughness: 0.22,
      metalness: 0.85,
      envMapIntensity: 1.1,
    }),
  );
  const tireMat = track(
    new MeshStandardMaterial({
      color: new Color(0x1e1f22),
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.45,
    }),
  );
  const rimMat = track(
    new MeshStandardMaterial({
      color: new Color(0xb5bac2),
      roughness: 0.32,
      metalness: 0.72,
      envMapIntensity: 1.0,
    }),
  );
  const headlightMat = track(
    new MeshStandardMaterial({
      color: new Color(0xfff4d6),
      emissive: new Color(0xffe9b0),
      emissiveIntensity: 0.45,
      roughness: 0.15,
      metalness: 0.1,
    }),
  );
  const taillightMat = track(
    new MeshStandardMaterial({
      color: new Color(0x9a1c1c),
      emissive: new Color(0xd9261c),
      emissiveIntensity: 0.2,
      roughness: 0.25,
      metalness: 0.1,
    }),
  );

  const root = new Group();
  root.matrixAutoUpdate = false;
  const bodyPivot = new Group();
  root.add(bodyPivot);

  const frontSteerPivots: any[] = [];
  const spinWheels: any[] = [];

  const addBox = (
    parent: any,
    w: number,
    h: number,
    d: number,
    mat: any,
    px: number,
    py: number,
    pz: number,
    rx = 0,
    castShadow = true,
  ) => {
    const geo = track(new BoxGeometry(w, h, d));
    const mesh = new Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    if (rx !== 0) mesh.rotation.x = rx;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addWheel = (px: number, py: number, pz: number, radius: number, width: number, steerable: boolean) => {
    const steerGroup = new Group();
    steerGroup.position.set(px, py, pz);
    root.add(steerGroup);
    if (steerable) frontSteerPivots.push(steerGroup);

    const spinGroup = new Group();
    steerGroup.add(spinGroup);
    spinWheels.push(spinGroup);

    const tireGeo = track(new CylinderGeometry(radius, radius, width, 14));
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spinGroup.add(tire);

    const rimGeo = track(new CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.015, 10));
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new Mesh(rimGeo, rimMat);
    spinGroup.add(rim);

    return steerGroup;
  };

  let wheelRadius = 0.28;

  if (kind === 'auto_rickshaw') {
    wheelRadius = 0.21;
    // Classic 3-wheel stance
    addWheel(0, wheelRadius, 0.92, wheelRadius, 0.14, true);
    addWheel(-0.56, wheelRadius, -0.78, wheelRadius, 0.15, false);
    addWheel(0.56, wheelRadius, -0.78, wheelRadius, 0.15, false);
    // Front fork + mudguard
    addBox(bodyPivot, 0.12, 0.45, 0.12, chromeMat, 0, 0.46, 0.88, -0.2);
    addBox(bodyPivot, 0.24, 0.12, 0.38, accentMat, 0, 0.38, 0.94);
    // Iconic green lower cowl + yellow waist band
    addBox(bodyPivot, 0.84, 0.56, 0.72, paintMat, 0, 0.52, 0.62);
    addBox(bodyPivot, 1.24, 0.52, 1.48, paintMat, 0, 0.50, -0.42);
    addBox(bodyPivot, 1.27, 0.14, 1.50, accentMat, 0, 0.74, -0.42);
    // Front windshield frame + glass
    addBox(bodyPivot, 0.92, 0.66, 0.08, glassMat, 0, 1.08, 0.52, -0.18);
    addBox(bodyPivot, 0.98, 0.07, 0.11, paintMat, 0, 1.40, 0.44);
    // Curved black canvas canopy + roof support struts
    addBox(bodyPivot, 1.26, 0.16, 1.98, canopyMat, 0, 1.54, -0.25);
    addBox(bodyPivot, 1.18, 0.48, 0.82, canopyMat, 0, 1.26, -0.76);
    addBox(bodyPivot, 0.06, 0.74, 0.06, chromeMat, -0.56, 1.12, -0.05, 0, false);
    addBox(bodyPivot, 0.06, 0.74, 0.06, chromeMat, 0.56, 1.12, -0.05, 0, false);
    // Headlight + fare meter + taillights
    addBox(bodyPivot, 0.22, 0.14, 0.08, headlightMat, 0, 0.64, 0.99, 0, false);
    addBox(bodyPivot, 0.12, 0.14, 0.10, chromeMat, -0.35, 0.86, 0.72, 0, false);
    addBox(bodyPivot, 0.16, 0.09, 0.05, taillightMat, -0.44, 0.58, -1.17, 0, false);
    addBox(bodyPivot, 0.16, 0.09, 0.05, taillightMat, 0.44, 0.58, -1.17, 0, false);
  } else if (kind === 'passenger_tempo') {
    wheelRadius = 0.27;
    addWheel(-0.74, wheelRadius, 1.16, wheelRadius, 0.19, true);
    addWheel(0.74, wheelRadius, 1.16, wheelRadius, 0.19, true);
    addWheel(-0.74, wheelRadius, -1.15, wheelRadius, 0.20, false);
    addWheel(0.74, wheelRadius, -1.15, wheelRadius, 0.20, false);
    // Lower body + bright yellow waist stripe
    addBox(bodyPivot, 1.60, 0.64, 3.65, paintMat, 0, 0.58, 0);
    addBox(bodyPivot, 1.63, 0.15, 3.67, accentMat, 0, 0.88, 0);
    // Tall passenger cabin + panoramic front glass + side windows
    addBox(bodyPivot, 1.54, 0.82, 3.40, paintMat, 0, 1.34, -0.06);
    addBox(bodyPivot, 1.44, 0.56, 0.10, glassMat, 0, 1.34, 1.64, -0.14);
    addBox(bodyPivot, 1.58, 0.48, 2.15, glassMat, 0, 1.36, -0.25);
    // Roof luggage carrier
    addBox(bodyPivot, 1.44, 0.08, 2.85, chromeMat, 0, 1.79, -0.12);
    addBox(bodyPivot, 1.46, 0.12, 0.06, chromeMat, 0, 1.86, 1.28, 0, false);
    addBox(bodyPivot, 1.46, 0.12, 0.06, chromeMat, 0, 1.86, -1.52, 0, false);
    // Bumpers, headlights, taillights
    addBox(bodyPivot, 1.64, 0.14, 0.14, canopyMat, 0, 0.34, 1.82);
    addBox(bodyPivot, 0.24, 0.14, 0.06, headlightMat, -0.54, 0.64, 1.83, 0, false);
    addBox(bodyPivot, 0.24, 0.14, 0.06, headlightMat, 0.54, 0.64, 1.83, 0, false);
    addBox(bodyPivot, 0.20, 0.14, 0.06, taillightMat, -0.56, 0.64, -1.83, 0, false);
    addBox(bodyPivot, 0.20, 0.14, 0.06, taillightMat, 0.56, 0.64, -1.83, 0, false);
  } else if (kind === 'cargo_three_wheeler') {
    wheelRadius = 0.22;
    addWheel(0, wheelRadius, 1.06, wheelRadius, 0.15, true);
    addWheel(-0.62, wheelRadius, -0.88, wheelRadius, 0.17, false);
    addWheel(0.62, wheelRadius, -0.88, wheelRadius, 0.17, false);
    // Front cab
    addBox(bodyPivot, 1.22, 0.72, 0.96, paintMat, 0, 0.62, 0.88);
    addBox(bodyPivot, 1.18, 0.68, 0.86, paintMat, 0, 1.26, 0.84);
    addBox(bodyPivot, 1.06, 0.44, 0.08, glassMat, 0, 1.26, 1.27, -0.1);
    // Rear open steel cargo bed + stacked wooden/terracotta crates
    addBox(bodyPivot, 1.42, 0.38, 1.86, paintMat, 0, 0.52, -0.54);
    addBox(bodyPivot, 1.32, 0.46, 1.66, accentMat, 0, 0.86, -0.54);
    addBox(bodyPivot, 0.64, 0.34, 0.68, canopyMat, -0.26, 1.16, -0.45);
    addBox(bodyPivot, 0.22, 0.13, 0.06, headlightMat, 0, 0.60, 1.37, 0, false);
    addBox(bodyPivot, 0.18, 0.10, 0.05, taillightMat, -0.48, 0.54, -1.48, 0, false);
    addBox(bodyPivot, 0.18, 0.10, 0.05, taillightMat, 0.48, 0.54, -1.48, 0, false);
  } else if (kind === 'scooter') {
    wheelRadius = 0.20;
    addWheel(0, wheelRadius, 0.58, wheelRadius, 0.11, true);
    addWheel(0, wheelRadius, -0.58, wheelRadius, 0.11, false);
    // Floorboard + rear cowl + front leg shield
    addBox(bodyPivot, 0.36, 0.10, 0.84, canopyMat, 0, 0.28, 0.02);
    addBox(bodyPivot, 0.46, 0.42, 0.78, paintMat, 0, 0.52, -0.36);
    addBox(bodyPivot, 0.40, 0.64, 0.22, paintMat, 0, 0.66, 0.50, -0.22);
    // Seat & handlebar cowl
    addBox(bodyPivot, 0.32, 0.13, 0.68, canopyMat, 0, 0.75, -0.24);
    addBox(bodyPivot, 0.58, 0.10, 0.16, paintMat, 0, 1.02, 0.42);
    addBox(bodyPivot, 0.14, 0.11, 0.06, headlightMat, 0, 1.02, 0.51, 0, false);
    addBox(bodyPivot, 0.12, 0.08, 0.05, taillightMat, 0, 0.66, -0.76, 0, false);
  } else if (kind === 'motorcycle') {
    wheelRadius = 0.26;
    addWheel(0, wheelRadius, 0.68, wheelRadius, 0.10, true);
    addWheel(0, wheelRadius, -0.68, wheelRadius, 0.12, false);
    // Engine block + chassis
    addBox(bodyPivot, 0.28, 0.34, 0.54, accentMat, 0, 0.42, 0.02);
    // Sculpted fuel tank + commuter seat + rear fender
    addBox(bodyPivot, 0.32, 0.24, 0.52, paintMat, 0, 0.76, 0.18);
    addBox(bodyPivot, 0.26, 0.12, 0.68, canopyMat, 0, 0.72, -0.34);
    addBox(bodyPivot, 0.12, 0.52, 0.12, chromeMat, 0, 0.76, 0.56, -0.28);
    addBox(bodyPivot, 0.66, 0.06, 0.08, chromeMat, 0, 0.98, 0.46);
    addBox(bodyPivot, 0.16, 0.14, 0.10, headlightMat, 0, 0.88, 0.64, 0, false);
    addBox(bodyPivot, 0.12, 0.08, 0.05, taillightMat, 0, 0.68, -0.78, 0, false);
  } else if (kind === 'delivery_van') {
    wheelRadius = 0.31;
    addWheel(-0.82, wheelRadius, 1.38, wheelRadius, 0.22, true);
    addWheel(0.82, wheelRadius, 1.38, wheelRadius, 0.22, true);
    addWheel(-0.82, wheelRadius, -1.32, wheelRadius, 0.22, false);
    addWheel(0.82, wheelRadius, -1.32, wheelRadius, 0.22, false);
    // Front cab + tall cargo box with Basantpur Post vermilion stripe
    addBox(bodyPivot, 1.76, 1.18, 1.24, paintMat, 0, 0.94, 1.54);
    addBox(bodyPivot, 1.60, 0.58, 0.10, glassMat, 0, 1.24, 2.15, -0.15);
    addBox(bodyPivot, 1.82, 1.56, 2.92, paintMat, 0, 1.14, -0.56);
    addBox(bodyPivot, 1.85, 0.20, 2.94, accentMat, 0, 1.06, -0.56);
    addBox(bodyPivot, 0.26, 0.15, 0.06, headlightMat, -0.60, 0.68, 2.18, 0, false);
    addBox(bodyPivot, 0.26, 0.15, 0.06, headlightMat, 0.60, 0.68, 2.18, 0, false);
    addBox(bodyPivot, 0.20, 0.22, 0.06, taillightMat, -0.68, 0.72, -2.03, 0, false);
    addBox(bodyPivot, 0.20, 0.22, 0.06, taillightMat, 0.68, 0.72, -2.03, 0, false);
  } else {
    // Hatchback, Sedan, SUV, Indian Taxi
    const isSuv = kind === 'suv';
    const isHatch = kind === 'hatchback';
    const isTaxi = kind === 'indian_taxi';
    wheelRadius = isSuv ? 0.34 : 0.28;
    const wb = isHatch ? 1.18 : 1.32;
    const wHalf = isSuv ? 0.86 : 0.78;
    addWheel(-wHalf, wheelRadius, wb, wheelRadius, 0.21, true);
    addWheel(wHalf, wheelRadius, wb, wheelRadius, 0.21, true);
    addWheel(-wHalf, wheelRadius, -wb, wheelRadius, 0.21, false);
    addWheel(wHalf, wheelRadius, -wb, wheelRadius, 0.21, false);

    const bodyLen = spec.length;
    const bodyW = spec.width;
    const beltH = isSuv ? 0.66 : 0.54;
    const beltY = isSuv ? 0.68 : 0.55;
    addBox(bodyPivot, bodyW, beltH, bodyLen, paintMat, 0, beltY, 0);

    // Classic black-and-yellow Kaali-Peeli taxi roof & trim
    const roofMat = isTaxi ? accentMat : paintMat;
    const cabinLen = isHatch ? bodyLen * 0.58 : isSuv ? bodyLen * 0.64 : bodyLen * 0.52;
    const cabinZ = isHatch ? -0.35 : isSuv ? -0.28 : -0.18;
    const cabinH = isSuv ? 0.62 : 0.52;
    const cabinY = beltY + beltH * 0.5 + cabinH * 0.5 - 0.02;

    addBox(bodyPivot, bodyW * 0.88, cabinH, cabinLen, roofMat, 0, cabinY, cabinZ);
    // Windshield + rear glass + side windows
    addBox(bodyPivot, bodyW * 0.82, cabinH * 0.78, 0.08, glassMat, 0, cabinY, cabinZ + cabinLen * 0.5, -0.38);
    addBox(bodyPivot, bodyW * 0.82, cabinH * 0.74, 0.08, glassMat, 0, cabinY, cabinZ - cabinLen * 0.5, 0.34);
    addBox(bodyPivot, bodyW * 0.90, cabinH * 0.68, cabinLen * 0.74, glassMat, 0, cabinY + 0.02, cabinZ);

    if (isTaxi) {
      addBox(bodyPivot, bodyW * 0.98, 0.10, bodyLen * 0.96, accentMat, 0, beltY + 0.16, 0);
      addBox(bodyPivot, 0.46, 0.14, 0.22, headlightMat, 0, cabinY + cabinH * 0.5 + 0.07, cabinZ + 0.15, 0, false);
    } else if (isSuv) {
      addBox(bodyPivot, bodyW * 0.76, 0.06, cabinLen * 0.82, chromeMat, 0, cabinY + cabinH * 0.5 + 0.04, cabinZ);
    }

    // Grille, headlights, taillights
    addBox(bodyPivot, bodyW * 0.54, 0.18, 0.05, chromeMat, 0, beltY - 0.02, bodyLen * 0.5 + 0.01);
    addBox(bodyPivot, 0.24, 0.13, 0.05, headlightMat, -bodyW * 0.34, beltY + 0.05, bodyLen * 0.5 + 0.01, 0, false);
    addBox(bodyPivot, 0.24, 0.13, 0.05, headlightMat, bodyW * 0.34, beltY + 0.05, bodyLen * 0.5 + 0.01, 0, false);
    addBox(bodyPivot, 0.24, 0.12, 0.05, taillightMat, -bodyW * 0.34, beltY + 0.06, -bodyLen * 0.5 - 0.01, 0, false);
    addBox(bodyPivot, 0.24, 0.12, 0.05, taillightMat, bodyW * 0.34, beltY + 0.06, -bodyLen * 0.5 - 0.01, 0, false);
  }

  return {
    root,
    bodyPivot,
    frontSteerPivots,
    spinWheels,
    headlightMat,
    taillightMat,
    kind,
    wheelRadius,
    spinAngle: 0,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Animates wheel rotation, front steering angle, body suspension roll/lean,
 * night headlights, and active brake lights.
 */
export function updateVehicleRigAnimation(
  rig: VehicleRig,
  speed: number,
  steer: number,
  braking: boolean,
  nightAmount: number,
  dt: number,
): void {
  rig.spinAngle += (speed * dt) / Math.max(0.12, rig.wheelRadius);
  for (let i = 0; i < rig.spinWheels.length; i++) {
    rig.spinWheels[i].rotation.x = rig.spinAngle;
  }
  for (let i = 0; i < rig.frontSteerPivots.length; i++) {
    rig.frontSteerPivots[i].rotation.y = steer * 0.45;
  }

  // Two-wheelers lean naturally into turns; 4/3-wheelers show gentle suspension roll & pitch
  const speedFrac = Math.min(1, Math.abs(speed) / 14);
  if (rig.kind === 'scooter' || rig.kind === 'motorcycle') {
    rig.bodyPivot.rotation.z = -steer * 0.28 * speedFrac;
  } else {
    rig.bodyPivot.rotation.z = steer * 0.045 * speedFrac;
  }
  rig.bodyPivot.rotation.x = braking && Math.abs(speed) > 1 ? 0.035 : -speedFrac * 0.015;

  rig.headlightMat.emissiveIntensity = 0.28 + nightAmount * 1.45;
  rig.taillightMat.emissiveIntensity = braking ? 2.1 : 0.22 + nightAmount * 0.75;
}
