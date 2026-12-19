// Walkable space, walls and furniture as boxes on the floor (x/z), plus the doorway path used by
// automatic moves so the camera never cuts through a wall.
import { bench, LAYOUTS, SLOTS } from "./fixtures";
import type { V3 } from "./World";

export type AABB = { x0: number; x1: number; z0: number; z1: number };
export type Region = "outside" | "corridor" | "room";
export const RADIUS = 0.3;
export const EYE = 1.6;

const WALLS: AABB[] = [
  // outside: fences and the facade (doorway x -1..1)
  { x0: -14, x1: -13, z0: -1, z1: 16 }, { x0: 13, x1: 14, z0: -1, z1: 16 }, { x0: -14, x1: 14, z0: 15, z1: 16 },
  { x0: -14, x1: -1, z0: -0.45, z1: 0.45 }, { x0: 1, x1: 14, z0: -0.45, z1: 0.45 },
  // corridor (room door gap on the right, z -8.2..-6.8)
  { x0: -1.7, x1: -1.5, z0: -12.2, z1: 0 }, { x0: 1.5, x1: 1.7, z0: -6.8, z1: 0 }, { x0: 1.5, x1: 1.7, z0: -12.2, z1: -8.2 },
  { x0: -1.6, x1: 1.6, z0: -12.3, z1: -12 },
  // room
  { x0: 1.5, x1: 10.7, z0: -12.3, z1: -12 }, { x0: 1.5, x1: 10.7, z0: -3, z1: -2.8 }, { x0: 10.5, x1: 10.7, z0: -12.3, z1: -2.8 },
  // survival terminal
  { x0: 1.5, x1: 2.15, z0: -11.1, z1: -10.1 },
];
export const MAIN_DOOR: AABB = { x0: -1, x1: 1, z0: -0.35, z1: 0.35 };
export const ROOM_DOOR: AABB = { x0: 1.4, x1: 1.75, z0: -8.2, z1: -6.8 };

/** Footprint of a placement station, by which wall it stands against. */
export function stationBox(at: V3, deep = 0.9): AABB {
  const [x, , z] = at;
  if (x > 10) return { x0: 10.5 - deep, x1: 10.5, z0: z - 0.9, z1: z + 0.9 };
  if (z > -4) return { x0: x - 0.9, x1: x + 0.9, z0: -3 - deep, z1: -3 };
  return { x0: x - 0.9, x1: x + 0.9, z0: -12, z1: -12 + deep };
}

export function buildObstacles(extra: AABB[], mainDoorOpen: boolean, roomDoorOpen: boolean): AABB[] {
  return [...WALLS, ...extra, ...(mainDoorOpen ? [] : [MAIN_DOOR]), ...(roomDoorOpen ? [] : [ROOM_DOOR])];
}

export function blocked(x: number, z: number, obs: AABB[]): boolean {
  for (const b of obs) if (x > b.x0 - RADIUS && x < b.x1 + RADIUS && z > b.z0 - RADIUS && z < b.z1 + RADIUS) return true;
  return false;
}

export function regionAt(x: number, z: number): Region {
  if (z > 0.3) return "outside";
  if (x < 1.5) return "corridor";
  return "room";
}

const ORDER: Region[] = ["outside", "corridor", "room"];
/** Waypoints through the doorways from one region to another (in travel order). */
function portals(from: Region, to: Region): [number, number][] {
  const out: [number, number][] = [];
  let i = ORDER.indexOf(from);
  const j = ORDER.indexOf(to);
  while (i !== j) {
    const step = j > i ? 1 : -1;
    const a = ORDER[i], b = ORDER[i + step];
    if ((a === "outside" && b === "corridor")) out.push([0, 2], [0, -1.2]);
    if ((a === "corridor" && b === "outside")) out.push([0, -1.2], [0, 2]);
    if ((a === "corridor" && b === "room")) out.push([0, -7.5], [2.4, -7.5], [4, -7.5]);
    if ((a === "room" && b === "corridor")) out.push([4, -7.5], [2.4, -7.5], [0, -7.5]);
    i += step;
  }
  return out;
}

/** Path for an automatic move: line up with the doorway, go through, then to the target. */
export function pathTo(fromX: number, fromZ: number, toX: number, toZ: number): [number, number][] {
  const a = regionAt(fromX, fromZ), b = regionAt(toX, toZ);
  const pts: [number, number][] = [];
  if (a !== b && a === "corridor") pts.push([0, fromZ]);
  if (a !== b && a === "outside") pts.push([0, Math.max(fromZ, 2)]);
  pts.push(...portals(a, b), [toX, toZ]);
  return pts.filter((p, k) => k === 0 || Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) > 0.05);
}

/** A spot to stand in front of something at (x, z), on the room side. */
export function standSpot(x: number, z: number, dist = 1.3): [number, number] {
  const cx = 6, cz = -7.5;
  if (regionAt(x, z) !== "room") return [x, z];
  const dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz) || 1;
  return [x + (dx / d) * dist, z + (dz / d) * dist];
}

type XZ = [number, number];

// Clip the walk segment against each obstacle expanded by the player's radius.
function clearWalk(a: XZ, b: XZ, obstacles: AABB[]) {
  for (const box of obstacles) {
    let lo = 0, hi = 1;
    for (const axis of [0, 1] as const) {
      const start = a[axis], delta = b[axis] - start;
      const min = (axis ? box.z0 : box.x0) - RADIUS;
      const max = (axis ? box.z1 : box.x1) + RADIUS;
      if (!delta) {
        if (start <= min || start >= max) { hi = -1; break; }
      } else {
        const left = (min - start) / delta, right = (max - start) / delta;
        lo = Math.max(lo, Math.min(left, right));
        hi = Math.min(hi, Math.max(left, right));
      }
    }
    if (lo < hi) return false;
  }
  return true;
}

// Only invoked when choosing a destination. Shortest clear path via furniture corners.
export function walkRoute(from: XZ, target: XZ, obstacles: AABB[]): XZ[] {
  if (blocked(...from, obstacles)) return [];
  const margin = RADIUS + .035;
  const free = (p: XZ) => !blocked(...p, obstacles);
  if (!free(target)) {
    const options: XZ[] = [];
    for (const b of obstacles) {
      if (!blocked(...target,[b])) continue;
      for (const x of [b.x0-margin,b.x1+margin]) options.push([x,target[1]]);
      for (const z of [b.z0-margin,b.z1+margin]) options.push([target[0],z]);
    }
    const nearest = options.filter(p => free(p) && regionAt(...p) === regionAt(...target))
      .sort((a,b) => distance(a,target)-distance(b,target))[0];
    if (!nearest) return [];
    target = nearest;
  }
  if (clearWalk(from,target,obstacles)) return [target];
  const nodes: XZ[] = [from,target];
  for (const b of obstacles) {
    for (const x of [b.x0-margin,b.x1+margin]) for (const z of [b.z0-margin,b.z1+margin]) {
      if (free([x,z]) && (z > .3 ? Math.abs(x)<13 && z<15 : x>-1.5 && x<10.5 && z>-12 && (x<1.5 || z < -3))) nodes.push([x,z]);
    }
  }
  const dist = nodes.map(() => Infinity), prev = nodes.map(() => -1);
  dist[0] = 0;
  const used = new Set<number>();
  while (true) {
    let best = -1;
    for (let i=0;i<nodes.length;i++) if (!used.has(i) && dist[i] < (best < 0 ? Infinity : dist[best])) best=i;
    if (best < 0) return [];
    if (best === 1) break;
    used.add(best);
    for (let i=0;i<nodes.length;i++) {
      if (used.has(i)) continue;
      const d = dist[best] + distance(nodes[best],nodes[i]);
      if (d < dist[i] && clearWalk(nodes[best],nodes[i],obstacles)) {
        dist[i] = d;
        prev[i] = best;
      }
    }
  }
  const route: XZ[] = [];
  for (let i=1;i>0;i=prev[i]) route.unshift(nodes[i]);
  return route;
}

function distance(a: XZ,b: XZ) { return Math.hypot(a[0]-b[0],a[1]-b[1]); }


export function roomObstacles(roomId: string, zoneCount: number, doorOpen: boolean, roomDoorOpen: boolean) {
  const layout = LAYOUTS[roomId];
  const extra: AABB[] = [];
  for (let z = 0; z < zoneCount; z++) extra.push(stationBox((SLOTS[z] ?? SLOTS[0]).at, z === 1 && roomId === "security" ? 1.9 : 0.9));
  if (layout?.table) extra.push({ x0: layout.table[0] - 0.62, x1: layout.table[0] + 0.62, z0: layout.table[2] - 0.42, z1: layout.table[2] + 0.42 });
  if (!layout) extra.push(bench);
  if (layout?.removeBoxesFromBackdoor) extra.push({ x0: 8.1, x1: 9.1, z0: -4.6, z1: -3 }); // boxes moved off the back door
  return buildObstacles(extra, doorOpen, roomDoorOpen);
}
