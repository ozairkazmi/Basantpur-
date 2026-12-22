export interface SolidBox {
  x: number;
  z: number;
  hw: number;
  hd: number;
  y0: number;
  y1: number;
  yaw: number;
}

export interface FloorBox {
  x: number;
  z: number;
  hw: number;
  hd: number;
  y0: number;
  y1: number;
  yaw: number;
}

const CELL_SIZE = 8;
const EMPTY_LIST: SolidBox[] = [];

class SpatialHash<T extends { x: number; z: number; hw: number; hd: number }> {
  private map = new Map<number, T[]>();
  private halfCirc: number;
  private wrapX: (x: number) => number;

  constructor(circumference: number, wrapX: (x: number) => number) {
    this.halfCirc = circumference / 2;
    this.wrapX = wrapX;
  }

  private key(cx: number, cz: number): number {
    return (cx * 73856093) ^ (cz * 19349663);
  }

  insert(box: T): void {
    const rad = Math.hypot(box.hw, box.hd);
    box.x = this.wrapX(box.x);
    this.put(box, box.x, rad);
    if (box.x + rad > this.halfCirc) this.put(box, box.x - 2 * this.halfCirc, rad);
    if (box.x - rad < -this.halfCirc) this.put(box, box.x + 2 * this.halfCirc, rad);
  }

  private put(box: T, x: number, rad: number): void {
    const x0 = Math.floor((x - rad) / CELL_SIZE);
    const x1 = Math.floor((x + rad) / CELL_SIZE);
    const z0 = Math.floor((box.z - rad) / CELL_SIZE);
    const z1 = Math.floor((box.z + rad) / CELL_SIZE);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = this.key(cx, cz);
        let bucket = this.map.get(k);
        if (!bucket) {
          bucket = [];
          this.map.set(k, bucket);
        }
        bucket.push(box);
      }
    }
  }

  query(x: number, z: number): T[] {
    const cx = Math.floor(this.wrapX(x) / CELL_SIZE);
    const cz = Math.floor(z / CELL_SIZE);
    return this.map.get(this.key(cx, cz)) || (EMPTY_LIST as unknown as T[]);
  }
}

function toLocal(
  box: { x: number; z: number; yaw: number },
  x: number,
  z: number,
  wrapX: (v: number) => number,
): [number, number] {
  const dx = wrapX(x - box.x);
  const dz = z - box.z;
  const c = Math.cos(box.yaw);
  const s = Math.sin(box.yaw);
  return [c * dx - s * dz, s * dx + c * dz];
}

/**
 * Spatial-hash collision & terrain/floor grounding engine for Basantpur's
 * exact coordinate topology (including wrapped longitude and elevated ramps/bridges).
 */
export class CityPhysics {
  readonly terrain: (x: number, z: number) => number;
  readonly waterLevel: number | null;
  private wrapX: (x: number) => number;
  private solids: SpatialHash<SolidBox>;
  private floors: SpatialHash<FloorBox>;

  constructor(
    terrain: (x: number, z: number) => number,
    solids: SolidBox[],
    floors: FloorBox[],
    circumference: number,
    wrapX: (x: number) => number,
    waterLevel: number | null,
  ) {
    this.terrain = terrain;
    this.wrapX = wrapX;
    this.waterLevel = waterLevel;
    this.solids = new SpatialHash(circumference, wrapX);
    this.floors = new SpatialHash(circumference, wrapX);
    for (const s of solids) {
      if (s && Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.hw) && Number.isFinite(s.hd)) {
        this.solids.insert(s);
      }
    }
    for (const f of floors) {
      if (f && Number.isFinite(f.x) && Number.isFinite(f.z) && Number.isFinite(f.hw) && Number.isFinite(f.hd)) {
        this.floors.insert(f);
      }
    }
  }

  /**
   * Returns highest walkable floor or terrain surface at (x, z) reachable from currentY.
   */
  groundAt(x: number, z: number, currentY = 1e9, stepUp = 0.6): number {
    let best = this.terrain(x, z);
    if (!Number.isFinite(best)) best = 0;
    const candidates = this.floors.query(x, z);
    for (let i = 0; i < candidates.length; i++) {
      const f = candidates[i];
      const [lx, lz] = toLocal(f, x, z, this.wrapX);
      if (Math.abs(lx) > f.hw || Math.abs(lz) > f.hd) continue;
      const t = f.hd > 1e-4 ? (lz + f.hd) / (2 * f.hd) : 0;
      const h = f.y0 + (f.y1 - f.y0) * t;
      if (h <= currentY + stepUp && h > best) {
        best = h;
      }
    }
    return best;
  }

  /**
   * Resolves sliding circle-vs-OBB collisions for the guide character.
   */
  collide(x: number, z: number, radius: number, y: number, height = 1.72, stepUp = 0.55): [number, number] {
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      const near = this.solids.query(x, z);
      for (let i = 0; i < near.length; i++) {
        const b = near[i];
        if (b.y1 <= y + stepUp || b.y0 >= y + height) continue;
        const [lx, lz] = toLocal(b, x, z, this.wrapX);
        const cx = Math.max(-b.hw, Math.min(b.hw, lx));
        const cz = Math.max(-b.hd, Math.min(b.hd, lz));
        const dx = lx - cx;
        const dz = lz - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;

        let px: number;
        let pz: number;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          px = (dx / d) * (radius - d);
          pz = (dz / d) * (radius - d);
        } else {
          const ox = b.hw - Math.abs(lx);
          const oz = b.hd - Math.abs(lz);
          if (ox < oz) {
            px = Math.sign(lx || 1) * (ox + radius);
            pz = 0;
          } else {
            px = 0;
            pz = Math.sign(lz || 1) * (oz + radius);
          }
        }
        const c = Math.cos(b.yaw);
        const s = Math.sin(b.yaw);
        x += c * px + s * pz;
        z += -s * px + c * pz;
        moved = true;
      }
      if (!moved) break;
    }
    return [this.wrapX(x), z];
  }

  /**
   * Resolves third-person camera arm occlusion against buildings, walls, terrain, and water.
   * Returns a clamped fraction t in [minFrac, 1] along the arm and minimum safe Y altitude.
   */
  resolveThirdPersonCamera(
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    camX: number,
    camY: number,
    camZ: number,
    pad = 0.34,
    minDist = 1.2,
  ): { t: number; minGroundY: number } {
    const dx = this.wrapX(camX - anchorX);
    const dy = camY - anchorY;
    const dz = camZ - anchorZ;
    const armLen = Math.hypot(dx, dy, dz);
    if (armLen < 1e-4) {
      return { t: 1, minGroundY: anchorY };
    }

    const minT = Math.min(1, minDist / armLen);
    let bestT = 1.0;

    // Sample spatial hash along the camera arm (every ~4m) to catch all intersected OBBs
    const steps = Math.max(2, Math.ceil(armLen / 4));
    const checked = new Set<SolidBox>();
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const sx = this.wrapX(anchorX + dx * f);
      const sz = anchorZ + dz * f;
      const near = this.solids.query(sx, sz);
      for (let i = 0; i < near.length; i++) {
        const b = near[i];
        if (checked.has(b)) continue;
        checked.add(b);

        // Skip tiny curbs/steps low near the ground
        if (b.y1 - b.y0 < 0.7 && b.y1 < anchorY - 0.3) continue;

        // Transform ray start A and end B into OBB local frame
        const [ax, az] = toLocal(b, anchorX, anchorZ, this.wrapX);
        const [bx, bz] = toLocal(b, anchorX + dx, anchorZ + dz, this.wrapX);
        const rdx = bx - ax;
        const rdy = dy;
        const rdz = bz - az;

        const hx = b.hw + pad;
        const hz = b.hd + pad;
        const yMin = b.y0 - pad;
        const yMax = b.y1 + pad;

        // If anchor itself starts inside expanded box, ignore so camera doesn't snap to 0
        if (
          Math.abs(ax) < hx &&
          Math.abs(az) < hz &&
          anchorY > yMin &&
          anchorY < yMax
        ) {
          continue;
        }

        // 3D Slab intersection for t in [0, 1]
        let t0 = 0;
        let t1 = bestT;

        const clipAxis = (p: number, d: number, minB: number, maxB: number): boolean => {
          if (Math.abs(d) < 1e-7) {
            return p >= minB && p <= maxB;
          }
          let inv = 1 / d;
          let nearT = (minB - p) * inv;
          let farT = (maxB - p) * inv;
          if (nearT > farT) {
            const tmp = nearT;
            nearT = farT;
            farT = tmp;
          }
          t0 = Math.max(t0, nearT);
          t1 = Math.min(t1, farT);
          return t0 <= t1;
        };

        if (
          clipAxis(ax, rdx, -hx, hx) &&
          clipAxis(anchorY, rdy, yMin, yMax) &&
          clipAxis(az, rdz, -hz, hz)
        ) {
          if (t0 > 0.01 && t0 < bestT) {
            bestT = t0;
          }
        }
      }
    }

    const finalT = Math.max(minT, bestT);
    const fx = this.wrapX(anchorX + dx * finalT);
    const fz = anchorZ + dz * finalT;
    let ground = this.terrain(fx, fz);
    if (!Number.isFinite(ground)) ground = 0;
    if (this.waterLevel !== null && this.waterLevel > ground) {
      ground = this.waterLevel;
    }
    // Check walkable bridge/elevated floor beneath camera too
    const floorY = this.groundAt(fx, fz, anchorY + 2.5, 1.5);
    if (floorY > ground && floorY < anchorY + 1.0) {
      ground = floorY;
    }

    return { t: finalT, minGroundY: ground + 0.48 };
  }

  /**
   * Checks if a candidate spawn point is safely above water and outside solid geometry.
   */
  findSafeSpawn(x: number, z: number, nearY = 1.8): { x: number; z: number; y: number } {
    const offsets = [0, 1.5, -1.5, 3, -3, 5, -5, 8, -8];
    for (const dz of offsets) {
      const cz = z + dz;
      const g = this.groundAt(x, cz, nearY, 0.8);
      const aboveWater = this.waterLevel === null || g > this.waterLevel + 0.12;
      if (!aboveWater) continue;
      const [rx, rz] = this.collide(x, cz, 0.45, g);
      const rg = this.groundAt(rx, rz, g + 1.2, 0.8);
      if (this.waterLevel === null || rg > this.waterLevel + 0.08) {
        return { x: rx, z: rz, y: rg };
      }
    }
    const fallbackY = this.groundAt(x, z, nearY, 0.8);
    return { x, z, y: Math.max(fallbackY, (this.waterLevel ?? -1) + 0.2) };
  }
}
