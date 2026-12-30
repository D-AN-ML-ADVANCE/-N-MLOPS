import type { AABB } from './sceneSpec';

type Point = { x: number; z: number };

// Match resolveMove: touching an expanded face is legal, entering it isn't.
function clear(a: Point, b: Point, solids: AABB[]) {
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const box of solids) {
    if (Math.max(a.x, b.x) <= box.minX || Math.min(a.x, b.x) >= box.maxX ||
        Math.max(a.z, b.z) <= box.minZ || Math.min(a.z, b.z) >= box.maxZ) continue;
    if (!dx || !dz) return false;
    const x1 = (box.minX - a.x) / dx, x2 = (box.maxX - a.x) / dx;
    const z1 = (box.minZ - a.z) / dz, z2 = (box.maxZ - a.z) / dz;
    if (Math.max(Math.min(x1, x2), Math.min(z1, z2), 0) <
        Math.min(Math.max(x1, x2), Math.max(z1, z2), 1)) return false;
  }
  return true;
}

// Include exact endpoint coordinates so a spawn against a wall never snaps through it.
function axis(min: number, max: number, a: number, b: number) {
  const values = new Set([a, b]);
  for (let i = min * 5; i <= max * 5; i++) values.add(i / 5);
  return [...values].sort((u, v) => u - v);
}

/** World metres, including both endpoints. Bounds mirror cameraRig's walk clamp. */
export function planWalk(start: Point, goal: Point, boxes: AABB[], radius: number): Point[] {
  const inside = (p: Point) => p.x >= -34 && p.x <= 40 && Math.abs(p.z) <= 28;
  if (!inside(start) || !inside(goal) || !Number.isFinite(radius) || radius < 0) return [];
  const solids = boxes.filter(b => !b.tag.startsWith('slider:')).map(b => ({
    minX: b.minX - radius, maxX: b.maxX + radius,
    minZ: b.minZ - radius, maxZ: b.maxZ + radius, tag: b.tag,
  }));
  if (!clear(start, start, solids) || !clear(goal, goal, solids)) return [];
  if (clear(start, goal, solids)) return [start, goal];

  const xs = axis(-34, 40, start.x, goal.x), zs = axis(-28, 28, start.z, goal.z);
  const width = xs.length, size = width * zs.length;
  const index = (p: Point) => zs.indexOf(p.z) * width + xs.indexOf(p.x);
  const point = (id: number) => ({ x: xs[id % width], z: zs[Math.floor(id / width)] });
  // Rasterize edges, not just vertices: even a thin obstacle blocks a crossing.
  const east = new Uint8Array(size), south = new Uint8Array(size);
  for (const box of solids) {
    const left = xs.findIndex(x => x > box.minX), top = zs.findIndex(z => z > box.minZ);
    if (left < 0 || top < 0) continue;
    for (let j = Math.max(0, top - 1); zs[j] < box.maxZ; j++) {
      for (let i = Math.max(0, left - 1); xs[i] < box.maxX; i++) {
        const id = j * width + i;
        if (j >= top) east[id] = 1;
        if (i >= left) south[id] = 1;
      }
    }
  }

  const source = index(start), target = index(goal);
  const cost = new Float64Array(size).fill(Infinity), parent = new Int32Array(size);
  const open = [{ id: source, g: 0, f: 0 }];
  cost[source] = 0;
  while (open.length) {
    const current = open.pop()!;
    const { id, g } = current;
    if (g !== cost[id]) continue;
    if (id === target) {
      const path = [goal];
      for (let k = target; k !== source;) {
        k = parent[k];
        path.push(point(k));
      }
      // Greedily shortcut only segments with continuous radius clearance.
      const route = [start];
      for (let i = path.length - 1; i > 0;) {
        let j = 0;
        while (j < i - 1 && !clear(path[i], path[j], solids)) j++;
        route.push(path[j]);
        i = j;
      }
      return route;
    }
    const a = point(id);
    const visit = (next: number) => {
      const b = point(next);
      const distance = g + Math.abs(b.x - a.x) + Math.abs(b.z - a.z);
      if (distance >= cost[next]) return;
      cost[next] = distance;
      parent[next] = id;
      const f = distance + Math.abs(goal.x - b.x) + Math.abs(goal.z - b.z);
      // Descending priority, newest first on ties to favor progress toward goal.
      let lo = 0, hi = open.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (open[mid].f >= f) lo = mid + 1;
        else hi = mid;
      }
      open.splice(lo, 0, { id: next, g: distance, f });
    };
    if (id % width && !east[id - 1]) visit(id - 1);
    if (id % width < width - 1 && !east[id]) visit(id + 1);
    if (id >= width && !south[id - width]) visit(id - width);
    if (id + width < size && !south[id]) visit(id + width);
  }
  return [];
}
