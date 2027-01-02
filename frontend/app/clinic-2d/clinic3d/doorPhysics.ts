// One pair of mutable boxes per door per scene. The camera retains these exact
// references. The opening used for collision is the opening shown by the mesh.
export type DoorFrame = { id: string; x: number; z: number; vertical: boolean; inward: { x: number; y: number } };
export function makeDoor(frame: DoorFrame, half: number) {
  const {id, x, z, vertical} = frame;
  const leaf = (side: number) => ({
    minX: x - (vertical ? .025 : half), maxX: x + (vertical ? .025 : half),
    minZ: z - (vertical ? half : .025), maxZ: z + (vertical ? half : .025),
    tag: 'slider:' + id + ':' + side,
  });
  const door = { ...frame, rolling: true, half, progress: 0, leaves: [leaf(-1), leaf(1)] };
  setOpening(door, 0);
  return door;
}
export type SlidingDoor = ReturnType<typeof makeDoor>;

function setOpening(door: SlidingDoor, fraction: number) {
  const [left, right] = door.leaves;
  // Keep the entire threshold blocked until the bottom seal clears it.
  const gap = fraction === 1 ? door.half : 0;
  if (door.vertical) {
    left.maxZ = door.z - gap;
    right.minZ = door.z + gap;
  } else {
    left.maxX = door.x - gap;
    right.minX = door.x + gap;
  }
  door.progress = fraction;
}

// Returns true only if another frame is needed without further user input.
export function stepDoor(door: SlidingDoor, pos: {x: number; z: number}, delta: number,
  preview: 'auto' | 'open' | 'closed', reducedMotion: boolean, allowed = true) {
  const dx = Math.abs(pos.x - door.x), dz = Math.abs(pos.z - door.z);
  const across = door.vertical ? dz : dx;
  const depth = door.vertical ? dx : dz;
  const inside = (pos.x - door.x) * door.inward.x + (pos.z - door.z) * door.inward.y > 0;
  const present = depth <= .6 && across <= door.half + .3;
  // An occupant can always leave, even after permission is revoked. From
  // outside, the beam can hold a clear passage but never raise a shutter.
  const target = (preview === 'open' && (allowed || inside)) || (present && (inside || door.progress === 1)) ? 1 : 0;
  const dt = Math.min(.05, Math.max(0, delta));
  const step = reducedMotion ? 1 : dt / 1.6;
  const next = target ? Math.min(1, door.progress + step) : Math.max(0, door.progress - step);
  if (next !== door.progress) setOpening(door, next);
  return next !== target;
}
