// Very small 2D (x/z) collision system: circles and axis-aligned boxes in a spatial hash.
const CELL = 8;
const grid = new Map();
const key = (i, j) => i * 100003 + j;

function cellsFor(c) {
  const [x0, z0, x1, z1] = c.type === 'circle'
    ? [c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r]
    : [c.minX, c.minZ, c.maxX, c.maxZ];
  const out = [];
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
    for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) out.push(key(i, j));
  return out;
}

export function addCollider(c) {
  c._cells = cellsFor(c);
  for (const k of c._cells) {
    let s = grid.get(k); if (!s) grid.set(k, (s = new Set()));
    s.add(c);
  }
  return c;
}
export function removeCollider(c) {
  if (!c?._cells) return;
  for (const k of c._cells) grid.get(k)?.delete(c);
  c._cells = null;
}
export const circle = (x, z, r, extra = {}) => addCollider({ type: 'circle', x, z, r, ...extra });
export const aabb = (minX, minZ, maxX, maxZ, extra = {}) => addCollider({ type: 'box', minX, minZ, maxX, maxZ, ...extra });

export function query(x, z, r) {
  const out = new Set();
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
    for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const s = grid.get(key(i, j));
      if (s) for (const c of s) out.add(c);
    }
  return out;
}

// Push a circle (pos.x/pos.z, radius) out of all colliders. Mutates pos.
export function resolve(pos, radius, filter) {
  for (let iter = 0; iter < 2; iter++) {
    for (const c of query(pos.x, pos.z, radius + 1)) {
      if (filter && !filter(c)) continue;
      if (c.maxY !== undefined && pos.y > c.maxY) continue;
      if (c.type === 'circle') {
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const d = Math.hypot(dx, dz), m = c.r + radius;
        if (d < m && d > 1e-6) { pos.x = c.x + (dx / d) * m; pos.z = c.z + (dz / d) * m; }
      } else {
        const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - cx, dz = pos.z - cz;
        const d = Math.hypot(dx, dz);
        if (d < radius) {
          if (d > 1e-6) { pos.x = cx + (dx / d) * radius; pos.z = cz + (dz / d) * radius; }
          else {
            // centre inside the box: push out along the shallowest axis
            const l = pos.x - c.minX, r = c.maxX - pos.x, t = pos.z - c.minZ, b = c.maxZ - pos.z;
            const m = Math.min(l, r, t, b);
            if (m === l) pos.x = c.minX - radius; else if (m === r) pos.x = c.maxX + radius;
            else if (m === t) pos.z = c.minZ - radius; else pos.z = c.maxZ + radius;
          }
        }
      }
    }
  }
}
