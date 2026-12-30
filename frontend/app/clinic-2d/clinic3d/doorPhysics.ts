// One pair of mutable boxes per door per scene. The camera retains these exact
// references. The opening used for collision is the opening shown by the mesh.
export type DoorFrame = { id: string; x: number; z: number; vertical: boolean };
export function makeDoor(frame: DoorFrame, half: number) {
  const {id, x, z, vertical} = frame;
  const leaf = (side: number) => ({
    minX: x - (vertical ? .025 : half), maxX: x + (vertical ? .025 : half),
    minZ: z - (vertical ? half : .025), maxZ: z + (vertical ? half : .025),
    tag: 'slider:' + id + ':' + side,
  });
  const door = { ...frame, rolling: id === "p702", half, progress: 0, hold: 0, leaves: [leaf(-1), leaf(1)] };
  setOpening(door, 0);
  return door;
}
export type SlidingDoor = ReturnType<typeof makeDoor>;

function setOpening(door: SlidingDoor, fraction: number) {
  const [left, right] = door.leaves;
  // Keep the entire threshold blocked until the bottom seal clears it.
  const gap = door.half * (door.rolling ? Number(fraction === 1) : fraction);
  // Only the exposed part can block the player; the rest slides into the wall.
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
  preview: 'auto' | 'open' | 'closed', reducedMotion: boolean) {
  const dx = Math.abs(pos.x - door.x), dz = Math.abs(pos.z - door.z);
  const across = door.vertical ? dz : dx;
  const depth = door.vertical ? dx : dz;
  // A closed preview can suppress approach, never threshold presence.
  const present = depth <= .6 && across <= door.half + .3;
  const approaching = depth <= 1.5 && across <= door.half + .15;
  const sensed = present || (door.rolling && preview === "open") || (preview !== 'closed' && approaching);
  const dt = Math.min(.05, Math.max(0, delta));
  door.hold = sensed ? .55 : preview === 'closed' ? 0 : Math.max(0, door.hold - dt);
  const target = sensed || door.hold > 0 ? 1 : 0;
  const step = reducedMotion ? 1 : dt / (door.rolling ? 1.6 : .3);
  const next = target ? Math.min(1, door.progress + step) : Math.max(0, door.progress - step);
  if (next !== door.progress) setOpening(door, next);
  return next !== target || (!sensed && door.hold > 0);
}
